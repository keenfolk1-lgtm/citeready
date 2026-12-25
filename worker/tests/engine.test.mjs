import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { DatabaseSync } from "node:sqlite";

import {
  normalizeAndValidateUrl,
  validateWebhookUrl,
  isBlockedHost,
} from "../src/engine/ssrf.mjs";
import {
  parseRobotsTxt,
  parseHtml,
  scanSite,
} from "../src/engine/scanner.mjs";
import { scoreScan, computeGrade, PILLAR_MAX } from "../src/engine/scoring.mjs";
import { generateArtifacts, AI_BOTS } from "../src/engine/generator.mjs";
import {
  bytesToBase64,
  generateApiKey,
  hmacSha256Bytes,
  hmacSha256Hex,
  provisionApiKey,
  sha256Hex,
  timingSafeEqual,
} from "../src/billing/keys.mjs";
import { handleBillingWebhook } from "../src/billing/webhooks.mjs";
import { runScheduledMonitors } from "../src/cron.mjs";
import {
  getApiKeyByHash,
  getLatestScanByDomain,
  getMonitorHistoryByDomain,
  upsertSettings,
} from "../src/db/queries.mjs";
import {
  parseExpectedHostnames,
  verifyTurnstileToken,
} from "../src/engine/turnstile.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SCHEMA_SQL = fs.readFileSync(
  path.join(__dirname, "..", "src", "db", "schema.sql"),
  "utf8"
);

function createD1Mock() {
  const db = new DatabaseSync(":memory:");
  db.exec(SCHEMA_SQL);
  return {
    prepare(sql) {
      let params = [];
      const stmt = db.prepare(sql);
      return {
        bind(...args) {
          params = args;
          return this;
        },
        async first() {
          return stmt.get(...params) ?? null;
        },
        async all() {
          return { results: stmt.all(...params) };
        },
        async run() {
          const info = stmt.run(...params);
          return { meta: { changes: Number(info.changes ?? 0) }, success: true };
        },
      };
    },
    close() {
      db.close();
    },
  };
}

function createKvMock() {
  const store = new Map();
  return {
    async get(key) {
      const entry = store.get(key);
      if (!entry) return null;
      if (entry.expiresAt && entry.expiresAt < Date.now()) {
        store.delete(key);
        return null;
      }
      return entry.value;
    },
    async put(key, value, opts = {}) {
      const expiresAt = opts.expirationTtl ? Date.now() + opts.expirationTtl * 1000 : null;
      store.set(key, { value: String(value), expiresAt });
    },
    async delete(key) {
      store.delete(key);
    },
  };
}

function makeMockFetcher(routes) {
  return async (url, init = {}) => {
    const key = typeof url === "string" ? url : url.url;
    const handler = routes[key];
    if (!handler) {
      return new Response("Not Found", { status: 404, headers: { "content-type": "text/plain" } });
    }
    if (typeof handler === "function") return handler(url, init);
    return new Response(handler.body ?? "", {
      status: handler.status ?? 200,
      headers: { "content-type": handler.type ?? "text/plain", ...(handler.headers || {}) },
    });
  };
}

