// Parameterized D1 SQLite data-access layer for CiteReady.

export function currentMonthKey(date = new Date()) {
  return date.toISOString().slice(0, 7); // YYYY-MM
}

function safeJsonParse(str, fallback) {
  if (!str || typeof str !== "string") return fallback;
  try {
    return JSON.parse(str);
  } catch {
    return fallback;
  }
}

export function hydrateScanRow(row) {
  if (!row) return null;
  const breakdown = safeJsonParse(row.breakdown_json, {});
  const report = safeJsonParse(row.report_json, {});
  return {
    id: row.id,
    domain: row.domain,
    url: row.url,
    score: row.score,
    grade: row.grade,
    breakdown,
    bots: report.bots || {},
    checks: report.checks || {},
    issues: report.issues || [],
    generated: report.generated || {
      llmsTxt: row.generated_llms_txt || "",
      llmsFullTxt: "",
      robotsTxtSnippet: row.generated_robots_txt || "",
      jsonLd: row.generated_jsonld || "",
      markdownDigest: "",
    },
    isPublic: Boolean(row.is_public),
    scannedAt: row.scanned_at,
  };
}

export async function saveScan(db, scan, { isPublic = true } = {}) {
  const id = scan.id || crypto.randomUUID();
  const scannedAt = scan.scannedAt || new Date().toISOString();
  const breakdownJson = JSON.stringify(scan.breakdown || {});
  const reportJson = JSON.stringify({
    bots: scan.bots || {},
    checks: scan.checks || {},
    issues: scan.issues || [],
    generated: scan.generated || {},
  });

  await db
    .prepare(
      `INSERT INTO scans (
        id, domain, url, score, grade, breakdown_json, report_json,
        generated_llms_txt, generated_robots_txt, generated_jsonld, is_public, scanned_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .bind(
      id,
      scan.domain,
      scan.url,
      scan.score,
      scan.grade,
      breakdownJson,
      reportJson,
      scan.generated?.llmsTxt || "",
      scan.generated?.robotsTxtSnippet || "",
      scan.generated?.jsonLd || "",
      isPublic ? 1 : 0,
      scannedAt
    )
    .run();

  return { ...scan, id, isPublic, scannedAt };
}

export async function getLatestScanByDomain(db, domain) {
  const row = await db
    .prepare(
      `SELECT id, domain, url, score, grade, breakdown_json, report_json,
              generated_llms_txt, generated_robots_txt, generated_jsonld, is_public, scanned_at
       FROM scans
       WHERE domain = ?
       ORDER BY scanned_at DESC
       LIMIT 1`
    )
    .bind(String(domain).toLowerCase())
    .first();
  return hydrateScanRow(row);
}

export async function getRecentScans(db, limit = 10) {
  const safeLimit = Math.max(1, Math.min(50, Number(limit) || 10));
  const res = await db
    .prepare(
      `SELECT s.id, s.domain, s.url, s.score, s.grade, s.breakdown_json, s.report_json,
              s.generated_llms_txt, s.generated_robots_txt, s.generated_jsonld, s.is_public, s.scanned_at
       FROM scans s
       INNER JOIN (
         SELECT domain, MAX(scanned_at) AS max_at
         FROM scans
         WHERE is_public = 1
         GROUP BY domain
       ) latest ON s.domain = latest.domain AND s.scanned_at = latest.max_at
       WHERE s.is_public = 1
       ORDER BY s.scanned_at DESC
       LIMIT ?`
    )
    .bind(safeLimit)
    .all();
  return (res?.results || []).map(hydrateScanRow);
}

export async function getPublicDirectoryScans(db, { limit = 60, sort = "recent" } = {}) {
  const safeLimit = Math.max(1, Math.min(200, Number(limit) || 60));
  const orderSql =
    sort === "score"
      ? "s.score DESC, s.scanned_at DESC"
      : sort === "domain"
      ? "s.domain ASC"
      : "s.scanned_at DESC";
  const res = await db
    .prepare(
      `SELECT s.id, s.domain, s.url, s.score, s.grade, s.breakdown_json, s.report_json,
              s.generated_llms_txt, s.generated_robots_txt, s.generated_jsonld, s.is_public, s.scanned_at
       FROM scans s
       INNER JOIN (
         SELECT domain, MAX(scanned_at) AS max_at
         FROM scans
         WHERE is_public = 1
         GROUP BY domain
       ) latest ON s.domain = latest.domain AND s.scanned_at = latest.max_at
       WHERE s.is_public = 1
       ORDER BY ${orderSql}
       LIMIT ?`
    )
    .bind(safeLimit)
    .all();
  return (res?.results || []).map(hydrateScanRow);
}

export async function getAllScannedDomains(db, limit = 500) {
  const safeLimit = Math.max(1, Math.min(2000, Number(limit) || 500));
  const res = await db
    .prepare(
      `SELECT domain, MAX(scanned_at) AS last_scanned
       FROM scans
       WHERE is_public = 1
       GROUP BY domain
       ORDER BY last_scanned DESC
       LIMIT ?`
    )
    .bind(safeLimit)
    .all();
  return (res?.results || []).map((r) => r.domain);
}

export async function getStats(db) {
  const scanStats = await db
    .prepare(
      `SELECT COUNT(*) AS total_scans,
              COUNT(DISTINCT domain) AS unique_domains,
              AVG(score) AS avg_score
       FROM scans`
    )
    .first();
  const monitorStats = await db
    .prepare(`SELECT COUNT(*) AS active_monitors FROM monitors WHERE status = 'active'`)
    .first();
  const keyStats = await db
    .prepare(`SELECT COUNT(*) AS active_keys FROM api_keys WHERE status = 'active'`)
    .first();

  return {
    totalScans: Number(scanStats?.total_scans || 0),
    uniqueDomains: Number(scanStats?.unique_domains || 0),
    avgScore: scanStats?.avg_score != null ? Math.round(Number(scanStats.avg_score)) : 0,
    activeMonitors: Number(monitorStats?.active_monitors || 0),
    activeKeys: Number(keyStats?.active_keys || 0),
  };
}

export async function getAllSettings(db) {
  const res = await db.prepare(`SELECT key, value FROM settings`).all();
  const out = {};
  for (const row of res?.results || []) {
    out[row.key] = row.value;
  }
  return out;
}

export async function upsertSettings(db, entries) {
  const now = new Date().toISOString();
  const allowedKeys = new Set([
    "support_email",
    "brand_tagline",
    "checkout_url_pro_global",
    "checkout_url_agency_global",
    "checkout_url_pro_cis",
    "checkout_url_agency_cis",
    "announcement_banner",
    "anon_daily_cap",
    "require_turnstile_all",
  ]);
  const updated = {};
  for (const [key, val] of Object.entries(entries || {})) {
    if (!allowedKeys.has(key)) continue;
    const strVal = String(val ?? "").trim().slice(0, 500);
    await db
      .prepare(
        `INSERT INTO settings (key, value, updated_at)
         VALUES (?, ?, ?)
         ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`
      )
      .bind(key, strVal, now)
      .run();
    updated[key] = strVal;
  }
  return updated;
}

export async function createApiKeyRecord(db, rec) {
  const now = new Date().toISOString();
  const month = rec.usageMonth || currentMonthKey();
  await db
    .prepare(
      `INSERT INTO api_keys (
        key_hash, key_prefix, email, plan, status, monthly_limit,
        used_this_month, usage_month, provider, external_sub_id, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .bind(
      rec.keyHash,
      rec.keyPrefix,
      String(rec.email || "").toLowerCase(),
      rec.plan || "pro",
      rec.status || "active",
      Number(rec.monthlyLimit || 500),
      0,
      month,
      rec.provider || "manual",
      rec.externalSubId || null,
      now,
      now
    )
    .run();
  return { ...rec, usageMonth: month, usedThisMonth: 0, createdAt: now, updatedAt: now };
}

export async function getApiKeyByHash(db, keyHash) {
  return db
    .prepare(
      `SELECT key_hash, key_prefix, email, plan, status, monthly_limit,
              used_this_month, usage_month, provider, external_sub_id, created_at, updated_at
       FROM api_keys
       WHERE key_hash = ?`
    )
    .bind(keyHash)
    .first();
}

export async function getApiKeyByExternalSub(db, provider, externalSubId) {
  if (!externalSubId) return null;
  return db
    .prepare(
      `SELECT key_hash, key_prefix, email, plan, status, monthly_limit,
              used_this_month, usage_month, provider, external_sub_id, created_at, updated_at
       FROM api_keys
       WHERE provider = ? AND external_sub_id = ?
       ORDER BY created_at DESC
       LIMIT 1`
    )
    .bind(provider, String(externalSubId))
    .first();
}

export async function updateApiKeyByHash(db, keyHash, { status, plan, monthlyLimit }) {
  const now = new Date().toISOString();
  const sets = ["updated_at = ?"];
  const params = [now];
  if (status !== undefined) {
    sets.push("status = ?");
    params.push(status);
  }
  if (plan !== undefined) {
    sets.push("plan = ?");
    params.push(plan);
  }
  if (monthlyLimit !== undefined) {
    sets.push("monthly_limit = ?");
    params.push(Number(monthlyLimit));
  }
  params.push(keyHash);
  await db
    .prepare(`UPDATE api_keys SET ${sets.join(", ")} WHERE key_hash = ?`)
    .bind(...params)
    .run();
}

export async function revokeApiKeyBySub(db, provider, externalSubId) {
  const now = new Date().toISOString();
  const res = await db
    .prepare(
      `UPDATE api_keys SET status = 'revoked', updated_at = ?
       WHERE provider = ? AND external_sub_id = ?`
    )
    .bind(now, provider, String(externalSubId))
    .run();
  return Number(res?.meta?.changes ?? res?.changes ?? 0);
}

export async function revokeApiKeyByHashOrPrefix(db, { keyHash, keyPrefix }) {
  const now = new Date().toISOString();
  if (keyHash) {
    const res = await db
      .prepare(`UPDATE api_keys SET status = 'revoked', updated_at = ? WHERE key_hash = ?`)
      .bind(now, keyHash)
      .run();
    return Number(res?.meta?.changes ?? res?.changes ?? 0);
  }
  if (keyPrefix) {
    const res = await db
      .prepare(`UPDATE api_keys SET status = 'revoked', updated_at = ? WHERE key_prefix = ?`)
      .bind(now, keyPrefix)
      .run();
    return Number(res?.meta?.changes ?? res?.changes ?? 0);
  }
  return 0;
}

export async function incrementKeyUsage(db, keyHash, monthKey = currentMonthKey()) {
  const now = new Date().toISOString();
  const existing = await getApiKeyByHash(db, keyHash);
  if (!existing) return null;
  if (existing.usage_month !== monthKey) {
    await db
      .prepare(
        `UPDATE api_keys SET used_this_month = 1, usage_month = ?, updated_at = ? WHERE key_hash = ?`
      )
      .bind(monthKey, now, keyHash)
      .run();
    return { ...existing, used_this_month: 1, usage_month: monthKey };
  }
  await db
    .prepare(
      `UPDATE api_keys SET used_this_month = used_this_month + 1, updated_at = ? WHERE key_hash = ?`
    )
    .bind(now, keyHash)
    .run();
  return { ...existing, used_this_month: Number(existing.used_this_month) + 1 };
}

export async function listApiKeys(db, limit = 100) {
  const safeLimit = Math.max(1, Math.min(500, Number(limit) || 100));
  const res = await db
    .prepare(
      `SELECT key_prefix, email, plan, status, monthly_limit, used_this_month,
              usage_month, provider, external_sub_id, created_at, updated_at
       FROM api_keys
       ORDER BY created_at DESC
       LIMIT ?`
    )
    .bind(safeLimit)
    .all();
  return res?.results || [];
}

export async function createMonitor(db, monitor) {
  const id = monitor.id || crypto.randomUUID();
  const now = new Date().toISOString();
  await db
    .prepare(
      `INSERT INTO monitors (
        id, key_hash, domain, url, slug, webhook_url, alert_threshold,
        host_llms_txt, last_score, last_checked_at, hosted_llms_txt,
        hosted_llms_full_txt, status, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .bind(
      id,
      monitor.keyHash,
      monitor.domain,
      monitor.url,
      monitor.slug,
      monitor.webhookUrl || null,
      Number(monitor.alertThreshold ?? 80),
      monitor.hostLlmsTxt === false ? 0 : 1,
      monitor.lastScore ?? null,
      monitor.lastCheckedAt || null,
      monitor.hostedLlmsTxt || null,
      monitor.hostedLlmsFullTxt || null,
      "active",
      now
    )
    .run();
  return getMonitorById(db, id);
}

export async function getMonitorById(db, id) {
  return db
    .prepare(
      `SELECT id, key_hash, domain, url, slug, webhook_url, alert_threshold,
              host_llms_txt, last_score, last_checked_at, hosted_llms_txt,
              hosted_llms_full_txt, status, created_at
       FROM monitors
       WHERE id = ?`
    )
    .bind(id)
    .first();
}

export async function getMonitorBySlug(db, slug) {
  return db
    .prepare(
      `SELECT m.id, m.key_hash, m.domain, m.url, m.slug, m.webhook_url, m.alert_threshold,
              m.host_llms_txt, m.last_score, m.last_checked_at, m.hosted_llms_txt,
              m.hosted_llms_full_txt, m.status, m.created_at,
              k.status AS key_status, k.plan AS key_plan
       FROM monitors m
       INNER JOIN api_keys k ON m.key_hash = k.key_hash
       WHERE m.slug = ?`
    )
    .bind(String(slug).toLowerCase())
    .first();
}

export async function listMonitorsByKeyHash(db, keyHash) {
  const res = await db
    .prepare(
      `SELECT id, domain, url, slug, webhook_url, alert_threshold,
              host_llms_txt, last_score, last_checked_at, status, created_at
       FROM monitors
       WHERE key_hash = ? AND status = 'active'
       ORDER BY created_at DESC`
    )
    .bind(keyHash)
    .all();
  return res?.results || [];
}

export async function countMonitorsByKeyHash(db, keyHash) {
  const row = await db
    .prepare(`SELECT COUNT(*) AS cnt FROM monitors WHERE key_hash = ? AND status = 'active'`)
    .bind(keyHash)
    .first();
  return Number(row?.cnt || 0);
}

export async function getActiveMonitors(db, limit = 100) {
  const safeLimit = Math.max(1, Math.min(500, Number(limit) || 100));
  const res = await db
    .prepare(
      `SELECT m.id, m.key_hash, m.domain, m.url, m.slug, m.webhook_url, m.alert_threshold,
              m.host_llms_txt, m.last_score, m.last_checked_at, m.hosted_llms_txt,
              m.hosted_llms_full_txt, m.status, m.created_at,
              k.status AS key_status
       FROM monitors m
       INNER JOIN api_keys k ON m.key_hash = k.key_hash
       WHERE m.status = 'active' AND k.status = 'active'
       ORDER BY m.last_checked_at ASC
       LIMIT ?`
    )
    .bind(safeLimit)
    .all();
  return res?.results || [];
}

export async function updateMonitorCheck(
  db,
  id,
  { lastScore, lastCheckedAt, hostedLlmsTxt, hostedLlmsFullTxt }
) {
  await db
    .prepare(
      `UPDATE monitors
       SET last_score = ?, last_checked_at = ?, hosted_llms_txt = ?, hosted_llms_full_txt = ?
       WHERE id = ?`
    )
    .bind(
      lastScore,
      lastCheckedAt || new Date().toISOString(),
      hostedLlmsTxt ?? null,
      hostedLlmsFullTxt ?? null,
      id
    )
    .run();
}

export async function deleteMonitor(db, id, keyHash) {
  const res = await db
    .prepare(`DELETE FROM monitors WHERE id = ? AND key_hash = ?`)
    .bind(id, keyHash)
    .run();
  return Number(res?.meta?.changes ?? res?.changes ?? 0) > 0;
}

export async function recordMonitorHistory(db, { monitorId, score, delta, issues, checkedAt }) {
  await db
    .prepare(
      `INSERT INTO monitor_history (monitor_id, score, delta, issues_json, checked_at)
       VALUES (?, ?, ?, ?, ?)`
    )
    .bind(
      monitorId,
      score,
      delta,
      JSON.stringify(issues || []),
      checkedAt || new Date().toISOString()
    )
    .run();
}

export async function getMonitorHistoryByDomain(db, domain, limit = 15) {
  const safeLimit = Math.max(1, Math.min(100, Number(limit) || 15));
  const res = await db
    .prepare(
      `SELECT h.id, h.monitor_id, h.score, h.delta, h.issues_json, h.checked_at
       FROM monitor_history h
       INNER JOIN monitors m ON h.monitor_id = m.id
       WHERE m.domain = ?
       ORDER BY h.checked_at DESC
       LIMIT ?`
    )
    .bind(String(domain).toLowerCase(), safeLimit)
    .all();
  return (res?.results || []).map((r) => ({
    id: r.id,
    monitorId: r.monitor_id,
    score: r.score,
    delta: r.delta,
    issues: safeJsonParse(r.issues_json, []),
    checkedAt: r.checked_at,
  }));
}

export async function getWebhookEvent(db, eventId) {
  return db
    .prepare(`SELECT event_id, provider, event_type, status, processed_at FROM webhook_events WHERE event_id = ?`)
    .bind(eventId)
    .first();
}

export async function recordWebhookEvent(db, { eventId, provider, eventType, status, summary }) {
  const now = new Date().toISOString();
  await db
    .prepare(
      `INSERT INTO webhook_events (event_id, provider, event_type, status, payload_summary, processed_at)
       VALUES (?, ?, ?, ?, ?, ?)`
    )
    .bind(eventId, provider, eventType, status, String(summary || "").slice(0, 500), now)
    .run();
}

export async function listRecentWebhookEvents(db, limit = 25) {
  const safeLimit = Math.max(1, Math.min(100, Number(limit) || 25));
  const res = await db
    .prepare(
      `SELECT event_id, provider, event_type, status, payload_summary, processed_at
       FROM webhook_events
       ORDER BY processed_at DESC
       LIMIT ?`
    )
    .bind(safeLimit)
    .all();
  return res?.results || [];
}

export async function consumeDailyQuota(db, { bucket, day, limit }) {
  const safeLimit = Math.max(0, Math.floor(Number(limit) || 0));
  const existing = await db
    .prepare(`SELECT count FROM rate_limits WHERE bucket = ? AND day = ?`)
    .bind(bucket, day)
    .first();
  const current = Number(existing?.count || 0);
  if (current >= safeLimit) {
    return { allowed: false, count: current, remaining: 0 };
  }
  const updated = await db
    .prepare(
      `INSERT INTO rate_limits (bucket, day, count)
       VALUES (?, ?, 1)
       ON CONFLICT(bucket, day) DO UPDATE SET count = count + 1
       RETURNING count`
    )
    .bind(bucket, day)
    .first();
  const next = Number(updated?.count ?? current + 1);
  return {
    allowed: next <= safeLimit,
    count: next,
    remaining: Math.max(0, safeLimit - next),
  };
}

export async function pruneOldRateLimits(db, cutoffDay) {
  const res = await db
    .prepare(`DELETE FROM rate_limits WHERE day < ?`)
    .bind(cutoffDay)
    .run();
  return Number(res?.meta?.changes ?? res?.changes ?? 0);
}
