// Billing webhook verification (HMAC-SHA256 + constant-time) & lifecycle handler.

import {
  bytesToBase64,
  getPlanConfig,
  hmacSha256Bytes,
  hmacSha256Hex,
  normalizePlan,
  provisionApiKey,
  sha256Hex,
  timingSafeEqual,
} from "./keys.mjs";
import {
  getApiKeyByExternalSub,
  getWebhookEvent,
  recordWebhookEvent,
  revokeApiKeyBySub,
  updateApiKeyByHash,
} from "../db/queries.mjs";

export const SUPPORTED_PROVIDERS = [
  "lemonsqueezy",
  "polar",
  "stripe",
  "lava",
  "yookassa",
  "tribute",
];

const REPLAY_TOLERANCE_SEC = 300; // 5 minutes

function parseStripeHeader(header) {
  if (!header) return null;
  let timestamp = null;
  const v1 = [];
  for (const part of String(header).split(",")) {
    const idx = part.indexOf("=");
    if (idx === -1) continue;
    const k = part.slice(0, idx).trim();
    const v = part.slice(idx + 1).trim();
    if (k === "t") timestamp = Number(v);
    if (k === "v1" && v) v1.push(v);
  }
  if (!Number.isFinite(timestamp) || v1.length === 0) return null;
  return { timestamp, v1 };
}

function getProviderSecret(env, provider) {
  switch (provider) {
    case "lemonsqueezy":
      return env?.LEMONSQUEEZY_WEBHOOK_SECRET || "";
    case "stripe":
      return env?.STRIPE_WEBHOOK_SECRET || "";
    case "polar":
      return env?.POLAR_WEBHOOK_SECRET || "";
    case "lava":
      return env?.LAVA_WEBHOOK_SECRET || "";
    case "yookassa":
      return env?.YOOKASSA_WEBHOOK_SECRET || "";
    case "tribute":
      return env?.TRIBUTE_WEBHOOK_SECRET || "";
    default:
      return "";
  }
}

export async function verifyWebhookSignature({ provider, rawBody, headers, secret, nowSec = Math.floor(Date.now() / 1000) }) {
  if (!secret) {
    return { valid: false, reason: `Webhook secret not configured for ${provider}.`, status: 503 };
  }

  const getHeader = (name) => {
    if (!headers) return "";
    if (typeof headers.get === "function") return headers.get(name) || "";
    const lower = name.toLowerCase();
    for (const [k, v] of Object.entries(headers)) {
      if (k.toLowerCase() === lower) return String(v || "");
    }
    return "";
  };

  if (provider === "lemonsqueezy") {
    const sig = getHeader("X-Signature").trim().toLowerCase();
    if (!sig) return { valid: false, reason: "Missing X-Signature header.", status: 401 };
    const expected = await hmacSha256Hex(secret, rawBody);
    return timingSafeEqual(sig, expected)
      ? { valid: true }
      : { valid: false, reason: "Invalid LemonSqueezy signature.", status: 401 };
  }

  if (provider === "stripe") {
    const parsed = parseStripeHeader(getHeader("Stripe-Signature"));
    if (!parsed) return { valid: false, reason: "Missing or malformed Stripe-Signature header.", status: 401 };
    if (Math.abs(nowSec - parsed.timestamp) > REPLAY_TOLERANCE_SEC) {
      return { valid: false, reason: "Stripe webhook timestamp outside replay window.", status: 401 };
    }
    const expected = await hmacSha256Hex(secret, `${parsed.timestamp}.${rawBody}`);
    const match = parsed.v1.some((sig) => timingSafeEqual(sig.toLowerCase(), expected));
    return match
      ? { valid: true }
      : { valid: false, reason: "Invalid Stripe signature.", status: 401 };
  }

  if (provider === "polar") {
    const sigHeader = getHeader("webhook-signature").trim();
    if (!sigHeader) return { valid: false, reason: "Missing webhook-signature header.", status: 401 };
    const msgId = getHeader("webhook-id").trim();
    const tsHeader = getHeader("webhook-timestamp").trim();
    // Standard Webhooks (webhook-id + webhook-timestamp + v1,<base64>)
    if (msgId && tsHeader) {
      const ts = Number(tsHeader);
      if (!Number.isFinite(ts) || Math.abs(nowSec - ts) > REPLAY_TOLERANCE_SEC) {
        return { valid: false, reason: "Polar webhook timestamp outside replay window.", status: 401 };
      }
      const signed = `${msgId}.${tsHeader}.${rawBody}`;
      const expectedBytes = await hmacSha256Bytes(secret, signed);
      const expectedB64 = bytesToBase64(expectedBytes);
      const candidates = sigHeader.split(/\s+/).map((s) => s.replace(/^v1,/, ""));
      if (candidates.some((c) => timingSafeEqual(c, expectedB64))) {
        return { valid: true };
      }
      return { valid: false, reason: "Invalid Polar webhook signature.", status: 401 };
    }
    // Raw hex HMAC fallback
    const expectedHex = await hmacSha256Hex(secret, rawBody);
    const cleaned = sigHeader.replace(/^v1[,=]/, "").toLowerCase();
    return timingSafeEqual(cleaned, expectedHex)
      ? { valid: true }
      : { valid: false, reason: "Invalid Polar signature.", status: 401 };
  }

  if (provider === "lava" || provider === "yookassa" || provider === "tribute") {
    const apiKeyHeader = getHeader("X-Api-Key").trim();
    if (apiKeyHeader) {
      return timingSafeEqual(apiKeyHeader, secret)
        ? { valid: true }
        : { valid: false, reason: `Invalid ${provider} API key.`, status: 401 };
    }
    const sig = (getHeader("X-Signature") || getHeader("trbt-signature")).trim().toLowerCase();
    if (!sig) return { valid: false, reason: `Missing X-Api-Key or X-Signature for ${provider}.`, status: 401 };
    const expected = await hmacSha256Hex(secret, rawBody);
    return timingSafeEqual(sig, expected)
      ? { valid: true }
      : { valid: false, reason: `Invalid ${provider} signature.`, status: 401 };
  }

  return { valid: false, reason: `Unsupported provider: ${provider}`, status: 404 };
}

