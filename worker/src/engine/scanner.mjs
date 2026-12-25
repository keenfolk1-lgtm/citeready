// Real HTTP fetch scanner, robots.txt AI-bot parser, and zero-dep HTML extractor.

import { normalizeAndValidateUrl, isSameOrigin } from "./ssrf.mjs";
import { scoreScan } from "./scoring.mjs";
import { generateArtifacts, AI_BOTS } from "./generator.mjs";

export const USER_AGENT =
  "CiteReadyBot/1.0 (+https://citeready.keenfolk1.workers.dev/compliance)";
export const MAIN_TIMEOUT_MS = 6000;
export const AUX_TIMEOUT_MS = 4000;
export const MAX_HTML_BYTES = 512 * 1024;
export const MAX_AUX_BYTES = 128 * 1024;
const MAX_REDIRECTS = 3;

const ENTITY_MAP = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
  mdash: "—",
  ndash: "–",
  rsquo: "'",
  lsquo: "'",
  rdquo: '"',
  ldquo: '"',
};

function decodeEntities(str) {
  if (!str) return "";
  return String(str).replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, code) => {
    const low = code.toLowerCase();
    if (ENTITY_MAP[low]) return ENTITY_MAP[low];
    if (low.startsWith("#x")) {
      const cp = parseInt(low.slice(2), 16);
      return Number.isFinite(cp) && cp > 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : "";
    }
    if (low.startsWith("#")) {
      const cp = parseInt(low.slice(1), 10);
      return Number.isFinite(cp) && cp > 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : "";
    }
    return m;
  });
}

function stripTags(html) {
  return decodeEntities(String(html || "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim());
}

function parseAttributes(attrString) {
  const attrs = {};
  const re = /([a-zA-Z_:][a-zA-Z0-9_.:-]*)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/g;
  let m;
  while ((m = re.exec(attrString)) !== null) {
    attrs[m[1].toLowerCase()] = decodeEntities(m[2] ?? m[3] ?? m[4] ?? "");
  }
  return attrs;
}

async function readBodyCapped(response, maxBytes) {
  if (!response.body) {
    const text = await response.text();
    const bytes = new TextEncoder().encode(text).byteLength;
    return { text: bytes > maxBytes ? text.slice(0, maxBytes) : text, bytes: Math.min(bytes, maxBytes) };
  }
  const reader = response.body.getReader();
  const chunks = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value) continue;
      if (total + value.byteLength > maxBytes) {
        const remaining = maxBytes - total;
        if (remaining > 0) chunks.push(value.subarray(0, remaining));
        total = maxBytes;
        try {
          await reader.cancel();
        } catch {
          // ignore cancel errors
        }
        break;
      }
      chunks.push(value);
      total += value.byteLength;
    }
  } finally {
    try {
      reader.releaseLock();
    } catch {
      // ignore
    }
  }
  const merged = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }
  const text = new TextDecoder("utf-8", { fatal: false }).decode(merged);
  return { text, bytes: total };
}

async function safeFetch(url, { timeoutMs, maxBytes, internalFetch, publicBaseUrl, fetcher }) {
  const doFetch = fetcher || fetch;
  let currentUrl = url;
  const started = Date.now();

  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    const useInternal =
      typeof internalFetch === "function" &&
      publicBaseUrl &&
      isSameOrigin(currentUrl, publicBaseUrl);

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    let response;
    try {
      if (useInternal) {
        response = await internalFetch(currentUrl, {
          method: "GET",
          headers: { "User-Agent": USER_AGENT, Accept: "text/html,text/plain,application/xml;q=0.9,*/*;q=0.8" },
          signal: controller.signal,
        });
      } else {
        response = await doFetch(currentUrl, {
          method: "GET",
          redirect: "manual",
          headers: { "User-Agent": USER_AGENT, Accept: "text/html,text/plain,application/xml;q=0.9,*/*;q=0.8" },
          signal: controller.signal,
        });
      }
    } finally {
      clearTimeout(timer);
    }

    if (response.status >= 300 && response.status < 400) {
      const loc = response.headers.get("location");
      if (!loc || hop === MAX_REDIRECTS) {
        return {
          ok: false,
          status: response.status,
          finalUrl: currentUrl,
          contentType: response.headers.get("content-type") || "",
          text: "",
          bytes: 0,
          responseMs: Date.now() - started,
        };
      }
      const nextUrl = new URL(loc, currentUrl).toString();
      const validated = normalizeAndValidateUrl(nextUrl);
      currentUrl = validated.url;
      continue;
    }

    const { text, bytes } = await readBodyCapped(response, maxBytes);
    return {
      ok: response.ok,
      status: response.status,
      finalUrl: currentUrl,
      contentType: response.headers.get("content-type") || "",
      text,
      bytes,
      responseMs: Date.now() - started,
    };
  }
}

