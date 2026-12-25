/**
 * Public AI Search Readiness Directory (/directory).
 */

import {
  CR_BOT_NAMES,
  escAttr,
  escHtml,
  safeBaseUrl,
  uiFmtDate,
  uiFmtNum,
  uiGradeBadgeClass,
  uiNormalizeScan,
  uiNormalizeStats,
  uiScoreColor,
} from './escape.mjs';
import { crRenderLayout } from './layout.mjs';

export function renderDirectoryPage({ baseUrl, scans = [], stats = {} } = {}) {
  const safeBase = safeBaseUrl(baseUrl);
  const st = uiNormalizeStats(stats);
  const rows = (Array.isArray(scans) ? scans : [])
    .map(uiNormalizeScan)
    .filter(Boolean);

  const computedAvg = rows.length
    ? Math.round(rows.reduce((acc, r) => acc + r.score, 0) / rows.length)
    : 0;
  const computedLlms = rows.length
    ? Math.round((rows.filter((r) => Boolean(r.checks?.hasLlmsTxt)).length / rows.length) * 100)
    : 0;

  const tableRowsHtml = rows.length
    ? rows.map((r) => {
      const allowedCount = CR_BOT_NAMES.filter((b) => r.bots[b] !== 'blocked').length;
      const llmsPill = r.checks?.hasLlmsTxt
        ? '<span class="cr-pill cr-pill-emerald">Yes</span>'
        : '<span class="cr-pill cr-pill-slate">Missing</span>';
      const gradeLetter = String(r.grade || 'F').charAt(0).toUpperCase();
      return `<tr data-dir-row data-domain="${escAttr(r.domain)}" data-grade="${escAttr(gradeLetter)}">
        <td>
          <a href="/r/${encodeURIComponent(r.domain)}" style="font-weight:700;color:#0F172A">${escHtml(r.domain)}</a>
        </td>
        <td>
          <span style="font-weight:800;font-size:15px;color:${escAttr(uiScoreColor(r.score))}">${escHtml(r.score)}</span><span class="cr-muted" style="font-size:12.5px">/100</span>
        </td>
        <td><span class="cr-pill ${escAttr(uiGradeBadgeClass(r.grade))}">${escHtml(r.grade)}</span></td>
        <td>${llmsPill}</td>
        <td>${escHtml(allowedCount)} / ${CR_BOT_NAMES.length}</td>
        <td class="cr-muted">${escHtml(uiFmtDate(r.scannedAt))}</td>
        <td><a href="/r/${encodeURIComponent(r.domain)}" class="cr-btn cr-btn-secondary cr-btn-sm">Report →</a></td>
      </tr>`;
    }).join('')
    : `<tr><td colspan="7" style="text-align:center;padding:36px;color:#64748B">No public reports indexed yet. <a href="/">Scan the first site</a>.</td></tr>`;

  const bodyHtml = `
<section class="cr-hero cr-hero-compact">
  <div class="cr-container">
    <div class="cr-eyebrow"><span class="cr-eyebrow-dot"></span><span>Public GEO Benchmarks</span></div>
    <h1>AI Search Readiness Directory</h1>
    <p class="cr-hero-sub" style="margin-bottom:0">
      Live benchmark scores across publicly scanned websites—measuring AI crawler access, <code>llms.txt</code> adoption, structured data, and citability.
    </p>
  </div>
</section>

<section class="cr-stats-strip">
  <div class="cr-container">
    <div class="cr-grid-4">
      <div class="cr-stat-card">
        <div class="cr-stat-label">Listed Domains</div>
        <div class="cr-stat-value">${escHtml(uiFmtNum(st.uniqueDomains || rows.length))}</div>
      </div>
      <div class="cr-stat-card">
        <div class="cr-stat-label">Total Scans</div>
        <div class="cr-stat-value">${escHtml(uiFmtNum(st.totalScans || rows.length))}</div>
      </div>
      <div class="cr-stat-card">
        <div class="cr-stat-label">Average Score</div>
        <div class="cr-stat-value">${escHtml(Math.round(st.avgScore || computedAvg))}<span style="font-size:15px;font-weight:600;color:#64748B">/100</span></div>
      </div>
      <div class="cr-stat-card">
        <div class="cr-stat-label">llms.txt Adoption</div>
        <div class="cr-stat-value">${escHtml(Math.round(st.llmsReadyPct || computedLlms))}%</div>
      </div>
    </div>
  </div>
</section>

<section class="cr-section">
  <div class="cr-container">
    <div class="cr-card" style="padding:16px 20px;margin-bottom:18px;display:flex;gap:12px;align-items:center;flex-wrap:wrap">
      <input id="crDirSearch" type="search" class="cr-input" placeholder="Filter by domain..." style="max-width:300px">
      <select id="crDirGrade" class="cr-select" style="max-width:170px">
        <option value="">All grades</option>
        <option value="A">Grade A (90–100)</option>
        <option value="B">Grade B (80–89)</option>
        <option value="C">Grade C (60–79)</option>
        <option value="D">Grade D (50–59)</option>
        <option value="F">Grade F (&lt;50)</option>
      </select>
      <span id="crDirCount" class="cr-muted" style="font-size:13.5px;margin-left:auto">${escHtml(rows.length)} domains shown</span>
    </div>
    <div class="cr-table-wrap">
      <table class="cr-table">
        <thead>
          <tr>
            <th>Domain</th>
            <th>Score</th>
            <th>Grade</th>
            <th>llms.txt</th>
            <th>AI Bots Open</th>
            <th>Scanned</th>
            <th></th>
          </tr>
        </thead>
        <tbody id="crDirBody">${tableRowsHtml}</tbody>
      </table>
    </div>
    <div class="cr-cta-band cr-mt-4">
      <div>
        <h3>Missing your domain?</h3>
        <p>Run a free scan in seconds to add your site, inspect every crawler rule, and grab a live SVG badge.</p>
      </div>
      <a href="/#scanner" class="cr-btn cr-btn-emerald">Scan a Domain</a>
    </div>
  </div>
</section>`;

  const scriptJs = `
(function () {
  var q = document.getElementById('crDirSearch');
  var g = document.getElementById('crDirGrade');
  var cnt = document.getElementById('crDirCount');
  function apply() {
    var term = (q.value || '').trim().toLowerCase();
    var grade = (g.value || '').toUpperCase();
    var trs = document.querySelectorAll('tr[data-dir-row]');
    var visible = 0;
    for (var i = 0; i < trs.length; i++) {
      var d = (trs[i].getAttribute('data-domain') || '').toLowerCase();
      var gr = (trs[i].getAttribute('data-grade') || '').toUpperCase();
      var show = (!term || d.indexOf(term) !== -1) && (!grade || gr === grade);
      trs[i].classList.toggle('cr-hidden', !show);
      if (show) visible++;
    }
    if (cnt) cnt.textContent = visible + ' domains shown';
  }
  if (q) q.addEventListener('input', apply);
  if (g) g.addEventListener('change', apply);
})();
`;

  return crRenderLayout({
    baseUrl: safeBase,
    title: 'AI Search Readiness Directory — CiteReady',
    description: 'Browse public AI search (GEO) readiness scores, llms.txt adoption rates, and AI crawler status across benchmarked websites.',
    canonicalPath: '/directory',
    ogType: 'website',
    activeNav: 'directory',
    bodyHtml,
    scriptJs,
  });
}