function classifyAction(eventType) {
  const t = String(eventType || "").toLowerCase();
  if (/cancel|expire|revok|refund|chargeback|past_due|deleted|failed|unpaid/.test(t)) {
    return "revoke";
  }
  if (/updated|changed|upgraded|downgraded/.test(t)) {
    return "update";
  }
  if (/created|active|paid|renew|succeeded|completed|order_created|new_subscription|payment/.test(t)) {
    return "activate";
  }
  return "ignore";
}

function extractEventFields(provider, payload) {
  const p = payload && typeof payload === "object" ? payload : {};
  const data = p.data || p.object || {};
  const attrs = data.attributes || {};
  const meta = p.meta || {};

  if (provider === "lemonsqueezy") {
    const eventType = meta.event_name || p.event_name || "";
    const subId = data.id || attrs.subscription_id || attrs.order_number || "";
    const email = attrs.user_email || meta.custom_data?.email || "customer@example.com";
    const planRaw = meta.custom_data?.plan || attrs.variant_name || attrs.product_name || "pro";
    const eventId = meta.event_id || `${provider}:${eventType}:${subId}:${attrs.updated_at || attrs.created_at || ""}`;
    return { eventId, eventType, email, plan: normalizePlan(planRaw), subId: String(subId) };
  }

  if (provider === "stripe") {
    const eventType = p.type || "";
    const obj = data.object || data;
    const subId = obj.subscription || obj.id || "";
    const email = obj.customer_email || obj.receipt_email || obj.metadata?.email || "customer@example.com";
    const planRaw = obj.metadata?.plan || obj.items?.data?.[0]?.price?.lookup_key || "pro";
    const eventId = p.id || `${provider}:${eventType}:${subId}`;
    return { eventId, eventType, email, plan: normalizePlan(planRaw), subId: String(subId) };
  }

  if (provider === "polar") {
    const eventType = p.type || p.event || "";
    const subId = data.subscription_id || data.id || "";
    const email = data.user?.email || data.customer?.email || data.metadata?.email || "customer@example.com";
    const planRaw = data.product?.name || data.metadata?.plan || "pro";
    const eventId = p.id || `${provider}:${eventType}:${subId}:${data.modified_at || data.created_at || ""}`;
    return { eventId, eventType, email, plan: normalizePlan(planRaw), subId: String(subId) };
  }

  // CIS providers: lava, yookassa, tribute (and normalized test webhooks)
  const eventType = p.event || p.event_type || p.type || data.status || "";
  const subId =
    p.subscription_id || p.contractId || p.object?.id || data.id || p.payload?.subscription_id || "";
  const email =
    p.email || p.buyer?.email || p.object?.metadata?.email || p.payload?.email || "customer@example.com";
  const planRaw =
    p.plan || p.product?.title || p.object?.metadata?.plan || p.payload?.plan || "pro";
  const eventId =
    p.event_id || p.id || `${provider}:${eventType}:${subId}`;
  return { eventId, eventType, email, plan: normalizePlan(planRaw), subId: String(subId) };
}

