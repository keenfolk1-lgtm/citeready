// Strict URL normalizer and SSRF guard for CiteReady (zero dependencies).

const ALLOWED_PROTOCOLS = new Set(["http:", "https:"]);
const ALLOWED_PORTS = new Set(["", "80", "443"]);

const BLOCKED_HOSTNAMES = new Set([
  "localhost",
  "localhost.localdomain",
  "ip6-localhost",
  "ip6-loopback",
  "metadata.google.internal",
  "metadata.goog",
  "metadata",
  "instance-data",
  "kubernetes.default.svc",
]);

const BLOCKED_SUFFIXES = [
  ".localhost",
  ".local",
  ".internal",
  ".localdomain",
  ".home.arpa",
  ".corp",
  ".lan",
  ".onion",
];

/**
 * Check if a string looks like a non-canonical IPv4 literal
 * (integer, hex, octal, or short-form like 127.1).
 */
function parseNonCanonicalIpv4(host) {
  // Pure decimal integer (e.g. 2130706433)
  if (/^\d+$/.test(host)) {
    const n = Number(host);
    if (!Number.isInteger(n) || n < 0 || n > 0xffffffff) return null;
    return [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255];
  }
  // Pure hex (e.g. 0x7f000001)
  if (/^0x[0-9a-f]+$/i.test(host)) {
    const n = parseInt(host, 16);
    if (!Number.isInteger(n) || n < 0 || n > 0xffffffff) return null;
    return [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255];
  }
  // Dotted forms with 1-4 parts (may contain octal 0177 or hex 0x7f)
  const parts = host.split(".");
  if (parts.length < 2 || parts.length > 4) return null;
  const nums = [];
  for (const part of parts) {
    if (!part) return null;
    let val;
    if (/^0x[0-9a-f]+$/i.test(part)) {
      val = parseInt(part, 16);
    } else if (/^0[0-7]+$/.test(part)) {
      val = parseInt(part, 8);
    } else if (/^\d+$/.test(part)) {
      val = parseInt(part, 10);
    } else {
      return null;
    }
    if (!Number.isInteger(val) || val < 0) return null;
    nums.push(val);
  }
  // Expand short-form dotted IPv4 (a.b -> a.0.0.b, a.b.c -> a.b.0.c)
  if (nums.length === 4) {
    if (nums.some((x) => x > 255)) return null;
    return nums;
  }
  if (nums.length === 3) {
    if (nums[0] > 255 || nums[1] > 255 || nums[2] > 0xffff) return null;
    return [nums[0], nums[1], (nums[2] >>> 8) & 255, nums[2] & 255];
  }
  if (nums.length === 2) {
    if (nums[0] > 255 || nums[1] > 0xffffff) return null;
    return [
      nums[0],
      (nums[1] >>> 16) & 255,
      (nums[1] >>> 8) & 255,
      nums[1] & 255,
    ];
  }
  return null;
}

export function isBlockedIpv4(octets) {
  if (!octets || octets.length !== 4) return false;
  const [a, b, c] = octets;
  if (a === 0) return true; // 0.0.0.0/8 ("this host on this network")
  if (a === 10) return true; // 10.0.0.0/8 RFC1918
  if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10 CGNAT
  if (a === 127) return true; // 127.0.0.0/8 loopback
  if (a === 169 && b === 254) return true; // 169.254.0.0/16 link-local & cloud metadata
  if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12 RFC1918
  if (a === 192 && b === 0 && c === 0) return true; // 192.0.0.0/24 IETF protocol assignments
  if (a === 192 && b === 0 && c === 2) return true; // 192.0.2.0/24 TEST-NET-1
  if (a === 192 && b === 88 && c === 99) return true; // 192.88.99.0/24 deprecated 6to4 relay
  if (a === 192 && b === 168) return true; // 192.168.0.0/16 RFC1918
  if (a === 198 && (b === 18 || b === 19)) return true; // 198.18.0.0/15 benchmarking
  if (a === 198 && b === 51 && c === 100) return true; // 198.51.100.0/24 TEST-NET-2
  if (a === 203 && b === 0 && c === 113) return true; // 203.0.113.0/24 TEST-NET-3
  if (a >= 224) return true; // 224.0.0.0/4 multicast + 240.0.0.0/4 reserved + broadcast
  return false;
}

