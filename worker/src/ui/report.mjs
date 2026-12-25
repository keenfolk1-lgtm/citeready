/**
 * Shareable Public Report Page (/r/:domain) and Print-to-PDF Agency view (?print=1).
 */

import {
  CR_BOT_NAMES,
  escAttr,
  escHtml,
  safeBaseUrl,
  safeHttpUrl,
  safeJsonForScript,
  uiFmtDate,
  uiFmtNum,
  uiGradeBadgeClass,
  uiNormalizeScan,
  uiScoreColor,
} from './escape.mjs';
import { crRenderLayout } from './layout.mjs';

const CR_SEVERITY_ORDER = { critical: 0, high: 1, medium: 2, low: 3 };

function crSeverityPill(sev) {
  const s = String(sev || 'medium').toLowerCase();
  if (s === 'critical' || s === 'high') return 'cr-pill-rose';
  if (s === 'medium') return 'cr-pill-amber';
  return 'cr-pill-slate';
}

function crBotStatusPill(status) {
  const s = String(status || 'unspecified').toLowerCase();
  if (s === 'allowed') return '<span class="cr-pill cr-pill-emerald">Allowed</span>';
  if (s === 'blocked') return '<span class="cr-pill cr-pill-rose">Blocked</span>';
  return '<span class="cr-pill cr-pill-slate">Unspecified</span>';
}

