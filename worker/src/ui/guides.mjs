/**
 * SEO Documentation Guides (/guides/:slug).
 * Supported slugs: 'llms-txt', 'ai-crawlers', 'geo-checklist'.
 */

import { escAttr, escHtml, safeBaseUrl } from './escape.mjs';
import { crRenderLayout } from './layout.mjs';

const CR_GUIDES = {
  'llms-txt': {
    title: 'llms.txt Specification Guide — How to Make Your Site AI-Ready',
    description: 'Learn the llmstxt.org standard, how to structure /llms.txt and /llms-full.txt manifests, and how to deploy auto-synced files.',
    heading: 'The Practical Guide to llms.txt & llms-full.txt',
    eyebrow: 'Specification Guide',
    readTime: '5 min read',
    body: (safeBase) => `
<p>The <code>llms.txt</code> standard gives large language models and AI answer engines a clean, curated Markdown map of your website—free from navigation chrome, cookie banners, tracking scripts, and layout noise.</p>
<p>Placed at the root of your domain (<code>https://yourdomain.com/llms.txt</code>), the file helps ChatGPT Search, Claude, Perplexity, and developer agents quickly understand what your product does, where your canonical documentation lives, and which pages are worth citing.</p>

<h2>1. Required Structure (llmstxt.org Format)</h2>
<p>A valid <code>/llms.txt</code> file uses simple, predictable Markdown elements:</p>
<ol>
  <li><strong>A single H1 heading</strong> containing the project or brand name.</li>
  <li><strong>A blockquote summary</strong> (<code>&gt; ...</code>) explaining what the product does in one or two direct sentences.</li>
  <li><strong>Optional context paragraphs</strong> clarifying target audience, pricing model, or technical focus.</li>
  <li><strong>Categorized H2 sections</strong> containing bulleted Markdown links with brief, factual descriptions.</li>
</ol>

<div class="cr-code-wrap" style="margin:18px 0">
  <div class="cr-code-toolbar"><span>Example /llms.txt</span></div>
  <pre class="cr-pre"><code># Acme Analytics

&gt; Privacy-first web analytics for SaaS teams with real-time funnels and zero cookie banners.

## Core Documentation
- [Getting Started](https://acme.example/docs/quickstart): Add the 1 KB script in under two minutes.
- [REST API](https://acme.example/docs/api): Query events, conversions, and cohorts programmatically.

## Product &amp; Trust
- [Pricing](https://acme.example/pricing): Transparent monthly tiers with annual discounts.
- [Security](https://acme.example/security): SOC 2 Type II summary and EU hosting details.</code></pre>
</div>

<h2>2. When to Add /llms-full.txt</h2>
<p>While <code>/llms.txt</code> acts as a concise table of contents, <code>/llms-full.txt</code> consolidates your core documentation, feature specs, API routes, pricing, and FAQs into a single Markdown file. AI agents with larger context windows can fetch one URL instead of crawling dozens of HTML pages.</p>

<h2>3. Common Mistakes That Hurt Readiness Scores</h2>
<ul>
  <li><strong>Returning HTML instead of plain text:</strong> Single-page app routers often rewrite unknown paths to <code>index.html</code> with HTTP 200. Verify that <code>/llms.txt</code> returns <code>Content-Type: text/plain</code> or <code>text/markdown</code>.</li>
  <li><strong>Using vague marketing slogans:</strong> Replace “reimagining the future” with factual statements naming categories, pricing, integrations, and use cases.</li>
  <li><strong>Letting links go stale:</strong> Outdated URLs reduce trust. Use CiteReady’s Hosted <code>llms.txt</code> Auto-Sync CDN on <a href="/pricing">Pro or Agency plans</a> to keep manifests refreshed automatically.</li>
</ul>

<h2>4. Generate Yours in One Click</h2>
<p>Run your domain through the <a href="${escAttr(safeBase)}/#scanner">CiteReady live scanner</a> to download a tailored <code>llms.txt</code> and <code>llms-full.txt</code> generated from your real page metadata, headings, and internal navigation.</p>`,
  },

  'ai-crawlers': {
    title: 'AI Crawlers Guide — GPTBot, OAI-SearchBot, ClaudeBot & PerplexityBot',
    description: 'Configure robots.txt cleanly for GPTBot, OAI-SearchBot, ClaudeBot, PerplexityBot, Google-Extended, Applebot-Extended, and CCBot.',
    heading: 'Managing AI Crawlers in robots.txt',
    eyebrow: 'Crawler Policy',
    readTime: '6 min read',
    body: (safeBase) => `
<p>Modern AI platforms separate <strong>real-time search citation crawlers</strong> from <strong>model training crawlers</strong>. Understanding each user agent lets you stay visible in AI answers while keeping intentional control over how your content is used.</p>

<h2>1. The 7 Major AI User Agents</h2>
<div class="cr-table-wrap" style="margin:18px 0">
  <table class="cr-table">
    <thead><tr><th>User-Agent</th><th>Operator</th><th>Primary Purpose</th></tr></thead>
    <tbody>
      <tr><td><strong>OAI-SearchBot</strong></td><td>OpenAI</td><td>Indexing pages for ChatGPT Search citations and links</td></tr>
      <tr><td><strong>GPTBot</strong></td><td>OpenAI</td><td>Crawling public web content for OpenAI model training</td></tr>
      <tr><td><strong>ClaudeBot</strong></td><td>Anthropic</td><td>Fetching public content to improve Claude knowledge and citations</td></tr>
      <tr><td><strong>PerplexityBot</strong></td><td>Perplexity</td><td>Indexing live pages for Perplexity answer citations</td></tr>
      <tr><td><strong>Google-Extended</strong></td><td>Google</td><td>Control token for Gemini and Vertex AI training/grounding</td></tr>
      <tr><td><strong>Applebot-Extended</strong></td><td>Apple</td><td>Control token for Apple Intelligence training data</td></tr>
      <tr><td><strong>CCBot</strong></td><td>Common Crawl</td><td>Public web archive dataset widely referenced in AI research</td></tr>
    </tbody>
  </table>
</div>

<h2>2. Recommended Open Search Configuration</h2>
<p>If your goal is maximum visibility and accurate product citations inside AI search assistants, explicitly declare <code>Allow: /</code> rules for search crawlers and point to your XML sitemap:</p>

<div class="cr-code-wrap" style="margin:18px 0">
  <div class="cr-code-toolbar"><span>Recommended /robots.txt snippet</span></div>
  <pre class="cr-pre"><code>User-agent: OAI-SearchBot
Allow: /

User-agent: GPTBot
Allow: /

User-agent: ClaudeBot
Allow: /

User-agent: PerplexityBot
Allow: /

User-agent: Google-Extended
Allow: /

User-agent: Applebot-Extended
Allow: /

User-agent: CCBot
Allow: /

Sitemap: https://yourdomain.com/sitemap.xml</code></pre>
</div>

<h2>3. Watch Out for Silent WAF Blocks</h2>
<p>Even when your <code>robots.txt</code> permits AI crawlers, edge firewalls or bot-protection rules can return HTTP 403 challenges to legitimate answer engines. Always check live status codes with <a href="${escAttr(safeBase)}/#scanner">CiteReady</a> and review our <a href="/guides/geo-checklist">GEO Launch Checklist</a> to verify full accessibility.</p>

<h2>4. How CiteReadyBot Identifies Itself</h2>
<p>CiteReady uses the honest token <code>CiteReadyBot/1.0</code>. If you ever prefer to opt out of on-demand audits, add <code>User-agent: CiteReadyBot</code> followed by <code>Disallow: /</code> to your <code>robots.txt</code>. See <a href="/compliance">Bot Compliance</a> for details.</p>`,
  },

  'geo-checklist': {
    title: 'GEO Launch Checklist — 10 Steps to Higher AI Search Visibility',
    description: 'Actionable 10-step Generative Engine Optimization checklist covering robots.txt, llms.txt, JSON-LD, semantic headings, and drift monitoring.',
    heading: 'The 10-Step GEO Launch Checklist',
    eyebrow: 'Optimization Playbook',
    readTime: '5 min read',
    body: (safeBase) => `
<p>Generative Engine Optimization (GEO) ensures AI answer engines can fetch, parse, trust, and accurately cite your website. Use this 10-step checklist before every major launch or redesign.</p>

<h2>Crawl &amp; Discovery</h2>
<ol>
  <li><strong>Unblock AI search crawlers:</strong> Explicitly allow <code>OAI-SearchBot</code>, <code>ClaudeBot</code>, <code>PerplexityBot</code>, and related bots in <code>/robots.txt</code>.</li>
  <li><strong>Publish a valid XML sitemap:</strong> Reference <code>Sitemap: https://yourdomain.com/sitemap.xml</code> inside <code>robots.txt</code> so new docs and landing pages are discovered promptly.</li>
  <li><strong>Deploy <code>/llms.txt</code>:</strong> Follow the <a href="/guides/llms-txt">llms.txt specification</a> with an H1, factual blockquote summary, and categorized links.</li>
  <li><strong>Add <code>/llms-full.txt</code>:</strong> Give agents a consolidated single-file reference for pricing, API specs, and policies.</li>
</ol>

<h2>Structured Data &amp; Metadata</h2>
<ol start="5">
  <li><strong>Add validated JSON-LD schemas:</strong> Include <code>Organization</code>, <code>WebSite</code>, and <code>SoftwareApplication</code> (or <code>Article</code> / <code>Product</code>) markup inside <code>&lt;script type="application/ld+json"&gt;</code>.</li>
  <li><strong>Set canonical and OpenGraph tags:</strong> Define <code>&lt;link rel="canonical"&gt;</code>, <code>og:title</code>, <code>og:description</code>, <code>og:url</code>, and <code>og:type</code> consistently across pages.</li>
  <li><strong>Write clear titles and descriptions:</strong> Keep titles concise and descriptive, and state concrete capabilities in the meta description.</li>
</ol>

<h2>Content Citability &amp; Operations</h2>
<ol start="8">
  <li><strong>Use exactly one H1 and logical H2/H3 structure:</strong> Clear semantic outlines help parsers extract accurate answers and FAQ snippets.</li>
  <li><strong>Publish substantive visible copy (450+ words):</strong> Avoid empty hero-only landing pages; write direct facts about pricing, integrations, limits, and security.</li>
  <li><strong>Monitor continuously for drift:</strong> Set up daily automated scans and webhook alerts on <a href="/pricing">CiteReady Pro or Agency</a>, and add the GitHub Action to CI so deploys never silently drop your score.</li>
</ol>

<p>Ready to check your current score? <a href="${escAttr(safeBase)}/#scanner">Run a free live scan now</a> and track your grade from F to A+.</p>`,
  },
};