function richPageHtml(baseUrl = "https://example.com") {
  const prose = Array(110).fill("structured citation data engine ready for search indexing").join(" ");
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <title>Example SaaS — AI Search Readiness Platform</title>
  <meta name="description" content="Example SaaS helps developers monitor AI search readiness, generate llms.txt files, and improve citation accuracy across answer engines.">
  <link rel="canonical" href="${baseUrl}/">
  <meta property="og:title" content="Example SaaS — AI Search Readiness">
  <meta property="og:description" content="Monitor AI crawlers, ship spec-compliant llms.txt manifests, and track citation health.">
  <meta property="og:url" content="${baseUrl}/">
  <meta property="og:type" content="website">
  <script type="application/ld+json">
  {
    "@context": "https://schema.org",
    "@graph": [
      { "@type": "Organization", "name": "Example SaaS", "url": "${baseUrl}/" },
      { "@type": "WebSite", "name": "Example SaaS", "url": "${baseUrl}/" },
      { "@type": "SoftwareApplication", "name": "Example SaaS", "applicationCategory": "DeveloperApplication" }
    ]
  }
  </script>
</head>
<body>
  <nav>
    <a href="/pricing">Pricing</a>
    <a href="/docs">Documentation</a>
    <a href="/guides/llms-txt">llms.txt Guide</a>
  </nav>
  <h1>AI Search Readiness Made Simple</h1>
  <h2>Why GEO Matters</h2>
  <p>${prose}</p>
  <h2>How It Works</h2>
  <h3>Automated Audits</h3>
  <p>We validate robots.txt rules, llms.txt structure, Schema.org JSON-LD, and technical hygiene.</p>
</body>
</html>`;
}

const FULL_ROBOTS = [
  ...AI_BOTS.flatMap((b) => [`User-agent: ${b}`, "Allow: /", ""]),
  "User-agent: CiteReadyBot",
  "Allow: /",
  "",
  "Sitemap: https://example.com/sitemap.xml",
].join("\n");

const FULL_LLMS = `# Example SaaS

> AI Search readiness and llms.txt automation platform.

## Key Pages
- [Pricing](https://example.com/pricing)
- [Documentation](https://example.com/docs)
`;

const FULL_LLMS_FULL = `# Example SaaS — Full Digest\n\n> Comprehensive documentation.\n\n` + "Detailed technical section about CiteReady and AI search readiness. ".repeat(20);
const VALID_SITEMAP = `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>https://example.com/</loc></url></urlset>`;

// --- 1. SSRF Tests ---
test("SSRF guard blocks 20+ malicious/internal URLs and allows valid public URLs", () => {
  const blocked = [
    "http://localhost/",
    "http://127.0.0.1/",
    "http://127.0.0.1:8080/",
    "http://127.1/",
    "http://0.0.0.0/",
    "http://10.0.0.1/",
    "http://172.16.0.1/",
    "http://172.31.255.255/",
    "http://192.168.1.1/",
    "http://169.254.169.254/latest/meta-data/",
    "http://100.64.0.1/",
    "http://224.0.0.1/",
    "http://2130706433/",
    "http://0x7f000001/",
    "http://0177.0.0.1/",
    "http://[::1]/",
    "http://[::]/",
    "http://[fc00::1]/",
    "http://[fd12:3456::1]/",
    "http://[fe80::1]/",
    "http://[::ffff:127.0.0.1]/",
    "http://[::ffff:169.254.169.254]/",
    "http://[2002:7f00:0001::]/",
    "http://[2001:0000:4136:e378:8000:63bf:3fff:fdd2]/",
    "http://[64:ff9b:1::1]/",
    "http://service.local/",
    "http://db.internal/",
    "http://metadata.google.internal/",
    "http://user:pass@example.com/",
    "https://example.com:8443/",
    "file:///etc/passwd",
    "javascript:alert(1)",
    "gopher://127.0.0.1:6379/",
    "http://intranet/",
  ];

  for (const bad of blocked) {
    assert.throws(
      () => normalizeAndValidateUrl(bad),
      (err) => err && (err.code === "SSRF_BLOCKED" || err.code === "INVALID_URL"),
      `Expected SSRF block for: ${bad}`
    );
  }

  assert.equal(isBlockedHost("8.8.8.8"), false);
  assert.equal(isBlockedHost("example.com"), false);
  assert.equal(isBlockedHost("172.32.0.1"), false);

  const ok = normalizeAndValidateUrl("https://www.Example.com/docs#section");
  assert.equal(ok.domain, "example.com");
  assert.equal(ok.url, "https://www.example.com/docs");

  const bare = normalizeAndValidateUrl("stripe.com");
  assert.equal(bare.url, "https://stripe.com/");
  assert.equal(bare.domain, "stripe.com");

  assert.throws(() => validateWebhookUrl("http://hooks.example.com/alert"), /HTTPS/);
  assert.equal(validateWebhookUrl("https://hooks.example.com/alert"), "https://hooks.example.com/alert");
});

// --- 2. robots.txt AI-bot parser ---
test("parseRobotsTxt handles per-bot rules, wildcard fallback, longest-match, and CiteReadyBot opt-out", () => {
  const sample = `
# Global rule
User-agent: *
Disallow: /private/
Allow: /

User-agent: GPTBot
User-agent: ClaudeBot
Disallow: /

User-agent: PerplexityBot
Allow: /docs/
Disallow: /

User-agent: CiteReadyBot
Disallow: /
Sitemap: https://example.com/sitemap.xml
`;
  const parsed = parseRobotsTxt(sample);
  assert.equal(parsed.bots.GPTBot, "blocked");
  assert.equal(parsed.bots.ClaudeBot, "blocked");
  assert.equal(parsed.bots.PerplexityBot, "blocked"); // "/" matches Disallow: / (Allow /docs/ doesn't match /)
  assert.equal(parsed.bots["OAI-SearchBot"], "allowed"); // inherits * Allow: /
  assert.equal(parsed.bots["Google-Extended"], "allowed");
  assert.equal(parsed.bots["Applebot-Extended"], "allowed");
  assert.equal(parsed.bots.CCBot, "allowed");
  assert.equal(parsed.citeReadyBlocked, true);
  assert.deepEqual(parsed.sitemaps, ["https://example.com/sitemap.xml"]);

  const allowSample = `User-agent: GPTBot\nDisallow:\n`;
  const allowParsed = parseRobotsTxt(allowSample);
  assert.equal(allowParsed.bots.GPTBot, "allowed");
  assert.equal(allowParsed.citeReadyBlocked, false);
});

// --- 3. Scoring math & invariants ---
test("scoring strictly sums to 100, clamps pillars, and grades accurately", () => {
  assert.equal(
    PILLAR_MAX.aiCrawlers +
      PILLAR_MAX.llmsManifest +
      PILLAR_MAX.structuredData +
      PILLAR_MAX.contentCitability +
      PILLAR_MAX.technicalHygiene,
    100
  );

  assert.equal(computeGrade(95), "A+");
  assert.equal(computeGrade(90), "A");
  assert.equal(computeGrade(85), "B+");
  assert.equal(computeGrade(80), "B");
  assert.equal(computeGrade(70), "C+");
  assert.equal(computeGrade(60), "C");
  assert.equal(computeGrade(50), "D");
  assert.equal(computeGrade(49), "F");

  const perfect = scoreScan({
    bots: Object.fromEntries(AI_BOTS.map((b) => [b, "allowed"])),
    checks: {
      https: true,
      statusCode: 200,
      responseMs: 120,
      hasRobotsTxt: true,
      hasSitemap: true,
      hasLlmsTxt: true,
      hasLlmsFullTxt: true,
      hasCanonical: true,
      hasOpenGraph: true,
      jsonLdTypes: ["Organization", "WebSite", "SoftwareApplication"],
      title: "CiteReady — AI Search Readiness Scanner",
      description: "Scan any website for AI search readiness and generate llms.txt manifests in seconds.",
      h1Count: 1,
      wordCount: 550,
      htmlBytes: 12000,
    },
    htmlInfo: { jsonLdInvalidCount: 0, ogUrl: "https://x.test/", subHeadingCount: 4 },
    llmsInfo: { hasH1: true, hasBlockquote: true, linkCount: 6, fullLength: 1800 },
    robotsInfo: { sitemaps: ["https://x.test/sitemap.xml"] },
  });
  assert.equal(perfect.score, 100);
  assert.equal(perfect.grade, "A+");
  assert.equal(perfect.issues.length, 0);

  const poor = scoreScan({
    bots: Object.fromEntries(AI_BOTS.map((b) => [b, "blocked"])),
    checks: {
      https: false,
      statusCode: 500,
      responseMs: 5000,
      hasRobotsTxt: true,
      hasSitemap: false,
      hasLlmsTxt: false,
      hasLlmsFullTxt: false,
      hasCanonical: false,
      hasOpenGraph: false,
      jsonLdTypes: [],
      title: "",
      description: "",
      h1Count: 0,
      wordCount: 0,
      htmlBytes: 200,
    },
    htmlInfo: { jsonLdInvalidCount: 1, subHeadingCount: 0 },
    llmsInfo: { hasH1: false, hasBlockquote: false, linkCount: 0, fullLength: 0 },
    robotsInfo: { sitemaps: [] },
  });
  assert.ok(poor.score >= 0 && poor.score < 50);
  assert.equal(poor.grade, "F");
  assert.equal(poor.issues[0].severity, "critical");
  for (const [k, v] of Object.entries(poor.breakdown)) {
    assert.ok(v.score >= 0 && v.score <= PILLAR_MAX[k]);
  }
});

// --- 4. Scanner + Generator + Opt-out + internalFetch ---
test("scanSite produces 100/100 on optimal site, respects opt-out, and uses internalFetch for self-origin", async () => {
  const fetcher = makeMockFetcher({
    "https://example.com/robots.txt": { body: FULL_ROBOTS },
    "https://example.com/": { body: richPageHtml("https://example.com"), type: "text/html" },
    "https://example.com/sitemap.xml": { body: VALID_SITEMAP, type: "application/xml" },
    "https://example.com/llms.txt": { body: FULL_LLMS },
    "https://example.com/llms-full.txt": { body: FULL_LLMS_FULL },
  });

  const report = await scanSite("https://example.com/", { fetcher });
  assert.equal(report.score, 100);
  assert.equal(report.grade, "A+");
  assert.ok(report.generated.llmsTxt.startsWith("# Example SaaS"));
  assert.ok(report.generated.llmsTxt.includes("> "));
  assert.ok(report.generated.robotsTxtSnippet.includes("User-agent: GPTBot"));
  assert.ok(report.generated.robotsTxtSnippet.includes("User-agent: CiteReadyBot"));
  const parsedLd = JSON.parse(report.generated.jsonLd);
  assert.equal(parsedLd["@context"], "https://schema.org");
  assert.equal(parsedLd["@graph"].length, 2);

  // CiteReadyBot opt-out must NOT fetch homepage
  let homeFetched = false;
  const optOutFetcher = makeMockFetcher({
    "https://optout.example.com/robots.txt": { body: "User-agent: CiteReadyBot\nDisallow: /\n" },
    "https://optout.example.com/": () => {
      homeFetched = true;
      return new Response("secret", { status: 200 });
    },
  });
  await assert.rejects(
    () => scanSite("https://optout.example.com/", { fetcher: optOutFetcher }),
    (err) => err.code === "ROBOTS_OPTOUT" && err.status === 403
  );
  assert.equal(homeFetched, false);

  // internalFetch dispatch for same-origin self-scan
  let internalCalls = 0;
  const selfReport = await scanSite("https://citeready.keenfolk1.workers.dev/", {
    publicBaseUrl: "https://citeready.keenfolk1.workers.dev",
    fetcher: () => {
      throw new Error("Global fetch must NOT be called for self-origin!");
    },
    internalFetch: async (url) => {
      internalCalls++;
      if (url.endsWith("/robots.txt")) return new Response(FULL_ROBOTS.replace("example.com", "citeready.keenfolk1.workers.dev"));
      if (url.endsWith("/sitemap.xml")) return new Response(VALID_SITEMAP.replace("example.com", "citeready.keenfolk1.workers.dev"));
      if (url.endsWith("/llms.txt")) return new Response(FULL_LLMS.replaceAll("example.com", "citeready.keenfolk1.workers.dev"));
      if (url.endsWith("/llms-full.txt")) return new Response(FULL_LLMS_FULL);
      return new Response(richPageHtml("https://citeready.keenfolk1.workers.dev"), { headers: { "content-type": "text/html" } });
    },
  });
  assert.equal(internalCalls, 5);
  assert.ok(selfReport.score >= 95);
});

// --- 5. Keys & Constant-time helper ---
test("keys generation, hashing, and timingSafeEqual work properly", async () => {
  const k = generateApiKey();
  assert.match(k, /^cr_live_[0-9a-f]{32}$/);
  const h = await sha256Hex(k);
  assert.match(h, /^[0-9a-f]{64}$/);
  assert.equal(timingSafeEqual("secret123", "secret123"), true);
  assert.equal(timingSafeEqual("secret123", "secret124"), false);
  assert.equal(timingSafeEqual("short", "muchlongerstring"), false);
});

// --- 6. HMAC Webhooks (valid/invalid/replay/dedupe/cancel-revoke) ---
test("webhooks verify HMAC signatures, block replays, deduplicate, and revoke on cancel", async () => {
  const db = createD1Mock();
  const env = {
    DB: db,
    LEMONSQUEEZY_WEBHOOK_SECRET: "ls_secret_test",
    STRIPE_WEBHOOK_SECRET: "whsec_test_stripe",
    POLAR_WEBHOOK_SECRET: "polar_secret_test",
    LAVA_WEBHOOK_SECRET: "lava_secret_test",
    YOOKASSA_WEBHOOK_SECRET: "yk_secret_test",
    TRIBUTE_WEBHOOK_SECRET: "trbt_secret_test",
  };

  // LemonSqueezy create
  const lsBody = JSON.stringify({
    meta: { event_name: "subscription_created", event_id: "evt_ls_1", custom_data: { email: "buyer@ls.test", plan: "pro" } },
    data: { id: "sub_ls_99", attributes: { user_email: "buyer@ls.test", variant_name: "Pro Monthly" } },
  });
  const lsSig = await hmacSha256Hex(env.LEMONSQUEEZY_WEBHOOK_SECRET, lsBody);

  // Invalid signature rejected
  const badLs = await handleBillingWebhook({
    env,
    provider: "lemonsqueezy",
    rawBody: lsBody,
    headers: { "X-Signature": "deadbeef" },
  });
  assert.equal(badLs.status, 401);

  // Valid create
  const okLs = await handleBillingWebhook({
    env,
    provider: "lemonsqueezy",
    rawBody: lsBody,
    headers: { "X-Signature": lsSig },
  });
  assert.equal(okLs.status, 200);
  assert.equal(okLs.body.created, true);

  // Replay / duplicate event deduplicated
  const dupLs = await handleBillingWebhook({
    env,
    provider: "lemonsqueezy",
    rawBody: lsBody,
    headers: { "X-Signature": lsSig },
  });
  assert.equal(dupLs.status, 200);
  assert.equal(dupLs.body.duplicate, true);

  // Cancel revokes key
  const cancelBody = JSON.stringify({
    meta: { event_name: "subscription_cancelled", event_id: "evt_ls_2" },
    data: { id: "sub_ls_99", attributes: { user_email: "buyer@ls.test" } },
  });
  const cancelSig = await hmacSha256Hex(env.LEMONSQUEEZY_WEBHOOK_SECRET, cancelBody);
  const cancelRes = await handleBillingWebhook({
    env,
    provider: "lemonsqueezy",
    rawBody: cancelBody,
    headers: { "X-Signature": cancelSig },
  });
  assert.equal(cancelRes.status, 200);
  assert.equal(cancelRes.body.revoked, 1);

  // Stripe valid + expired replay window
  const nowSec = 1700000000;
  const stripeBody = JSON.stringify({
    id: "evt_str_1",
    type: "invoice.paid",
    data: { object: { subscription: "sub_str_1", customer_email: "s@test.dev", metadata: { plan: "agency" } } },
  });
  const stripeSig = await hmacSha256Hex(env.STRIPE_WEBHOOK_SECRET, `${nowSec}.${stripeBody}`);
  const stripeExpired = await handleBillingWebhook({
    env,
    provider: "stripe",
    rawBody: stripeBody,
    headers: { "Stripe-Signature": `t=${nowSec},v1=${stripeSig}` },
    nowSec: nowSec + 600,
  });
  assert.equal(stripeExpired.status, 401);

  const stripeOk = await handleBillingWebhook({
    env,
    provider: "stripe",
    rawBody: stripeBody,
    headers: { "Stripe-Signature": `t=${nowSec},v1=${stripeSig}` },
    nowSec: nowSec + 30,
  });
  assert.equal(stripeOk.status, 200);
  assert.equal(stripeOk.body.plan, "agency");

  // Polar Standard Webhooks format
  const polarBody = JSON.stringify({
    id: "evt_pol_1",
    type: "subscription.active",
    data: { id: "sub_pol_1", user: { email: "p@test.dev" }, product: { name: "Pro" } },
  });
  const polarB64 = bytesToBase64(await hmacSha256Bytes(env.POLAR_WEBHOOK_SECRET, `msg_1.${nowSec}.${polarBody}`));
  const polarOk = await handleBillingWebhook({
    env,
    provider: "polar",
    rawBody: polarBody,
    headers: {
      "webhook-id": "msg_1",
      "webhook-timestamp": String(nowSec),
      "webhook-signature": `v1,${polarB64}`,
    },
    nowSec: nowSec + 10,
  });
  assert.equal(polarOk.status, 200);
  assert.equal(polarOk.body.created, true);

  // Lava X-Api-Key auth
  const lavaBody = JSON.stringify({
    event_id: "evt_lava_1",
    event_type: "payment.success",
    subscription_id: "sub_lava_1",
    email: "l@test.ru",
    plan: "pro",
  });
  const lavaBad = await handleBillingWebhook({
    env,
    provider: "lava",
    rawBody: lavaBody,
    headers: { "X-Api-Key": "wrong" },
  });
  assert.equal(lavaBad.status, 401);
  const lavaOk = await handleBillingWebhook({
    env,
    provider: "lava",
    rawBody: lavaBody,
    headers: { "X-Api-Key": env.LAVA_WEBHOOK_SECRET },
  });
  assert.equal(lavaOk.status, 200);
  assert.equal(lavaOk.body.created, true);

  // Missing secret fails closed (503)
  const noSecret = await handleBillingWebhook({
    env: { DB: db },
    provider: "tribute",
    rawBody: "{}",
    headers: { "X-Api-Key": "anything" },
  });
  assert.equal(noSecret.status, 503);

  db.close();
});

// --- 7. Cron drift monitoring & SSRF-checked alerts ---
test("cron scans monitors, records history, refreshes hosted llms.txt, and fires drift alert", async () => {
  const db = createD1Mock();
  const key = await provisionApiKey(db, { email: "ops@example.com", plan: "pro" });

  await db
    .prepare(
      `INSERT INTO monitors (id, key_hash, domain, url, slug, webhook_url, alert_threshold, host_llms_txt, last_score, status, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?, 'active', ?)`
    )
    .bind("mon_1", key.keyHash, "example.com", "https://example.com/", "example-com", "https://hooks.example.com/alert", 90, 95, new Date().toISOString())
    .run();

  const alertPayloads = [];
  const fetcher = async (url, init = {}) => {
    const u = String(url);
    if (u === "https://hooks.example.com/alert") {
      alertPayloads.push(JSON.parse(init.body));
      return new Response("ok", { status: 200 });
    }
    if (u === "https://example.com/robots.txt") return new Response("User-agent: *\nAllow: /\n", { status: 200 });
    if (u === "https://example.com/") return new Response("<html><head><title>Minimal</title></head><body><h1>Hi</h1></body></html>", { status: 200, headers: { "content-type": "text/html" } });
    return new Response("missing", { status: 404 });
  };

  const summary = await runScheduledMonitors({ DB: db, PUBLIC_BASE_URL: "https://citeready.keenfolk1.workers.dev" }, { fetcher });
  assert.equal(summary.checked, 1);
  assert.equal(summary.alerted, 1);
  assert.equal(alertPayloads.length, 1);
  assert.equal(alertPayloads[0].event, "citeready.drift_alert");
  assert.ok(alertPayloads[0].delta < 0);

  const hist = await getMonitorHistoryByDomain(db, "example.com");
  assert.equal(hist.length, 1);
  assert.ok(hist[0].delta <= -5);

  const scan = await getLatestScanByDomain(db, "example.com");
  assert.ok(scan);
  assert.ok(scan.generated.llmsTxt.includes("# Minimal"));

  db.close();
});

// --- 8. Full HTTP Router Integration (against real worker/src/ui/index.mjs if present) ---
const UI_INDEX_PATH = path.join(__dirname, "..", "src", "ui", "index.mjs");
test("HTTP router handles public API, rate limit, hosted CDN, badges, admin auth, and self-scan", async (t) => {
  if (!fs.existsSync(UI_INDEX_PATH)) {
    t.skip("worker/src/ui/index.mjs not present yet (owned by web)");
    return;
  }

  const { handleRequest } = await import("../src/index.mjs");
  const db = createD1Mock();
  const kv = createKvMock();
  const env = {
    DB: db,
    KV: kv,
    PUBLIC_BASE_URL: "https://citeready.keenfolk1.workers.dev",
    ADMIN_TOKEN: "a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4",
  };

  // Dogfooding endpoints
  for (const p of ["/", "/robots.txt", "/sitemap.xml", "/llms.txt", "/llms-full.txt", "/directory", "/pricing", "/admin"]) {
    const res = await handleRequest(new Request(`https://citeready.keenfolk1.workers.dev${p}`), env);
    assert.equal(res.status, 200, `Expected 200 for ${p}`);
    assert.equal(res.headers.get("X-Content-Type-Options"), "nosniff");
    assert.equal(res.headers.get("X-Frame-Options"), "DENY");
  }

  // Fallback badge without X-Frame-Options: DENY
  const badgeRes = await handleRequest(new Request("https://citeready.keenfolk1.workers.dev/badge/unscanned.example.svg"), env);
  assert.equal(badgeRes.status, 200);
  assert.equal(badgeRes.headers.get("content-type"), "image/svg+xml; charset=utf-8");
  assert.equal(badgeRes.headers.get("X-Frame-Options"), null);

  // Admin auth fail-closed
  const adminDenied = await handleRequest(new Request("https://citeready.keenfolk1.workers.dev/api/admin/overview"), env);
  assert.equal(adminDenied.status, 401);

  const adminBad = await handleRequest(
    new Request("https://citeready.keenfolk1.workers.dev/api/admin/overview", {
      headers: { "X-Admin-Token": "wrong-token" },
    }),
    env
  );
  assert.equal(adminBad.status, 401);

  // Admin creates Pro API key
  const createKeyRes = await handleRequest(
    new Request("https://citeready.keenfolk1.workers.dev/api/admin/keys", {
      method: "POST",
      headers: { "X-Admin-Token": env.ADMIN_TOKEN, "Content-Type": "application/json" },
      body: JSON.stringify({ email: "pro@example.com", plan: "pro" }),
    }),
    env
  );
  assert.equal(createKeyRes.status, 201);
  const createdKey = await createKeyRes.json();
  assert.match(createdKey.apiKey, /^cr_live_[0-9a-f]{32}$/);

  // Self-scan scores >= 95/100 via internal dispatch!
  const selfScanRes = await handleRequest(
    new Request("https://citeready.keenfolk1.workers.dev/api/v1/scan", {
      method: "POST",
      headers: { "Content-Type": "application/json", "CF-Connecting-IP": "203.0.113.10" },
      body: JSON.stringify({ url: "https://citeready.keenfolk1.workers.dev" }),
    }),
    env
  );
  assert.equal(selfScanRes.status, 200);
  const selfScan = await selfScanRes.json();
  assert.equal(selfScan.ok, true);
  assert.ok(selfScan.score >= 95, `Expected CiteReady self-scan >= 95, got ${selfScan.score} (${JSON.stringify(selfScan.breakdown)} / issues: ${JSON.stringify(selfScan.issues)})`);

  // CORS preflight
  const corsRes = await handleRequest(
    new Request("https://citeready.keenfolk1.workers.dev/api/v1/scan", { method: "OPTIONS" }),
    env
  );
  assert.equal(corsRes.status, 204);
  assert.equal(corsRes.headers.get("Access-Control-Allow-Origin"), "*");

  // Authenticated /api/v1/me
  const meRes = await handleRequest(
    new Request("https://citeready.keenfolk1.workers.dev/api/v1/me", {
      headers: { Authorization: `Bearer ${createdKey.apiKey}` },
    }),
    env
  );
  assert.equal(meRes.status, 200);
  const me = await meRes.json();
  assert.equal(me.plan, "pro");

  // Create monitor with explicit alertThreshold: 0 + serve hosted llms.txt + revoke hides hosted llms.txt
  const monRes = await handleRequest(
    new Request("https://citeready.keenfolk1.workers.dev/api/v1/monitors", {
      method: "POST",
      headers: { Authorization: `Bearer ${createdKey.apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({ url: "https://citeready.keenfolk1.workers.dev", slug: "citeready-demo", alertThreshold: 0 }),
    }),
    env
  );
  assert.equal(monRes.status, 201);
  const monBody = await monRes.json();
  assert.equal(monBody.monitor.alertThreshold, 0);

  // Oversized webhook payload rejected with 413
  const bigWebhookRes = await handleRequest(
    new Request("https://citeready.keenfolk1.workers.dev/api/v1/webhooks/lemonsqueezy", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "x".repeat(256 * 1024 + 10),
    }),
    env
  );
  assert.equal(bigWebhookRes.status, 413);

  const hostedRes = await handleRequest(
    new Request(`https://citeready.keenfolk1.workers.dev/hosted/${monBody.monitor.slug}/llms.txt`),
    env
  );
  assert.equal(hostedRes.status, 200);
  assert.ok((await hostedRes.text()).includes("# "));

  // Revoke key -> hosted llms.txt immediately returns 404
  await handleRequest(
    new Request("https://citeready.keenfolk1.workers.dev/api/admin/keys/revoke", {
      method: "POST",
      headers: { "X-Admin-Token": env.ADMIN_TOKEN, "Content-Type": "application/json" },
      body: JSON.stringify({ keyPrefix: createdKey.keyPrefix }),
    }),
    env
  );
  const hostedAfterRevoke = await handleRequest(
    new Request(`https://citeready.keenfolk1.workers.dev/hosted/${monBody.monitor.slug}/llms.txt`),
    env
  );
  assert.equal(hostedAfterRevoke.status, 404);

  // Confirm key revoked in DB
  const keyRow = await getApiKeyByHash(db, createdKey.keyHash);
  assert.equal(keyRow.status, "revoked");

  // D1 Rate limit (KV = undefined!): 5 free scans per 24h per IP, 6th returns 429
  const rlEnv = { ...env, KV: undefined };
  for (let i = 0; i < 5; i++) {
    const r = await handleRequest(
      new Request("https://citeready.keenfolk1.workers.dev/api/v1/scan", {
        method: "POST",
        headers: { "Content-Type": "application/json", "CF-Connecting-IP": "198.51.100.77" },
        body: JSON.stringify({ url: "https://citeready.keenfolk1.workers.dev", fresh: true }),
      }),
      rlEnv
    );
    assert.equal(r.status, 200, `Expected 200 on free scan #${i + 1}`);
  }
  const blockedRl = await handleRequest(
    new Request("https://citeready.keenfolk1.workers.dev/api/v1/scan", {
      method: "POST",
      headers: { "Content-Type": "application/json", "CF-Connecting-IP": "198.51.100.77" },
      body: JSON.stringify({ url: "https://citeready.keenfolk1.workers.dev" }),
    }),
    rlEnv
  );
  assert.equal(blockedRl.status, 429);

  // Verify SSRF rejected at HTTP layer
  const ssrfRes = await handleRequest(
    new Request("https://citeready.keenfolk1.workers.dev/api/v1/scan", {
      method: "POST",
      headers: { "Content-Type": "application/json", "CF-Connecting-IP": "198.51.100.88" },
      body: JSON.stringify({ url: "http://169.254.169.254/latest/meta-data/" }),
    }),
    rlEnv
  );
  assert.equal(ssrfRes.status, 400);

  db.close();
});

// --- 9. Backend Hardening: D1 quotas, global cap, 5-min dedupe, badge ETag/304, zero KV, Turnstile ---
test("hardening: D1 quotas, global circuit breaker, 5-min dedupe, badge ETag/304, zero KV writes, and cron prune", async () => {
  const { handleRequest } = await import("../src/index.mjs");
  const db = createD1Mock();
  const forbidKv = {
    async get() {
      throw new Error("KV.get must NOT be called on scan/badge routes!");
    },
    async put() {
      throw new Error("KV.put must NOT be called on scan/badge routes!");
    },
    async delete() {
      throw new Error("KV.delete must NOT be called on scan/badge routes!");
    },
  };
  const env = {
    DB: db,
    KV: forbidKv,
    PUBLIC_BASE_URL: "https://citeready.keenfolk1.workers.dev",
    ADMIN_TOKEN: "tok-hardening-test-1234567890",
  };

  let externalFetchCount = 0;
  const mockFetcher = makeMockFetcher({
    "https://dedupe.example/robots.txt": () => {
      externalFetchCount++;
      return new Response("User-agent: *\nAllow: /\n", { status: 200 });
    },
    "https://dedupe.example/": () => {
      externalFetchCount++;
      return new Response(richPageHtml("https://dedupe.example"), {
        status: 200,
        headers: { "content-type": "text/html" },
      });
    },
  });

  // 1st scan executes outbound fetch
  const s1 = await handleRequest(
    new Request("https://citeready.keenfolk1.workers.dev/api/v1/scan", {
      method: "POST",
      headers: { "Content-Type": "application/json", "CF-Connecting-IP": "198.51.100.10" },
      body: JSON.stringify({ url: "https://dedupe.example" }),
    }),
    env,
    {},
    { fetcher: mockFetcher }
  );
  assert.equal(s1.status, 200);
  const j1 = await s1.json();
  assert.equal(j1.cached, undefined);
  const fetchesAfterFirst = externalFetchCount;
  assert.ok(fetchesAfterFirst > 0);

  // 2nd anon scan within 5 min returns cached: true with 0 extra fetches and 0 duplicate D1 rows
  const s2 = await handleRequest(
    new Request("https://citeready.keenfolk1.workers.dev/api/v1/scan", {
      method: "POST",
      headers: { "Content-Type": "application/json", "CF-Connecting-IP": "198.51.100.11" },
      body: JSON.stringify({ url: "https://dedupe.example" }),
    }),
    env,
    {},
    { fetcher: mockFetcher }
  );
  assert.equal(s2.status, 200);
  const j2 = await s2.json();
  assert.equal(j2.cached, true);
  assert.equal(j2.id, j1.id);
  assert.equal(externalFetchCount, fetchesAfterFirst);
  const scanCountRow = await db.prepare("SELECT COUNT(*) AS cnt FROM scans WHERE domain = ?").bind("dedupe.example").first();
  assert.equal(Number(scanCountRow.cnt), 1);

  // Badge returns ETag + stale-while-revalidate + 304 on If-None-Match (0 KV calls!)
  const b1 = await handleRequest(new Request("https://citeready.keenfolk1.workers.dev/badge/dedupe.example.svg"), env);
  assert.equal(b1.status, 200);
  const etag = b1.headers.get("ETag");
  assert.ok(etag && etag.startsWith('W/"cr-dedupe.example-'));
  assert.match(b1.headers.get("Cache-Control") || "", /stale-while-revalidate=86400/);
  assert.equal(b1.headers.get("Access-Control-Allow-Origin"), "*");
  const b2 = await handleRequest(
    new Request("https://citeready.keenfolk1.workers.dev/badge/dedupe.example.svg", {
      headers: { "If-None-Match": etag },
    }),
    env
  );
  assert.equal(b2.status, 304);
  assert.equal(b2.headers.get("ETag"), etag);
  assert.equal(b2.headers.get("Access-Control-Allow-Origin"), "*");

  // Global circuit breaker: anon_daily_cap = "2" (already 2 anon scans used above -> 3rd IP gets 429!)
  await upsertSettings(db, { anon_daily_cap: "2" });
  const capped = await handleRequest(
    new Request("https://citeready.keenfolk1.workers.dev/api/v1/scan", {
      method: "POST",
      headers: { "Content-Type": "application/json", "CF-Connecting-IP": "198.51.100.12" },
      body: JSON.stringify({ url: "https://dedupe.example" }),
    }),
    env,
    {},
    { fetcher: mockFetcher }
  );
  assert.equal(capped.status, 429);

  // Pro Bearer key bypasses global anonymous circuit breaker!
  const proKey = await provisionApiKey(db, { email: "vip@example.com", plan: "pro" });
  const proScan = await handleRequest(
    new Request("https://citeready.keenfolk1.workers.dev/api/v1/scan", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${proKey.apiKey}`,
      },
      body: JSON.stringify({ url: "https://dedupe.example" }),
    }),
    env,
    {},
    { fetcher: mockFetcher }
  );
  assert.equal(proScan.status, 200);

  // Cron prunes rate_limits older than 3 days
  await db.prepare("INSERT INTO rate_limits (bucket, day, count) VALUES (?, ?, ?)").bind("ip:old", "2020-01-01", 3).run();
  const cronRes = await runScheduledMonitors(env, { fetcher: mockFetcher });
  assert.equal(cronRes.prunedRateLimits, 1);
  const oldRow = await db.prepare("SELECT count FROM rate_limits WHERE bucket = ?").bind("ip:old").first();
  assert.equal(oldRow, null);

  db.close();
});

test("hardening: Turnstile verification fail-closed, browser/CLI/require_turnstile_all/Bearer matrix", async () => {
  const { handleRequest } = await import("../src/index.mjs");
  const db = createD1Mock();
  const env = {
    DB: db,
    PUBLIC_BASE_URL: "https://citeready.keenfolk1.workers.dev",
    ADMIN_TOKEN: "tok-turnstile-test",
    TURNSTILE_SITE_KEY: "0x4AAAAAAA_test_sitekey",
    TURNSTILE_SECRET: "0x4AAAAAAA_test_secret",
  };

  // parseExpectedHostnames never auto-adds localhost/127.0.0.1
  const hosts = parseExpectedHostnames({}, "https://citeready.keenfolk1.workers.dev");
  assert.deepEqual(Array.from(hosts), ["citeready.keenfolk1.workers.dev"]);
  assert.equal(hosts.has("localhost"), false);
  assert.equal(hosts.has("127.0.0.1"), false);

  // Unit check: invalid token / empty hosts / network error fail closed
  assert.equal((await verifyTurnstileToken({ token: "", secret: "s", expectedHostnames: hosts })).ok, false);
  assert.equal((await verifyTurnstileToken({ token: "a".repeat(2049), secret: "s", expectedHostnames: hosts })).ok, false);
  assert.equal((await verifyTurnstileToken({ token: "tok", secret: "s", expectedHostnames: new Set() })).ok, false);
  assert.equal(
    (
      await verifyTurnstileToken({
        token: "tok",
        secret: "s",
        expectedHostnames: hosts,
        fetcher: () => {
          throw new Error("boom");
        },
      })
    ).ok,
    false
  );

  let siteverifyResponse = { success: true, action: "scan", hostname: "citeready.keenfolk1.workers.dev" };
  const turnstileFetcher = async (url, init) => {
    assert.equal(url, "https://challenges.cloudflare.com/turnstile/v0/siteverify");
    assert.equal(init.method, "POST");
    return new Response(JSON.stringify(siteverifyResponse), {
      status: 200,
      headers: { "content-type": "application/json" },
    });
  };

  const scanBody = JSON.stringify({ url: "https://citeready.keenfolk1.workers.dev" });

  // 1. Browser Origin header without token -> 403 TURNSTILE_FAILED
  const noTok = await handleRequest(
    new Request("https://citeready.keenfolk1.workers.dev/api/v1/scan", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Origin: "https://citeready.keenfolk1.workers.dev",
        "CF-Connecting-IP": "198.51.100.20",
      },
      body: scanBody,
    }),
    env,
    {},
    { turnstileFetcher }
  );
  assert.equal(noTok.status, 403);
  assert.equal((await noTok.json()).code, "TURNSTILE_FAILED");

  // 2. Invalid token -> 403
  siteverifyResponse = { success: false, "error-codes": ["invalid-input-response"] };
  const badTok = await handleRequest(
    new Request("https://citeready.keenfolk1.workers.dev/api/v1/scan", {
      method: "POST",
      headers: { "Content-Type": "application/json", "CF-Connecting-IP": "198.51.100.20" },
      body: JSON.stringify({ url: "https://citeready.keenfolk1.workers.dev", turnstileToken: "bad" }),
    }),
    env,
    {},
    { turnstileFetcher }
  );
  assert.equal(badTok.status, 403);

  // 3. Wrong action -> 403
  siteverifyResponse = { success: true, action: "login", hostname: "citeready.keenfolk1.workers.dev" };
  const badAction = await handleRequest(
    new Request("https://citeready.keenfolk1.workers.dev/api/v1/scan", {
      method: "POST",
      headers: { "Content-Type": "application/json", "CF-Connecting-IP": "198.51.100.20" },
      body: JSON.stringify({ url: "https://citeready.keenfolk1.workers.dev", turnstileToken: "tok" }),
    }),
    env,
    {},
    { turnstileFetcher }
  );
  assert.equal(badAction.status, 403);

  // 4. Wrong hostname -> 403
  siteverifyResponse = { success: true, action: "scan", hostname: "evil.example" };
  const badHost = await handleRequest(
    new Request("https://citeready.keenfolk1.workers.dev/api/v1/scan", {
      method: "POST",
      headers: { "Content-Type": "application/json", "CF-Connecting-IP": "198.51.100.20" },
      body: JSON.stringify({ url: "https://citeready.keenfolk1.workers.dev", turnstileToken: "tok" }),
    }),
    env,
    {},
    { turnstileFetcher }
  );
  assert.equal(badHost.status, 403);

  // 5. Valid token -> 200
  siteverifyResponse = { success: true, action: "scan", hostname: "citeready.keenfolk1.workers.dev" };
  const validTok = await handleRequest(
    new Request("https://citeready.keenfolk1.workers.dev/api/v1/scan", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Origin: "https://citeready.keenfolk1.workers.dev",
        "CF-Connecting-IP": "198.51.100.20",
      },
      body: JSON.stringify({ url: "https://citeready.keenfolk1.workers.dev", turnstileToken: "valid-tok" }),
    }),
    env,
    {},
    { turnstileFetcher }
  );
  assert.equal(validTok.status, 200);

  // 6. CLI request (no Origin/Referer/Sec-Fetch-Site, even with undici's Sec-Fetch-Mode: cors) -> 200
  const cliOk = await handleRequest(
    new Request("https://citeready.keenfolk1.workers.dev/api/v1/scan", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Sec-Fetch-Mode": "cors",
        "CF-Connecting-IP": "198.51.100.21",
      },
      body: scanBody,
    }),
    env,
    {},
    { turnstileFetcher }
  );
  assert.equal(cliOk.status, 200);

  // 6b. Sec-Fetch-Site without Origin/Referer still treated as browser -> 403 TURNSTILE_FAILED
  const secFetchSiteBlocked = await handleRequest(
    new Request("https://citeready.keenfolk1.workers.dev/api/v1/scan", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Sec-Fetch-Site": "same-origin",
        "CF-Connecting-IP": "198.51.100.23",
      },
      body: scanBody,
    }),
    env,
    {},
    { turnstileFetcher }
  );
  assert.equal(secFetchSiteBlocked.status, 403);
  assert.equal((await secFetchSiteBlocked.json()).code, "TURNSTILE_FAILED");

  // 7. require_turnstile_all = "true" blocks CLI -> 403 while Pro Bearer still returns 200
  await upsertSettings(db, { require_turnstile_all: "true" });
  const cliBlocked = await handleRequest(
    new Request("https://citeready.keenfolk1.workers.dev/api/v1/scan", {
      method: "POST",
      headers: { "Content-Type": "application/json", "CF-Connecting-IP": "198.51.100.22" },
      body: scanBody,
    }),
    env,
    {},
    { turnstileFetcher }
  );
  assert.equal(cliBlocked.status, 403);

  const proKey = await provisionApiKey(db, { email: "ci@example.com", plan: "pro" });
  const bearerBypass = await handleRequest(
    new Request("https://citeready.keenfolk1.workers.dev/api/v1/scan", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Origin: "https://citeready.keenfolk1.workers.dev",
        Authorization: `Bearer ${proKey.apiKey}`,
      },
      body: scanBody,
    }),
    env,
    {},
    { turnstileFetcher }
  );
  assert.equal(bearerBypass.status, 200);

  db.close();
});
