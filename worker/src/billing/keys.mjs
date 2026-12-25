// Web Crypto API key generation, SHA-256 hashing, and constant-time comparisons.

import { createApiKeyRecord, currentMonthKey } from "../db/queries.mjs";

export const PLAN_LIMITS = {
  free: { monthlyScans: 5, monitors: 0 },
  pro: { monthlyScans: 500, monitors: 5 },
  agency: { monthlyScans: 2500, monitors: 25 },
};

const encoder = new TextEncoder();

export function getPlanConfig(plan) {
  const key = String(plan || "pro").toLowerCase();
  return PLAN_LIMITS[key] || PLAN_LIMITS.pro;
}

export function normalizePlan(rawPlan) {
  const s = String(rawPlan || "").toLowerCase();
  if (s.includes("agency") || s.includes("team") || s.includes("enterprise")) return "agency";
  if (s.includes("pro") || s.includes("starter") || s.includes("growth") || s.includes("monthly")) return "pro";
  return "pro";
}

function bytesToHex(bytes) {
  let out = "";
  for (let i = 0; i < bytes.length; i++) {
    out += bytes[i].toString(16).padStart(2, "0");
  }
  return out;
}

export function bytesToBase64(bytes) {
  let bin = "";
  for (let i = 0; i < bytes.length; i++) {
    bin += String.fromCharCode(bytes[i]);
  }
  return btoa(bin);
}

export function generateApiKey() {
  const rand = new Uint8Array(16);
  crypto.getRandomValues(rand);
  return `cr_live_${bytesToHex(rand)}`;
}

export function extractKeyPrefix(rawKey) {
  return String(rawKey || "").slice(0, 14);
}

export async function sha256Hex(value) {
  const data = encoder.encode(String(value ?? ""));
  const digest = await crypto.subtle.digest("SHA-256", data);
  return bytesToHex(new Uint8Array(digest));
}

export async function hmacSha256Bytes(secret, message) {
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(String(secret)),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const sig = await crypto.subtle.sign("HMAC", key, encoder.encode(String(message)));
  return new Uint8Array(sig);
}

export async function hmacSha256Hex(secret, message) {
  return bytesToHex(await hmacSha256Bytes(secret, message));
}

/**
 * Constant-time string comparison (UTF-8 byte-level, always scans fixed max length).
 */
export function timingSafeEqual(a, b) {
  if (typeof a !== "string" || typeof b !== "string") return false;
  const ba = encoder.encode(a);
  const bb = encoder.encode(b);
  const maxLen = Math.max(ba.length, bb.length);
  let diff = ba.length ^ bb.length;
  for (let i = 0; i < maxLen; i++) {
    diff |= (ba[i] ?? 0) ^ (bb[i] ?? 0);
  }
  return diff === 0;
}

export async function provisionApiKey(db, { email, plan = "pro", provider = "manual", externalSubId = null }) {
  const normalizedPlan = normalizePlan(plan);
  const cfg = getPlanConfig(normalizedPlan);
  const rawKey = generateApiKey();
  const keyHash = await sha256Hex(rawKey);
  const keyPrefix = extractKeyPrefix(rawKey);
  const record = await createApiKeyRecord(db, {
    keyHash,
    keyPrefix,
    email: email || "unknown@citeready.local",
    plan: normalizedPlan,
    status: "active",
    monthlyLimit: cfg.monthlyScans,
    usageMonth: currentMonthKey(),
    provider,
    externalSubId,
  });
  return {
    apiKey: rawKey,
    keyPrefix,
    keyHash,
    plan: normalizedPlan,
    monthlyLimit: cfg.monthlyScans,
    monitorsLimit: cfg.monitors,
    status: record.status,
    email: record.email,
    provider: record.provider,
    externalSubId: record.externalSubId,
    createdAt: record.createdAt,
  };
}