/**
 * Parse robots.txt per user-agent group with longest-match precedence.
 */
export function parseRobotsTxt(content) {
  const groups = [];
  const sitemaps = [];
  let current = null;
  let sawRuleInCurrent = false;

  const lines = String(content || "").split(/\r?\n/);
  for (const rawLine of lines) {
    const hashIdx = rawLine.indexOf("#");
    const line = (hashIdx === -1 ? rawLine : rawLine.slice(0, hashIdx)).trim();
    if (!line) continue;

    const colonIdx = line.indexOf(":");
    if (colonIdx === -1) continue;
    const field = line.slice(0, colonIdx).trim().toLowerCase();
    const value = line.slice(colonIdx + 1).trim();

    if (field === "sitemap" && value) {
      sitemaps.push(value);
      continue;
    }
    if (field === "user-agent") {
      if (!current || sawRuleInCurrent) {
        current = { agents: [], rules: [] };
        groups.push(current);
        sawRuleInCurrent = false;
      }
      if (value) current.agents.push(value.toLowerCase());
      continue;
    }
    if ((field === "allow" || field === "disallow") && current) {
      sawRuleInCurrent = true;
      current.rules.push({ type: field, path: value });
    }
  }

  function evaluateAgent(agentName, targetPath = "/") {
    const lower = agentName.toLowerCase();
    // Exact agent match groups take precedence over wildcard "*"
    const exactRules = [];
    const starRules = [];
    for (const grp of groups) {
      if (grp.agents.includes(lower)) exactRules.push(...grp.rules);
      else if (grp.agents.includes("*")) starRules.push(...grp.rules);
    }
    const rules = exactRules.length > 0 ? exactRules : starRules;
    if (rules.length === 0) return "unspecified";

    let bestMatch = null;
    for (const rule of rules) {
      if (!rule.path) {
        // Empty Disallow means allow all (low priority)
        if (rule.type === "disallow" && !bestMatch) {
          bestMatch = { type: "allow", len: 0 };
        }
        continue;
      }
      const pattern = rule.path.endsWith("$") ? rule.path.slice(0, -1) : rule.path;
      const regexStr =
        "^" +
        pattern
          .replace(/[.+?^${}()|[\]\\]/g, "\\$&")
          .replace(/\*/g, ".*") +
        (rule.path.endsWith("$") ? "$" : "");
      let matched = false;
      try {
        matched = new RegExp(regexStr).test(targetPath);
      } catch {
        matched = targetPath.startsWith(pattern);
      }
      if (matched) {
        const len = pattern.length;
        if (
          !bestMatch ||
          len > bestMatch.len ||
          (len === bestMatch.len && rule.type === "allow")
        ) {
          bestMatch = { type: rule.type, len };
        }
      }
    }

    if (!bestMatch) {
      // No rule matched "/"; if rules exist for this agent, it is not blocked.
      return exactRules.length > 0 ? "allowed" : "unspecified";
    }
    return bestMatch.type === "disallow" ? "blocked" : "allowed";
  }

  const bots = {};
  for (const bot of AI_BOTS) {
    bots[bot] = evaluateAgent(bot, "/");
  }
  const citeReadyStatus = evaluateAgent("CiteReadyBot", "/");

  return {
    bots,
    citeReadyBlocked: citeReadyStatus === "blocked",
    citeReadyStatus,
    sitemaps: Array.from(new Set(sitemaps)).slice(0, 10),
    groupCount: groups.length,
  };
}

