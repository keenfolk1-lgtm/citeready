/**
 * Non-HTML assets: live SVG badge, dogfooding robots.txt, sitemap.xml,
 * llms.txt (llmstxt.org format), and comprehensive llms-full.txt.
 */

import {
  CR_BOT_NAMES,
  escXml,
  safeBaseUrl,
  safeDomainText,
  uiScoreColor,
  uiScoreToGrade,
} from './escape.mjs';

export function renderBadgeSvg({ domain, score, grade } = {}) {
  const cleanDomain = safeDomainText(domain) || 'site';
  const hasScore = score !== null && score !== undefined && Number.isFinite(Number(score));
  const numScore = hasScore ? Math.max(0, Math.min(100, Math.round(Number(score)))) : null;
  const labelText = 'AI Readiness';
  const valueText = hasScore
    ? `${numScore}/100 (${String(grade || uiScoreToGrade(numScore)).toUpperCase()})`
    : 'Unscanned';
  const accentColor = hasScore ? uiScoreColor(numScore) : '#64748B';

  const leftWidth = 92;
  const rightWidth = Math.max(82, Math.round(valueText.length * 7.1 + 22));
  const totalWidth = leftWidth + rightWidth;
  const height = 26;
  const leftMid = leftWidth / 2;
  const rightMid = leftWidth + rightWidth / 2;
  const titleText = `CiteReady AI Readiness for ${cleanDomain}: ${valueText}`;

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${totalWidth}" height="${height}" viewBox="0 0 ${totalWidth} ${height}" role="img" aria-label="${escXml(titleText)}">
  <title>${escXml(titleText)}</title>
  <clipPath id="crBadgeClip">
    <rect width="${totalWidth}" height="${height}" rx="6" fill="#fff"/>
  </clipPath>
  <g clip-path="url(#crBadgeClip)">
    <rect width="${leftWidth}" height="${height}" fill="#0B1020"/>
    <rect x="${leftWidth}" width="${rightWidth}" height="${height}" fill="${escXml(accentColor)}"/>
  </g>
  <rect x="0.5" y="0.5" width="${totalWidth - 1}" height="${height - 1}" rx="6" fill="none" stroke="rgba(15,23,42,0.12)"/>
  <g fill="#FFFFFF" font-family="Plus Jakarta Sans, Inter, system-ui, -apple-system, Segoe UI, sans-serif" font-size="11.5" font-weight="600" text-anchor="middle">
    <text x="${leftMid}" y="17">${escXml(labelText)}</text>
    <text x="${rightMid}" y="17" font-weight="700">${escXml(valueText)}</text>
  </g>
</svg>`;
}

export function renderSiteRobotsTxt({ baseUrl } = {}) {
  const safeBase = safeBaseUrl(baseUrl);
  const bots = [...CR_BOT_NAMES, 'CiteReadyBot'];
  const botBlocks = bots.map((bot) => `User-agent: ${bot}\nAllow: /`).join('\n\n');
  return `${botBlocks}

User-agent: *
Allow: /
Disallow: /admin
Disallow: /api/admin/

Sitemap: ${safeBase}/sitemap.xml
`;
}

export function renderSiteSitemapXml({ baseUrl, domains = [] } = {}) {
  const safeBase = safeBaseUrl(baseUrl);
  const staticPaths = [
    { path: '/', priority: '1.0', changefreq: 'daily' },
    { path: '/directory', priority: '0.9', changefreq: 'daily' },
    { path: '/pricing', priority: '0.8', changefreq: 'weekly' },
    { path: '/guides/llms-txt', priority: '0.8', changefreq: 'monthly' },
    { path: '/guides/ai-crawlers', priority: '0.8', changefreq: 'monthly' },
    { path: '/guides/geo-checklist', priority: '0.8', changefreq: 'monthly' },
    { path: '/terms', priority: '0.3', changefreq: 'yearly' },
    { path: '/privacy', priority: '0.3', changefreq: 'yearly' },
    { path: '/refund', priority: '0.3', changefreq: 'yearly' },
    { path: '/compliance', priority: '0.4', changefreq: 'yearly' },
  ];

  const seenDomains = new Set();
  const domainUrls = [];
  for (const raw of Array.isArray(domains) ? domains : []) {
    const d = safeDomainText(typeof raw === 'string' ? raw : raw?.domain);
    if (!d || seenDomains.has(d) || !/^[a-z0-9.-]+\.[a-z]{2,}$/i.test(d)) continue;
    seenDomains.add(d);
    domainUrls.push({
      loc: `${safeBase}/r/${encodeURIComponent(d)}`,
      priority: '0.6',
      changefreq: 'weekly',
    });
  }

  const allEntries = [
    ...staticPaths.map((p) => ({
      loc: `${safeBase}${p.path}`,
      priority: p.priority,
      changefreq: p.changefreq,
    })),
    ...domainUrls,
  ];

  const urlNodes = allEntries
    .map(
      (u) => `  <url>
    <loc>${escXml(u.loc)}</loc>
    <changefreq>${escXml(u.changefreq)}</changefreq>
    <priority>${escXml(u.priority)}</priority>
  </url>`
    )
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urlNodes}
</urlset>
`;
}