export function renderReportPage({ baseUrl, scan, history = [], isPrint = false, settings = {}, turnstileSiteKey = '' } = {}) {
  const safeBase = safeBaseUrl(baseUrl);
  const tsSiteKey = !isPrint ? String(turnstileSiteKey || '').trim() : '';
  const extraHeadHtml = tsSiteKey
    ? '<script src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit" async defer></script>'
    : '';
  const s = uiNormalizeScan(scan);
  if (!s) {
    return crRenderLayout({
      baseUrl: safeBase,
      title: 'Report Not Found — CiteReady',
      description: 'No public scan report found for this domain yet.',
      canonicalPath: '/directory',
      noIndex: true,
      bodyHtml: `<section class="cr-section"><div class="cr-container"><div class="cr-card" style="text-align:center;padding:48px 24px">
        <h1 style="margin:0 0 10px;font-size:28px">No report found yet</h1>
        <p class="cr-muted" style="margin:0 0 20px">Scan this domain from the homepage to generate a live AI readiness report and badge.</p>
        <a href="/#scanner" class="cr-btn cr-btn-primary">Scan a Website</a>
      </div></div></section>`,
    });
  }

  const reportPath = `/r/${encodeURIComponent(s.domain)}`;
  const reportAbsUrl = `${safeBase}${reportPath}`;
  const badgeUrl = `${safeBase}/badge/${encodeURIComponent(s.domain)}.svg`;
  const color = uiScoreColor(s.score);
  const circumference = 2 * Math.PI * 58;
  const dashOffset = circumference * (1 - s.score / 100);

  const checks = s.checks || {};
  const metaChips = [
    checks.https === true ? '<span class="cr-pill cr-pill-emerald">HTTPS OK</span>' : '<span class="cr-pill cr-pill-amber">Check HTTPS</span>',
    checks.statusCode ? `<span class="cr-pill cr-pill-slate">HTTP ${escHtml(checks.statusCode)}</span>` : '',
    checks.responseMs ? `<span class="cr-pill cr-pill-slate">${escHtml(uiFmtNum(checks.responseMs))} ms</span>` : '',
    checks.hasLlmsTxt ? '<span class="cr-pill cr-pill-emerald">llms.txt Live</span>' : '<span class="cr-pill cr-pill-rose">No llms.txt</span>',
    checks.hasSitemap ? '<span class="cr-pill cr-pill-emerald">Sitemap Found</span>' : '<span class="cr-pill cr-pill-amber">No Sitemap</span>',
    checks.wordCount ? `<span class="cr-pill cr-pill-slate">${escHtml(uiFmtNum(checks.wordCount))} words</span>` : '',
  ].filter(Boolean).join('');

  const pillarsHtml = s.breakdown.map((p) => {
    const pct = p.max > 0 ? Math.max(0, Math.min(100, (p.score / p.max) * 100)) : 0;
    const fill = uiScoreColor(pct);
    return `<div class="cr-pillar-row">
      <div class="cr-pillar-top">
        <span class="cr-pillar-name">${escHtml(p.label)}</span>
        <span class="cr-pillar-score">${escHtml(p.score)} / ${escHtml(p.max)}</span>
      </div>
      <div class="cr-bar-track"><div class="cr-bar-fill" style="width:${pct.toFixed(1)}%;background:${escAttr(fill)}"></div></div>
      <div class="cr-pillar-desc">${escHtml(p.desc)}</div>
    </div>`;
  }).join('');

  const botsHtml = CR_BOT_NAMES.map((bot) => `
    <div class="cr-bot-card">
      <span class="cr-bot-name">${escHtml(bot)}</span>
      ${crBotStatusPill(s.bots[bot])}
    </div>`).join('');

  const sortedIssues = [...s.issues].sort((a, b) => {
    const sa = CR_SEVERITY_ORDER[String(a?.severity || 'medium').toLowerCase()] ?? 2;
    const sb = CR_SEVERITY_ORDER[String(b?.severity || 'medium').toLowerCase()] ?? 2;
    return sa - sb;
  });

  const issuesHtml = sortedIssues.length
    ? sortedIssues.map((it) => {
      const sev = String(it?.severity || 'medium').toLowerCase();
      return `<div class="cr-issue-item">
        <div class="cr-issue-head">
          <span class="cr-pill ${escAttr(crSeverityPill(sev))}">${escHtml(sev.toUpperCase())}</span>
          <span class="cr-issue-title">${escHtml(it?.title || it?.code || 'Issue')}</span>
          ${it?.impact ? `<span class="cr-muted" style="font-size:12.5px">Impact: ${escHtml(it.impact)}</span>` : ''}
        </div>
        <p class="cr-issue-meta">${escHtml(it?.fix || 'Review site configuration to improve AI search citability.')}</p>
      </div>`;
    }).join('')
    : `<div class="cr-alert cr-alert-ok" style="margin-top:0">No major issues detected. Keep monitoring daily to catch accidental robots.txt or schema drift.</div>`;

  const badgeMd = `[![AI Readiness](${badgeUrl})](${reportAbsUrl})`;
  const badgeHtml = `<a href="${reportAbsUrl}"><img src="${badgeUrl}" alt="CiteReady AI Readiness Score for ${s.domain}"></a>`;
  const artifacts = [
    { key: 'llms', label: 'llms.txt', filename: 'llms.txt', content: s.generated.llmsTxt || `# ${s.domain}\n\n> Summary unavailable. Re-scan to regenerate.` },
    { key: 'llmsFull', label: 'llms-full.txt', filename: 'llms-full.txt', content: s.generated.llmsFullTxt || s.generated.markdownDigest || s.generated.llmsTxt || '' },
    { key: 'robots', label: 'robots.txt', filename: 'robots.ai.txt', content: s.generated.robotsTxtSnippet || '' },
    { key: 'jsonld', label: 'JSON-LD', filename: 'schema.jsonld.json', content: s.generated.jsonLd || '' },
    { key: 'badge', label: 'Badge Embed', filename: 'badge-embed.txt', content: `Markdown:\n${badgeMd}\n\nHTML:\n${badgeHtml}` },
  ];

  const tabsHtml = artifacts.map((a, idx) =>
    `<button type="button" class="cr-tab-btn ${idx === 0 ? 'is-active' : ''}" data-r-tab="${escAttr(a.key)}">${escHtml(a.label)}</button>`
  ).join('');

  const panelsHtml = artifacts.map((a, idx) => `
    <div class="cr-code-wrap cr-print-panel ${idx === 0 ? '' : 'cr-hidden'}" data-r-panel="${escAttr(a.key)}">
      <div class="cr-code-toolbar">
        <span>${escHtml(a.filename)}</span>
        <div class="cr-code-actions">
          <button type="button" class="cr-btn cr-btn-secondary cr-btn-sm" data-r-copy="${escAttr(a.key)}">Copy</button>
          <button type="button" class="cr-btn cr-btn-emerald cr-btn-sm" data-r-dl="${escAttr(a.key)}" data-r-fn="${escAttr(a.filename)}">Download</button>
        </div>
      </div>
      <pre class="cr-pre"><code id="crArt-${escAttr(a.key)}">${escHtml(a.content || '// Empty artifact')}</code></pre>
    </div>`).join('');

  const safeHistory = Array.isArray(history) ? history.slice(0, 12) : [];
  const historyHtml = safeHistory.length
    ? `<section class="cr-section cr-section-tight">
        <div class="cr-container">
          <h2 class="cr-h2" style="margin-bottom:14px">Score History</h2>
          <div class="cr-table-wrap">
            <table class="cr-table">
              <thead><tr><th>Date</th><th>Score</th><th>Change</th></tr></thead>
              <tbody>
                ${safeHistory.map((h) => {
                  const hScore = Math.round(Number(h?.score ?? 0));
                  const delta = Number(h?.delta ?? 0);
                  const dStr = delta > 0 ? `+${delta}` : String(delta);
                  const dClass = delta > 0 ? 'cr-pill-emerald' : (delta < 0 ? 'cr-pill-rose' : 'cr-pill-slate');
                  return `<tr>
                    <td>${escHtml(uiFmtDate(h?.checked_at || h?.checkedAt || h?.scanned_at || h?.scannedAt))}</td>
                    <td><strong>${escHtml(hScore)}/100</strong></td>
                    <td><span class="cr-pill ${escAttr(dClass)}">${escHtml(dStr)}</span></td>
                  </tr>`;
                }).join('')}
              </tbody>
            </table>
          </div>
        </div>
      </section>`
    : '';

  const siteTargetUrl = safeHttpUrl(s.url, '');
  const titleText = `${s.domain} AI Readiness Report (${s.score}/100, Grade ${s.grade}) — CiteReady`;
  const descText = `AI search & llms.txt audit for ${s.domain}. Score: ${s.score}/100 (${s.grade}). Inspect crawler access, JSON-LD schemas, and copy generated fix files.`;

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Report',
    name: titleText,
    url: reportAbsUrl,
    description: descText,
    datePublished: s.scannedAt || undefined,
    about: siteTargetUrl ? { '@type': 'WebSite', url: siteTargetUrl, name: s.domain } : { '@type': 'Thing', name: s.domain },
  };

  const bodyHtml = `
<section class="cr-hero cr-hero-compact">
  <div class="cr-container">
    <div style="display:flex;justify-content:space-between;align-items:center;gap:24px;flex-wrap:wrap">
      <div class="cr-gauge-wrap">
        <div class="cr-gauge">
          <svg viewBox="0 0 144 144" aria-label="Score ${escAttr(s.score)} out of 100">
            <circle cx="72" cy="72" r="58" fill="none" stroke="${isPrint ? '#E2E8F0' : 'rgba(255,255,255,0.16)'}" stroke-width="11"/>
            <circle cx="72" cy="72" r="58" fill="none" stroke="${escAttr(color)}" stroke-width="11" stroke-linecap="round"
              stroke-dasharray="${circumference.toFixed(2)}" stroke-dashoffset="${dashOffset.toFixed(2)}"/>
          </svg>
          <div class="cr-gauge-center">
            <span class="cr-gauge-num" style="color:${escAttr(isPrint ? '#0F172A' : '#FFFFFF')}">${escHtml(s.score)}</span>
            <span class="cr-gauge-sub" style="color:${escAttr(isPrint ? '#475569' : '#CBD5E1')}">out of 100</span>
          </div>
        </div>
        <div>
          <div class="cr-flex-row" style="margin-bottom:8px">
            <span class="cr-pill ${escAttr(uiGradeBadgeClass(s.grade))}">Grade ${escHtml(s.grade)}</span>
            <span class="cr-muted" style="font-size:13px;color:${isPrint ? '#475569' : '#94A3B8'}">Scanned ${escHtml(uiFmtDate(s.scannedAt))}</span>
          </div>
          <h1 style="margin:0 0 8px;font-size:clamp(26px,3.5vw,38px)">${escHtml(s.domain)}</h1>
          <div class="cr-flex-row" style="margin-bottom:10px">
            ${siteTargetUrl ? `<a href="${escAttr(siteTargetUrl)}" target="_blank" rel="noopener noreferrer nofollow" style="color:${isPrint ? '#4338CA' : '#A5B4FC'};font-size:14px">${escHtml(siteTargetUrl)} ↗</a>` : ''}
          </div>
          <div class="cr-flex-row">${metaChips}</div>
        </div>
      </div>
      <div class="cr-flex-row cr-no-print">
        <button type="button" id="crRescanBtn" class="cr-btn cr-btn-emerald cr-btn-sm" data-rescan-url="${escAttr(siteTargetUrl || `https://${s.domain}`)}">Re-scan Live</button>
        <a href="${escAttr(reportPath)}?print=1" class="cr-btn cr-btn-ghost-light cr-btn-sm">Print / PDF</a>
        <a href="/pricing" class="cr-btn cr-btn-ghost-light cr-btn-sm">Monitor Daily</a>
      </div>
    </div>
    ${tsSiteKey ? `<div id="crTurnstileReport" class="cr-no-print" data-sitekey="${escAttr(tsSiteKey)}" style="margin-top:12px;display:flex;justify-content:flex-end"></div>` : ''}
    <div id="crRescanMsg" class="cr-alert cr-alert-info cr-hidden cr-no-print" role="status"></div>
  </div>