export function renderGuidePage({ baseUrl, slug } = {}) {
  const key = String(slug || '').trim().toLowerCase();
  const guide = CR_GUIDES[key];
  if (!guide) return null;

  const safeBase = safeBaseUrl(baseUrl);
  const pathPart = `/guides/${key}`;
  const otherGuides = Object.entries(CR_GUIDES).filter(([k]) => k !== key);

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Article',
    headline: guide.heading,
    description: guide.description,
    url: `${safeBase}${pathPart}`,
    author: { '@type': 'Organization', name: 'CiteReady' },
    publisher: { '@type': 'Organization', name: 'CiteReady', url: safeBase },
  };

  const bodyHtml = `
<section class="cr-hero cr-hero-compact">
  <div class="cr-container">
    <div class="cr-eyebrow"><span class="cr-eyebrow-dot"></span><span>${escHtml(guide.eyebrow)} • ${escHtml(guide.readTime)}</span></div>
    <h1>${escHtml(guide.heading)}</h1>
    <p class="cr-hero-sub" style="margin-bottom:0">${escHtml(guide.description)}</p>
  </div>
</section>

<section class="cr-section">
  <div class="cr-container">
    <div class="cr-card" style="padding:32px">
      <article class="cr-prose">${guide.body(safeBase)}</article>
    </div>

    <div class="cr-grid-2 cr-mt-4">
      ${otherGuides.map(([gSlug, g]) => `
        <a href="/guides/${encodeURIComponent(gSlug)}" class="cr-card" style="display:block;color:inherit;text-decoration:none">
          <span class="cr-pill cr-pill-indigo" style="margin-bottom:8px">${escHtml(g.eyebrow)}</span>
          <h3 style="margin:0 0 6px">${escHtml(g.heading)}</h3>
          <p class="cr-muted" style="margin:0;font-size:14px">${escHtml(g.description)}</p>
        </a>`).join('')}
    </div>

    <div class="cr-cta-band cr-mt-4">
      <div>
        <h3>Put this guide into practice</h3>
        <p>Scan your website live, check all 7 AI crawlers, and download your ready-to-deploy manifest files.</p>
      </div>
      <a href="/#scanner" class="cr-btn cr-btn-emerald">Scan Your Site →</a>
    </div>
  </div>
</section>`;

  return crRenderLayout({
    baseUrl: safeBase,
    title: guide.title,
    description: guide.description,
    canonicalPath: pathPart,
    ogType: 'article',
    jsonLd,
    activeNav: 'guides',
    bodyHtml,
  });
}
