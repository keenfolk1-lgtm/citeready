// CiteReady Cloudflare Worker entry point (zero dependencies, native ESM).

import {
  renderHomePage,
  renderReportPage,
  renderDirectoryPage,
  renderPricingPage,
  renderGuidePage,
  renderLegalPage,
  renderAdminPage,
  renderBadgeSvg,
  renderSiteRobotsTxt,
  renderSiteSitemapXml,
  renderSiteLlmsTxt,
  renderSiteLlmsFullTxt,
} from "./ui/index.mjs";
import { normalizeAndValidateUrl, validateWebhookUrl } from "./engine/ssrf.mjs";
import { scanSite } from "./engine/scanner.mjs";
import { parseExpectedHostnames, verifyTurnstileToken } from "./engine/turnstile.mjs";
import {
  consumeDailyQuota,
  countMonitorsByKeyHash,
  createMonitor,
  currentMonthKey,
  deleteMonitor,
  getAllScannedDomains,
  getAllSettings,
  getApiKeyByHash,
  getLatestScanByDomain,
  getMonitorBySlug,
  getMonitorHistoryByDomain,
  getPublicDirectoryScans,
  getRecentScans,
  getStats,
  incrementKeyUsage,
  listApiKeys,
  listMonitorsByKeyHash,
  listRecentWebhookEvents,
  revokeApiKeyByHashOrPrefix,
  saveScan,
  upsertSettings,
} from "./db/queries.mjs";
import {
  getPlanConfig,
  provisionApiKey,
  sha256Hex,
  timingSafeEqual,
} from "./billing/keys.mjs";
import {
  handleAdminTestWebhook,
  handleBillingWebhook,
} from "./billing/webhooks.mjs";
import { runScheduledMonitors } from "./cron.mjs";

const FREE_DAILY_SCAN_LIMIT = 5;
const DEFAULT_ANON_DAILY_CAP = 1500;
const ANON_DEDUPE_WINDOW_MS = 300_000;
const BADGE_CACHE_CONTROL =
  "public, max-age=3600, s-maxage=3600, stale-while-revalidate=86400";

function getTurnstileSiteKey(env) {
  return env?.TURNSTILE_SITE_KEY && env?.TURNSTILE_SECRET
    ? String(env.TURNSTILE_SITE_KEY)
    : "";
}

function getClientIp(request) {
  return (
    request.headers.get("CF-Connecting-IP") ||
    request.headers.get("X-Forwarded-For")?.split(",")[0]?.trim() ||
    "unknown"
  );
}

function parseAnonDailyCap(rawValue) {
  if (rawValue === undefined || rawValue === null || String(rawValue).trim() === "") {
    return DEFAULT_ANON_DAILY_CAP;
  }
  const parsed = parseInt(String(rawValue), 10);
  if (!Number.isFinite(parsed) || parsed < 0) return DEFAULT_ANON_DAILY_CAP;
  return Math.min(50000, parsed);
}

function getBaseUrl(request, env) {
  if (env?.PUBLIC_BASE_URL) {
    return String(env.PUBLIC_BASE_URL).replace(/\/+$/, "");
  }
  const u = new URL(request.url);
  return u.origin;
}

function withSecurityHeaders(headers, { allowFraming = false, cors = false } = {}) {
  const h = new Headers(headers);
  h.set("X-Content-Type-Options", "nosniff");
  if (!allowFraming) {
    h.set("X-Frame-Options", "DENY");
  }
  h.set("Referrer-Policy", "strict-origin-when-cross-origin");
  h.set("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
  if (cors) {
    h.set("Access-Control-Allow-Origin", "*");
    h.set("Access-Control-Allow-Methods", "GET, POST, DELETE, OPTIONS");
    h.set("Access-Control-Allow-Headers", "Content-Type, Authorization");
    h.set("Access-Control-Max-Age", "86400");
  }
  return h;
}

function htmlResponse(html, status = 200, extraHeaders = {}) {
  return new Response(html, {
    status,
    headers: withSecurityHeaders({
      "Content-Type": "text/html; charset=utf-8",
      ...extraHeaders,
    }),
  });
}

function textResponse(text, contentType = "text/plain; charset=utf-8", status = 200, opts = {}) {
  return new Response(text, {
    status,
    headers: withSecurityHeaders(
      {
        "Content-Type": contentType,
        ...(opts.cacheControl ? { "Cache-Control": opts.cacheControl } : {}),
        ...(opts.publicCors ? { "Access-Control-Allow-Origin": "*" } : {}),
      },
      { allowFraming: opts.allowFraming }
    ),
  });
}

function jsonResponse(data, status = 200, { cors = true } = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: withSecurityHeaders(
      {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": "no-store",
      },
      { cors }
    ),
  });
}

