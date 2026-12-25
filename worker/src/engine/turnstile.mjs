// Cloudflare Turnstile server-side verification (fail-closed, zero dependencies).

const SITEVERIFY_URL = "https://challenges.cloudflare.com/turnstile/v0/siteverify";
const VERIFY_TIMEOUT_MS = 10_000;
const MAX_TOKEN_LENGTH = 2048;

/**
 * Parse allowed Turnstile hostnames from env.TURNSTILE_HOSTNAMES (comma-separated),
 * falling back to the hostname of baseUrl. Never auto-adds localhost/127.0.0.1.
 */
export function parseExpectedHostnames(env, baseUrl) {
  const set = new Set();
  const raw = env?.TURNSTILE_HOSTNAMES ? String(env.TURNSTILE_HOSTNAMES) : "";
  if (raw.trim()) {
    for (const part of raw.split(",")) {
      const host = part.trim().toLowerCase();
      if (host) set.add(host);
    }
  }
  if (set.size === 0 && baseUrl) {
    try {
      const host = new URL(baseUrl).hostname.toLowerCase();
      if (host) set.add(host);
    } catch {
      // leave empty -> verification fails closed
    }
  }
  return set;
}

/**
 * Verify a single-use Turnstile token against Cloudflare's canonical siteverify endpoint.
 * Enforces token shape, action match, hostname allowlist, and fails closed on any error.
 */
export async function verifyTurnstileToken({
  token,
  secret,
  remoteIp,
  expectedAction = "scan",
  expectedHostnames,
  fetcher = fetch,
}) {
  if (typeof token !== "string") {
    return { ok: false, reason: "missing_token" };
  }
  const trimmed = token.trim();
  if (!trimmed || trimmed.length > MAX_TOKEN_LENGTH) {
    return { ok: false, reason: "invalid_token_length" };
  }
  if (!secret || typeof secret !== "string") {
    return { ok: false, reason: "missing_secret" };
  }

  const hostSet =
    expectedHostnames instanceof Set
      ? expectedHostnames
      : new Set(
          Array.isArray(expectedHostnames)
            ? expectedHostnames.map((h) => String(h).trim().toLowerCase()).filter(Boolean)
            : []
        );
  if (hostSet.size === 0) {
    return { ok: false, reason: "missing_expected_hostnames" };
  }

  const params = new URLSearchParams();
  params.set("secret", secret);
  params.set("response", trimmed);
  if (remoteIp && typeof remoteIp === "string") {
    params.set("remoteip", remoteIp);
  }

  let response;
  try {
    response = await fetcher(SITEVERIFY_URL, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: params.toString(),
      signal: AbortSignal.timeout(VERIFY_TIMEOUT_MS),
    });
  } catch {
    return { ok: false, reason: "siteverify_network_error" };
  }

  if (!response || !response.ok) {
    return { ok: false, reason: "siteverify_http_error" };
  }

  let result;
  try {
    result = await response.json();
  } catch {
    return { ok: false, reason: "siteverify_invalid_json" };
  }

  if (!result || result.success !== true) {
    return {
      ok: false,
      reason: "verification_failed",
      errorCodes: Array.isArray(result?.["error-codes"]) ? result["error-codes"] : [],
    };
  }
  if (expectedAction && result.action !== expectedAction) {
    return { ok: false, reason: "action_mismatch" };
  }
  const returnedHost = typeof result.hostname === "string" ? result.hostname.toLowerCase() : "";
  if (!returnedHost || !hostSet.has(returnedHost)) {
    return { ok: false, reason: "hostname_mismatch" };
  }

  return { ok: true, hostname: returnedHost, action: result.action };
}
