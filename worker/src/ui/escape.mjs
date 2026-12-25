/**
 * Shared escaping, URL validation, formatting, and report normalization helpers
 * for CiteReady's zero-dependency server-rendered UI.
 */

export const CR_DEFAULT_BASE_URL = 'https://citeready.keenfolk1.workers.dev';

export const CR_BOT_NAMES = [
  'GPTBot',
  'OAI-SearchBot',
  'ClaudeBot',
  'PerplexityBot',
  'Google-Extended',
  'Applebot-Extended',
  'CCBot',
];

export const CR_PILLAR_META = [
  { key: 'aiCrawlers', label: 'AI Crawlers', max: 25, desc: 'Explicit robots.txt access for major AI search & training crawlers.' },
  { key: 'llmsManifest', label: 'llms.txt Manifest', max: 25, desc: 'Presence and llmstxt.org compliance of /llms.txt and /llms-full.txt.' },
  { key: 'structuredData', label: 'Structured Data', max: 20, desc: 'Valid JSON-LD schemas, canonical URLs, and OpenGraph metadata.' },
  { key: 'contentCitability', label: 'Content Citability', max: 15, desc: 'Heading hierarchy, semantic clarity, and substantive visible copy.' },
  { key: 'technicalHygiene', label: 'Technical Hygiene', max: 15, desc: 'HTTPS, status codes, XML sitemap, meta tags, and fast HTML delivery.' },
];