</section>

<section class="cr-section cr-section-tight">
  <div class="cr-container">
    <div class="cr-grid-2" style="gap:24px;align-items:start">
      <div class="cr-card">
        <h2 class="cr-h2" style="font-size:20px;margin-bottom:16px">5-Pillar Readiness Breakdown</h2>
        ${pillarsHtml}
      </div>
      <div class="cr-card">
        <h2 class="cr-h2" style="font-size:20px;margin-bottom:14px">Live SVG Badge &amp; Embed</h2>
        <p class="cr-muted" style="font-size:14px;margin-top:0">Embed this live badge in your GitHub README, documentation footer, or investor update. It refreshes automatically when rescanned.</p>
        <div style="padding:18px;background:#F8FAFC;border:1px solid rgba(15,23,42,0.08);border-radius:12px;margin-bottom:14px;display:flex;align-items:center;justify-content:center">
          <img src="${escAttr(badgeUrl)}" alt="CiteReady AI Readiness badge for ${escAttr(s.domain)}" style="height:26px">
        </div>
        <div class="cr-field" style="margin-bottom:10px">
          <label class="cr-label" for="crBadgeMd">Markdown snippet</label>
          <input id="crBadgeMd" type="text" class="cr-input" readonly value="${escAttr(badgeMd)}">
        </div>
        <div class="cr-field" style="margin-bottom:0">
          <label class="cr-label" for="crBadgeHtml">HTML snippet</label>
          <input id="crBadgeHtml" type="text" class="cr-input" readonly value="${escAttr(badgeHtml)}">
        </div>
      </div>
    </div>
  </div>