function expandIpv6(raw) {
  let addr = raw.toLowerCase();
  if (addr.startsWith("[") && addr.endsWith("]")) {
    addr = addr.slice(1, -1);
  }
  const zoneIdx = addr.indexOf("%");
  if (zoneIdx !== -1) addr = addr.slice(0, zoneIdx);

  // Convert trailing IPv4 dotted-quad (e.g. ::ffff:127.0.0.1) to two hex groups
  if (addr.includes(".")) {
    const lastColon = addr.lastIndexOf(":");
    if (lastColon === -1) return null;
    const v4Part = addr.slice(lastColon + 1);
    const octets = parseNonCanonicalIpv4(v4Part);
    if (!octets) return null;
    const h1 = ((octets[0] << 8) | octets[1]).toString(16);
    const h2 = ((octets[2] << 8) | octets[3]).toString(16);
    addr = `${addr.slice(0, lastColon + 1)}${h1}:${h2}`;
  }

  const halves = addr.split("::");
  if (halves.length > 2) return null;
  let left = halves[0] ? halves[0].split(":") : [];
  let right = halves.length === 2 && halves[1] ? halves[1].split(":") : [];
  if (halves.length === 1 && left.length !== 8) return null;
  const missing = 8 - left.length - right.length;
  if (missing < 0) return null;
  const full = [...left, ...Array(missing).fill("0"), ...right];
  if (full.length !== 8) return null;

  const groups = [];
  for (const g of full) {
    if (!/^[0-9a-f]{1,4}$/.test(g)) return null;
    groups.push(parseInt(g, 16));
  }
  return groups;
}

export function isBlockedIpv6(hostname) {
  if (!hostname.includes(":")) return false;
  const g = expandIpv6(hostname);
  if (!g) return true; // Malformed IPv6 literal -> block fail-closed

  const allZeroExceptLast =
    g[0] === 0 && g[1] === 0 && g[2] === 0 && g[3] === 0 && g[4] === 0 && g[5] === 0 && g[6] === 0;
  // :: (unspecified) and ::1 (loopback)
  if (allZeroExceptLast && (g[7] === 0 || g[7] === 1)) return true;

  // ::ffff:0:0/96 IPv4-mapped IPv6
  if (
    g[0] === 0 && g[1] === 0 && g[2] === 0 && g[3] === 0 && g[4] === 0 && g[5] === 0xffff
  ) {
    const octets = [(g[6] >>> 8) & 255, g[6] & 255, (g[7] >>> 8) & 255, g[7] & 255];
    if (isBlockedIpv4(octets)) return true;
  }

  // ::/96 IPv4-compatible IPv6 (deprecated)
  if (g[0] === 0 && g[1] === 0 && g[2] === 0 && g[3] === 0 && g[4] === 0 && g[5] === 0) {
    return true;
  }

  // 64:ff9b::/96 NAT64 well-known prefix
  if (g[0] === 0x0064 && g[1] === 0xff9b && g[2] === 0 && g[3] === 0 && g[4] === 0 && g[5] === 0) {
    const octets = [(g[6] >>> 8) & 255, g[6] & 255, (g[7] >>> 8) & 255, g[7] & 255];
    if (isBlockedIpv4(octets)) return true;
  }

  // 64:ff9b:1::/48 NAT64 local-use prefix (RFC 8215)
  if (g[0] === 0x0064 && g[1] === 0xff9b && g[2] === 0x0001) return true;

  // 2002::/16 6to4 (encapsulates IPv4 in groups 1..2; block to prevent bypass)
  if (g[0] === 0x2002) return true;

  // 2001:0000::/32 Teredo tunneling
  if (g[0] === 0x2001 && g[1] === 0x0000) return true;

  // fc00::/7 Unique Local Address (ULA)
  if ((g[0] & 0xfe00) === 0xfc00) return true;
  // fe80::/10 Link-local
  if ((g[0] & 0xffc0) === 0xfe80) return true;
  // fec0::/10 Deprecated site-local
  if ((g[0] & 0xffc0) === 0xfec0) return true;
  // ff00::/8 Multicast
  if ((g[0] & 0xff00) === 0xff00) return true;
  // 2001:db8::/32 Documentation
  if (g[0] === 0x2001 && g[1] === 0x0db8) return true;

  return false;
}

