#!/usr/bin/env node
/**
 * CiteReady CLI — zero-dependency AI Search (GEO) & llms.txt scanner.
 *
 * Commands:
 *   scan <url> [--api <base>] [--key <key>] [--json] [--min-score <n>]
 *   generate <url> [--api <base>] [--key <key>] [--out <dir>]
 *   outreach <domains-file> [--api <base>] [--key <key>] [--out <dir>]
 */

import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const DEFAULT_API_BASE = 'https://citeready.keenfolk1.workers.dev';
export const DEFAULT_OUTREACH_DIR = './outreach_output';
export const DEFAULT_OUTREACH_DELAY_MS = 600;

export function normalizeBaseUrl(raw) {
  const value = String(raw || DEFAULT_API_BASE).trim().replace(/\/+$/, '');
  let parsed;
  try {
    parsed = new URL(value);
  } catch {
    throw new Error(`Invalid API base URL: ${value}`);
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error(`API base URL must use http or https: ${value}`);
  }
  return value;
}

export function normalizeTargetUrl(raw) {
  const value = String(raw || '').trim();
  if (!value) throw new Error('Target URL or domain is required');
  if (/^https?:\/\//i.test(value)) return value;
  return `https://${value}`;
}

export function parseArgs(argv) {
  const positionals = [];
  const flags = {};

  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (token === '--') {
      positionals.push(...argv.slice(i + 1));
      break;
    }
    if (!token.startsWith('--')) {
      positionals.push(token);
      continue;
    }
    const eqIndex = token.indexOf('=');
    if (eqIndex !== -1) {
      const key = token.slice(2, eqIndex);
      flags[key] = token.slice(eqIndex + 1);
      continue;
    }
    const key = token.slice(2);
    if (key === 'json' || key === 'help') {
      flags[key] = true;
      continue;
    }
    const next = argv[i + 1];
    if (next === undefined || next.startsWith('--')) {
      throw new Error(`Missing value for flag --${key}`);
    }
    flags[key] = next;
    i += 1;
  }

  return { command: positionals[0] || '', args: positionals.slice(1), flags };
}