function collectJsonLdTypes(node, outSet) {
  if (!node || typeof node !== "object") return;
  if (Array.isArray(node)) {
    for (const item of node) collectJsonLdTypes(item, outSet);
    return;
  }
  const t = node["@type"];
  if (typeof t === "string" && t.trim()) {
    outSet.add(t.trim());
  } else if (Array.isArray(t)) {
    for (const v of t) {
      if (typeof v === "string" && v.trim()) outSet.add(v.trim());
    }
  }
  if (Array.isArray(node["@graph"])) {
    collectJsonLdTypes(node["@graph"], outSet);
  }
}

/**
 * Zero-dependency HTML metadata, JSON-LD, heading, word count, and internal link parser.
 */
export function parseHtml(html, baseUrl) {
  const source = String(html || "");
  const origin = new URL(baseUrl).origin;
  const host = new URL(baseUrl).hostname.toLowerCase();

  // Extract JSON-LD before stripping <script>
  const jsonLdTypesSet = new Set();
  let jsonLdInvalidCount = 0;
  const jsonLdRe = /<script\b([^>]*)>([\s\S]*?)<\/script>/gi;
  let sm;
  while ((sm = jsonLdRe.exec(source)) !== null) {
    const attrs = parseAttributes(sm[1]);
    if (attrs.type && attrs.type.toLowerCase().includes("ld+json")) {
      const raw = (sm[2] || "").trim();
      if (!raw) continue;
      try {
        const parsed = JSON.parse(raw);
        collectJsonLdTypes(parsed, jsonLdTypesSet);
      } catch {
        jsonLdInvalidCount++;
      }
    }
  }

  // <html lang="...">
  const htmlTagMatch = source.match(/<html\b([^>]*)>/i);
  const lang = htmlTagMatch ? parseAttributes(htmlTagMatch[1]).lang || "" : "";

  // <title>
  const titleMatch = source.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i);
  const title = titleMatch ? stripTags(titleMatch[1]).slice(0, 200) : "";

  // <meta> tags
  let description = "";
  let ogTitle = "";
  let ogDescription = "";
  let ogImage = "";
  let ogUrl = "";
  let ogType = "";
  const metaRe = /<meta\b([^>]*)\/?>/gi;
  let mm;
  while ((mm = metaRe.exec(source)) !== null) {
    const a = parseAttributes(mm[1]);
    const name = (a.name || "").toLowerCase();
    const prop = (a.property || "").toLowerCase();
    const content = (a.content || "").trim();
    if (!content) continue;
    if (name === "description" && !description) description = content.slice(0, 400);
    if (prop === "og:title" && !ogTitle) ogTitle = content.slice(0, 200);
    if (prop === "og:description" && !ogDescription) ogDescription = content.slice(0, 400);
    if (prop === "og:image" && !ogImage) ogImage = content.slice(0, 500);
    if (prop === "og:url" && !ogUrl) ogUrl = content.slice(0, 500);
    if (prop === "og:type" && !ogType) ogType = content.slice(0, 80);
  }

  // <link rel="canonical">
  let canonical = "";
  const linkRe = /<link\b([^>]*)\/?>/gi;
  let lm;
  while ((lm = linkRe.exec(source)) !== null) {
    const a = parseAttributes(lm[1]);
    const rel = (a.rel || "").toLowerCase().split(/\s+/);
    if (rel.includes("canonical") && a.href) {
      try {
        canonical = new URL(a.href, baseUrl).toString();
      } catch {
        // ignore invalid canonical
      }
      break;
    }
  }

  // Remove script/style/noscript/svg/comments for visible structure & word count
  const cleaned = source
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, " ")
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, " ")
    .replace(/<noscript\b[^>]*>[\s\S]*?<\/noscript>/gi, " ")
    .replace(/<svg\b[^>]*>[\s\S]*?<\/svg>/gi, " ");

  // Headings
  const headings = [];
  let h1Count = 0;
  let subHeadingCount = 0;
  const headingRe = /<h([1-3])\b[^>]*>([\s\S]*?)<\/h\1>/gi;
  let hm;
  while ((hm = headingRe.exec(cleaned)) !== null) {
    const level = parseInt(hm[1], 10);
    const text = stripTags(hm[2]).slice(0, 160);
    if (!text) continue;
    if (level === 1) h1Count++;
    else subHeadingCount++;
    if (headings.length < 30) headings.push({ level, text });
  }

  // Body visible text word count
  const bodyMatch = cleaned.match(/<body\b[^>]*>([\s\S]*?)<\/body>/i);
  const visibleText = stripTags(bodyMatch ? bodyMatch[1] : cleaned);
  const wordCount = visibleText ? visibleText.split(/\s+/).filter((w) => w.length > 0).length : 0;

  // Internal links
  const internalLinks = [];
  const seenUrls = new Set();
  const aRe = /<a\b([^>]*)>([\s\S]*?)<\/a>/gi;
  let am;
  while ((am = aRe.exec(cleaned)) !== null) {
    const a = parseAttributes(am[1]);
    const href = (a.href || "").trim();
    if (!href || href.startsWith("#") || /^(mailto:|tel:|javascript:|data:)/i.test(href)) {
      continue;
    }
    let resolved;
    try {
      resolved = new URL(href, baseUrl);
    } catch {
      continue;
    }
    if (resolved.hostname.toLowerCase() !== host) continue;
    if (!/^https?:$/.test(resolved.protocol)) continue;
    if (/^\/(admin|api\/)/i.test(resolved.pathname)) continue;
    resolved.hash = "";
    const urlStr = resolved.toString();
    if (seenUrls.has(urlStr) || urlStr === origin || urlStr === `${origin}/`) continue;
    const text = stripTags(am[2]).slice(0, 80);
    if (!text) continue;
    seenUrls.add(urlStr);
    internalLinks.push({ url: urlStr, text });
    if (internalLinks.length >= 24) break;
  }

  return {
    lang,
    title,
    description,
    canonical,
    ogTitle,
    ogDescription,
    ogImage,
    ogUrl,
    ogType,
    hasOpenGraph: Boolean(ogTitle && ogDescription),
    jsonLdTypes: Array.from(jsonLdTypesSet),
    jsonLdInvalidCount,
    headings,
    h1Count,
    subHeadingCount,
    wordCount,
    internalLinks,
  };
}

