/**
 * Operator Admin Console (/admin).
 * Security: NEVER embeds any token or secret in HTML. Operator enters X-Admin-Token,
 * which is stored solely in sessionStorage on the client browser.
 */

import { safeBaseUrl } from './escape.mjs';
import { crRenderLayout } from './layout.mjs';

export function renderAdminPage({ baseUrl } = {}) {
  const safeBase = safeBaseUrl(baseUrl);

  const bodyHtml = `
<section class="cr-hero cr-hero-compact">
  <div class="cr-container">
    <div class="cr-eyebrow"><span class="cr-eyebrow-dot"></span><span>Operator Console</span></div>
    <h1>CiteReady Admin</h1>
    <p class="cr-hero-sub" style="margin-bottom:0">
      Manage checkout settings, API keys, webhook event tests, and scheduled drift-monitoring runs.
    </p>
  </div>
</section>

<section class="cr-section">
  <div class="cr-container">
    <div id="crAdmLoginCard" class="cr-card cr-card-elevated" style="max-width:480px;margin:0 auto">
      <h2 style="margin:0 0 8px;font-size:20px">Operator Sign-In</h2>
      <p class="cr-muted" style="margin:0 0 16px;font-size:14px">Enter your <code>ADMIN_TOKEN</code>. It is kept only in browser <code>sessionStorage</code> and sent via <code>X-Admin-Token</code>.</p>
      <form id="crAdmLoginForm">
        <div class="cr-field">
          <label class="cr-label" for="crAdmTokenInput">Admin Token</label>
          <input id="crAdmTokenInput" type="password" class="cr-input" placeholder="Paste ADMIN_TOKEN..." required autocomplete="off">
        </div>
        <button type="submit" class="cr-btn cr-btn-primary" style="width:100%">Unlock Admin Console</button>
      </form>
      <div id="crAdmLoginErr" class="cr-alert cr-alert-err cr-hidden" role="alert"></div>
    </div>

    <div id="crAdmApp" class="cr-hidden">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;margin-bottom:20px">
        <div class="cr-flex-row">
          <button type="button" id="crAdmRefreshBtn" class="cr-btn cr-btn-secondary cr-btn-sm">Refresh Overview</button>
          <button type="button" id="crAdmCronBtn" class="cr-btn cr-btn-emerald cr-btn-sm">Run Cron Now</button>
        </div>
        <button type="button" id="crAdmLogoutBtn" class="cr-btn cr-btn-danger cr-btn-sm">Sign Out</button>
      </div>
      <div id="crAdmBanner" class="cr-alert cr-alert-info cr-hidden" role="status" style="margin-top:0;margin-bottom:18px"></div>

      <div class="cr-grid-4" id="crAdmKpis" style="margin-bottom:24px"></div>

      <div class="cr-grid-2" style="gap:20px;align-items:start;margin-bottom:24px">
        <div class="cr-card">
          <h2 class="cr-h2" style="font-size:19px;margin-bottom:12px">Settings &amp; Checkout URLs</h2>
          <form id="crAdmSettingsForm">
            <div id="crAdmSettingsFields"></div>
            <button type="submit" class="cr-btn cr-btn-primary cr-btn-sm">Save Settings</button>
          </form>
        </div>

        <div style="display:flex;flex-direction:column;gap:20px">
          <div class="cr-card">
            <h2 class="cr-h2" style="font-size:19px;margin-bottom:12px">Generate API Key</h2>
            <form id="crAdmKeyForm">
              <div class="cr-field">
                <label class="cr-label" for="crAdmKeyEmail">Customer Email</label>
                <input id="crAdmKeyEmail" type="email" class="cr-input" placeholder="buyer@company.com" required>
              </div>
              <div class="cr-grid-2" style="gap:10px">
                <div class="cr-field">
                  <label class="cr-label" for="crAdmKeyPlan">Plan</label>
                  <select id="crAdmKeyPlan" class="cr-select">
                    <option value="pro">Pro (500/mo)</option>
                    <option value="agency">Agency (2500/mo)</option>
                  </select>
                </div>
                <div class="cr-field">
                  <label class="cr-label" for="crAdmKeyLimit">Plan Monthly Limit (auto)</label>
                  <input id="crAdmKeyLimit" type="text" value="500" class="cr-input" readonly style="background:#F8FAFC;color:#475569">
                </div>
              </div>
              <button type="submit" class="cr-btn cr-btn-emerald cr-btn-sm">Create API Key</button>
            </form>
            <div id="crAdmNewKeyBox" class="cr-alert cr-alert-ok cr-hidden" style="word-break:break-all"></div>
          </div>

          <div class="cr-card">
            <h2 class="cr-h2" style="font-size:19px;margin-bottom:12px">Test Billing Webhook</h2>
            <form id="crAdmHookForm">
              <div class="cr-grid-2" style="gap:10px">
                <div class="cr-field">
                  <label class="cr-label" for="crAdmHookProvider">Provider</label>
                  <select id="crAdmHookProvider" class="cr-select">
                    <option value="lemonsqueezy">lemonsqueezy</option>
                    <option value="polar">polar</option>
                    <option value="stripe">stripe</option>
                    <option value="lava">lava</option>
                    <option value="yookassa">yookassa</option>
                    <option value="tribute">tribute</option>
                  </select>
                </div>
                <div class="cr-field">
                  <label class="cr-label" for="crAdmHookEvent">Event Type</label>
                  <select id="crAdmHookEvent" class="cr-select">
                    <option value="subscription_created">subscription_created</option>
                    <option value="subscription_updated">subscription_updated</option>
                    <option value="subscription_cancelled">subscription_cancelled</option>
                    <option value="refund">refund</option>
                  </select>
                </div>
              </div>
              <div class="cr-grid-2" style="gap:10px">
                <div class="cr-field">
                  <label class="cr-label" for="crAdmHookEmail">Email</label>
                  <input id="crAdmHookEmail" type="email" class="cr-input" placeholder="test@example.com" required>
                </div>
                <div class="cr-field">
                  <label class="cr-label" for="crAdmHookPlan">Plan</label>
                  <select id="crAdmHookPlan" class="cr-select">
                    <option value="pro">pro</option>
                    <option value="agency">agency</option>
                  </select>
                </div>
              </div>
              <button type="submit" class="cr-btn cr-btn-secondary cr-btn-sm">Simulate Webhook</button>
            </form>
          </div>
        </div>
      </div>

      <div class="cr-card" style="margin-bottom:24px">
        <h2 class="cr-h2" style="font-size:19px;margin-bottom:12px">API Keys</h2>
        <div class="cr-table-wrap">
          <table class="cr-table">
            <thead><tr><th>Prefix</th><th>Email</th><th>Plan</th><th>Usage</th><th>Status</th><th></th></tr></thead>
            <tbody id="crAdmKeysBody"></tbody>
          </table>
        </div>
      </div>

      <div class="cr-card">
        <h2 class="cr-h2" style="font-size:19px;margin-bottom:12px">Recent Webhook Events</h2>
        <div class="cr-table-wrap">
          <table class="cr-table">
            <thead><tr><th>Provider</th><th>Event</th><th>Status</th><th>Summary</th><th>Processed</th></tr></thead>
            <tbody id="crAdmEventsBody"></tbody>
          </table>
        </div>
      </div>
    </div>
  </div>
</section>`;

  const scriptJs = `
(function () {
  var STORE_KEY = 'cr_admin_token';
  var loginCard = document.getElementById('crAdmLoginCard');
  var loginForm = document.getElementById('crAdmLoginForm');
  var loginInput = document.getElementById('crAdmTokenInput');
  var loginErr = document.getElementById('crAdmLoginErr');
  var appEl = document.getElementById('crAdmApp');
  var bannerEl = document.getElementById('crAdmBanner');
  var kpisEl = document.getElementById('crAdmKpis');
  var settingsFieldsEl = document.getElementById('crAdmSettingsFields');
  var keysBodyEl = document.getElementById('crAdmKeysBody');
  var eventsBodyEl = document.getElementById('crAdmEventsBody');
  var newKeyBox = document.getElementById('crAdmNewKeyBox');

  var CANONICAL_KEYS = [
    { key: 'support_email', label: 'Support Email' },
    { key: 'brand_tagline', label: 'Brand Tagline' },
    { key: 'checkout_url_pro_global', label: 'Pro Global Checkout URL (LemonSqueezy / Polar / Stripe)' },
    { key: 'checkout_url_pro_cis', label: 'Pro CIS Checkout URL (Lava.top / YooKassa / Tribute)' },
    { key: 'checkout_url_agency_global', label: 'Agency Global Checkout URL' },
    { key: 'checkout_url_agency_cis', label: 'Agency CIS Checkout URL' },
    { key: 'announcement_banner', label: 'Optional Homepage Banner Text' },
    { key: 'anon_daily_cap', label: 'Global Anon Daily Scan Cap (default 1500)' },
    { key: 'require_turnstile_all', label: 'Force Turnstile on CLI/API anon scans (true/false)' }
  ];

  function esc(v) {
    return String(v == null ? '' : v)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function getToken() {
    try { return sessionStorage.getItem(STORE_KEY) || ''; } catch (e) { return ''; }
  }
  function setToken(t) {
    try {
      if (t) sessionStorage.setItem(STORE_KEY, t);
      else sessionStorage.removeItem(STORE_KEY);
    } catch (e) {}
  }
  function hdrs() {
    return { 'Content-Type': 'application/json', 'X-Admin-Token': getToken() };
  }
  function showBanner(msg, type) {
    bannerEl.className = 'cr-alert ' + (type === 'err' ? 'cr-alert-err' : (type === 'ok' ? 'cr-alert-ok' : 'cr-alert-info'));
    bannerEl.textContent = msg;
    bannerEl.classList.remove('cr-hidden');
  }

  async function loadOverview() {
    var tok = getToken();
    if (!tok) {
      appEl.classList.add('cr-hidden');
      loginCard.classList.remove('cr-hidden');
      return;
    }
    try {
      var res = await fetch('/api/admin/overview', { headers: hdrs() });
      var data = await res.json().catch(function () { return {}; });
      if (!res.ok) {
        setToken('');
        appEl.classList.add('cr-hidden');
        loginCard.classList.remove('cr-hidden');
        loginErr.textContent = data.error || ('Unauthorized (HTTP ' + res.status + ')');
        loginErr.classList.remove('cr-hidden');
        return;
      }
      loginErr.classList.add('cr-hidden');
      loginCard.classList.add('cr-hidden');
      appEl.classList.remove('cr-hidden');

      var stats = data.stats || {};
      var keys = Array.isArray(data.apiKeys || data.api_keys || data.keys) ? (data.apiKeys || data.api_keys || data.keys) : [];
      var events = Array.isArray(data.webhookEvents || data.webhook_events || data.events) ? (data.webhookEvents || data.webhook_events || data.events) : [];
      var settings = data.settings && typeof data.settings === 'object' ? data.settings : {};

      kpisEl.innerHTML =
        '<div class="cr-stat-card" style="box-shadow:none"><div class="cr-stat-label">Total Scans</div><div class="cr-stat-value">' + esc(stats.totalScans ?? stats.total_scans ?? 0) + '</div></div>'
        + '<div class="cr-stat-card" style="box-shadow:none"><div class="cr-stat-label">Unique Domains</div><div class="cr-stat-value">' + esc(stats.uniqueDomains ?? stats.unique_domains ?? 0) + '</div></div>'
        + '<div class="cr-stat-card" style="box-shadow:none"><div class="cr-stat-label">Active Keys</div><div class="cr-stat-value">' + esc(stats.activeKeys ?? stats.active_keys ?? keys.filter(function (k) { return k.status === 'active'; }).length) + '</div></div>'
        + '<div class="cr-stat-card" style="box-shadow:none"><div class="cr-stat-label">Active Monitors</div><div class="cr-stat-value">' + esc(stats.activeMonitors ?? stats.active_monitors ?? 0) + '</div></div>';

      var seen = {};
      var fieldsHtml = CANONICAL_KEYS.map(function (c) {
        seen[c.key] = true;
        return '<div class="cr-field"><label class="cr-label" for="set-' + esc(c.key) + '">' + esc(c.label) + '</label>'
          + '<input id="set-' + esc(c.key) + '" data-setting-key="' + esc(c.key) + '" type="text" class="cr-input" value="' + esc(settings[c.key] || '') + '"></div>';
      }).join('');
      Object.keys(settings).forEach(function (k) {
        if (seen[k]) return;
        fieldsHtml += '<div class="cr-field"><label class="cr-label" for="set-' + esc(k) + '">' + esc(k) + '</label>'
          + '<input id="set-' + esc(k) + '" data-setting-key="' + esc(k) + '" type="text" class="cr-input" value="' + esc(settings[k] || '') + '"></div>';
      });
      settingsFieldsEl.innerHTML = fieldsHtml;

      keysBodyEl.innerHTML = keys.length ? keys.map(function (k) {
        var isActive = k.status === 'active';
        return '<tr>'
          + '<td><strong>' + esc(k.key_prefix || k.keyPrefix || 'cr_live_') + '</strong></td>'
          + '<td>' + esc(k.email || '—') + '</td>'
          + '<td style="text-transform:capitalize">' + esc(k.plan || '—') + '</td>'
          + '<td>' + esc(k.used_this_month ?? k.usedThisMonth ?? 0) + ' / ' + esc(k.monthly_limit ?? k.monthlyLimit ?? 0) + '</td>'
          + '<td><span class="cr-pill ' + (isActive ? 'cr-pill-emerald' : 'cr-pill-rose') + '">' + esc(k.status || 'unknown') + '</span></td>'
          + '<td>' + (isActive ? '<button type="button" class="cr-btn cr-btn-danger cr-btn-sm" data-revoke-hash="' + esc(k.key_hash || k.keyHash || '') + '" data-revoke-prefix="' + esc(k.key_prefix || k.keyPrefix || '') + '">Revoke</button>' : '') + '</td>'
          + '</tr>';
      }).join('') : '<tr><td colspan="6" style="text-align:center;color:#64748B;padding:20px">No API keys issued yet.</td></tr>';

      eventsBodyEl.innerHTML = events.length ? events.map(function (ev) {
        return '<tr>'
          + '<td>' + esc(ev.provider || '') + '</td>'
          + '<td>' + esc(ev.event_type || ev.eventType || '') + '</td>'
          + '<td><span class="cr-pill cr-pill-slate">' + esc(ev.status || '') + '</span></td>'
          + '<td style="max-width:260px;overflow:hidden;text-overflow:ellipsis">' + esc(ev.payload_summary || ev.payloadSummary || '') + '</td>'
          + '<td class="cr-muted">' + esc(String(ev.processed_at || ev.processedAt || '').slice(0, 19)) + '</td>'
          + '</tr>';
      }).join('') : '<tr><td colspan="5" style="text-align:center;color:#64748B;padding:20px">No webhook events recorded yet.</td></tr>';
    } catch (e) {
      showBanner('Network error contacting /api/admin/overview', 'err');
    }
  }

  loginForm.addEventListener('submit', function (ev) {
    ev.preventDefault();
    var t = loginInput.value.trim();
    if (!t) return;
    setToken(t);
    loginInput.value = '';
    loadOverview();
  });

  document.getElementById('crAdmLogoutBtn').addEventListener('click', function () {
    setToken('');
    newKeyBox.classList.add('cr-hidden');
    loadOverview();
  });

  document.getElementById('crAdmRefreshBtn').addEventListener('click', loadOverview);

  document.getElementById('crAdmCronBtn').addEventListener('click', async function () {
    showBanner('Triggering manual cron scan...', 'info');
    try {
      var res = await fetch('/api/admin/run-cron', { method: 'POST', headers: hdrs() });
      var data = await res.json().catch(function () { return {}; });
      showBanner(res.ok ? ('Cron finished: ' + JSON.stringify(data)) : (data.error || 'Cron failed'), res.ok ? 'ok' : 'err');
      if (res.ok) loadOverview();
    } catch (e) { showBanner('Network error triggering cron.', 'err'); }
  });

  document.getElementById('crAdmSettingsForm').addEventListener('submit', async function (ev) {
    ev.preventDefault();
    var map = {};
    var inputs = settingsFieldsEl.querySelectorAll('[data-setting-key]');
    for (var i = 0; i < inputs.length; i++) {
      map[inputs[i].getAttribute('data-setting-key')] = inputs[i].value.trim();
    }
    try {
      var res = await fetch('/api/admin/settings', {
        method: 'POST',
        headers: hdrs(),
        body: JSON.stringify({ settings: map })
      });
      var data = await res.json().catch(function () { return {}; });
      showBanner(res.ok ? 'Settings saved successfully.' : (data.error || 'Failed to save settings'), res.ok ? 'ok' : 'err');
      if (res.ok) loadOverview();
    } catch (e) { showBanner('Network error saving settings.', 'err'); }
  });

  document.getElementById('crAdmKeyPlan').addEventListener('change', function () {
    document.getElementById('crAdmKeyLimit').value = this.value === 'agency' ? '2500' : '500';
  });

  document.getElementById('crAdmKeyForm').addEventListener('submit', async function (ev) {
    ev.preventDefault();
    var payload = {
      email: document.getElementById('crAdmKeyEmail').value.trim(),
      plan: document.getElementById('crAdmKeyPlan').value
    };
    try {
      var res = await fetch('/api/admin/keys', {
        method: 'POST',
        headers: hdrs(),
        body: JSON.stringify(payload)
      });
      var data = await res.json().catch(function () { return {}; });
      if (!res.ok) { showBanner(data.error || 'Failed to create key', 'err'); return; }
      var plain = data.apiKey || data.api_key || data.key || '';
      newKeyBox.innerHTML = '<strong>New API Key (copy once — never shown again):</strong><br>' + esc(plain);
      newKeyBox.classList.remove('cr-hidden');
      loadOverview();
    } catch (e) { showBanner('Network error creating key.', 'err'); }
  });

  keysBodyEl.addEventListener('click', async function (ev) {
    var btn = ev.target.closest('button[data-revoke-hash]');
    if (!btn) return;
    btn.disabled = true;
    try {
      var res = await fetch('/api/admin/keys/revoke', {
        method: 'POST',
        headers: hdrs(),
        body: JSON.stringify({
          keyHash: btn.getAttribute('data-revoke-hash') || undefined,
          keyPrefix: btn.getAttribute('data-revoke-prefix') || undefined
        })
      });
      var data = await res.json().catch(function () { return {}; });
      showBanner(res.ok ? 'API key revoked.' : (data.error || 'Revoke failed'), res.ok ? 'ok' : 'err');
      loadOverview();
    } catch (e) { btn.disabled = false; showBanner('Network error revoking key.', 'err'); }
  });

  document.getElementById('crAdmHookForm').addEventListener('submit', async function (ev) {
    ev.preventDefault();
    var payload = {
      provider: document.getElementById('crAdmHookProvider').value,
      event_type: document.getElementById('crAdmHookEvent').value,
      email: document.getElementById('crAdmHookEmail').value.trim(),
      plan: document.getElementById('crAdmHookPlan').value
    };
    try {
      var res = await fetch('/api/admin/test-webhook', {
        method: 'POST',
        headers: hdrs(),
        body: JSON.stringify(payload)
      });
      var data = await res.json().catch(function () { return {}; });
      showBanner(res.ok ? ('Webhook test OK: ' + JSON.stringify(data)) : (data.error || 'Webhook test failed'), res.ok ? 'ok' : 'err');
      if (res.ok) loadOverview();
    } catch (e) { showBanner('Network error simulating webhook.', 'err'); }
  });

  if (getToken()) loadOverview();
})();
`;

  return crRenderLayout({
    baseUrl: safeBase,
    title: 'Admin Console — CiteReady',
    description: 'Operator administration console for CiteReady.',
    canonicalPath: '/admin',
    noIndex: true,
    bodyHtml,
    scriptJs,
  });
}
