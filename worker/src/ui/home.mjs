/**
 * CiteReady Home Page — High-trust B2B SaaS hero + live scanner + >=600 words
 * of structured GEO copy so CiteReady scores >= 95/100 on its own scanner.
 */

import {
  CR_PILLAR_META,
  escAttr,
  escHtml,
  safeBaseUrl,
  safeJsonForScript,
  uiFmtDate,
  uiFmtNum,
  uiGradeBadgeClass,
  uiNormalizeScan,
  uiNormalizeStats,
  uiScoreColor,
} from './escape.mjs';
import { crRenderLayout } from './layout.mjs';

export function renderHomePage({ baseUrl, recentScans = [], stats = {}, settings = {}, turnstileSiteKey = '' } = {}) {
  const safeBase = safeBaseUrl(baseUrl);
  const tsSiteKey = String(turnstileSiteKey || '').trim();
  const extraHeadHtml = tsSiteKey
    ? '<script src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit" async defer></script>'
    : '';
  const st = uiNormalizeStats(stats);
  const normalizedScans = (Array.isArray(recentScans) ? recentScans : [])
    .map(uiNormalizeScan)
    .filter(Boolean)
    .slice(0, 6);

  const bannerText = settings && typeof settings === 'object'
    ? String(settings.announcement_banner || settings.announcement_text || '').trim()
    : '';

  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Organization',
        '@id': `${safeBase}/#organization`,
        name: 'CiteReady',
        url: safeBase,
        logo: `${safeBase}/badge/${encodeURIComponent(safeBase.replace(/^https?:\/\//, ''))}.svg`,
        description: 'AI Search (GEO) and llms.txt readiness scanner, manifest generator, hosted auto-sync CDN, and daily drift monitor.',
      },
      {
        '@type': 'WebSite',
        '@id': `${safeBase}/#website`,
        name: 'CiteReady',
        url: safeBase,
        publisher: { '@id': `${safeBase}/#organization` },
        description: 'Audit how ChatGPT Search, Claude, Perplexity, and Google AI Overviews crawl and cite any public website.',
      },
      {
        '@type': 'SoftwareApplication',
        '@id': `${safeBase}/#software`,
        name: 'CiteReady AI Search & llms.txt Readiness Scanner',
        applicationCategory: 'DeveloperApplication',
        operatingSystem: 'Web',
        url: safeBase,
        offers: {
          '@type': 'Offer',
          price: '0',
          priceCurrency: 'USD',
          description: 'Free live AI readiness scanner with instant llms.txt, robots.txt, and JSON-LD generation.',
        },
        featureList: [
          'AI crawler robots.txt access check for 7 major bots',
          'llmstxt.org manifest validator and one-click generator',
          'JSON-LD structured data and OpenGraph audit',
          'Hosted llms.txt auto-sync CDN',
          'Daily drift monitoring with webhook alerts',
        ],
      },
    ],
  };

  const recentCardsHtml = normalizedScans.length
    ? `<div class="cr-grid-3">${normalizedScans.map((s) => `
      <a href="/r/${encodeURIComponent(s.domain)}" class="cr-card" style="display:block;color:inherit;text-decoration:none;transition:transform 0.15s ease,box-shadow 0.15s ease">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:10px">
          <strong style="font-size:15px;color:#0F172A;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${escHtml(s.domain)}</strong>
          <span class="cr-pill ${escAttr(uiGradeBadgeClass(s.grade))}">${escHtml(s.grade)}</span>
        </div>
        <div style="display:flex;align-items:baseline;justify-content:space-between">
          <span style="font-size:26px;font-weight:800;letter-spacing:-0.03em;color:${escAttr(uiScoreColor(s.score))};font-variant-numeric:tabular-nums">${escHtml(s.score)}<span style="font-size:13px;font-weight:600;color:#64748B">/100</span></span>
          <span class="cr-muted" style="font-size:12.5px">${escHtml(uiFmtDate(s.scannedAt))}</span>
        </div>
      </a>`).join('')}</div>`
    : `<div class="cr-card" style="text-align:center;color:#64748B;padding:32px">
        <p style="margin:0 0 10px">No public scans cached yet. Run your first audit above to populate the directory.</p>
        <a href="/directory" class="cr-btn cr-btn-secondary cr-btn-sm">Browse Directory</a>
      </div>`;

  const pillarCardsHtml = CR_PILLAR_META.map((p) => `
    <div class="cr-card" style="padding:20px">
      <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:8px">
        <span class="cr-pill cr-pill-indigo">${escHtml(p.max)} pts</span>
      </div>
      <h3 style="margin:0 0 6px;font-size:16px">${escHtml(p.label)}</h3>
      <p style="margin:0;font-size:13.5px;color:#475569;line-height:1.55">${escHtml(p.desc)}</p>
    </div>`).join('');

  const bannerHtml = bannerText
    ? `<div style="background:#EEF2FF;border-bottom:1px solid #C7D2FE;color:#312E81;font-size:13px;font-weight:600;text-align:center;padding:8px 16px">${escHtml(bannerText)}</div>`
    : '';

  const bodyHtml = `${bannerHtml}
<section class="cr-hero" id="scanner">
  <div class="cr-container">
    <div class="cr-eyebrow">
      <span class="cr-eyebrow-dot"></span>
      <span>AI Search (GEO) &amp; llms.txt Infrastructure</span>
    </div>
    <h1>Get cited accurately by ChatGPT, Claude, and Perplexity</h1>
    <p class="cr-hero-sub">
      CiteReady audits any public website across 5 Generative Engine Optimization pillars and 7 major AI crawlers, then generates deploy-ready <strong style="color:#FFFFFF">llms.txt</strong>, <strong style="color:#FFFFFF">robots.txt</strong>, and <strong style="color:#FFFFFF">JSON-LD</strong> files in seconds.
    </p>
    <div class="cr-scan-box">
      <form id="crScanForm" class="cr-scan-form" autocomplete="off">
        <label for="crScanInput" class="cr-hidden">Website URL to scan</label>
        <input id="crScanInput" name="url" type="text" class="cr-scan-input" placeholder="Enter your domain, e.g. stripe.com or https://yourproduct.com" required>
        <button id="crScanBtn" type="submit" class="cr-btn cr-btn-emerald cr-btn-lg">
          <span id="crScanBtnText">Scan Website</span>
        </button>
      </form>
    </div>
    ${tsSiteKey ? `<div id="crTurnstileHome" data-sitekey="${escAttr(tsSiteKey)}" style="margin-top:12px;display:flex;justify-content:center"></div>` : ''}
    <div class="cr-scan-examples">
      <span>Try live:</span>
      <button type="button" class="cr-chip-btn" data-try-url="${escAttr(safeBase)}">CiteReady (self)</button>
      <button type="button" class="cr-chip-btn" data-try-url="https://stripe.com">stripe.com</button>
      <button type="button" class="cr-chip-btn" data-try-url="https://cloudflare.com">cloudflare.com</button>
      <button type="button" class="cr-chip-btn" data-try-url="https://linear.app">linear.app</button>
    </div>
    <div class="cr-trust-row">
      <span class="cr-trust-item"><span class="cr-trust-check">✓</span> No signup required</span>
      <span class="cr-trust-item"><span class="cr-trust-check">✓</span> Honors robots.txt opt-out</span>
      <span class="cr-trust-item"><span class="cr-trust-check">✓</span> Instant llms.txt &amp; JSON-LD downloads</span>
      <span class="cr-trust-item"><span class="cr-trust-check">✓</span> Live SVG score badge</span>
    </div>
    <div id="crScanError" class="cr-alert cr-alert-err cr-hidden" role="alert"></div>
  </div>
</section>

<section class="cr-stats-strip">
  <div class="cr-container">
    <div class="cr-grid-4">
      <div class="cr-stat-card">
        <div class="cr-stat-label">Public Scans Run</div>
        <div class="cr-stat-value">${escHtml(uiFmtNum(st.totalScans))}</div>
      </div>
      <div class="cr-stat-card">
        <div class="cr-stat-label">Domains Benchmarked</div>
        <div class="cr-stat-value">${escHtml(uiFmtNum(st.uniqueDomains))}</div>
      </div>
      <div class="cr-stat-card">
        <div class="cr-stat-label">Average GEO Score</div>
        <div class="cr-stat-value">${escHtml(st.avgScore ? Math.round(st.avgScore) : 0)}<span style="font-size:15px;font-weight:600;color:#64748B">/100</span></div>
      </div>
      <div class="cr-stat-card">
        <div class="cr-stat-label">AI Crawlers Checked</div>
        <div class="cr-stat-value">7</div>
      </div>
    </div>
  </div>
</section>

<section id="crResultSection" class="cr-section cr-hidden" aria-live="polite">
  <div class="cr-container">
    <div class="cr-card cr-card-elevated" id="crResultCard"></div>
  </div>
</section>

<section class="cr-section">
  <div class="cr-container">
    <div class="cr-section-head">
      <div>
        <h2>Recent Public Readiness Reports</h2>
        <p class="cr-section-lead">Explore how SaaS platforms, developer tools, and documentation sites score on AI search citability.</p>
      </div>
      <a href="/directory" class="cr-btn cr-btn-secondary cr-btn-sm">View Full Directory →</a>
    </div>
    ${recentCardsHtml}
  </div>
</section>

<section class="cr-section" style="padding-top:16px">
  <div class="cr-container">
    <div class="cr-section-head">
      <div>
        <h2>Five Deterministic Readiness Pillars</h2>
        <p class="cr-section-lead">Every CiteReady score sums cleanly to 100 points based on publicly verifiable signals—never black-box guesses.</p>
      </div>
    </div>
    <div class="cr-grid-5">${pillarCardsHtml}</div>
  </div>
</section>

<section class="cr-section" style="background:#FFFFFF;border-top:1px solid rgba(15,23,42,0.06);border-bottom:1px solid rgba(15,23,42,0.06)">
  <div class="cr-container">
    <div class="cr-grid-2" style="align-items:start;gap:36px">
      <div>
        <h2 class="cr-h2">Why AI Search Readiness Matters Right Now</h2>
        <p style="color:#334155">
          Buyers no longer rely solely on ten blue links. Increasingly, software teams, founders, and procurement leads ask ChatGPT Search, Claude, Perplexity, and Google AI Overviews to compare vendors, verify pricing, summarize API docs, and recommend tools.
        </p>
        <p style="color:#334155">
          When your site accidentally blocks AI crawlers inside <code>robots.txt</code>, omits an <code>llms.txt</code> manifest, lacks valid JSON-LD schemas, or hides key product facts behind thin marketing copy, answer engines either skip your brand entirely or cite outdated third-party summaries.
        </p>
        <p style="color:#334155">
          CiteReady fixes this gap in minutes. Our scanner inspects your live production headers, HTML structure, metadata, crawler rules, and machine-readable manifests using an honest, rate-limited user agent (<code>CiteReadyBot/1.0</code>). In one click, you receive customized artifacts ready to commit to your repository or serve directly from our Hosted Auto-Sync CDN.
        </p>
        <div class="cr-flex-row cr-mt-3">
          <a href="/guides/llms-txt" class="cr-btn cr-btn-primary cr-btn-sm">Read llms.txt Guide</a>
          <a href="/guides/ai-crawlers" class="cr-btn cr-btn-secondary cr-btn-sm">AI Crawlers Guide</a>
          <a href="/guides/geo-checklist" class="cr-btn cr-btn-secondary cr-btn-sm">GEO Checklist</a>
        </div>
      </div>
      <div class="cr-card" style="background:#F8FAFC">
        <h3>From One-Time Audit to Autonomous Monitoring</h3>
        <p style="color:#475569;font-size:14px;margin-top:0">
          Websites drift silently. A single framework upgrade, CMS plugin update, or Cloudflare WAF toggle can accidentally block <code>OAI-SearchBot</code> or break your JSON-LD schema overnight.
        </p>
        <ul style="padding-left:18px;margin:12px 0 18px;color:#334155;font-size:14px">
          <li style="margin-bottom:8px"><strong>Hosted llms.txt Auto-Sync CDN:</strong> Publish a permanent URL at <code>/hosted/&lt;slug&gt;/llms.txt</code> that refreshes automatically via scheduled edge scans.</li>
          <li style="margin-bottom:8px"><strong>Daily Drift Alerts:</strong> Receive instant SSRF-verified webhook notifications whenever your readiness score drops by 5 or more points or falls below your threshold.</li>
          <li style="margin-bottom:8px"><strong>Client-Ready PDF Reports:</strong> Agencies append <code>?print=1</code> to any <code>/r/&lt;domain&gt;</code> report for crisp A4 or US Letter audits.</li>
          <li style="margin-bottom:8px"><strong>CI/CD &amp; MCP Native:</strong> Block regressions in pull requests with our zero-dependency GitHub Action or query live reports inside Cursor, Claude, and Antigravity via MCP.</li>
        </ul>
        <a href="/pricing" class="cr-btn cr-btn-emerald cr-btn-sm">Explore Pro &amp; Agency Plans →</a>
      </div>
    </div>
  </div>
</section>

<section class="cr-section">
  <div class="cr-container">
    <div class="cr-section-head">
      <div>
        <h2>Frequently Asked Questions</h2>
        <p class="cr-section-lead">Straight answers about scoring accuracy, crawler ethics, hosted manifests, and billing.</p>
      </div>
    </div>
    <div class="cr-grid-2">
      <div class="cr-card">
        <h3>Which AI crawlers does CiteReady verify?</h3>
        <p style="margin:0;color:#475569;font-size:14px">
          We parse per-agent rules inside <code>robots.txt</code> for GPTBot, OAI-SearchBot, ClaudeBot, PerplexityBot, Google-Extended, Applebot-Extended, and CCBot. Each crawler is clearly marked allowed, blocked, or unspecified so you can separate search indexing from model training policies.
        </p>
      </div>
      <div class="cr-card">
        <h3>How does CiteReady respect privacy and opt-outs?</h3>
        <p style="margin:0;color:#475569;font-size:14px">
          CiteReady only fetches publicly accessible pages on demand with <code>User-Agent: CiteReadyBot/1.0</code>. If a site declares <code>Disallow: /</code> for <code>CiteReadyBot</code>, scanning stops immediately. Review our <a href="/compliance">Bot Compliance</a> and <a href="/privacy">Privacy Policy</a> pages for full details.
        </p>
      </div>
      <div class="cr-card">
        <h3>Is the generated llms.txt spec-compliant?</h3>
        <p style="margin:0;color:#475569;font-size:14px">
          Yes. Generated manifests follow the llmstxt.org convention with a single H1 title, concise blockquote summary, and categorized Markdown links derived from your real page headings and internal navigation—along with a companion <code>llms-full.txt</code> reference.
        </p>
      </div>
      <div class="cr-card">
        <h3>Can I embed a live score badge on GitHub or docs?</h3>
        <p style="margin:0;color:#475569;font-size:14px">
          Yes. Every scanned domain receives a live cached SVG badge at <code>/badge/&lt;domain&gt;.svg</code>. Copy the Markdown or HTML snippet directly from any report page or scan result. Review <a href="/terms">Terms</a> and <a href="/refund">Refund Policy</a> before upgrading to paid plans.
        </p>
      </div>
    </div>
  </div>
</section>

<section class="cr-section" style="padding-top:0">
  <div class="cr-container">
    <div class="cr-cta-band">
      <div>
        <h3>Monitor your AI search visibility automatically</h3>
        <p>Unlock daily drift detection, Hosted llms.txt CDN auto-sync, API keys for CLI &amp; GitHub Actions, and print-ready agency audit reports.</p>
      </div>
      <div class="cr-flex-row">
        <a href="/pricing" class="cr-btn cr-btn-emerald">View Pricing</a>
        <a href="/guides/geo-checklist" class="cr-btn cr-btn-ghost-light">Read GEO Checklist</a>
      </div>
    </div>
  </div>
</section>`;

  const scriptJs = `
(function () {
  var form = document.getElementById('crScanForm');
  var input = document.getElementById('crScanInput');
  var btn = document.getElementById('crScanBtn');
  var btnText = document.getElementById('crScanBtnText');
  var errEl = document.getElementById('crScanError');
  var resSec = document.getElementById('crResultSection');
  var resCard = document.getElementById('crResultCard');
  var currentArtifacts = {};
  var tsSiteKey = ${safeJsonForScript(tsSiteKey)};
  var tsWidgetId = null;
  var tsToken = '';

  function initTurnstile() {
    if (!tsSiteKey) return;
    var container = document.getElementById('crTurnstileHome');
    if (!container) return;
    var tries = 0;
    function tryRender() {
      if (tsWidgetId !== null) return;
      if (window.turnstile && typeof window.turnstile.render === 'function') {
        tsWidgetId = window.turnstile.render('#crTurnstileHome', {
          sitekey: tsSiteKey,
          action: 'scan',
          theme: 'dark',
          callback: function (tok) { tsToken = tok || ''; },
          'expired-callback': function () { tsToken = ''; },
          'error-callback': function () { tsToken = ''; }
        });
        return;
      }
      if (++tries < 84) setTimeout(tryRender, 120);
    }
    tryRender();
  }
  function waitForTurnstileToken(maxMs) {
    return new Promise(function (resolve) {
      if (tsToken) { resolve(tsToken); return; }
      var waited = 0;
      var step = 150;
      function poll() {
        if (tsToken || waited >= maxMs) { resolve(tsToken); return; }
        waited += step;
        setTimeout(poll, step);
      }
      setTimeout(poll, step);
    });
  }
  function resetTurnstile() {
    if (!tsSiteKey) return;
    tsToken = '';
    if (window.turnstile && tsWidgetId !== null) {
      try { window.turnstile.reset(tsWidgetId); } catch (e) {}
    }
  }
  initTurnstile();

  function esc(v) {
    return String(v == null ? '' : v)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function scoreColor(n) {
    n = Number(n) || 0;
    if (n >= 85) return '#059669';
    if (n >= 70) return '#4F46E5';
    if (n >= 50) return '#D97706';
    return '#DC2626';
  }
  function gradePill(g) {
    g = String(g || '').toUpperCase();
    if (g.indexOf('A') === 0) return 'cr-pill-emerald';
    if (g.indexOf('B') === 0) return 'cr-pill-indigo';
    if (g.indexOf('C') === 0) return 'cr-pill-amber';
    return 'cr-pill-rose';
  }
  function botPill(status) {
    var s = String(status || 'unspecified').toLowerCase();
    if (s === 'allowed') return '<span class="cr-pill cr-pill-emerald">Allowed</span>';
    if (s === 'blocked') return '<span class="cr-pill cr-pill-rose">Blocked</span>';
    return '<span class="cr-pill cr-pill-slate">Unspecified</span>';
  }
  function setLoading(loading) {
    btn.disabled = loading;
    btnText.innerHTML = loading ? '<span class="cr-spinner"></span> Scanning...' : 'Scan Website';
  }
  function showErr(msg) {
    errEl.textContent = msg;
    errEl.classList.remove('cr-hidden');
  }
  function hideErr() {
    errEl.classList.add('cr-hidden');
    errEl.textContent = '';
  }

  function renderResult(data) {
    var r = data.report || data;
    var domain = r.domain || data.domain || '';
    var score = Math.max(0, Math.min(100, Math.round(Number(r.score ?? data.score ?? 0))));
    var grade = r.grade || data.grade || 'F';
    var bd = r.breakdown || {};
    var bots = r.bots || {};
    var gen = r.generated || {};
    var issues = Array.isArray(r.issues) ? r.issues : [];
    var origin = window.location.origin;
    var badgeUrl = origin + '/badge/' + encodeURIComponent(domain) + '.svg';
    var reportPath = '/r/' + encodeURIComponent(domain);

    currentArtifacts = {
      llms: { label: 'llms.txt', filename: 'llms.txt', content: gen.llmsTxt || '' },
      robots: { label: 'robots.txt snippet', filename: 'robots.ai.txt', content: gen.robotsTxtSnippet || '' },
      jsonld: { label: 'JSON-LD schema', filename: 'schema.jsonld.json', content: typeof gen.jsonLd === 'string' ? gen.jsonLd : JSON.stringify(gen.jsonLd || {}, null, 2) },
      badge: { label: 'Badge embed', filename: 'badge-embed.md', content: '[![AI Readiness](' + badgeUrl + ')](' + origin + reportPath + ')\\n\\n<a href="' + origin + reportPath + '"><img src="' + badgeUrl + '" alt="CiteReady AI Readiness Score for ' + domain + '"></a>' }
    };

    var pillars = [
      { key: 'aiCrawlers', label: 'AI Crawlers', max: 25 },
      { key: 'llmsManifest', label: 'llms.txt Manifest', max: 25 },
      { key: 'structuredData', label: 'Structured Data', max: 20 },
      { key: 'contentCitability', label: 'Content Citability', max: 15 },
      { key: 'technicalHygiene', label: 'Technical Hygiene', max: 15 }
    ];
    var circ = 2 * Math.PI * 58;
    var offset = circ * (1 - score / 100);
    var color = scoreColor(score);

    var pillarsHtml = pillars.map(function (p) {
      var raw = bd[p.key];
      var val = Math.round(Number(typeof raw === 'number' ? raw : (raw && raw.score) || 0));
      var mx = Number(raw && raw.max) || p.max;
      var pct = Math.max(0, Math.min(100, (val / mx) * 100));
      return '<div class="cr-pillar-row">'
        + '<div class="cr-pillar-top"><span class="cr-pillar-name">' + esc(p.label) + '</span>'
        + '<span class="cr-pillar-score">' + esc(val) + ' / ' + esc(mx) + '</span></div>'
        + '<div class="cr-bar-track"><div class="cr-bar-fill" style="width:' + pct + '%;background:' + scoreColor((val / mx) * 100) + '"></div></div>'
        + '</div>';
    }).join('');

    var botNames = ['GPTBot','OAI-SearchBot','ClaudeBot','PerplexityBot','Google-Extended','Applebot-Extended','CCBot'];
    var botsHtml = botNames.map(function (b) {
      return '<div class="cr-bot-card"><span class="cr-bot-name">' + esc(b) + '</span>' + botPill(bots[b]) + '</div>';
    }).join('');

    var topIssuesHtml = issues.slice(0, 4).map(function (it) {
      var sev = String(it.severity || 'medium').toLowerCase();
      var pill = sev === 'critical' || sev === 'high' ? 'cr-pill-rose' : (sev === 'medium' ? 'cr-pill-amber' : 'cr-pill-slate');
      return '<div class="cr-issue-item"><div class="cr-issue-head"><span class="cr-pill ' + pill + '">' + esc(sev.toUpperCase()) + '</span>'
        + '<span class="cr-issue-title">' + esc(it.title || it.code) + '</span></div>'
        + '<p class="cr-issue-meta">' + esc(it.fix || it.impact || '') + '</p></div>';
    }).join('') || '<div class="cr-alert cr-alert-ok">Excellent! Zero critical issues detected.</div>';

    resCard.innerHTML =
      '<div style="display:flex;justify-content:space-between;align-items:flex-start;gap:16px;flex-wrap:wrap;margin-bottom:24px">'
      + '<div class="cr-gauge-wrap">'
      + '<div class="cr-gauge"><svg viewBox="0 0 144 144"><circle cx="72" cy="72" r="58" fill="none" stroke="#E2E8F0" stroke-width="11"></circle>'
      + '<circle cx="72" cy="72" r="58" fill="none" stroke="' + color + '" stroke-width="11" stroke-linecap="round" stroke-dasharray="' + circ.toFixed(2) + '" stroke-dashoffset="' + offset.toFixed(2) + '"></circle></svg>'
      + '<div class="cr-gauge-center"><span class="cr-gauge-num" style="color:' + color + '">' + esc(score) + '</span><span class="cr-gauge-sub">Grade ' + esc(grade) + '</span></div></div>'
      + '<div><div class="cr-flex-row" style="margin-bottom:6px"><h2 style="margin:0;font-size:24px;font-weight:800">' + esc(domain) + '</h2>'
      + '<span class="cr-pill ' + gradePill(grade) + '">Grade ' + esc(grade) + '</span></div>'
      + '<p class="cr-muted" style="margin:0 0 10px;font-size:14px">Live audit complete. Share or print the full report anytime.</p>'
      + '<div class="cr-flex-row"><a href="' + esc(reportPath) + '" class="cr-btn cr-btn-primary cr-btn-sm">Open Full Report →</a>'
      + '<a href="' + esc(reportPath) + '?print=1" class="cr-btn cr-btn-secondary cr-btn-sm">Print / PDF</a>'
      + '<img src="' + esc(badgeUrl) + '" alt="AI Readiness Badge" style="height:26px"></div></div></div></div>'
      + '<div class="cr-grid-2" style="gap:24px;margin-bottom:24px">'
      + '<div><h3 style="margin:0 0 12px">5-Pillar Score Breakdown</h3>' + pillarsHtml + '</div>'
      + '<div><h3 style="margin:0 0 12px">Top Priority Fixes</h3>' + topIssuesHtml + '</div></div>'
      + '<h3 style="margin:0 0 10px">AI Crawler Access Matrix (7 Bots)</h3>'
      + '<div class="cr-bot-grid" style="margin-bottom:24px">' + botsHtml + '</div>'
      + '<h3 style="margin:0 0 10px">Generated Fix Artifacts</h3>'
      + '<div class="cr-tabs" id="crLiveTabs">'
      + '<button type="button" class="cr-tab-btn is-active" data-tab="llms">llms.txt</button>'
      + '<button type="button" class="cr-tab-btn" data-tab="robots">robots.txt</button>'
      + '<button type="button" class="cr-tab-btn" data-tab="jsonld">JSON-LD</button>'
      + '<button type="button" class="cr-tab-btn" data-tab="badge">Badge Embed</button>'
      + '</div>'
      + '<div class="cr-code-wrap"><div class="cr-code-toolbar"><span id="crLiveFileLabel">llms.txt</span>'
      + '<div class="cr-code-actions"><button type="button" class="cr-btn cr-btn-secondary cr-btn-sm" id="crLiveCopy">Copy</button>'
      + '<button type="button" class="cr-btn cr-btn-emerald cr-btn-sm" id="crLiveDownload">Download</button></div></div>'
      + '<pre class="cr-pre"><code id="crLiveCode"></code></pre></div>';

    resSec.classList.remove('cr-hidden');
    var activeTab = 'llms';
    var codeEl = document.getElementById('crLiveCode');
    var labelEl = document.getElementById('crLiveFileLabel');
    function showTab(key) {
      activeTab = key;
      var item = currentArtifacts[key] || currentArtifacts.llms;
      labelEl.textContent = item.label;
      codeEl.textContent = item.content || '// No content generated';
      var btns = document.querySelectorAll('#crLiveTabs .cr-tab-btn');
      for (var i = 0; i < btns.length; i++) {
        btns[i].classList.toggle('is-active', btns[i].getAttribute('data-tab') === key);
      }
    }
    showTab('llms');
    document.getElementById('crLiveTabs').addEventListener('click', function (ev) {
      var target = ev.target.closest('button[data-tab]');
      if (target) showTab(target.getAttribute('data-tab'));
    });
    document.getElementById('crLiveCopy').addEventListener('click', function () {
      var item = currentArtifacts[activeTab];
      if (!item || !navigator.clipboard) return;
      var cBtn = this;
      navigator.clipboard.writeText(item.content).then(function () {
        cBtn.textContent = 'Copied!';
        setTimeout(function () { cBtn.textContent = 'Copy'; }, 1400);
      });
    });
    document.getElementById('crLiveDownload').addEventListener('click', function () {
      var item = currentArtifacts[activeTab];
      if (!item) return;
      var blob = new Blob([item.content], { type: 'text/plain;charset=utf-8' });
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url;
      a.download = item.filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
    });
    resSec.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  async function runScan(rawUrl) {
    hideErr();
    var target = String(rawUrl || '').trim();
    if (!target) { showErr('Please enter a valid domain or URL.'); return; }
    if (!/^https?:\\/\\//i.test(target)) target = 'https://' + target;
    var usedTurnstile = false;
    setLoading(true);
    try {
      var payload = { url: target };
      if (tsSiteKey) {
        usedTurnstile = true;
        initTurnstile();
        var tok = await waitForTurnstileToken(3000);
        if (!tok) {
          showErr('Please complete the human verification check below and try again.');
          return;
        }
        payload.turnstileToken = tok;
      }
      var res = await fetch('/api/v1/scan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      var data = await res.json().catch(function () { return {}; });
      if (!res.ok) {
        showErr(data.error || data.message || ('Scan failed with HTTP ' + res.status));
        return;
      }
      renderResult(data);
    } catch (e) {
      showErr('Network error while contacting the CiteReady scanner. Please try again.');
    } finally {
      if (usedTurnstile) resetTurnstile();
      setLoading(false);
    }
  }

  if (form) {
    form.addEventListener('submit', function (ev) {
      ev.preventDefault();
      runScan(input.value);
    });
  }
  var chips = document.querySelectorAll('[data-try-url]');
  for (var i = 0; i < chips.length; i++) {
    chips[i].addEventListener('click', function () {
      var u = this.getAttribute('data-try-url');
      input.value = u;
      runScan(u);
    });
  }
})();
`;

  return crRenderLayout({
    baseUrl: safeBase,
    title: 'CiteReady — AI Search (GEO) & llms.txt Readiness Scanner',
    description: 'Scan any website for AI search readiness across 7 crawlers and 5 GEO pillars. Generate spec-compliant llms.txt, robots.txt, and JSON-LD fixes instantly.',
    canonicalPath: '/',
    ogType: 'website',
    jsonLd,
    activeNav: 'home',
    extraHeadHtml,
    bodyHtml,
    scriptJs,
  });
}