</section>

<section class="cr-section cr-section-tight">
  <div class="cr-container">
    <h2 class="cr-h2" style="font-size:20px;margin-bottom:14px">AI Crawler Access Matrix (robots.txt)</h2>
    <div class="cr-bot-grid">${botsHtml}</div>
  </div>
</section>

<section class="cr-section cr-section-tight">
  <div class="cr-container">
    <h2 class="cr-h2" style="font-size:20px;margin-bottom:14px">Prioritized Issues &amp; Fixes (${escHtml(sortedIssues.length)})</h2>
    ${issuesHtml}
  </div>
</section>

<section class="cr-section cr-section-tight">
  <div class="cr-container">
    <h2 class="cr-h2" style="font-size:20px;margin-bottom:12px">Generated Fix Files</h2>
    <p class="cr-muted" style="margin:0 0 14px;font-size:14.5px">Copy or download these files directly into your site root or serve them from CiteReady Hosted Auto-Sync CDN.</p>
    <div class="cr-tabs cr-no-print" id="crReportTabs">${tabsHtml}</div>
    ${panelsHtml}
  </div>
</section>

${historyHtml}

<section class="cr-section cr-section-tight cr-no-print">
  <div class="cr-container">
    <div class="cr-cta-band">
      <div>
        <h3>Automate ${escHtml(s.domain)} with Hosted llms.txt CDN</h3>
        <p>Keep <code>llms.txt</code> synced automatically after every release and get instant webhook alerts if AI crawlers are blocked or your score drops.</p>
      </div>
      <div class="cr-flex-row">
        <a href="/pricing" class="cr-btn cr-btn-emerald">Start Monitoring ($19/mo)</a>
        <a href="/directory" class="cr-btn cr-btn-ghost-light">Browse Directory</a>
      </div>
    </div>
  </div>
</section>`;

  const scriptJs = `