export function escHtml(value) {
  if (value === null || value === undefined) return '';
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function escAttr(value) {
  if (value === null || value === undefined) return '';
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
    .replace(/`/g, '&#96;');
}

export function escXml(value) {
  if (value === null || value === undefined) return '';
  return String(value)
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function safeHttpUrl(raw, fallback = '') {
  if (raw === null || raw === undefined) return fallback;
  const trimmed = String(raw).trim();
  if (!trimmed) return fallback;
  if (/^\/(?!\/)/.test(trimmed)) {
    return trimmed.replace(/[\u0000-\u001F\u007F]/g, '');
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return fallback;
  } catch {
    return fallback;
  }
}

export function safeBaseUrl(raw) {
  const valid = safeHttpUrl(raw, CR_DEFAULT_BASE_URL);
  if (!valid || valid.startsWith('/')) return CR_DEFAULT_BASE_URL;
  return valid.replace(/\/+$/, '');
}

export function safeEmailAddr(raw, fallback = 'support@citeready.dev') {
  if (!raw) return fallback;
  const trimmed = String(raw).trim();
  if (/^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/.test(trimmed)) {
    return trimmed;
  }
  return fallback;
}

export function safeDomainText(raw) {
  if (!raw) return '';
  return String(raw)
    .trim()
    .replace(/^https?:\/\//i, '')
    .replace(/\/.*$/, '')
    .toLowerCase();
}

export function safeJsonForScript(obj) {
  return JSON.stringify(obj)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

export function uiClamp(val, min, max) {
  const num = Number(val);
  if (!Number.isFinite(num)) return min;
  return Math.max(min, Math.min(max, num));
}

export function uiFmtNum(val, fallback = '0') {
  const num = Number(val);
  if (!Number.isFinite(num)) return fallback;
  return Math.round(num).toLocaleString('en-US');
}

export function uiFmtDate(raw) {
  if (!raw) return '—';
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return escHtml(String(raw).slice(0, 10));
  return d.toISOString().slice(0, 10);
}

export function uiScoreColor(score) {
  const n = Number(score);
  if (!Number.isFinite(n)) return '#64748B';
  if (n >= 85) return '#059669';
  if (n >= 70) return '#4F46E5';
  if (n >= 50) return '#D97706';
  return '#DC2626';
}

export function uiGradeBadgeClass(grade) {
  const g = String(grade || '').toUpperCase();
  if (g.startsWith('A')) return 'cr-pill-emerald';
  if (g.startsWith('B')) return 'cr-pill-indigo';
  if (g.startsWith('C')) return 'cr-pill-amber';
  if (g.startsWith('D') || g.startsWith('F')) return 'cr-pill-rose';
  return 'cr-pill-slate';
}

export function uiScoreToGrade(score) {
  const n = Number(score);
  if (!Number.isFinite(n)) return '—';
  if (n >= 95) return 'A+';
  if (n >= 90) return 'A';
  if (n >= 85) return 'B+';
  if (n >= 80) return 'B';
  if (n >= 70) return 'C+';
  if (n >= 60) return 'C';
  if (n >= 50) return 'D';
  return 'F';
}

function uiTryParseJson(val, fallback) {
  if (!val) return fallback;
  if (typeof val === 'object') return val;
  try {
    const parsed = JSON.parse(String(val));
    return parsed && typeof parsed === 'object' ? parsed : fallback;
  } catch {
    return fallback;
  }
}

export function uiNormalizeScan(scan) {
  if (!scan || typeof scan !== 'object') return null;
  const reportObj = uiTryParseJson(scan.report_json || scan.report, {});
  const breakdownObj = uiTryParseJson(scan.breakdown_json || scan.breakdown || reportObj.breakdown, {});
  const score = Math.round(uiClamp(scan.score ?? reportObj.score ?? 0, 0, 100));
  const grade = String(scan.grade || reportObj.grade || uiScoreToGrade(score));
  const domain = safeDomainText(scan.domain || reportObj.domain || scan.url || reportObj.url);
  const url = safeHttpUrl(scan.url || reportObj.url || (domain ? `https://${domain}` : ''), '');
  const checks = reportObj.checks && typeof reportObj.checks === 'object'
    ? reportObj.checks
    : (scan.checks && typeof scan.checks === 'object' ? scan.checks : {});
  const bots = reportObj.bots && typeof reportObj.bots === 'object'
    ? reportObj.bots
    : (scan.bots && typeof scan.bots === 'object' ? scan.bots : {});
  const issues = Array.isArray(reportObj.issues)
    ? reportObj.issues
    : (Array.isArray(scan.issues) ? scan.issues : []);
  const generatedSrc = reportObj.generated && typeof reportObj.generated === 'object'
    ? reportObj.generated
    : (scan.generated && typeof scan.generated === 'object' ? scan.generated : {});

  const breakdown = CR_PILLAR_META.map((p) => {
    const rawPillar = breakdownObj[p.key];
    const pScore = typeof rawPillar === 'number'
      ? rawPillar
      : Number(rawPillar?.score ?? 0);
    const pMax = typeof rawPillar === 'object' && rawPillar !== null && Number(rawPillar.max) > 0
      ? Number(rawPillar.max)
      : p.max;
    return {
      key: p.key,
      label: p.label,
      desc: p.desc,
      score: Math.round(uiClamp(pScore, 0, pMax)),
      max: pMax,
    };
  });

  const generated = {
    llmsTxt: String(scan.generated_llms_txt ?? generatedSrc.llmsTxt ?? ''),
    llmsFullTxt: String(scan.generated_llms_full_txt ?? generatedSrc.llmsFullTxt ?? ''),
    robotsTxtSnippet: String(scan.generated_robots_txt ?? generatedSrc.robotsTxtSnippet ?? generatedSrc.robotsTxt ?? ''),
    jsonLd: String(scan.generated_jsonld ?? (typeof generatedSrc.jsonLd === 'string' ? generatedSrc.jsonLd : (generatedSrc.jsonLd ? JSON.stringify(generatedSrc.jsonLd, null, 2) : ''))),
    markdownDigest: String(generatedSrc.markdownDigest ?? ''),
  };

  return {
    id: scan.id || '',
    domain,
    url,
    score,
    grade,
    breakdown,
    checks,
    bots,
    issues,
    generated,
    scannedAt: scan.scanned_at || scan.scannedAt || reportObj.scannedAt || '',
    isPublic: scan.is_public !== 0 && scan.is_public !== false,
  };
}

export function uiNormalizeStats(stats) {
  const s = stats && typeof stats === 'object' ? stats : {};
  return {
    totalScans: Number(s.totalScans ?? s.total_scans ?? 0) || 0,
    uniqueDomains: Number(s.uniqueDomains ?? s.unique_domains ?? s.domains ?? 0) || 0,
    avgScore: Number(s.avgScore ?? s.avg_score ?? 0) || 0,
    llmsReadyPct: Number(s.llmsReadyPct ?? s.llms_ready_pct ?? s.llmsAdoptionPct ?? 0) || 0,
    activeMonitors: Number(s.activeMonitors ?? s.active_monitors ?? 0) || 0,
  };
}

export function uiLookupSetting(settings, keys, fallback = '') {
  if (!settings || typeof settings !== 'object') return fallback;
  for (const k of keys) {
    if (settings[k] !== undefined && settings[k] !== null && String(settings[k]).trim() !== '') {
      return String(settings[k]).trim();
    }
  }
  return fallback;
}