export function extractScanPayload(data, apiBase, fallbackUrl = '') {
  const scan = data?.scan || data?.report || data || {};
  const fallbackDomain = (() => {
    try {
      return new URL(normalizeTargetUrl(fallbackUrl)).hostname.toLowerCase();
    } catch {
      return String(fallbackUrl || 'unknown').replace(/^https?:\/\//i, '').split('/')[0];
    }
  })();

  const domain = String(scan.domain || data?.domain || fallbackDomain).toLowerCase();
  const url = String(scan.url || data?.url || fallbackUrl || `https://${domain}`);
  const score = Number.isFinite(Number(scan.score)) ? Number(scan.score) : 0;
  const grade = String(scan.grade || 'F');
  const reportUrl = String(
    scan.reportUrl || data?.reportUrl || `${apiBase}/r/${encodeURIComponent(domain)}`
  );
  const breakdown = scan.breakdown || data?.breakdown || {};
  const bots = scan.bots || data?.bots || {};
  const checks = scan.checks || data?.checks || {};
  const issues = Array.isArray(scan.issues)
    ? scan.issues
    : Array.isArray(data?.issues)
      ? data.issues
      : [];
  const generated = scan.generated || data?.generated || {};

  return {
    domain,
    url,
    score,
    grade,
    reportUrl,
    breakdown,
    bots,
    checks,
    issues,
    generated,
    raw: data,
  };
}

function formatPillarScore(entry, defaultMax) {
  if (entry && typeof entry === 'object') {
    const score = Number.isFinite(Number(entry.score)) ? Number(entry.score) : 0;
    const max = Number.isFinite(Number(entry.max)) ? Number(entry.max) : defaultMax;
    return `${score}/${max}`;
  }
  if (Number.isFinite(Number(entry))) {
    return `${Number(entry)}/${defaultMax}`;
  }
  return `n/a/${defaultMax}`;
}

export function formatScanTable(payload) {
  const lines = [];
  const barWidth = 24;
  const filled = Math.max(0, Math.min(barWidth, Math.round((payload.score / 100) * barWidth)));
  const bar = `${'#'.repeat(filled)}${'-'.repeat(barWidth - filled)}`;

  lines.push(`CiteReady GEO & llms.txt Audit`);
  lines.push(`------------------------------------------------------------`);
  lines.push(`Domain      : ${payload.domain}`);
  lines.push(`URL         : ${payload.url}`);
  lines.push(`Score       : ${payload.score}/100 (${payload.grade})  [${bar}]`);
  lines.push(`Report      : ${payload.reportUrl}`);

  const pillarDefs = [
    ['aiCrawlers', 'AI Crawlers', 25],
    ['llmsManifest', 'llms.txt Manifest', 25],
    ['structuredData', 'Structured Data', 20],
    ['contentCitability', 'Content Citability', 15],
    ['technicalHygiene', 'Technical Hygiene', 15],
  ];

  if (payload.breakdown && Object.keys(payload.breakdown).length > 0) {
    lines.push('');
    lines.push('Pillars:');
    for (const [key, label, max] of pillarDefs) {
      lines.push(`  ${label.padEnd(20)} ${formatPillarScore(payload.breakdown[key], max)}`);
    }
  }

  const botEntries = Object.entries(payload.bots || {});
  if (botEntries.length > 0) {
    lines.push('');
    lines.push('AI Bots:');
    for (const [bot, status] of botEntries) {
      lines.push(`  ${bot.padEnd(20)} ${status}`);
    }
  }

  if (payload.issues.length > 0) {
    lines.push('');
    lines.push('Top Issues:');
    for (const issue of payload.issues.slice(0, 6)) {
      const sev = String(issue.severity || 'info').toUpperCase().padEnd(8);
      const title = String(issue.title || issue.code || 'Issue');
      lines.push(`  [${sev}] ${title}`);
      if (issue.fix) {
        lines.push(`             Fix: ${String(issue.fix)}`);
      }
    }
  }

  return lines.join('\n');
}

export async function callScanApi({ url, apiBase, apiKey, fetchImpl = fetch }) {
  const base = normalizeBaseUrl(apiBase);
  const target = normalizeTargetUrl(url);
  const headers = {
    'content-type': 'application/json',
    'accept': 'application/json',
  };
  if (apiKey) {
    headers.authorization = `Bearer ${apiKey}`;
  }

  const res = await fetchImpl(`${base}/api/v1/scan`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ url: target }),
  });

  const text = await res.text();
  let json;
  try {
    json = text ? JSON.parse(text) : {};
  } catch {
    throw new Error(`Unexpected non-JSON response (HTTP ${res.status}): ${text.slice(0, 200)}`);
  }

  if (!res.ok) {
    const errMsg = json?.error || json?.message || `HTTP ${res.status}`;
    throw new Error(`Scan API failed for ${target}: ${errMsg}`);
  }

  return extractScanPayload(json, base, target);
}

export function sanitizeFilename(domain) {
  const cleaned = String(domain || 'site')
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .split('/')[0]
    .replace(/[^a-z0-9.-]/g, '_')
    .replace(/^\.+/, '')
    .replace(/\.{2,}/g, '.');
  return cleaned || 'site';
}

