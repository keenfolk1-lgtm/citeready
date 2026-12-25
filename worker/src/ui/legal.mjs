/**
 * Trust & Legal pages (/terms, /privacy, /refund, /compliance).
 * Returns null for unknown kinds.
 */

import { escAttr, escHtml, safeBaseUrl, safeEmailAddr } from './escape.mjs';
import { crRenderLayout } from './layout.mjs';

const CR_LEGAL_PAGES = {
  terms: {
    title: 'Terms of Service — CiteReady',
    heading: 'Terms of Service',
    description: 'Terms governing use of the CiteReady AI Search readiness scanner, API, Hosted llms.txt CDN, and monitoring service.',
    render: (email, safeBase) => `
<p><strong>Effective Date:</strong> December 2026</p>
<p>By accessing or using CiteReady (${escHtml(safeBase)}), its public web scanner, REST API, CLI, GitHub Action, MCP server, or Hosted <code>llms.txt</code> CDN, you agree to these Terms of Service.</p>
<h2>1. Permitted Use</h2>
<p>CiteReady is a B2B developer and SEO infrastructure tool designed to audit publicly accessible websites. You may submit only public URLs you own, manage, or are authorized to evaluate for search readiness and interoperability.</p>
<h2>2. Prohibited Activities</h2>
<ul>
  <li>Do not attempt to scan internal, private, localhost, or cloud metadata network endpoints.</li>
  <li>Do not bypass rate limits, authentication headers, or abuse API quotas.</li>
  <li>Do not use CiteReady for denial-of-service traffic, credential scraping, or unauthorized intrusion testing.</li>
</ul>
<h2>3. API Keys &amp; Paid Subscriptions</h2>
<p>Paid Pro and Agency plans grant non-transferable API keys scoped to monthly scan quotas and monitor limits. API keys may be revoked immediately if a subscription is canceled, refunded, or misused. Billing is processed via authorized payment providers (e.g., LemonSqueezy, Polar.sh, Stripe, Lava.top, or YooKassa).</p>
<h2>4. Disclaimer &amp; Liability</h2>
<p>Readiness scores and generated artifacts (<code>llms.txt</code>, <code>robots.txt</code>, JSON-LD) are provided “as is” for informational and optimization purposes. Third-party AI search engines control their own indexing and citation algorithms. To the maximum extent permitted by law, CiteReady’s total liability is limited to the fees paid in the preceding 3 months.</p>
<h2>5. Contact</h2>
<p>Questions about these Terms can be sent to <a href="mailto:${escAttr(email)}">${escHtml(email)}</a>.</p>`,
  },

  privacy: {
    title: 'Privacy Policy — CiteReady',
    heading: 'Privacy Policy',
    description: 'How CiteReady processes scanned public URLs, API key hashes, billing metadata, and zero personal data harvesting.',
    render: (email) => `
<p><strong>Effective Date:</strong> December 2026</p>
<p>CiteReady is built on data minimization. We do not sell personal data, operate third-party advertising trackers, or harvest personal profiles from scanned websites.</p>
<h2>1. Data We Process</h2>
<ul>
  <li><strong>Public Scan Results:</strong> Public domain names, URLs, HTTP headers, SEO metadata, robots.txt directives, readiness scores, and generated artifacts.</li>
  <li><strong>Subscriber Accounts:</strong> Email address supplied at checkout, plan tier, subscription status, and monthly API usage counts.</li>
  <li><strong>Hashed API Keys:</strong> API keys are stored solely as SHA-256 cryptographic hashes—plaintext keys are shown only once at creation.</li>
  <li><strong>Rate Limiting:</strong> Temporary hashed or ephemeral IP-based counters may be held in edge KV storage solely to prevent abuse (TTL 24 hours).</li>
</ul>
<h2>2. Public Directory Visibility</h2>
<p>Scans initiated through the public homepage scanner may appear in the public directory (<code>/directory</code>) and at <code>/r/&lt;domain&gt;</code>. Site owners can opt out of future scans at any time via <code>robots.txt</code>.</p>
<h2>3. Data Retention &amp; Deletion</h2>
<p>To request removal of a cached public report or subscriber account record, email <a href="mailto:${escAttr(email)}">${escHtml(email)}</a> with the relevant domain or account email.</p>`,
  },

  refund: {
    title: 'Refund Policy — CiteReady',
    heading: 'Refund Policy',
    description: 'Transparent 14-day refund policy, subscription cancellation instructions, and billing support for CiteReady Pro and Agency plans.',
    render: (email) => `
<p><strong>Effective Date:</strong> December 2026</p>
<p>We want you to be confident subscribing to CiteReady Pro or Agency.</p>
<h2>1. 14-Day Refund Window</h2>
<p>If you are unsatisfied with a new Pro or Agency subscription, request a full refund within <strong>14 calendar days</strong> of your initial payment by emailing <a href="mailto:${escAttr(email)}">${escHtml(email)}</a> with your checkout email and provider receipt ID.</p>
<h2>2. Cancellations</h2>
<p>You may cancel your subscription at any time through your payment provider’s customer portal (LemonSqueezy, Polar.sh, Stripe, Lava.top, or YooKassa) or by contacting support. Cancellation stops all future renewals immediately. Upon expiration or refund, associated API keys and Hosted <code>llms.txt</code> CDN endpoints are automatically deactivated.</p>
<h2>3. Exceptions</h2>
<p>Refunds may be declined for accounts exhibiting severe quota abuse, automated spamming, or violations of our <a href="/terms">Terms of Service</a>.</p>`,
  },

  compliance: {
    title: 'Bot Compliance & Opt-Out — CiteReadyBot/1.0',
    heading: 'Bot Compliance & Opt-Out Policy',
    description: 'Technical identification, rate limiting, SSRF safeguards, and robots.txt opt-out instructions for CiteReadyBot/1.0.',
    render: (email, safeBase) => `
<p>CiteReady operates an honest, on-demand public web auditing bot designed to help site owners improve AI search visibility and manifest hygiene.</p>
<h2>1. Bot Identification</h2>
<div class="cr-code-wrap" style="margin:14px 0">
  <div class="cr-code-toolbar"><span>HTTP User-Agent Header</span></div>
  <pre class="cr-pre"><code>CiteReadyBot/1.0 (+${escHtml(safeBase)}/compliance)</code></pre>
</div>
<h2>2. How to Opt Out via robots.txt</h2>
<p>CiteReady checks <code>/robots.txt</code> on every scan. To prevent CiteReady from auditing your website, add the following lines to your site root:</p>
<div class="cr-code-wrap" style="margin:14px 0">
  <div class="cr-code-toolbar"><span>Opt-out directive</span></div>
  <pre class="cr-pre"><code>User-agent: CiteReadyBot
Disallow: /</code></pre>
</div>
<h2>3. Technical Safeguards</h2>
<ul>
  <li><strong>On-demand &amp; low volume:</strong> Fetches only the homepage plus <code>robots.txt</code>, <code>sitemap.xml</code>, <code>llms.txt</code>, and <code>llms-full.txt</code>.</li>
  <li><strong>Strict response caps:</strong> Enforces timeouts (6s main HTML / 4s auxiliary files) and byte caps (512 KB HTML / 128 KB auxiliary files).</li>
  <li><strong>SSRF protection:</strong> Strictly blocks private IPv4/IPv6 ranges, loopback, link-local, and cloud metadata addresses.</li>
  <li><strong>No authentication bypass:</strong> Never submits forms, executes third-party JavaScript, or accesses password-protected routes.</li>
</ul>
<h2>4. Abuse &amp; Blocklist Requests</h2>
<p>Site administrators with questions or urgent removal requests may contact <a href="mailto:${escAttr(email)}">${escHtml(email)}</a>.</p>`,
  },
};