function safeDecode(value) {
  try {
    return decodeURIComponent(value);
  } catch {
    return "";
  }
}

function sanitizeSlug(input) {
  return String(input || "")
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
}

async function readJsonBody(request) {
  try {
    const text = await request.text();
    if (!text) return {};
    if (text.length > 64 * 1024) return { __error: "Payload too large" };
    return JSON.parse(text);
  } catch {
    return { __error: "Invalid JSON body" };
  }
}

function extractBearerToken(request) {
  const auth = request.headers.get("Authorization") || "";
  if (!auth.toLowerCase().startsWith("bearer ")) return "";
  return auth.slice(7).trim();
}

async function authenticateApiKey(request, env) {
  const raw = extractBearerToken(request);
  if (!raw) return { provided: false, valid: false };
  if (!raw.startsWith("cr_live_") || raw.length < 20) {
    return { provided: true, valid: false, status: 401, error: "Invalid API key format." };
  }
  const keyHash = await sha256Hex(raw);
  const record = await getApiKeyByHash(env.DB, keyHash);
  if (!record) {
    return { provided: true, valid: false, status: 401, error: "API key not found." };
  }
  if (record.status !== "active") {
    return { provided: true, valid: false, status: 403, error: "API key is revoked or inactive." };
  }
  const monthKey = currentMonthKey();
  const used = record.usage_month === monthKey ? Number(record.used_this_month) : 0;
  return {
    provided: true,
    valid: true,
    keyHash,
    record: {
      ...record,
      used_this_month: used,
      usage_month: monthKey,
    },
  };
}

function verifyAdminRequest(request, env) {
  const expected = env?.ADMIN_TOKEN ? String(env.ADMIN_TOKEN) : "";
  if (!expected) {
    return { ok: false, status: 503, error: "ADMIN_TOKEN is not configured on this worker." };
  }
  const headerToken =
    request.headers.get("X-Admin-Token") || extractBearerToken(request) || "";
  if (!headerToken || !timingSafeEqual(headerToken, expected)) {
    return { ok: false, status: 401, error: "Unauthorized admin request." };
  }
  return { ok: true };
}

async function checkAnonymousQuotas(request, env, settings) {
  const ip = getClientIp(request);
  const day = new Date().toISOString().slice(0, 10);
  const ipHash = (await sha256Hex(`citeready:${ip}:${day}`)).slice(0, 24);
  const ipQuota = await consumeDailyQuota(env.DB, {
    bucket: `ip:${ipHash}`,
    day,
    limit: FREE_DAILY_SCAN_LIMIT,
  });
  if (!ipQuota.allowed) {
    return {
      allowed: false,
      reason: "ip",
      remaining: 0,
      count: ipQuota.count,
      limit: FREE_DAILY_SCAN_LIMIT,
    };
  }
  const globalCap = parseAnonDailyCap(settings?.anon_daily_cap);
  const globalQuota = await consumeDailyQuota(env.DB, {
    bucket: "__global__",
    day,
    limit: globalCap,
  });
  if (!globalQuota.allowed) {
    return {
      allowed: false,
      reason: "global",
      remaining: 0,
      count: globalQuota.count,
      limit: globalCap,
    };
  }
  return {
    allowed: true,
    remaining: ipQuota.remaining,
    count: ipQuota.count,
    limit: FREE_DAILY_SCAN_LIMIT,
  };
}

function makeInternalFetch(env, ctx) {
  return async (targetUrl, init = {}) => {
    const req = new Request(targetUrl, {
      method: init.method || "GET",
      headers: init.headers || {},
    });
    return handleRequest(req, env, ctx, { isInternal: true });
  };
}