export function renderSiteLlmsTxt({ baseUrl } = {}) {
  const safeBase = safeBaseUrl(baseUrl);
  return `# CiteReady

> CiteReady is an AI Search (GEO) and llms.txt readiness scanner, one-click manifest generator, hosted auto-sync CDN, and daily drift monitor for websites, agencies, and developer teams.

Use CiteReady to inspect how ChatGPT Search, Claude, Perplexity, Google AI Overviews, and other answer engines crawl and cite a public website, then generate spec-compliant \`llms.txt\`, \`robots.txt\`, and JSON-LD fixes in seconds.

## Core Tools
- [Live AI Readiness Scanner](${safeBase}/): Scan any public domain across 5 GEO pillars and 7 AI crawlers with instant fix generation.
- [Public AI Readiness Directory](${safeBase}/directory): Browse recent public domain scores and benchmark AI search adoption.
- [Pricing, API Keys & Monitors](${safeBase}/pricing): Free, Pro ($19/mo), and Agency ($49/mo) plans with Hosted llms.txt CDN and webhook drift alerts.
- [Live Health Endpoint](${safeBase}/api/v1/health): Verify API availability and service metadata.

## Documentation & Guides
- [llms.txt Specification Guide](${safeBase}/guides/llms-txt): How to structure /llms.txt and /llms-full.txt manifests for reliable LLM citation.
- [AI Crawlers Guide](${safeBase}/guides/ai-crawlers): Policy guide for GPTBot, OAI-SearchBot, ClaudeBot, PerplexityBot, Google-Extended, Applebot-Extended, and CCBot.
- [GEO Launch Checklist](${safeBase}/guides/geo-checklist): Practical 10-step checklist to improve AI search visibility and structured citation accuracy.
- [Full Machine-Readable Documentation](${safeBase}/llms-full.txt): Complete single-file reference for CiteReady scoring, API endpoints, CLI, GitHub Action, and MCP server.

## Policies & Compliance
- [Bot Compliance & Opt-Out](${safeBase}/compliance): Honest User-Agent policy (CiteReadyBot/1.0) and robots.txt opt-out instructions.
- [Terms of Service](${safeBase}/terms): Service scope, acceptable use, and API terms.
- [Privacy Policy](${safeBase}/privacy): Public-only scanning with zero personal data harvesting.
- [Refund Policy](${safeBase}/refund): Transparent billing, cancellation, and 14-day refund terms.
`;
}