function analyzeLlmsTxt(llmsRes, llmsFullRes) {
  const txt = llmsRes?.ok ? String(llmsRes.text || "").trim() : "";
  const full = llmsFullRes?.ok ? String(llmsFullRes.text || "").trim() : "";
  const looksLikeHtml = (s) => /^<!doctype html|^<html[\s>]/i.test(s);
  const validTxt = txt.length > 0 && !looksLikeHtml(txt);
  const validFull = full.length > 0 && !looksLikeHtml(full);
  return {
    hasLlmsTxt: validTxt,
    hasLlmsFullTxt: validFull,
    hasH1: validTxt && /^#\s+\S/m.test(txt),
    hasBlockquote: validTxt && /^>\s+\S/m.test(txt),
    linkCount: validTxt ? (txt.match(/\[[^\]]+\]\(https?:\/\/[^)]+\)/g) || []).length : 0,
    length: validTxt ? txt.length : 0,
    fullLength: validFull ? full.length : 0,
  };
}

function isValidRobotsResponse(res) {
  if (!res?.ok) return false;
  const body = String(res.text || "").trim();
  if (!body || /^<!doctype html|^<html[\s>]/i.test(body)) return false;
  return true;
}

function isValidSitemapResponse(res) {
  if (!res?.ok) return false;
  const body = String(res.text || "").trim();
  if (!body) return false;
  return /<(urlset|sitemapindex)\b/i.test(body);
}

/**
 * Execute a full CiteReady scan against a target URL.
 */
