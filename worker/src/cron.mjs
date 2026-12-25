// Scheduled Cron handler: rescan active monitors, refresh hosted llms.txt, alert on drift.

import { scanSite } from "./engine/scanner.mjs";
import { validateWebhookUrl } from "./engine/ssrf.mjs";
import {
  getActiveMonitors,
  getLatestScanByDomain,
  pruneOldRateLimits,
  recordMonitorHistory,
  saveScan,
  updateMonitorCheck,
} from "./db/queries.mjs";

const ALERT_TIMEOUT_MS = 5000;

async function sendAlertWebhook(webhookUrl, payload, fetcher = fetch) {
  let safeUrl;
  try {
    safeUrl = validateWebhookUrl(webhookUrl);
  } catch (err) {
    return { sent: false, reason: `Blocked webhook URL: ${err.message}` };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ALERT_TIMEOUT_MS);
  try {
    const res = await fetcher(safeUrl, {
      method: "POST",
      redirect: "manual",
      headers: {
        "Content-Type": "application/json",
        "User-Agent": "CiteReadyAlerts/1.0",
      },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
    return { sent: res.ok, status: res.status };
  } catch (err) {
    return { sent: false, reason: err?.message || "webhook delivery failed" };
  } finally {
    clearTimeout(timer);
  }
}

export async function runScheduledMonitors(env, options = {}) {
  const { internalFetch, fetcher, limit = 50 } = options;
  const monitors = await getActiveMonitors(env.DB, limit);
  const summary = {
    checked: 0,
    alerted: 0,
    errors: 0,
    results: [],
  };

  for (const mon of monitors) {
    try {
      const previousScan = await getLatestScanByDomain(env.DB, mon.domain);
      const prevHadLlmsTxt = Boolean(previousScan?.checks?.hasLlmsTxt);

      const scan = await scanSite(mon.url, {
        internalFetch,
        publicBaseUrl: env.PUBLIC_BASE_URL,
        fetcher,
      });
      await saveScan(env.DB, scan, { isPublic: true });

      const prevScore = mon.last_score !== null && mon.last_score !== undefined ? Number(mon.last_score) : null;
      const delta = prevScore !== null ? scan.score - prevScore : 0;
      const checkedAt = new Date().toISOString();

      await updateMonitorCheck(env.DB, mon.id, {
        lastScore: scan.score,
        lastCheckedAt: checkedAt,
        hostedLlmsTxt: scan.generated.llmsTxt,
        hostedLlmsFullTxt: scan.generated.llmsFullTxt,
      });

      await recordMonitorHistory(env.DB, {
        monitorId: mon.id,
        score: scan.score,
        delta,
        issues: scan.issues.slice(0, 10),
        checkedAt,
      });

      summary.checked++;

      const reasons = [];
      if (scan.score < Number(mon.alert_threshold ?? 80)) {
        reasons.push(`score_below_threshold (${scan.score} < ${mon.alert_threshold})`);
      }
      if (prevScore !== null && prevScore - scan.score >= 5) {
        reasons.push(`score_drop (${prevScore} -> ${scan.score}, delta ${delta})`);
      }
      if (prevHadLlmsTxt && !scan.checks.hasLlmsTxt) {
        reasons.push("llms_txt_missing");
      }

      let alertStatus = null;
      if (reasons.length > 0 && mon.webhook_url) {
        alertStatus = await sendAlertWebhook(
          mon.webhook_url,
          {
            event: "citeready.drift_alert",
            domain: mon.domain,
            url: mon.url,
            score: scan.score,
            grade: scan.grade,
            previousScore: prevScore,
            delta,
            reasons,
            issuesCount: scan.issues.length,
            reportUrl: `${(env.PUBLIC_BASE_URL || "").replace(/\/+$/, "")}/r/${mon.domain}`,
            checkedAt,
          },
          fetcher || fetch
        );
        if (alertStatus.sent) summary.alerted++;
      }

      summary.results.push({
        monitorId: mon.id,
        domain: mon.domain,
        score: scan.score,
        delta,
        reasons,
        alertStatus,
      });
    } catch (err) {
      summary.errors++;
      summary.results.push({
        monitorId: mon.id,
        domain: mon.domain,
        error: err?.message || "scan failed",
      });
    }
  }

  const cutoffDate = new Date(Date.now() - 3 * 86_400_000).toISOString().slice(0, 10);
  summary.prunedRateLimits = await pruneOldRateLimits(env.DB, cutoffDate);

  return summary;
}
