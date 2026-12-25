// Zero-dependency ESM bundler for Cloudflare Workers.
// Resolves local ES module imports from worker/src/index.mjs and emits a single
// self-contained ES module worker/dist/worker.mjs with isolated module scopes.

import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const WORKER_ROOT = path.resolve(__dirname, "..");
const ENTRY_FILE = path.join(WORKER_ROOT, "src", "index.mjs");
const DIST_DIR = path.join(WORKER_ROOT, "dist");
const OUT_FILE = path.join(DIST_DIR, "worker.mjs");

/**
 * Find indices of top-level code (not inside strings, template literals, or comments)
 * to safely detect real import/export declarations at module scope.
 */
function skipRegexLiteral(source, start) {
  const len = source.length;
  let i = start;
  let inClass = false;
  while (i < len) {
    const ch = source[i];
    if (ch === "\\") {
      i += 2;
      continue;
    }
    if (ch === "[") inClass = true;
    else if (ch === "]") inClass = false;
    else if (ch === "/" && !inClass) {
      i++;
      while (i < len && /[a-z]/i.test(source[i])) i++;
      return i;
    } else if (ch === "\n") {
      return start; // Not a regex literal
    }
    i++;
  }
  return len;
}

function isRegexStart(source, idx) {
  // Look backward past spaces to see if `/` can start a regex literal
  let j = idx - 1;
  while (j >= 0 && (source[j] === " " || source[j] === "\t" || source[j] === "\r" || source[j] === "\n")) j--;
  if (j < 0) return true;
  const prev = source[j];
  if ("(=,:[!&|?;{+-*%~^<>".includes(prev)) return true;
  const wordMatch = source.slice(Math.max(0, j - 10), j + 1).match(/(?:^|[^\w$])(return|case|throw|typeof|void|delete|in|of|new)$/);
  return Boolean(wordMatch);
}

function findTopLevelStatementSpans(source) {
  const spans = [];
  const len = source.length;
  let i = 0;
  let lineStart = true;

  while (i < len) {
    const ch = source[i];
    const next = source[i + 1];

    // Comments
    if (ch === "/" && next === "/") {
      i += 2;
      while (i < len && source[i] !== "\n") i++;
      continue;
    }
    if (ch === "/" && next === "*") {
      i += 2;
      while (i < len && !(source[i] === "*" && source[i + 1] === "/")) i++;
      i += 2;
      continue;
    }

    // Regex literal
    if (ch === "/" && isRegexStart(source, i)) {
      const end = skipRegexLiteral(source, i + 1);
      if (end > i + 1) {
        i = end;
        lineStart = false;
        continue;
      }
    }

    // Strings
    if (ch === "'" || ch === '"') {
      const q = ch;
      i++;
      while (i < len) {
        if (source[i] === "\\") {
          i += 2;
          continue;
        }
        if (source[i] === q) {
          i++;
          break;
        }
        i++;
      }
      lineStart = false;
      continue;
    }

    // Template literal with nested ${...}
    if (ch === "`") {
      i = skipTemplateLiteral(source, i + 1);
      lineStart = false;
      continue;
    }

    if (ch === "\n") {
      lineStart = true;
      i++;
      continue;
    }

    if (lineStart && (ch === " " || ch === "\t" || ch === "\r")) {
      i++;
      continue;
    }

    if (lineStart && (source.startsWith("import", i) || source.startsWith("export", i))) {
      const kw = source.startsWith("import", i) ? "import" : "export";
      const after = source[i + kw.length];
      if (after === " " || after === "\t" || after === "{" || after === "*" || after === '"' || after === "'") {
        spans.push({ kw, start: i });
      }
    }

    lineStart = false;
    i++;
  }
  return spans;
}

function skipTemplateLiteral(source, start) {
  const len = source.length;
  let i = start;
  while (i < len) {
    const ch = source[i];
    if (ch === "\\") {
      i += 2;
      continue;
    }
    if (ch === "`") {
      return i + 1;
    }
    if (ch === "$" && source[i + 1] === "{") {
      i += 2;
      let depth = 1;
      while (i < len && depth > 0) {
        const c = source[i];
        const n = source[i + 1];
        if (c === "/" && n === "/") {
          i += 2;
          while (i < len && source[i] !== "\n") i++;
          continue;
        }
        if (c === "/" && n === "*") {
          i += 2;
          while (i < len && !(source[i] === "*" && source[i + 1] === "/")) i++;
          i += 2;
          continue;
        }
        if (c === "'" || c === '"') {
          const q = c;
          i++;
          while (i < len) {
            if (source[i] === "\\") {
              i += 2;
              continue;
            }
            if (source[i] === q) {
              i++;
              break;
            }
            i++;
          }
          continue;
        }
        if (c === "/" && isRegexStart(source, i)) {
          const end = skipRegexLiteral(source, i + 1);
          if (end > i + 1) {
            i = end;
            continue;
          }
        }
        if (c === "`") {
          i = skipTemplateLiteral(source, i + 1);
          continue;
        }
        if (c === "{") depth++;
        else if (c === "}") depth--;
        i++;
      }
      continue;
    }
    i++;
  }
  return len;
}