export function csvEscape(value, { neutralizeFormula = true } = {}) {
  let str = value === null || value === undefined ? '' : String(value);
  if (neutralizeFormula && typeof value === 'string' && /^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function parseDomainsFile(content) {
  const seen = new Set();
  const domains = [];
  for (const rawLine of String(content || '').split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const candidate = line.replace(/^https?:\/\//i, '').split('/')[0].trim().toLowerCase();
    if (!candidate || seen.has(candidate)) continue;
    seen.add(candidate);
    domains.push(candidate);
  }
  return domains;
}

export function buildOutreachBriefEn(payload) {
  const topIssues = payload.issues.slice(0, 3);
  const issueLines =
    topIssues.length > 0
      ? topIssues.map((i, idx) => `${idx + 1}. **[${String(i.severity || 'medium').toUpperCase()}] ${i.title}** — ${i.fix || i.impact || 'Review AI crawlability configuration.'}`).join('\n')
      : '1. Strong baseline configuration detected — consider automated drift monitoring so deployments do not regress AI visibility.';

  return [
    `# AI Search (GEO) Audit Brief — ${payload.domain}`,
    '',
    `**Current Score:** ${payload.score}/100 (Grade ${payload.grade})  `,
    `**Public Report:** ${payload.reportUrl}`,
    '',
    `## Suggested Outreach Draft (EN)`,
    '',
    `Subject: Quick AI Search (llms.txt) audit for ${payload.domain} — ${payload.score}/100`,
    '',
    `Hi team,`,
    '',
    `I ran a quick public AI Search / GEO check on **${payload.domain}** using CiteReady (no private data collected; robots.txt respected). Your site scored **${payload.score}/100 (Grade ${payload.grade})** for readiness across ChatGPT, Perplexity, Claude, and Google AI crawlers.`,
    '',
    `Top findings worth fixing:`,
    issueLines,
    '',
    `Full interactive report with ready-to-copy \`llms.txt\`, \`robots.txt\` AI crawler snippet, and Organization JSON-LD:`,
    `${payload.reportUrl}`,
    '',
    `If you'd like, I can send over the tailored fix bundle directly or set up automated daily drift monitoring for you.`,
    '',
    `Best,  `,
    `[Your Name / Studio]`,
    '',
    `---`,
    `_Compliance / Opt-out (CAN-SPAM & GDPR): This is a one-time B2B technical note regarding a publicly accessible website. Reply "unsubscribe" or "opt out" and we will never contact you again._`,
    '',
  ].join('\n');
}

export function buildOutreachBriefRu(payload) {
  const topIssues = payload.issues.slice(0, 3);
  const issueLines =
    topIssues.length > 0
      ? topIssues.map((i, idx) => `${idx + 1}. **[${String(i.severity || 'medium').toUpperCase()}] ${i.title}** — ${i.fix || i.impact || 'Проверьте конфигурацию доступа для AI-краулеров.'}`).join('\n')
      : '1. Базовая настройка выглядит хорошо — имеет смысл подключить мониторинг дрейфа, чтобы релизы не ломали видимость в AI-поиске.';

  return [
    `# Аудит готовности к AI-поиску (GEO) — ${payload.domain}`,
    '',
    `**Текущая оценка:** ${payload.score}/100 (Грейд ${payload.grade})  `,
    `**Публичный отчёт:** ${payload.reportUrl}`,
    '',
    `## Черновик письма (RU)`,
    '',
    `Тема: Короткий GEO-аудит (${payload.score}/100) и готовый llms.txt для ${payload.domain}`,
    '',
    `Здравствуйте!`,
    '',
    `Я провёл автоматическую проверку публичных страниц **${payload.domain}** через CiteReady (без сбора ПДн, с соблюдением robots.txt) на готовность к цитированию в ChatGPT, Perplexity, Claude и AI-поиске Google. Текущая оценка: **${payload.score}/100 (грейд ${payload.grade})**.`,
    '',
    `Ключевые точки роста:`,
    issueLines,
    '',
    `Открытый отчёт с готовыми файлами \`llms.txt\`, сниппетом \`robots.txt\` и JSON-LD разметкой:`,
    `${payload.reportUrl}`,
    '',
    `Если актуально — могу прислать готовый архив файлов или помочь с внедрением под ключ и автообновлением.`,
    '',
    `С уважением,  `,
    `[Ваше имя / команда]`,
    '',
    `---`,
    `_Уведомление об отказе от рассылки (CAN-SPAM / GDPR): это разовое B2B-сообщение о публично доступном сайте. Ответьте «отписаться» / "unsubscribe", и мы больше не напишем._`,
    '',
  ].join('\n');
}

export async function runScan({ url, apiBase, apiKey, json = false, minScore, fetchImpl = fetch, stdout = console.log }) {
  const payload = await callScanApi({ url, apiBase, apiKey, fetchImpl });
  if (json) {
    stdout(JSON.stringify(payload.raw && Object.keys(payload.raw).length ? payload.raw : payload, null, 2));
  } else {
    stdout(formatScanTable(payload));
  }

  let exitCode = 0;
  if (minScore !== undefined && minScore !== null && minScore !== '') {
    const threshold = Number(minScore);
    if (!Number.isFinite(threshold) || threshold < 0 || threshold > 100) {
      throw new Error(`--min-score must be a number between 0 and 100, got: ${minScore}`);
    }
    if (payload.score < threshold) {
      exitCode = 1;
    }
  }
  return { payload, exitCode };
}

export async function runGenerate({ url, apiBase, apiKey, outDir = '.', fetchImpl = fetch, stdout = console.log }) {
  const payload = await callScanApi({ url, apiBase, apiKey, fetchImpl });
  const targetDir = path.resolve(outDir);
  await fs.mkdir(targetDir, { recursive: true });

  const llmsTxt = String(payload.generated.llmsTxt || `# ${payload.domain}\n\n> AI-ready summary for ${payload.url}\n`);
  const robotsTxt = String(payload.generated.robotsTxtSnippet || payload.generated.robotsTxt || '');
  const rawJsonLd = payload.generated.jsonLd;
  const jsonLdStr =
    typeof rawJsonLd === 'string'
      ? rawJsonLd
      : JSON.stringify(rawJsonLd || { '@context': 'https://schema.org', '@type': 'WebSite', name: payload.domain, url: payload.url }, null, 2);

  const files = [
    { name: 'llms.txt', content: llmsTxt },
    { name: 'robots.ai.txt', content: robotsTxt },
    { name: 'schema.jsonld.json', content: jsonLdStr },
  ];

  const written = [];
  for (const file of files) {
    const fullPath = path.join(targetDir, file.name);
    await fs.writeFile(fullPath, file.content.endsWith('\n') ? file.content : `${file.content}\n`, 'utf8');
    written.push(fullPath);
  }

  stdout(`Generated ${written.length} files for ${payload.domain} (${payload.score}/100, ${payload.grade}):`);
  for (const filePath of written) {
    stdout(`  - ${filePath}`);
  }
  stdout(`Report: ${payload.reportUrl}`);

  return { payload, files: written };
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function runOutreach({
  domainsFile,
  apiBase,
  apiKey,
  outDir = DEFAULT_OUTREACH_DIR,
  delayMs = DEFAULT_OUTREACH_DELAY_MS,
  fetchImpl = fetch,
  stdout = console.log,
}) {
  const raw = await fs.readFile(path.resolve(domainsFile), 'utf8');
  const domains = parseDomainsFile(raw);
  const targetDir = path.resolve(outDir);
  const briefsDir = path.join(targetDir, 'briefs');
  await fs.mkdir(briefsDir, { recursive: true });

  const csvRows = [['domain', 'score', 'grade', 'top_issue', 'report_url', 'status', 'error']];
  const results = [];

  for (let i = 0; i < domains.length; i += 1) {
    const domain = domains[i];
    if (i > 0 && delayMs > 0) {
      await sleep(delayMs);
    }

    try {
      const payload = await callScanApi({ url: `https://${domain}`, apiBase, apiKey, fetchImpl });
      const safeName = sanitizeFilename(payload.domain);
      const enPath = path.join(briefsDir, `${safeName}.en.md`);
      const ruPath = path.join(briefsDir, `${safeName}.ru.md`);

      if (!enPath.startsWith(briefsDir + path.sep) || !ruPath.startsWith(briefsDir + path.sep)) {
        throw new Error(`Unsafe output path for domain: ${domain}`);
      }

      await fs.writeFile(enPath, buildOutreachBriefEn(payload), 'utf8');
      await fs.writeFile(ruPath, buildOutreachBriefRu(payload), 'utf8');

      const topIssue = payload.issues[0]?.title || '';
      csvRows.push([
        payload.domain,
        payload.score,
        payload.grade,
        topIssue,
        payload.reportUrl,
        'ok',
        '',
      ]);
      results.push({ domain: payload.domain, status: 'ok', score: payload.score, grade: payload.grade, enPath, ruPath });
      stdout(`[${i + 1}/${domains.length}] ${payload.domain} -> ${payload.score}/100 (${payload.grade})`);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      csvRows.push([domain, '', '', '', '', 'error', message]);
      results.push({ domain, status: 'error', error: message });
      stdout(`[${i + 1}/${domains.length}] ${domain} -> ERROR: ${message}`);
    }
  }

  const csvContent = `${csvRows.map((row) => row.map((cell) => csvEscape(cell)).join(',')).join('\n')}\n`;
  const csvPath = path.join(targetDir, 'summary.csv');
  await fs.writeFile(csvPath, csvContent, 'utf8');
  stdout(`Saved ${csvPath} and ${results.filter((r) => r.status === 'ok').length * 2} briefs in ${briefsDir}`);

  return { csvPath, briefsDir, results };
}

function printUsage() {
  console.log(`CiteReady CLI — AI Search (GEO) & llms.txt Readiness Scanner

Usage:
  citeready scan <url> [--api <base>] [--key <key>] [--json] [--min-score <n>]
  citeready generate <url> [--api <base>] [--key <key>] [--out <dir>]
  citeready outreach <domains-file> [--api <base>] [--key <key>] [--out <dir>]

Environment variables:
  CITEREADY_API_BASE   API base URL (default: ${DEFAULT_API_BASE})
  CITEREADY_API_KEY    Optional Pro/Agency Bearer API key
`);
}

export async function main(argv = process.argv.slice(2)) {
  const { command, args, flags } = parseArgs(argv);
  if (!command || command === 'help' || flags.help) {
    printUsage();
    return 0;
  }

  const apiBase = flags.api || process.env.CITEREADY_API_BASE || DEFAULT_API_BASE;
  const apiKey = flags.key || process.env.CITEREADY_API_KEY || '';

  if (command === 'scan') {
    if (!args[0]) throw new Error('Usage: citeready scan <url> [options]');
    const { exitCode } = await runScan({
      url: args[0],
      apiBase,
      apiKey,
      json: Boolean(flags.json),
      minScore: flags['min-score'],
    });
    return exitCode;
  }

  if (command === 'generate') {
    if (!args[0]) throw new Error('Usage: citeready generate <url> [options]');
    await runGenerate({
      url: args[0],
      apiBase,
      apiKey,
      outDir: flags.out || '.',
    });
    return 0;
  }

  if (command === 'outreach') {
    if (!args[0]) throw new Error('Usage: citeready outreach <domains-file> [options]');
    await runOutreach({
      domainsFile: args[0],
      apiBase,
      apiKey,
      outDir: flags.out || DEFAULT_OUTREACH_DIR,
    });
    return 0;
  }

  throw new Error(`Unknown command: ${command}. Run "citeready --help" for usage.`);
}

const isEntrypoint = (() => {
  if (!process.argv[1]) return false;
  const current = path.resolve(fileURLToPath(import.meta.url));
  const invoked = path.resolve(process.argv[1]);
  return process.platform === 'win32'
    ? current.toLowerCase() === invoked.toLowerCase()
    : current === invoked;
})();

if (isEntrypoint) {
  main().then(
    (code) => {
      process.exitCode = code ?? 0;
    },
    (err) => {
      console.error(`Error: ${err instanceof Error ? err.message : String(err)}`);
      process.exitCode = 1;
    }
  );
}