export function renderSiteLlmsFullTxt({ baseUrl } = {}) {
  const safeBase = safeBaseUrl(baseUrl);
  return `# CiteReady — Complete AI Search (GEO) & llms.txt Platform Reference

> CiteReady audits public websites for AI search citability, generates ready-to-deploy llms.txt, llms-full.txt, robots.txt, and JSON-LD artifacts, hosts auto-synced llms.txt manifests on a fast edge CDN, and monitors daily score drift with webhook alerts.

Canonical URL: ${safeBase}
Full Index: ${safeBase}/llms.txt
Sitemap: ${safeBase}/sitemap.xml
Robots Policy: ${safeBase}/robots.txt

## 1. What CiteReady Measures (0–100 Deterministic Score)
Every scan calculates a deterministic score out of 100 across five weighted pillars:
1. **AI Crawlers (25 points):** Checks \`robots.txt\` rules for \`GPTBot\`, \`OAI-SearchBot\`, \`ClaudeBot\`, \`PerplexityBot\`, \`Google-Extended\`, \`Applebot-Extended\`, and \`CCBot\`. Distinguishes explicit allow, block, and unspecified rules.
2. **llms.txt Manifest (25 points):** Checks availability, HTTP 200 status, Markdown heading structure, blockquote summary, structured links, and companion \`/llms-full.txt\` documentation.
3. **Structured Data (20 points):** Parses and validates JSON-LD scripts (\`Organization\`, \`WebSite\`, \`SoftwareApplication\`, \`Article\`, \`FAQPage\`, etc.), canonical URLs, and OpenGraph tags.
4. **Content Citability (15 points):** Measures heading hierarchy (single \`H1\`, clear \`H2\`/\`H3\` outline), title quality, meta description length, and substantive visible word count.
5. **Technical Hygiene (15 points):** Checks HTTPS enforcement, HTTP 2xx responses, XML sitemap availability, HTML payload efficiency, and latency.

Grades: A+ (95–100), A (90–94), B+ (85–89), B (80–84), C+ (70–79), C (60–69), D (50–59), F (<50).

## 2. Public Routes & Resources
- \`${safeBase}/\` — Interactive live scanner with 5-pillar breakdown, 7-bot matrix, and tabbed Copy/Download fix generators.
- \`${safeBase}/r/<domain>\` — Shareable public audit report with circular gauge, prioritized issues, history, and SVG badge embeds. Append \`?print=1\` for print-to-PDF agency formatting.
- \`${safeBase}/badge/<domain>.svg\` — Live cached SVG readiness badge suitable for GitHub READMEs, docs, and landing pages.
- \`${safeBase}/directory\` — Searchable directory of publicly scanned domains and benchmark statistics.
- \`${safeBase}/pricing\` — Plans, checkout options, and interactive API key & monitor management console.
- \`${safeBase}/guides/llms-txt\` — Practical specification guide for llmstxt.org manifests.
- \`${safeBase}/guides/ai-crawlers\` — Deep dive on managing AI search and model training user agents.
- \`${safeBase}/guides/geo-checklist\` — Prioritized Generative Engine Optimization launch checklist.
- \`${safeBase}/hosted/<slug>/llms.txt\` — Auto-synced Hosted CDN manifest for active Pro and Agency monitors.
- \`${safeBase}/hosted/<slug>/llms-full.txt\` — Auto-synced full Markdown digest for active Pro and Agency monitors.

## 3. REST API Overview
- \`GET ${safeBase}/api/v1/health\` — Health status and version.
- \`POST ${safeBase}/api/v1/scan\` — Body \`{ "url": "https://example.com" }\`. Free tier allows 5 scans per 24 hours per IP; Pro and Agency keys lift rate limits via \`Authorization: Bearer cr_live_...\`.
- \`GET ${safeBase}/api/v1/report/<domain>\` — Retrieve the latest public scan report and history JSON for a domain.
- \`GET ${safeBase}/api/v1/me\` — Verify API key status, plan tier, and monthly quota usage (Bearer auth).
- \`GET ${safeBase}/api/v1/monitors\` — List active drift monitors and hosted CDN slugs (Bearer auth).
- \`POST ${safeBase}/api/v1/monitors\` — Register a daily drift monitor with optional webhook alert URL and Hosted \`llms.txt\` CDN sync.
- \`DELETE ${safeBase}/api/v1/monitors/<id>\` — Pause or remove a monitor owned by the authenticated key.

## 4. Pricing & Plans
- **Free ($0/mo):** Live web scanner (5 scans / 24h), public report links \`/r/<domain>\`, live SVG badge, copy/download \`llms.txt\`, \`robots.txt\`, and JSON-LD snippets.
- **Pro ($19/mo):** Higher monthly API scan quota, API key access for CLI / GitHub Action / MCP server, daily drift monitoring with webhook alerts, and Hosted \`llms.txt\` Auto-Sync CDN.
- **Agency ($49/mo):** High-volume scanning and multi-domain monitoring, print-to-PDF client audit views (\`?print=1\`), hosted CDN slugs across client sites, and priority webhook alert routing.

## 5. Developer Ecosystem
CiteReady runs with zero external dependencies across its Cloudflare Worker backend, Node.js CLI (\`citeready scan\`, \`citeready generate\`, \`citeready outreach\`), composite GitHub Action (\`keenfolk1-lgtm/citeready@v1\`), and stdio MCP Server (\`citeready_scan\`, \`citeready_generate_llms_txt\`, \`citeready_get_report\`).

## 6. Ethical Crawling & Security
CiteReady scans strictly public web pages with an honest \`User-Agent: CiteReadyBot/1.0 (+${safeBase}/compliance)\` header. It honors \`User-agent: CiteReadyBot\` \`Disallow: /\` opt-out directives, enforces strict SSRF filtering against private networks and metadata endpoints, escapes all rendered HTML/SVG/XML output, and stores no visitor personal data.

## 7. Support & Legal
- Terms of Service: ${safeBase}/terms
- Privacy Policy: ${safeBase}/privacy
- Refund Policy: ${safeBase}/refund
- Bot Compliance: ${safeBase}/compliance
`;
}