function findEndOfHeader(source, start) {
  // Finds end of import/export header statement ending with `;` or newline after `from "..."`
  let i = start;
  const len = source.length;
  let braceDepth = 0;
  while (i < len) {
    const ch = source[i];
    if (ch === "{") braceDepth++;
    else if (ch === "}") braceDepth = Math.max(0, braceDepth - 1);
    else if (ch === "'" || ch === '"') {
      const q = ch;
      i++;
      while (i < len && source[i] !== q) {
        if (source[i] === "\\") i++;
        i++;
      }
    } else if (braceDepth === 0 && ch === ";") {
      return i + 1;
    } else if (braceDepth === 0 && ch === "\n") {
      // Check if previous non-space token ended a string literal or `}` (ASI)
      const prev = source.slice(start, i).trim();
      if (/['"}\w]$/.test(prev) && !/\b(from|as|export|import)$/.test(prev)) {
        return i + 1;
      }
    }
    i++;
  }
  return len;
}

function parseNamedList(listStr) {
  return listStr
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean)
    .map((item) => {
      const parts = item.split(/\s+as\s+/);
      return {
        imported: parts[0].trim(),
        local: (parts[1] || parts[0]).trim(),
      };
    });
}

function resolveImportPath(fromFile, spec) {
  const base = path.resolve(path.dirname(fromFile), spec);
  if (fs.existsSync(base) && fs.statSync(base).isFile()) return base;
  if (fs.existsSync(`${base}.mjs`)) return `${base}.mjs`;
  if (fs.existsSync(path.join(base, "index.mjs"))) return path.join(base, "index.mjs");
  throw new Error(`Cannot resolve import "${spec}" from ${fromFile}`);
}

const modules = new Map(); // absPath -> { id, raw, code, deps, exports }
const order = [];
let nextModId = 0;