export function isBlockedHost(rawHostname) {
  if (!rawHostname || typeof rawHostname !== "string") return true;
  const host = rawHostname.trim().toLowerCase().replace(/\.+$/, "");
  if (!host) return true;
  if (host.includes("%") || host.includes("@") || host.includes("\\")) return true;
  if (BLOCKED_HOSTNAMES.has(host)) return true;
  if (BLOCKED_SUFFIXES.some((s) => host.endsWith(s))) return true;

  // Reject single-label hostnames (no dot, not IPv6) like "metadata" or "intranet"
  if (!host.includes(".") && !host.includes(":")) return true;

  // IPv6 literal
  if (host.includes(":")) {
    return isBlockedIpv6(host);
  }

  // IPv4 literal (canonical or integer/hex/octal/short form)
  const ipv4 = parseNonCanonicalIpv4(host);
  if (ipv4) {
    return isBlockedIpv4(ipv4);
  }

  // Basic DNS label sanity check
  if (host.length > 253) return true;
  const labels = host.split(".");
  for (const label of labels) {
    if (!label || label.length > 63 || !/^[a-z0-9-]+$/i.test(label)) return true;
  }
  return false;
}

function extractRawAuthorityHost(input) {
  const afterScheme = input.replace(/^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//, "");
  const authority = afterScheme.split(/[/?#]/)[0] || "";
  if (!authority) return "";
  if (authority.includes("@")) return "@INVALID@";
  if (authority.startsWith("[")) {
    const end = authority.indexOf("]");
    return end === -1 ? "@INVALID@" : authority.slice(0, end + 1);
  }
  return authority.split(":")[0] || "";
}

/**
 * Normalize a user-supplied URL or domain and validate against SSRF rules.
 * Throws an Error with `.code = "INVALID_URL" | "SSRF_BLOCKED"`.
 */
export function normalizeAndValidateUrl(input, { requireHttps = false } = {}) {
  if (typeof input !== "string") {
    const err = new Error("URL must be a string.");
    err.code = "INVALID_URL";
    throw err;
  }
  const trimmed = input.trim();
  if (!trimmed || trimmed.length > 2048) {
    const err = new Error("URL is empty or exceeds maximum length.");
    err.code = "INVALID_URL";
    throw err;
  }
  if (/[\u0000-\u001f\u007f\\]/.test(trimmed)) {
    const err = new Error("URL contains disallowed control characters.");
    err.code = "SSRF_BLOCKED";
    throw err;
  }

  // Reject explicit disallowed schemes before auto-prepending https://
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed)) {
    if (!/^https?:\/\//i.test(trimmed)) {
      const err = new Error("Only http and https URLs are allowed.");
      err.code = "SSRF_BLOCKED";
      throw err;
    }
  }

  const candidate = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;

  // Inspect raw authority host BEFORE URL() rewrites octal/hex/integer IPs
  const rawHost = extractRawAuthorityHost(candidate);
  if (rawHost === "@INVALID@") {
    const err = new Error("Embedded credentials or malformed host are not allowed.");
    err.code = "SSRF_BLOCKED";
    throw err;
  }

  let parsed;
  try {
    parsed = new URL(candidate);
  } catch {
    const err = new Error("Invalid URL syntax.");
    err.code = "INVALID_URL";
    throw err;
  }

  if (!ALLOWED_PROTOCOLS.has(parsed.protocol)) {
    const err = new Error("Only http and https URLs are allowed.");
    err.code = "SSRF_BLOCKED";
    throw err;
  }
  if (requireHttps && parsed.protocol !== "https:") {
    const err = new Error("HTTPS is required for this URL.");
    err.code = "SSRF_BLOCKED";
    throw err;
  }
  if (parsed.username || parsed.password) {
    const err = new Error("Embedded URL credentials are not allowed.");
    err.code = "SSRF_BLOCKED";
    throw err;
  }
  if (!ALLOWED_PORTS.has(parsed.port)) {
    const err = new Error("Only standard HTTP/HTTPS ports (80, 443) are allowed.");
    err.code = "SSRF_BLOCKED";
    throw err;
  }

  // Check both raw authority host and URL-canonicalized hostname
  if (isBlockedHost(rawHost) || isBlockedHost(parsed.hostname)) {
    const err = new Error("Target host is blocked by SSRF protection.");
    err.code = "SSRF_BLOCKED";
    throw err;
  }

  // Strip fragment for canonicalization
  parsed.hash = "";
  const normalizedUrl = parsed.toString();
  const domain = parsed.hostname.toLowerCase().replace(/^www\./, "").replace(/\.+$/, "");

  return {
    url: normalizedUrl,
    origin: parsed.origin,
    hostname: parsed.hostname.toLowerCase(),
    domain,
    protocol: parsed.protocol,
  };
}

export function validateWebhookUrl(input) {
  return normalizeAndValidateUrl(input, { requireHttps: true }).url;
}

export function extractDomain(input) {
  return normalizeAndValidateUrl(input).domain;
}

export function isSameOrigin(urlA, urlB) {
  try {
    return new URL(urlA).origin === new URL(urlB).origin;
  } catch {
    return false;
  }
}