(function () {
  var tabs = document.getElementById('crReportTabs');
  if (tabs) {
    tabs.addEventListener('click', function (ev) {
      var btn = ev.target.closest('button[data-r-tab]');
      if (!btn) return;
      var key = btn.getAttribute('data-r-tab');
      var allBtns = tabs.querySelectorAll('button[data-r-tab]');
      for (var i = 0; i < allBtns.length; i++) {
        allBtns[i].classList.toggle('is-active', allBtns[i].getAttribute('data-r-tab') === key);
      }
      var panels = document.querySelectorAll('[data-r-panel]');
      for (var j = 0; j < panels.length; j++) {
        panels[j].classList.toggle('cr-hidden', panels[j].getAttribute('data-r-panel') !== key);
      }
    });
  }
  document.addEventListener('click', function (ev) {
    var cp = ev.target.closest('button[data-r-copy]');
    if (cp) {
      var el = document.getElementById('crArt-' + cp.getAttribute('data-r-copy'));
      if (el && navigator.clipboard) {
        navigator.clipboard.writeText(el.textContent || '').then(function () {
          cp.textContent = 'Copied!';
          setTimeout(function () { cp.textContent = 'Copy'; }, 1400);
        });
      }
      return;
    }
    var dl = ev.target.closest('button[data-r-dl]');
    if (dl) {
      var dEl = document.getElementById('crArt-' + dl.getAttribute('data-r-dl'));
      if (!dEl) return;
      var blob = new Blob([dEl.textContent || ''], { type: 'text/plain;charset=utf-8' });
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url;
      a.download = dl.getAttribute('data-r-fn') || 'artifact.txt';
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
    }
  });
  var rescan = document.getElementById('crRescanBtn');
  var rMsg = document.getElementById('crRescanMsg');
  var rTsSiteKey = ${safeJsonForScript(tsSiteKey)};
  var rTsWidgetId = null;
  var rTsToken = '';

  function rInitTurnstile() {
    if (!rTsSiteKey) return;
    var el = document.getElementById('crTurnstileReport');
    if (!el) return;
    var tries = 0;
    function tryRender() {
      if (rTsWidgetId !== null) return;
      if (window.turnstile && typeof window.turnstile.render === 'function') {
        rTsWidgetId = window.turnstile.render('#crTurnstileReport', {
          sitekey: rTsSiteKey,
          action: 'scan',
          theme: 'dark',
          callback: function (tok) { rTsToken = tok || ''; },
          'expired-callback': function () { rTsToken = ''; },
          'error-callback': function () { rTsToken = ''; }
        });
        return;
      }
      if (++tries < 84) setTimeout(tryRender, 120);
    }
    tryRender();
  }
  function rWaitForToken(maxMs) {
    return new Promise(function (resolve) {
      if (rTsToken) { resolve(rTsToken); return; }
      var waited = 0;
      var step = 150;
      function poll() {
        if (rTsToken || waited >= maxMs) { resolve(rTsToken); return; }
        waited += step;
        setTimeout(poll, step);
      }
      setTimeout(poll, step);
    });
  }
  function rResetTurnstile() {
    if (!rTsSiteKey) return;
    rTsToken = '';
    if (window.turnstile && rTsWidgetId !== null) {
      try { window.turnstile.reset(rTsWidgetId); } catch (e) {}
    }
  }
  rInitTurnstile();

  if (rescan) {
    rescan.addEventListener('click', async function () {
      var target = rescan.getAttribute('data-rescan-url');
      var usedTs = false;
      rescan.disabled = true;
      rescan.textContent = 'Scanning...';
      rMsg.classList.remove('cr-hidden', 'cr-alert-err', 'cr-alert-ok');
      rMsg.classList.add('cr-alert-info');
      rMsg.textContent = 'Running a fresh live scan...';
      try {
        var payload = { url: target };
        if (rTsSiteKey) {
          usedTs = true;
          rInitTurnstile();
          var tok = await rWaitForToken(3000);
          if (!tok) {
            rMsg.classList.remove('cr-alert-info');
            rMsg.classList.add('cr-alert-err');
            rMsg.textContent = 'Please complete the human verification check and try again.';
            rescan.disabled = false;
            rescan.textContent = 'Re-scan Live';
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
          rMsg.classList.remove('cr-alert-info');
          rMsg.classList.add('cr-alert-err');
          rMsg.textContent = data.error || ('Re-scan failed (HTTP ' + res.status + ')');
          rescan.disabled = false;
          rescan.textContent = 'Re-scan Live';
          return;
        }
        rMsg.classList.remove('cr-alert-info');
        rMsg.classList.add('cr-alert-ok');
        rMsg.textContent = 'Fresh scan complete! Reloading report...';
        window.location.reload();
      } catch (e) {
        rMsg.classList.remove('cr-alert-info');
        rMsg.classList.add('cr-alert-err');
        rMsg.textContent = 'Network error while re-scanning.';
        rescan.disabled = false;
        rescan.textContent = 'Re-scan Live';
      } finally {
        if (usedTs) rResetTurnstile();
      }
    });
  }
})();
`;

  return crRenderLayout({
    baseUrl: safeBase,
    title: titleText,
    description: descText,
    canonicalPath: reportPath,
    ogType: 'article',
    jsonLd,
    activeNav: 'directory',
    isPrint,
    noIndex: Boolean(isPrint),
    extraHeadHtml,
    bodyHtml,
    scriptJs,
  });
}