function transformModule(absPath) {
  if (modules.has(absPath)) return modules.get(absPath);

  const modId = `__m${nextModId++}`;
  const raw = fs.readFileSync(absPath, "utf8");
  const spans = findTopLevelStatementSpans(raw);
  const entry = { id: modId, path: absPath, deps: [], exportedNames: new Set(), hasDefault: false, code: "" };
  modules.set(absPath, entry);

  const replacements = [];
  const reExports = [];
  const exportLines = [];

  for (const span of spans) {
    const stmtPrefix = raw.slice(span.start, span.start + 120);

    if (span.kw === "import") {
      const end = findEndOfHeader(raw, span.start);
      const stmt = raw.slice(span.start, end).trim();

      // Side-effect import: import "./x.mjs";
      let m = stmt.match(/^import\s+["']([^"']+)["']\s*;?$/);
      if (m) {
        const depPath = resolveImportPath(absPath, m[1]);
        const dep = transformModule(depPath);
        entry.deps.push(dep.id);
        replacements.push({ start: span.start, end, text: `/* side-effect ${dep.id} */` });
        continue;
      }

      // Namespace import: import * as ns from "./x.mjs";
      m = stmt.match(/^import\s+\*\s+as\s+([A-Za-z_$][\w$]*)\s+from\s+["']([^"']+)["']\s*;?$/);
      if (m) {
        const depPath = resolveImportPath(absPath, m[2]);
        const dep = transformModule(depPath);
        entry.deps.push(dep.id);
        replacements.push({ start: span.start, end, text: `const ${m[1]} = ${dep.id};` });
        continue;
      }

      // Default + named: import def, { a, b as c } from "./x.mjs";
      m = stmt.match(/^import\s+([A-Za-z_$][\w$]*)\s*,\s*\{([\s\S]*?)\}\s+from\s+["']([^"']+)["']\s*;?$/);
      if (m) {
        const depPath = resolveImportPath(absPath, m[3]);
        const dep = transformModule(depPath);
        entry.deps.push(dep.id);
        const named = parseNamedList(m[2])
          .map((n) => (n.imported === n.local ? n.local : `${n.imported}: ${n.local}`))
          .join(", ");
        replacements.push({
          start: span.start,
          end,
          text: `const ${m[1]} = ${dep.id}.default;\nconst { ${named} } = ${dep.id};`,
        });
        continue;
      }

      // Default only: import def from "./x.mjs";
      m = stmt.match(/^import\s+([A-Za-z_$][\w$]*)\s+from\s+["']([^"']+)["']\s*;?$/);
      if (m) {
        const depPath = resolveImportPath(absPath, m[2]);
        const dep = transformModule(depPath);
        entry.deps.push(dep.id);
        replacements.push({ start: span.start, end, text: `const ${m[1]} = ${dep.id}.default;` });
        continue;
      }

      // Named only: import { a, b as c } from "./x.mjs";
      m = stmt.match(/^import\s+\{([\s\S]*?)\}\s+from\s+["']([^"']+)["']\s*;?$/);
      if (m) {
        const depPath = resolveImportPath(absPath, m[2]);
        const dep = transformModule(depPath);
        entry.deps.push(dep.id);
        const named = parseNamedList(m[1])
          .map((n) => (n.imported === n.local ? n.local : `${n.imported}: ${n.local}`))
          .join(", ");
        replacements.push({ start: span.start, end, text: `const { ${named} } = ${dep.id};` });
        continue;
      }
      throw new Error(`Unsupported import statement in ${absPath}: ${stmt}`);
    }

    if (span.kw === "export") {
      // Re-export star: export * from "./x.mjs";
      let m = stmtPrefix.match(/^export\s+\*\s+from\s+["']([^"']+)["']\s*;?/);
      if (m) {
        const end = findEndOfHeader(raw, span.start);
        const depPath = resolveImportPath(absPath, m[1]);
        const dep = transformModule(depPath);
        entry.deps.push(dep.id);
        for (const name of dep.exportedNames) entry.exportedNames.add(name);
        reExports.push(`...${dep.id}`);
        replacements.push({ start: span.start, end, text: "" });
        continue;
      }

      // Re-export named: export { a, b as c } from "./x.mjs";
      const headerEnd = findEndOfHeader(raw, span.start);
      const headerStmt = raw.slice(span.start, headerEnd).trim();
      m = headerStmt.match(/^export\s+\{([\s\S]*?)\}\s+from\s+["']([^"']+)["']\s*;?$/);
      if (m) {
        const depPath = resolveImportPath(absPath, m[2]);
        const dep = transformModule(depPath);
        entry.deps.push(dep.id);
        for (const n of parseNamedList(m[1])) {
          entry.exportedNames.add(n.local);
          exportLines.push(`${n.local}: ${dep.id}.${n.imported}`);
        }
        replacements.push({ start: span.start, end: headerEnd, text: "" });
        continue;
      }

      // Local export list: export { a, b as c };
      m = headerStmt.match(/^export\s+\{([\s\S]*?)\}\s*;?$/);
      if (m) {
        for (const n of parseNamedList(m[1])) {
          entry.exportedNames.add(n.local);
          exportLines.push(n.imported === n.local ? n.local : `${n.local}: ${n.imported}`);
        }
        replacements.push({ start: span.start, end: headerEnd, text: "" });
        continue;
      }

      // export default ...
      if (/^export\s+default\b/.test(stmtPrefix)) {
        const mDef = stmtPrefix.match(/^export\s+default\s+/);
        entry.hasDefault = true;
        entry.exportedNames.add("default");
        replacements.push({
          start: span.start,
          end: span.start + mDef[0].length,
          text: "const __default = ",
        });
        exportLines.push("default: __default");
        continue;
      }

      // export async function name / export function name / export class name / export const|let|var name
      m = stmtPrefix.match(/^export\s+(?:async\s+)?(?:function\*?|class|const|let|var)\s+([A-Za-z_$][\w$]*)/);
      if (m) {
        entry.exportedNames.add(m[1]);
        exportLines.push(m[1]);
        replacements.push({
          start: span.start,
          end: span.start + "export ".length,
          text: "",
        });
        continue;
      }

      throw new Error(`Unsupported export statement in ${absPath}: ${stmtPrefix}`);
    }
  }

  // Apply replacements from end to start so offsets stay valid
  replacements.sort((a, b) => b.start - a.start);
  let out = raw;
  for (const r of replacements) {
    out = out.slice(0, r.start) + r.text + out.slice(r.end);
  }

  // Trim excessive blank lines for compactness without touching template strings dangerously
  out = out.replace(/\r\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();

  const returnProps = [...reExports, ...Array.from(new Set(exportLines))];
  entry.code = `const ${modId} = (() => {\n${out}\nreturn { ${returnProps.join(", ")} };\n})();`;
  order.push(entry);
  return entry;
}

const entryMod = transformModule(ENTRY_FILE);
const namedExports = Array.from(entryMod.exportedNames).filter((n) => n !== "default");

const bundleParts = [
  `// CiteReady bundled Cloudflare Worker (generated by worker/scripts/build_bundle.mjs)`,
  ...order.map((m) => m.code),
];
if (namedExports.length > 0) {
  bundleParts.push(`export const { ${namedExports.join(", ")} } = ${entryMod.id};`);
}
if (entryMod.hasDefault) {
  bundleParts.push(`export default ${entryMod.id}.default;`);
}

const bundle = bundleParts.join("\n\n") + "\n";
fs.mkdirSync(DIST_DIR, { recursive: true });
fs.writeFileSync(OUT_FILE, bundle, "utf8");

const bytes = Buffer.byteLength(bundle, "utf8");
const kb = (bytes / 1024).toFixed(1);
console.log(`Built ${path.relative(WORKER_ROOT, OUT_FILE)} (${order.length} modules, ${bytes} bytes / ${kb} KB)`);

// Syntax check via node --check
execFileSync(process.execPath, ["--check", OUT_FILE], { stdio: "inherit" });
console.log("Syntax check passed: node --check worker/dist/worker.mjs");