export async function handleRequest(request, env, ctx = {}, opts = {}) {
  const url = new URL(request.url);
  const path = url.pathname.replace(/\/+$/, "") || "/";
  const method = request.method.toUpperCase();
  const baseUrl = getBaseUrl(request, env);

  // CORS preflight for public API routes
  if (method === "OPTIONS" && path.startsWith("/api/v1/")) {
    return new Response(null, {
      status: 204,
      headers: withSecurityHeaders({}, { cors: true }),
    });
  }

  // --- Dogfooding / Site Discovery ---
  if (method === "GET" && path === "/robots.txt") {
    return textResponse(renderSiteRobotsTxt({ baseUrl }), "text/plain; charset=utf-8", 200, {
      cacheControl: "public, max-age=3600",
      publicCors: true,
    });
  }
  if (method === "GET" && path === "/sitemap.xml") {
    const domains = env?.DB ? await getAllScannedDomains(env.DB, 500) : [];
    return textResponse(
      renderSiteSitemapXml({ baseUrl, domains }),
      "application/xml; charset=utf-8",
      200,
      { cacheControl: "public, max-age=1800" }
    );
  }
  if (method === "GET" && path === "/llms.txt") {
    return textResponse(renderSiteLlmsTxt({ baseUrl }), "text/plain; charset=utf-8", 200, {
      cacheControl: "public, max-age=3600",
      publicCors: true,
    });
  }
  if (method === "GET" && path === "/llms-full.txt") {
    return textResponse(renderSiteLlmsFullTxt({ baseUrl }), "text/plain; charset=utf-8", 200, {
      cacheControl: "public, max-age=3600",
      publicCors: true,
    });
  }

  // --- Hosted llms.txt Auto-Sync CDN ---
  const hostedMatch = path.match(/^\/hosted\/([a-z0-9-]+)\/(llms\.txt|llms-full\.txt)$/i);
  if (method === "GET" && hostedMatch) {
    const slug = hostedMatch[1].toLowerCase();
    const file = hostedMatch[2].toLowerCase();
    const mon = await getMonitorBySlug(env.DB, slug);
    if (
      !mon ||
      mon.status !== "active" ||
      mon.key_status !== "active" ||
      !mon.host_llms_txt
    ) {
      return textResponse("Hosted llms.txt not found or subscription inactive.\n", "text/plain; charset=utf-8", 404);
    }
    const content = file === "llms.txt" ? mon.hosted_llms_txt : mon.hosted_llms_full_txt;
    if (!content) {
      return textResponse("Hosted file is not generated yet. Run a scan or wait for daily sync.\n", "text/plain; charset=utf-8", 404);
    }
    return textResponse(content, "text/plain; charset=utf-8", 200, {
      cacheControl: "public, max-age=300",
      publicCors: true,
    });
  }

  // --- Live SVG Badge (zero KV writes, D1 + ETag/304 + Edge Cache API) ---
  const badgeMatch = path.match(/^\/badge\/([^/]+)\.svg$/i);
  if (method === "GET" && badgeMatch) {
    const domain = safeDecode(badgeMatch[1]).toLowerCase().replace(/^www\./, "");
    if (!domain) return textResponse("Invalid domain", "text/plain; charset=utf-8", 400);
    const ifNoneMatch = request.headers.get("If-None-Match") || "";
    const cacheReq = new Request(request.url, { method: "GET" });
    let edgeCache = null;
    try {
      edgeCache = typeof caches !== "undefined" && caches?.default ? caches.default : null;
      if (edgeCache && !ifNoneMatch) {
        const cachedResp = await edgeCache.match(cacheReq);
        if (cachedResp) return cachedResp;
      }
    } catch {
      edgeCache = null;
    }

    const scan = env?.DB ? await getLatestScanByDomain(env.DB, domain) : null;
    const scoreTag = scan ? scan.score : "unscanned";
    const tsTag = scan ? String(scan.scannedAt || "").replace(/[^a-zA-Z0-9]/g, "") : "0";
    const etag = `W/"cr-${domain}-${scoreTag}-${tsTag}"`;

    const badgeHeaders = withSecurityHeaders(
      {
        "Content-Type": "image/svg+xml; charset=utf-8",
        "Cache-Control": BADGE_CACHE_CONTROL,
        ETag: etag,
        "Access-Control-Allow-Origin": "*",
      },
      { allowFraming: true }
    );

    if (ifNoneMatch && (ifNoneMatch === etag || ifNoneMatch.split(",").map((s) => s.trim()).includes(etag))) {
      return new Response(null, { status: 304, headers: badgeHeaders });
    }

    const svg = renderBadgeSvg({
      domain,
      score: scan ? scan.score : null,
      grade: scan ? scan.grade : "—",
    });
    const resp = new Response(svg, { status: 200, headers: badgeHeaders });
    if (edgeCache) {
      try {
        const putTask = edgeCache.put(cacheReq, resp.clone());
        if (ctx && typeof ctx.waitUntil === "function") ctx.waitUntil(putTask);
        else await putTask;
      } catch {
        // ignore cache API errors
      }
    }
    return resp;
  }

  // --- HTML Pages ---
  if (method === "GET" && path === "/") {
    const [recentScans, stats, settings] = await Promise.all([
      getRecentScans(env.DB, 10),
      getStats(env.DB),
      getAllSettings(env.DB),
    ]);
    return htmlResponse(
      renderHomePage({
        baseUrl,
        recentScans,
        stats,
        settings,
        turnstileSiteKey: getTurnstileSiteKey(env),
      })
    );
  }

  const reportMatch = path.match(/^\/r\/([^/]+)$/);
  if (method === "GET" && reportMatch) {
    const rawDomain = safeDecode(reportMatch[1]).toLowerCase().replace(/^www\./, "");
    if (!rawDomain) return htmlResponse("<h1>Invalid domain</h1>", 400);
    const scan = await getLatestScanByDomain(env.DB, rawDomain);
    if (!scan) {
      return htmlResponse(
        `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Report Not Found — CiteReady</title></head><body><h1>No scan found for this domain</h1><p>Run a live scan on <a href="${baseUrl}/">CiteReady</a>.</p></body></html>`,
        404
      );
    }
    const [history, settings] = await Promise.all([
      getMonitorHistoryByDomain(env.DB, rawDomain, 15),
      getAllSettings(env.DB),
    ]);
    const isPrint = url.searchParams.get("print") === "1";
    return htmlResponse(
      renderReportPage({
        baseUrl,
        scan,
        history,
        isPrint,
        settings,
        turnstileSiteKey: getTurnstileSiteKey(env),
      })
    );
  }

  if (method === "GET" && path === "/directory") {
    const sort = url.searchParams.get("sort") || "recent";
    const [scans, stats] = await Promise.all([
      getPublicDirectoryScans(env.DB, { limit: 60, sort }),
      getStats(env.DB),
    ]);
    return htmlResponse(renderDirectoryPage({ baseUrl, scans, stats }));
  }

  if (method === "GET" && path === "/pricing") {
    const settings = await getAllSettings(env.DB);
    return htmlResponse(renderPricingPage({ baseUrl, settings }));
  }

  const guideMatch = path.match(/^\/guides\/([a-z0-9-]+)$/);
  if (method === "GET" && guideMatch) {
    const html = renderGuidePage({ baseUrl, slug: guideMatch[1] });
    if (!html) return htmlResponse("<h1>Guide not found</h1>", 404);
    return htmlResponse(html);
  }

  if (
    method === "GET" &&
    (path === "/terms" || path === "/privacy" || path === "/refund" || path === "/compliance")
  ) {
    const settings = await getAllSettings(env.DB);
    const kind = path.slice(1);
    const html = renderLegalPage({
      baseUrl,
      kind,
      supportEmail: settings.support_email || "support@citeready.local",
    });
    if (!html) return htmlResponse("<h1>Page not found</h1>", 404);
    return htmlResponse(html);
  }

  if (method === "GET" && path === "/admin") {
    return htmlResponse(renderAdminPage({ baseUrl }), 200, {
      "Cache-Control": "no-store",
    });
  }

  // --- Public REST API (/api/v1/*) ---
  if (method === "GET" && path === "/api/v1/health") {
    return jsonResponse({
      ok: true,
      service: "citeready",
      timestamp: new Date().toISOString(),
    });
  }

  if (method === "POST" && path === "/api/v1/scan") {
    const body = await readJsonBody(request);
    if (body.__error) {
      return jsonResponse({ ok: false, error: body.__error }, 400);
    }
    const rawUrl = body.url || body.domain || "";
    let normalized;
    try {
      normalized = normalizeAndValidateUrl(String(rawUrl));
    } catch (err) {
      return jsonResponse({ ok: false, error: err.message, code: err.code }, 400);
    }

    const auth = await authenticateApiKey(request, env);
    if (auth.provided && !auth.valid) {
      return jsonResponse({ ok: false, error: auth.error }, auth.status || 401);
    }

    let rateLimitInfo = null;
    if (auth.valid) {
      if (auth.record.used_this_month >= Number(auth.record.monthly_limit)) {
        return jsonResponse(
          {
            ok: false,
            error: `Monthly scan quota reached (${auth.record.monthly_limit}/${auth.record.monthly_limit}). Upgrade plan to continue.`,
            code: "QUOTA_EXCEEDED",
          },
          429
        );
      }
    } else if (!opts.isInternal) {
      const settings = await getAllSettings(env.DB);
      const turnstileEnabled = Boolean(getTurnstileSiteKey(env));
      if (turnstileEnabled) {
        const hasTokenField =
          Object.prototype.hasOwnProperty.call(body, "turnstileToken") ||
          Object.prototype.hasOwnProperty.call(body, "cf-turnstile-response");
        const isBrowserRequest = Boolean(
          request.headers.get("Origin") ||
            request.headers.get("Referer") ||
            request.headers.get("Sec-Fetch-Mode")
        );
        const requireAll =
          String(settings.require_turnstile_all || "").toLowerCase() === "true";

        if (hasTokenField || isBrowserRequest || requireAll) {
          const token = body.turnstileToken ?? body["cf-turnstile-response"] ?? "";
          const verify = await verifyTurnstileToken({
            token,
            secret: String(env.TURNSTILE_SECRET),
            remoteIp: getClientIp(request),
            expectedAction: "scan",
            expectedHostnames: parseExpectedHostnames(env, baseUrl),
            fetcher: opts.turnstileFetcher || fetch,
          });
          if (!verify.ok) {
            return jsonResponse(
              {
                ok: false,
                error: "Human verification failed. Please retry.",
                code: "TURNSTILE_FAILED",
              },
              403
            );
          }
        }
      }

      rateLimitInfo = await checkAnonymousQuotas(request, env, settings);
      if (!rateLimitInfo.allowed) {
        const errorMsg =
          rateLimitInfo.reason === "global"
            ? `Daily anonymous scan capacity reached. Get a Pro API key at ${baseUrl}/pricing for priority scans.`
            : `Free tier limit reached (${FREE_DAILY_SCAN_LIMIT} scans per 24h). Get a Pro API key at ${baseUrl}/pricing.`;
        return jsonResponse(
          {
            ok: false,
            error: errorMsg,
            code: "RATE_LIMITED",
          },
          429
        );
      }

      // 5-minute anonymous scan dedupe (0 outbound fetches, 0 duplicate D1 rows)
      if (body.fresh !== true) {
        const recent = await getLatestScanByDomain(env.DB, normalized.domain);
        if (recent?.scannedAt) {
          const ageMs = Date.now() - Date.parse(recent.scannedAt);
          if (Number.isFinite(ageMs) && ageMs >= 0 && ageMs < ANON_DEDUPE_WINDOW_MS) {
            return jsonResponse({
              ok: true,
              cached: true,
              id: recent.id,
              domain: recent.domain,
              url: recent.url,
              score: recent.score,
              grade: recent.grade,
              breakdown: recent.breakdown,
              bots: recent.bots,
              checks: recent.checks,
              issues: recent.issues,
              generated: recent.generated,
              scannedAt: recent.scannedAt,
              reportUrl: `${baseUrl}/r/${encodeURIComponent(recent.domain)}`,
              badgeUrl: `${baseUrl}/badge/${encodeURIComponent(recent.domain)}.svg`,
              remainingFreeScans: rateLimitInfo.remaining,
            });
          }
        }
      }
    }

    let scan;
    try {
      scan = await scanSite(normalized.url, {
        internalFetch: opts.isInternal ? undefined : makeInternalFetch(env, ctx),
        publicBaseUrl: baseUrl,
        fetcher: opts.fetcher,
      });
    } catch (err) {
      return jsonResponse(
        {
          ok: false,
          error: err.message || "Scan failed.",
          code: err.code || "SCAN_FAILED",
        },
        err.status || 502
      );
    }

    if (auth.valid) {
      await incrementKeyUsage(env.DB, auth.keyHash);
    }

    const isPublic = body.isPublic === false ? false : true;
    const saved = await saveScan(env.DB, scan, { isPublic });

    return jsonResponse({
      ok: true,
      id: saved.id,
      domain: saved.domain,
      url: saved.url,
      score: saved.score,
      grade: saved.grade,
      breakdown: saved.breakdown,
      bots: saved.bots,
      checks: saved.checks,
      issues: saved.issues,
      generated: saved.generated,
      scannedAt: saved.scannedAt,
      reportUrl: `${baseUrl}/r/${encodeURIComponent(saved.domain)}`,
      badgeUrl: `${baseUrl}/badge/${encodeURIComponent(saved.domain)}.svg`,
      ...(rateLimitInfo ? { remainingFreeScans: rateLimitInfo.remaining } : {}),
    });
  }

  const apiReportMatch = path.match(/^\/api\/v1\/report\/([^/]+)$/);
  if (method === "GET" && apiReportMatch) {
    const domain = safeDecode(apiReportMatch[1]).toLowerCase().replace(/^www\./, "");
    if (!domain) return jsonResponse({ ok: false, error: "Invalid domain." }, 400);
    const scan = await getLatestScanByDomain(env.DB, domain);
    if (!scan) {
      return jsonResponse({ ok: false, error: "Report not found for this domain." }, 404);
    }
    return jsonResponse({
      ok: true,
      ...scan,
      reportUrl: `${baseUrl}/r/${encodeURIComponent(scan.domain)}`,
      badgeUrl: `${baseUrl}/badge/${encodeURIComponent(scan.domain)}.svg`,
    });
  }

  if (method === "GET" && path === "/api/v1/me") {
    const auth = await authenticateApiKey(request, env);
    if (!auth.valid) {
      return jsonResponse({ ok: false, error: auth.error || "Bearer API key required." }, auth.status || 401);
    }
    const cfg = getPlanConfig(auth.record.plan);
    const activeMonitors = await countMonitorsByKeyHash(env.DB, auth.keyHash);
    return jsonResponse({
      ok: true,
      keyPrefix: auth.record.key_prefix,
      email: auth.record.email,
      plan: auth.record.plan,
      status: auth.record.status,
      usedThisMonth: auth.record.used_this_month,
      monthlyLimit: Number(auth.record.monthly_limit),
      usageMonth: auth.record.usage_month,
      activeMonitors,
      monitorsLimit: cfg.monitors,
    });
  }

  if (method === "GET" && path === "/api/v1/monitors") {
    const auth = await authenticateApiKey(request, env);
    if (!auth.valid) {
      return jsonResponse({ ok: false, error: auth.error || "Bearer API key required." }, auth.status || 401);
    }
    const monitors = await listMonitorsByKeyHash(env.DB, auth.keyHash);
    return jsonResponse({
      ok: true,
      monitors: monitors.map((m) => ({
        id: m.id,
        domain: m.domain,
        url: m.url,
        slug: m.slug,
        hostedLlmsUrl: `${baseUrl}/hosted/${m.slug}/llms.txt`,
        hostedLlmsFullUrl: `${baseUrl}/hosted/${m.slug}/llms-full.txt`,
        webhookUrl: m.webhook_url,
        alertThreshold: m.alert_threshold,
        hostLlmsTxt: Boolean(m.host_llms_txt),
        lastScore: m.last_score,
        lastCheckedAt: m.last_checked_at,
        status: m.status,
        createdAt: m.created_at,
      })),
    });
  }

  if (method === "POST" && path === "/api/v1/monitors") {
    const auth = await authenticateApiKey(request, env);
    if (!auth.valid) {
      return jsonResponse({ ok: false, error: auth.error || "Bearer API key required." }, auth.status || 401);
    }
    const cfg = getPlanConfig(auth.record.plan);
    const currentCount = await countMonitorsByKeyHash(env.DB, auth.keyHash);
    if (currentCount >= cfg.monitors) {
      return jsonResponse(
        { ok: false, error: `Monitor limit reached for ${auth.record.plan} plan (${cfg.monitors}).` },
        403
      );
    }
    const body = await readJsonBody(request);
    if (body.__error) return jsonResponse({ ok: false, error: body.__error }, 400);

    let normalized;
    try {
      normalized = normalizeAndValidateUrl(String(body.url || body.domain || ""));
    } catch (err) {
      return jsonResponse({ ok: false, error: err.message, code: err.code }, 400);
    }

    let webhookUrl = null;
    if (body.webhookUrl) {
      try {
        webhookUrl = validateWebhookUrl(String(body.webhookUrl));
      } catch (err) {
        return jsonResponse({ ok: false, error: `Invalid webhookUrl: ${err.message}` }, 400);
      }
    }

    let slug = sanitizeSlug(body.slug || normalized.domain.replace(/\./g, "-"));
    if (!slug) slug = `site-${crypto.randomUUID().slice(0, 8)}`;
    const existingSlug = await getMonitorBySlug(env.DB, slug);
    if (existingSlug) {
      slug = `${slug.slice(0, 48)}-${crypto.randomUUID().slice(0, 6)}`;
    }

    let initialScan = null;
    try {
      initialScan = await scanSite(normalized.url, {
        internalFetch: makeInternalFetch(env, ctx),
        publicBaseUrl: baseUrl,
        fetcher: opts.fetcher,
      });
      await saveScan(env.DB, initialScan, { isPublic: true });
    } catch {
      // Allow monitor creation even if initial scan fails transiently
      initialScan = null;
    }

    const rawThreshold =
      body.alertThreshold !== undefined &&
      body.alertThreshold !== null &&
      body.alertThreshold !== ""
        ? Number(body.alertThreshold)
        : 80;
    const alertThreshold = Number.isFinite(rawThreshold)
      ? Math.max(0, Math.min(100, rawThreshold))
      : 80;
    const monitor = await createMonitor(env.DB, {
      keyHash: auth.keyHash,
      domain: normalized.domain,
      url: normalized.url,
      slug,
      webhookUrl,
      alertThreshold,
      hostLlmsTxt: body.hostLlmsTxt !== false,
      lastScore: initialScan?.score ?? null,
      lastCheckedAt: initialScan?.scannedAt ?? null,
      hostedLlmsTxt: initialScan?.generated?.llmsTxt ?? null,
      hostedLlmsFullTxt: initialScan?.generated?.llmsFullTxt ?? null,
    });

    return jsonResponse(
      {
        ok: true,
        monitor: {
          id: monitor.id,
          domain: monitor.domain,
          url: monitor.url,
          slug: monitor.slug,
          hostedLlmsUrl: `${baseUrl}/hosted/${monitor.slug}/llms.txt`,
          hostedLlmsFullUrl: `${baseUrl}/hosted/${monitor.slug}/llms-full.txt`,
          webhookUrl: monitor.webhook_url,
          alertThreshold: monitor.alert_threshold,
          hostLlmsTxt: Boolean(monitor.host_llms_txt),
          lastScore: monitor.last_score,
          lastCheckedAt: monitor.last_checked_at,
          status: monitor.status,
        },
      },
      201
    );
  }

  const deleteMonitorMatch = path.match(/^\/api\/v1\/monitors\/([a-zA-Z0-9-]+)$/);
  if (method === "DELETE" && deleteMonitorMatch) {
    const auth = await authenticateApiKey(request, env);
    if (!auth.valid) {
      return jsonResponse({ ok: false, error: auth.error || "Bearer API key required." }, auth.status || 401);
    }
    const deleted = await deleteMonitor(env.DB, deleteMonitorMatch[1], auth.keyHash);
    if (!deleted) {
      return jsonResponse({ ok: false, error: "Monitor not found." }, 404);
    }
    return jsonResponse({ ok: true, deletedId: deleteMonitorMatch[1] });
  }

  // --- Billing Webhooks ---
  const webhookMatch = path.match(/^\/api\/v1\/webhooks\/([a-z0-9_-]+)$/i);
  if (method === "POST" && webhookMatch) {
    const MAX_WEBHOOK_BYTES = 256 * 1024;
    const declaredLen = Number(request.headers.get("Content-Length") || 0);
    if (Number.isFinite(declaredLen) && declaredLen > MAX_WEBHOOK_BYTES) {
      return jsonResponse({ ok: false, error: "Webhook payload too large." }, 413, { cors: false });
    }
    const rawBody = await request.text();
    if (rawBody.length > MAX_WEBHOOK_BYTES) {
      return jsonResponse({ ok: false, error: "Webhook payload too large." }, 413, { cors: false });
    }
    const res = await handleBillingWebhook({
      env,
      provider: webhookMatch[1],
      rawBody,
      headers: request.headers,
    });
    return jsonResponse(res.body, res.status, { cors: false });
  }

  // --- Admin API (strict constant-time X-Admin-Token) ---
  if (path.startsWith("/api/admin/")) {
    const adminCheck = verifyAdminRequest(request, env);
    if (!adminCheck.ok) {
      return jsonResponse({ ok: false, error: adminCheck.error }, adminCheck.status, { cors: false });
    }

    if (method === "GET" && path === "/api/admin/overview") {
      const [stats, settings, keys, webhookEvents, recentScans] = await Promise.all([
        getStats(env.DB),
        getAllSettings(env.DB),
        listApiKeys(env.DB, 100),
        listRecentWebhookEvents(env.DB, 25),
        getRecentScans(env.DB, 15),
      ]);
      return jsonResponse({ ok: true, stats, settings, keys, webhookEvents, recentScans }, 200, { cors: false });
    }

    if (method === "POST" && path === "/api/admin/settings") {
      const body = await readJsonBody(request);
      if (body.__error) return jsonResponse({ ok: false, error: body.__error }, 400, { cors: false });
      const updated = await upsertSettings(env.DB, body.settings || body);
      return jsonResponse({ ok: true, updated }, 200, { cors: false });
    }

    if (method === "POST" && path === "/api/admin/keys") {
      const body = await readJsonBody(request);
      if (body.__error) return jsonResponse({ ok: false, error: body.__error }, 400, { cors: false });
      const created = await provisionApiKey(env.DB, {
        email: body.email || "manual@citeready.local",
        plan: body.plan || "pro",
        provider: "manual",
        externalSubId: body.externalSubId || null,
      });
      return jsonResponse({ ok: true, ...created }, 201, { cors: false });
    }

    if (method === "POST" && path === "/api/admin/keys/revoke") {
      const body = await readJsonBody(request);
      if (body.__error) return jsonResponse({ ok: false, error: body.__error }, 400, { cors: false });
      let keyHash = body.keyHash || null;
      if (!keyHash && body.apiKey) keyHash = await sha256Hex(String(body.apiKey));
      const changed = await revokeApiKeyByHashOrPrefix(env.DB, {
        keyHash,
        keyPrefix: body.keyPrefix || null,
      });
      return jsonResponse({ ok: true, revoked: changed }, 200, { cors: false });
    }

    if (method === "POST" && path === "/api/admin/test-webhook") {
      const body = await readJsonBody(request);
      if (body.__error) return jsonResponse({ ok: false, error: body.__error }, 400, { cors: false });
      const outcome = await handleAdminTestWebhook(env.DB, body);
      return jsonResponse({ ok: true, outcome }, 200, { cors: false });
    }

    if (method === "POST" && path === "/api/admin/run-cron") {
      const summary = await runScheduledMonitors(env, {
        internalFetch: makeInternalFetch(env, ctx),
        fetcher: opts.fetcher,
      });
      return jsonResponse({ ok: true, summary }, 200, { cors: false });
    }

    return jsonResponse({ ok: false, error: "Unknown admin route." }, 404, { cors: false });
  }

  return htmlResponse(
    `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>404 — CiteReady</title></head><body><h1>404 Not Found</h1><p><a href="${baseUrl}/">Back to CiteReady</a></p></body></html>`,
    404
  );
}

export default {
  async fetch(request, env, ctx) {
    try {
      return await handleRequest(request, env, ctx);
    } catch (err) {
      console.error("Unhandled worker error:", err);
      return jsonResponse(
        { ok: false, error: "Internal server error." },
        500,
        { cors: request.url.includes("/api/v1/") }
      );
    }
  },
  async scheduled(event, env, ctx) {
    const task = runScheduledMonitors(env, {
      internalFetch: makeInternalFetch(env, ctx),
    });
    if (ctx && typeof ctx.waitUntil === "function") {
      ctx.waitUntil(task);
    } else {
      await task;
    }
  },
};