export async function scanSite(rawUrl, options = {}) {
  const { internalFetch, publicBaseUrl, fetcher } = options;
  const target = normalizeAndValidateUrl(rawUrl);
  const fetchOpts = { internalFetch, publicBaseUrl, fetcher };

  // Step 1: Fetch robots.txt first so CiteReadyBot Disallow opt-out is strictly respected.
  let robotsRes = null;
  try {
    robotsRes = await safeFetch(`${target.origin}/robots.txt`, {
      ...fetchOpts,
      timeoutMs: AUX_TIMEOUT_MS,
      maxBytes: MAX_AUX_BYTES,
    });
  } catch {
    robotsRes = null;
  }

  const hasRobotsTxt = isValidRobotsResponse(robotsRes);
  const robotsInfo = hasRobotsTxt
    ? parseRobotsTxt(robotsRes.text)
    : {
        bots: Object.fromEntries(AI_BOTS.map((b) => [b, "unspecified"])),
        citeReadyBlocked: false,
        citeReadyStatus: "unspecified",
        sitemaps: [],
        groupCount: 0,
      };

  if (robotsInfo.citeReadyBlocked) {
    const err = new Error(
      `Domain ${target.domain} opts out of CiteReady scanning via robots.txt (User-agent: CiteReadyBot Disallow: /).`
    );
    err.code = "ROBOTS_OPTOUT";
    err.status = 403;
    throw err;
  }

  // Step 2: Fetch main HTML + sitemap.xml + llms.txt + llms-full.txt in parallel.
  const [mainResult, sitemapResult, llmsResult, llmsFullResult] = await Promise.allSettled([
    safeFetch(target.url, { ...fetchOpts, timeoutMs: MAIN_TIMEOUT_MS, maxBytes: MAX_HTML_BYTES }),
    safeFetch(`${target.origin}/sitemap.xml`, { ...fetchOpts, timeoutMs: AUX_TIMEOUT_MS, maxBytes: MAX_AUX_BYTES }),
    safeFetch(`${target.origin}/llms.txt`, { ...fetchOpts, timeoutMs: AUX_TIMEOUT_MS, maxBytes: MAX_AUX_BYTES }),
    safeFetch(`${target.origin}/llms-full.txt`, { ...fetchOpts, timeoutMs: AUX_TIMEOUT_MS, maxBytes: MAX_AUX_BYTES }),
  ]);

  if (mainResult.status === "rejected") {
    const cause = mainResult.reason;
    const err = new Error(
      cause?.name === "AbortError"
        ? `Timed out fetching ${target.url} (limit ${MAIN_TIMEOUT_MS}ms).`
        : cause?.code === "SSRF_BLOCKED"
        ? cause.message
        : `Failed to fetch ${target.url}: ${cause?.message || "network error"}`
    );
    err.code = cause?.code === "SSRF_BLOCKED" ? "SSRF_BLOCKED" : "FETCH_FAILED";
    err.status = cause?.code === "SSRF_BLOCKED" ? 400 : 502;
    throw err;
  }

  const mainRes = mainResult.value;
  const sitemapRes = sitemapResult.status === "fulfilled" ? sitemapResult.value : null;
  const llmsRes = llmsResult.status === "fulfilled" ? llmsResult.value : null;
  const llmsFullRes = llmsFullResult.status === "fulfilled" ? llmsFullResult.value : null;

  const htmlInfo = parseHtml(mainRes.text, mainRes.finalUrl || target.url);
  const llmsInfo = analyzeLlmsTxt(llmsRes, llmsFullRes);
  const finalParsed = normalizeAndValidateUrl(mainRes.finalUrl || target.url);

  const checks = {
    https: finalParsed.protocol === "https:",
    statusCode: mainRes.status,
    responseMs: mainRes.responseMs,
    hasRobotsTxt,
    hasSitemap: isValidSitemapResponse(sitemapRes),
    hasLlmsTxt: llmsInfo.hasLlmsTxt,
    hasLlmsFullTxt: llmsInfo.hasLlmsFullTxt,
    hasCanonical: Boolean(htmlInfo.canonical),
    hasOpenGraph: htmlInfo.hasOpenGraph,
    jsonLdTypes: htmlInfo.jsonLdTypes,
    title: htmlInfo.title,
    description: htmlInfo.description,
    h1Count: htmlInfo.h1Count,
    wordCount: htmlInfo.wordCount,
    htmlBytes: mainRes.bytes,
  };

  const { score, grade, breakdown, issues } = scoreScan({
    bots: robotsInfo.bots,
    checks,
    htmlInfo,
    llmsInfo,
    robotsInfo,
  });

  const generated = generateArtifacts({
    url: finalParsed.url,
    domain: finalParsed.domain,
    htmlInfo,
    robotsInfo,
    checks,
    score,
    grade,
  });

  return {
    domain: finalParsed.domain,
    url: finalParsed.url,
    score,
    grade,
    breakdown,
    bots: robotsInfo.bots,
    checks,
    issues,
    generated,
    scannedAt: new Date().toISOString(),
  };
}