export async function applyBillingEvent(db, { provider, eventId, eventType, email, plan, subId }) {
  const safeEventId = String(eventId || (await sha256Hex(`${provider}:${eventType}:${subId}:${email}`))).slice(0, 128);
  const existing = await getWebhookEvent(db, safeEventId);
  if (existing) {
    return { ok: true, duplicate: true, eventId: safeEventId, action: "duplicate" };
  }

  const action = classifyAction(eventType);
  let result = { ok: true, duplicate: false, eventId: safeEventId, action };

  if (action === "activate") {
    const existingKey = await getApiKeyByExternalSub(db, provider, subId);
    if (existingKey) {
      const cfg = getPlanConfig(plan);
      await updateApiKeyByHash(db, existingKey.key_hash, {
        status: "active",
        plan,
        monthlyLimit: cfg.monthlyScans,
      });
      result = {
        ...result,
        reactivated: true,
        keyPrefix: existingKey.key_prefix,
        plan,
      };
    } else {
      const created = await provisionApiKey(db, {
        email,
        plan,
        provider,
        externalSubId: subId || safeEventId,
      });
      result = {
        ...result,
        created: true,
        keyPrefix: created.keyPrefix,
        plan: created.plan,
        apiKeyPreview: created.keyPrefix,
      };
    }
  } else if (action === "update") {
    const existingKey = await getApiKeyByExternalSub(db, provider, subId);
    if (existingKey) {
      const cfg = getPlanConfig(plan);
      await updateApiKeyByHash(db, existingKey.key_hash, {
        plan,
        monthlyLimit: cfg.monthlyScans,
      });
      result = { ...result, updated: true, keyPrefix: existingKey.key_prefix, plan };
    }
  } else if (action === "revoke") {
    const count = subId ? await revokeApiKeyBySub(db, provider, subId) : 0;
    result = { ...result, revoked: count };
  }

  await recordWebhookEvent(db, {
    eventId: safeEventId,
    provider,
    eventType: eventType || "unknown",
    status: action,
    summary: JSON.stringify({ email, plan, subId, action }),
  });

  return result;
}

export async function handleBillingWebhook({ env, provider, rawBody, headers, nowSec }) {
  const normProvider = String(provider || "").toLowerCase();
  if (!SUPPORTED_PROVIDERS.includes(normProvider)) {
    return { status: 404, body: { ok: false, error: `Unknown billing provider: ${normProvider}` } };
  }

  const secret = getProviderSecret(env, normProvider);
  const check = await verifyWebhookSignature({
    provider: normProvider,
    rawBody,
    headers,
    secret,
    nowSec,
  });
  if (!check.valid) {
    return { status: check.status || 401, body: { ok: false, error: check.reason } };
  }

  let payload;
  try {
    payload = JSON.parse(rawBody);
  } catch {
    return { status: 400, body: { ok: false, error: "Invalid JSON webhook payload." } };
  }

  const fields = extractEventFields(normProvider, payload);
  const outcome = await applyBillingEvent(env.DB, { provider: normProvider, ...fields });
  return { status: 200, body: outcome };
}

/**
 * Admin-triggered test webhook simulator (bypasses external HMAC because admin auth already succeeded).
 */
export async function handleAdminTestWebhook(db, body = {}) {
  const provider = SUPPORTED_PROVIDERS.includes(String(body.provider || "").toLowerCase())
    ? String(body.provider).toLowerCase()
    : "lemonsqueezy";
  const eventType = String(body.event_type || body.eventType || "subscription_created");
  const email = String(body.email || "test@citeready.local");
  const plan = normalizePlan(body.plan || "pro");
  const subId = String(body.external_sub_id || body.subId || `test_${Date.now()}`);
  const eventId = String(body.event_id || `admin_test_${crypto.randomUUID()}`);

  return applyBillingEvent(db, { provider, eventId, eventType, email, plan, subId });
}