export function renderLegalPage({ baseUrl, kind, supportEmail } = {}) {
  const key = String(kind || '').trim().toLowerCase();
  const doc = CR_LEGAL_PAGES[key];
  if (!doc) return null;

  const safeBase = safeBaseUrl(baseUrl);
  const email = safeEmailAddr(supportEmail, 'support@citeready.dev');
  const pathPart = `/${key}`;

  const bodyHtml = `
<section class="cr-hero cr-hero-compact">
  <div class="cr-container">
    <div class="cr-eyebrow"><span class="cr-eyebrow-dot"></span><span>Trust &amp; Legal</span></div>
    <h1>${escHtml(doc.heading)}</h1>
    <p class="cr-hero-sub" style="margin-bottom:0">${escHtml(doc.description)}</p>
  </div>
</section>
<section class="cr-section">
  <div class="cr-container">
    <div class="cr-card" style="padding:32px">
      <div class="cr-prose">${doc.render(email, safeBase)}</div>
    </div>
    <div class="cr-flex-row cr-mt-4">
      <a href="/terms" class="cr-btn cr-btn-secondary cr-btn-sm">Terms</a>
      <a href="/privacy" class="cr-btn cr-btn-secondary cr-btn-sm">Privacy</a>
      <a href="/refund" class="cr-btn cr-btn-secondary cr-btn-sm">Refund Policy</a>
      <a href="/compliance" class="cr-btn cr-btn-secondary cr-btn-sm">Bot Compliance</a>
    </div>
  </div>
</section>`;

  return crRenderLayout({
    baseUrl: safeBase,
    title: doc.title,
    description: doc.description,
    canonicalPath: pathPart,
    ogType: 'article',
    bodyHtml,
  });
}
