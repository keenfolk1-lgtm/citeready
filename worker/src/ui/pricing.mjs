/**
 * Pricing, dynamic Global & CIS checkout links, and interactive
 * "Check API Key & Manage Monitors" panel (/pricing).
 */

import {
  escAttr,
  escHtml,
  safeBaseUrl,
  safeEmailAddr,
  safeHttpUrl,
  uiLookupSetting,
} from './escape.mjs';
import { crRenderLayout } from './layout.mjs';

function crCheckoutBtn(rawUrl, label, cls) {
  const safe = safeHttpUrl(rawUrl, '');
  if (!safe || safe.startsWith('/')) return '';
  return `<a href="${escAttr(safe)}" target="_blank" rel="noopener noreferrer" class="cr-btn ${escAttr(cls)}" style="width:100%">${escHtml(label)}</a>`;
}

export function renderPricingPage({ baseUrl, settings = {} } = {}) {
  const safeBase = safeBaseUrl(baseUrl);
  const supportEmail = safeEmailAddr(uiLookupSetting(settings, ['support_email'], 'support@citeready.dev'));

  const proGlobal = uiLookupSetting(settings, [
    'checkout_url_pro_global',
    'checkout_pro_global_url',
    'pro_checkout_global',
    'lemonsqueezy_pro_url',
    'polar_pro_url',
    'stripe_pro_url',
  ]);
  const proCis = uiLookupSetting(settings, [
    'checkout_url_pro_cis',
    'checkout_pro_cis_url',
    'pro_checkout_cis',
    'lava_pro_url',
    'yookassa_pro_url',
    'tribute_pro_url',
  ]);
  const agencyGlobal = uiLookupSetting(settings, [
    'checkout_url_agency_global',
    'checkout_agency_global_url',
    'agency_checkout_global',
    'lemonsqueezy_agency_url',
    'polar_agency_url',
    'stripe_agency_url',
  ]);
  const agencyCis = uiLookupSetting(settings, [
    'checkout_url_agency_cis',
    'checkout_agency_cis_url',
    'agency_checkout_cis',
    'lava_agency_url',
    'yookassa_agency_url',
    'tribute_agency_url',
  ]);

  const proActions = [
    crCheckoutBtn(proGlobal, 'Subscribe Global (Card / PayPal)', 'cr-btn-primary'),
    crCheckoutBtn(proCis, 'Оплата из РФ / СНГ (RUB / Lava)', 'cr-btn-emerald'),
  ].filter(Boolean);

  const agencyActions = [
    crCheckoutBtn(agencyGlobal, 'Subscribe Agency Global', 'cr-btn-primary'),
    crCheckoutBtn(agencyCis, 'Оплата Agency из РФ / СНГ', 'cr-btn-emerald'),
  ].filter(Boolean);

  const fallbackNote = (tier) => `<div class="cr-alert cr-alert-info" style="margin-top:0;font-size:12.5px">
    Online checkout for <strong>${escHtml(tier)}</strong> is being finalized. Configure URLs in Admin or contact
    <a href="mailto:${escAttr(supportEmail)}">${escHtml(supportEmail)}</a> for instant API key activation.
  </div>`;

  const bodyHtml = `
<section class="cr-hero cr-hero-compact">
  <div class="cr-container">
    <div class="cr-eyebrow"><span class="cr-eyebrow-dot"></span><span>Simple Transparent Plans</span></div>
    <h1>Pricing for Builders, Teams &amp; Agencies</h1>
    <p class="cr-hero-sub" style="margin-bottom:0">
      Scan free anytime. Upgrade to unlock API keys for CLI, GitHub Actions &amp; MCP, Hosted <code>llms.txt</code> Auto-Sync CDN, and daily drift monitoring with webhook alerts.
    </p>
  </div>
</section>

<section class="cr-section">
  <div class="cr-container">
    <div class="cr-grid-3" style="align-items:stretch">
      <div class="cr-card" style="display:flex;flex-direction:column">
        <div style="margin-bottom:16px">
          <span class="cr-pill cr-pill-slate">Starter</span>
          <h2 style="margin:12px 0 4px;font-size:22px">Free</h2>
          <div style="display:flex;align-items:baseline;gap:4px;margin:8px 0">
            <span class="cr-price" style="font-size:40px;font-weight:800;letter-spacing:-0.04em">$0</span>
            <span class="cr-muted" style="font-size:14px">/ month</span>
          </div>
          <p class="cr-muted" style="margin:0;font-size:14px">Instant public audits and one-click manifest downloads.</p>
        </div>
        <ul style="padding-left:18px;margin:0 0 24px;color:#334155;font-size:14px;flex:1">
          <li style="margin-bottom:8px">5 live web scans per 24 hours</li>
          <li style="margin-bottom:8px">5-pillar score &amp; 7 AI crawler checks</li>
          <li style="margin-bottom:8px">Copy &amp; download <code>llms.txt</code>, <code>robots.txt</code>, JSON-LD</li>
          <li style="margin-bottom:8px">Public shareable report &amp; SVG badge</li>
          <li style="margin-bottom:8px">Zero signup required</li>
        </ul>
        <a href="/#scanner" class="cr-btn cr-btn-secondary" style="width:100%">Start Scanning Free</a>
      </div>

      <div class="cr-card cr-card-elevated" style="display:flex;flex-direction:column;border-color:rgba(79,70,229,0.4);box-shadow:0 18px 40px rgba(79,70,229,0.12)">
        <div style="margin-bottom:16px">
          <span class="cr-pill cr-pill-indigo">Most Popular</span>
          <h2 style="margin:12px 0 4px;font-size:22px">Pro</h2>
          <div style="display:flex;align-items:baseline;gap:4px;margin:8px 0">
            <span class="cr-price" style="font-size:40px;font-weight:800;letter-spacing:-0.04em;color:#4F46E5">$19</span>
            <span class="cr-muted" style="font-size:14px">/ month</span>
          </div>
          <p class="cr-muted" style="margin:0;font-size:14px">For SaaS products, dev tools, and indie founders shipping continuously.</p>
        </div>
        <ul style="padding-left:18px;margin:0 0 24px;color:#334155;font-size:14px;flex:1">
          <li style="margin-bottom:8px"><strong>500 API scans / month</strong> via Bearer key</li>
          <li style="margin-bottom:8px">CLI, GitHub Action &amp; MCP Server ready</li>
          <li style="margin-bottom:8px"><strong>Hosted llms.txt Auto-Sync CDN</strong></li>
          <li style="margin-bottom:8px">Daily drift monitors (up to 5 domains)</li>
          <li style="margin-bottom:8px">Instant webhook alerts on score drops</li>
          <li style="margin-bottom:8px">Global (MoR/Stripe) &amp; CIS billing</li>
        </ul>
        <div style="display:flex;flex-direction:column;gap:8px">
          ${proActions.length ? proActions.join('') : fallbackNote('Pro ($19/mo)')}
        </div>
      </div>

      <div class="cr-card" style="display:flex;flex-direction:column">
        <div style="margin-bottom:16px">
          <span class="cr-pill cr-pill-emerald">Teams &amp; Agencies</span>
          <h2 style="margin:12px 0 4px;font-size:22px">Agency</h2>
          <div style="display:flex;align-items:baseline;gap:4px;margin:8px 0">
            <span class="cr-price" style="font-size:40px;font-weight:800;letter-spacing:-0.04em">$49</span>
            <span class="cr-muted" style="font-size:14px">/ month</span>
          </div>
          <p class="cr-muted" style="margin:0;font-size:14px">For SEO/GEO agencies, consultancies, and multi-site portfolios.</p>
        </div>
        <ul style="padding-left:18px;margin:0 0 24px;color:#334155;font-size:14px;flex:1">
          <li style="margin-bottom:8px"><strong>2,500 API scans / month</strong></li>
          <li style="margin-bottom:8px">Up to 25 daily monitored client domains</li>
          <li style="margin-bottom:8px">Multi-domain Hosted <code>llms.txt</code> CDN</li>
          <li style="margin-bottom:8px">Bulk CLI outreach &amp; audit exports</li>
          <li style="margin-bottom:8px">Print-to-PDF client reports (<code>?print=1</code>)</li>
          <li style="margin-bottom:8px">Priority webhook routing &amp; support</li>
        </ul>
        <div style="display:flex;flex-direction:column;gap:8px">
          ${agencyActions.length ? agencyActions.join('') : fallbackNote('Agency ($49/mo)')}
        </div>
      </div>
    </div>

    <div class="cr-card cr-mt-4" style="background:#FFFFFF">
      <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:12px;flex-wrap:wrap;margin-bottom:14px">
        <div>
          <h2 class="cr-h2" style="font-size:21px;margin:0 0 4px">Check API Key &amp; Manage Monitors</h2>
          <p class="cr-muted" style="margin:0;font-size:14px">Paste your <code>cr_live_...</code> key to inspect monthly quota, create daily drift monitors, or grab your Hosted <code>llms.txt</code> CDN URL.</p>
        </div>
      </div>
      <form id="crKeyForm" style="display:flex;gap:10px;flex-wrap:wrap;align-items:center">
        <input id="crApiKeyInput" type="password" class="cr-input" placeholder="cr_live_..." style="max-width:420px;flex:1" autocomplete="off">
        <button type="submit" id="crKeyCheckBtn" class="cr-btn cr-btn-primary">Verify Key &amp; Load Monitors</button>
        <button type="button" id="crKeyClearBtn" class="cr-btn cr-btn-secondary cr-hidden">Clear</button>
      </form>
      <div id="crKeyError" class="cr-alert cr-alert-err cr-hidden" role="alert"></div>
      <div id="crKeyDashboard" class="cr-hidden cr-mt-4">
        <div class="cr-grid-4" id="crKeyStats" style="margin-bottom:20px"></div>
        <div class="cr-card" style="background:#F8FAFC;margin-bottom:20px">
          <h3 style="margin:0 0 12px;font-size:16px">Add New Drift Monitor &amp; Hosted llms.txt</h3>
          <form id="crMonitorForm" class="cr-grid-2" style="gap:12px;align-items:end">
            <div class="cr-field" style="margin:0">
              <label class="cr-label" for="crMonUrl">Website URL</label>
              <input id="crMonUrl" type="url" class="cr-input" placeholder="https://example.com" required>
            </div>
            <div class="cr-field" style="margin:0">
              <label class="cr-label" for="crMonSlug">Hosted CDN Slug (optional)</label>
              <input id="crMonSlug" type="text" class="cr-input" placeholder="my-saas">
            </div>
            <div class="cr-field" style="margin:0">
              <label class="cr-label" for="crMonWebhook">Alert Webhook URL (optional)</label>
              <input id="crMonWebhook" type="url" class="cr-input" placeholder="https://hooks.slack.com/...">
            </div>
            <div class="cr-field" style="margin:0;display:flex;gap:12px;align-items:end">
              <div style="width:120px">
                <label class="cr-label" for="crMonThresh">Threshold</label>
                <input id="crMonThresh" type="number" min="1" max="100" value="75" class="cr-input">
              </div>
              <label style="display:flex;align-items:center;gap:6px;font-size:13px;font-weight:600;padding-bottom:10px;cursor:pointer">
                <input id="crMonHost" type="checkbox" checked> Host llms.txt
              </label>
              <button type="submit" id="crMonAddBtn" class="cr-btn cr-btn-emerald">Create</button>
            </div>
          </form>
          <div id="crMonMsg" class="cr-alert cr-alert-ok cr-hidden"></div>
        </div>
        <div class="cr-table-wrap">
          <table class="cr-table">
            <thead>
              <tr>
                <th>Domain</th>
                <th>Hosted CDN</th>
                <th>Last Score</th>
                <th>Threshold</th>
                <th>Status</th>
                <th></th>
              </tr>
            </thead>
            <tbody id="crMonitorsBody"></tbody>
          </table>
        </div>
      </div>
    </div>

    <div class="cr-grid-2 cr-mt-4">
      <div class="cr-card">
        <h3>Payment methods &amp; instant activation</h3>
        <p style="margin:0;color:#475569;font-size:14px">
          Global customers check out via LemonSqueezy, Polar.sh, or Stripe (Merchant of Record / card / Apple Pay). CIS customers can pay smoothly via Lava.top or YooKassa. API keys are provisioned automatically upon webhook confirmation.
        </p>
      </div>
      <div class="cr-card">
        <h3>Cancel anytime &amp; 14-day refund policy</h3>
        <p style="margin:0;color:#475569;font-size:14px">
          There are no long-term lock-ins. Canceling stops future renewals and revokes the API key at the end of billing. See our <a href="/refund">Refund Policy</a> and <a href="/terms">Terms of Service</a> for complete details.
        </p>
      </div>
    </div>
  </div>
</section>`;

  const scriptJs = `
(function () {
  var activeKey = '';
  var keyForm = document.getElementById('crKeyForm');
  var keyInput = document.getElementById('crApiKeyInput');
  var clearBtn = document.getElementById('crKeyClearBtn');
  var errEl = document.getElementById('crKeyError');
  var dashEl = document.getElementById('crKeyDashboard');
  var statsEl = document.getElementById('crKeyStats');
  var bodyEl = document.getElementById('crMonitorsBody');
  var monForm = document.getElementById('crMonitorForm');
  var monMsg = document.getElementById('crMonMsg');

  function esc(v) {
    return String(v == null ? '' : v)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function showErr(msg) {
    errEl.textContent = msg;
    errEl.classList.remove('cr-hidden');
  }
  function hideErr() { errEl.classList.add('cr-hidden'); }
  function authHeaders() {
    return { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + activeKey };
  }

  async function loadDashboard() {
    hideErr();
    try {
      var meRes = await fetch('/api/v1/me', { headers: authHeaders() });
      var meData = await meRes.json().catch(function () { return {}; });
      if (!meRes.ok) {
        dashEl.classList.add('cr-hidden');
        showErr(meData.error || ('Invalid API key (HTTP ' + meRes.status + ')'));
        return;
      }
      var plan = meData.plan || (meData.key && meData.key.plan) || 'pro';
      var status = meData.status || (meData.key && meData.key.status) || 'active';
      var used = meData.used_this_month ?? meData.usedThisMonth ?? 0;
      var limit = meData.monthly_limit ?? meData.monthlyLimit ?? 500;
      var prefix = meData.key_prefix || meData.keyPrefix || activeKey.slice(0, 12);

      statsEl.innerHTML =
        '<div class="cr-stat-card" style="box-shadow:none"><div class="cr-stat-label">Plan</div><div class="cr-stat-value" style="font-size:22px;text-transform:capitalize">' + esc(plan) + '</div></div>'
        + '<div class="cr-stat-card" style="box-shadow:none"><div class="cr-stat-label">Status</div><div class="cr-stat-value" style="font-size:22px;text-transform:capitalize">' + esc(status) + '</div></div>'
        + '<div class="cr-stat-card" style="box-shadow:none"><div class="cr-stat-label">Monthly Quota</div><div class="cr-stat-value" style="font-size:22px">' + esc(used) + ' / ' + esc(limit) + '</div></div>'
        + '<div class="cr-stat-card" style="box-shadow:none"><div class="cr-stat-label">Key Prefix</div><div class="cr-stat-value" style="font-size:16px">' + esc(prefix) + '...</div></div>';

      var monRes = await fetch('/api/v1/monitors', { headers: authHeaders() });
      var monData = await monRes.json().catch(function () { return {}; });
      var list = Array.isArray(monData) ? monData : (monData.monitors || []);
      if (!list.length) {
        bodyEl.innerHTML = '<tr><td colspan="6" style="text-align:center;color:#64748B;padding:24px">No monitors created yet. Add your first domain above.</td></tr>';
      } else {
        bodyEl.innerHTML = list.map(function (m) {
          var slug = m.slug || '';
          var hostedLink = (m.host_llms_txt || m.hostLlmsTxt) && slug
            ? '<a href="/hosted/' + encodeURIComponent(slug) + '/llms.txt" target="_blank" rel="noopener">/hosted/' + esc(slug) + '/llms.txt</a>'
            : '<span class="cr-muted">Disabled</span>';
          return '<tr>'
            + '<td><strong>' + esc(m.domain || m.url) + '</strong></td>'
            + '<td>' + hostedLink + '</td>'
            + '<td>' + esc(m.last_score ?? m.lastScore ?? '—') + '</td>'
            + '<td>' + esc(m.alert_threshold ?? m.alertThreshold ?? 75) + '</td>'
            + '<td><span class="cr-pill ' + (m.status === 'active' ? 'cr-pill-emerald' : 'cr-pill-slate') + '">' + esc(m.status || 'active') + '</span></td>'
            + '<td><button type="button" class="cr-btn cr-btn-danger cr-btn-sm" data-del-mon="' + esc(m.id) + '">Remove</button></td>'
            + '</tr>';
        }).join('');
      }
      dashEl.classList.remove('cr-hidden');
      clearBtn.classList.remove('cr-hidden');
    } catch (e) {
      showErr('Network error while checking API key.');
    }
  }

  keyForm.addEventListener('submit', function (ev) {
    ev.preventDefault();
    activeKey = (keyInput.value || '').trim();
    if (!activeKey) { showErr('Please paste your API key.'); return; }
    loadDashboard();
  });

  clearBtn.addEventListener('click', function () {
    activeKey = '';
    keyInput.value = '';
    dashEl.classList.add('cr-hidden');
    clearBtn.classList.add('cr-hidden');
    hideErr();
  });

  monForm.addEventListener('submit', async function (ev) {
    ev.preventDefault();
    monMsg.classList.add('cr-hidden');
    var payload = {
      url: document.getElementById('crMonUrl').value.trim(),
      slug: document.getElementById('crMonSlug').value.trim() || undefined,
      webhookUrl: document.getElementById('crMonWebhook').value.trim() || undefined,
      alertThreshold: Number(document.getElementById('crMonThresh').value) || 75,
      hostLlmsTxt: document.getElementById('crMonHost').checked
    };
    try {
      var res = await fetch('/api/v1/monitors', {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify(payload)
      });
      var data = await res.json().catch(function () { return {}; });
      if (!res.ok) {
        monMsg.className = 'cr-alert cr-alert-err';
        monMsg.textContent = data.error || ('Failed to create monitor (HTTP ' + res.status + ')');
        monMsg.classList.remove('cr-hidden');
        return;
      }
      monMsg.className = 'cr-alert cr-alert-ok';
      monMsg.textContent = 'Monitor created! Refreshing list...';
      monMsg.classList.remove('cr-hidden');
      monForm.reset();
      document.getElementById('crMonThresh').value = '75';
      document.getElementById('crMonHost').checked = true;
      loadDashboard();
    } catch (e) {
      monMsg.className = 'cr-alert cr-alert-err';
      monMsg.textContent = 'Network error creating monitor.';
      monMsg.classList.remove('cr-hidden');
    }
  });

  bodyEl.addEventListener('click', async function (ev) {
    var btn = ev.target.closest('button[data-del-mon]');
    if (!btn) return;
    var id = btn.getAttribute('data-del-mon');
    if (!id) return;
    btn.disabled = true;
    try {
      var res = await fetch('/api/v1/monitors/' + encodeURIComponent(id), {
        method: 'DELETE',
        headers: authHeaders()
      });
      if (res.ok) loadDashboard();
      else btn.disabled = false;
    } catch (e) {
      btn.disabled = false;
    }
  });
})();
`;

  return crRenderLayout({
    baseUrl: safeBase,
    title: 'Pricing, API Keys & Hosted llms.txt CDN — CiteReady',
    description: 'Free, Pro ($19/mo), and Agency ($49/mo) plans for AI search readiness monitoring, Hosted llms.txt CDN, API keys, and webhook drift alerts.',
    canonicalPath: '/pricing',
    ogType: 'website',
    activeNav: 'pricing',
    bodyHtml,
    scriptJs,
  });
}
