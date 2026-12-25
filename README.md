# CiteReady

[![CiteReady AI Search Score](https://citeready.keenfolk1.workers.dev/badge/citeready.keenfolk1.workers.dev.svg)](https://citeready.keenfolk1.workers.dev/r/citeready.keenfolk1.workers.dev)
[![License: MIT](https://img.shields.io/badge/license-MIT-059669.svg)](LICENSE)

**Zero-dependency AI Search (GEO) & `llms.txt` readiness scanner, one-click fix generator, hosted `llms.txt` CDN, GitHub Action, CLI, and MCP server.**

Audit how ready your website is for ChatGPT (`GPTBot`, `OAI-SearchBot`), Claude (`ClaudeBot`), Perplexity (`PerplexityBot`), Google AI (`Google-Extended`), Apple Intelligence (`Applebot-Extended`), and Common Crawl (`CCBot`) — then generate spec-compliant `llms.txt`, `robots.txt`, and `JSON-LD` fixes in seconds.

- **Live Web App:** https://citeready.keenfolk1.workers.dev
- **Public Directory:** https://citeready.keenfolk1.workers.dev/directory
- **Pro & Agency Plans (Hosted Auto-Sync CDN + Drift Alerts):** https://citeready.keenfolk1.workers.dev/pricing
- **Guides:** [`llms.txt` Spec](https://citeready.keenfolk1.workers.dev/guides/llms-txt) · [AI Crawlers](https://citeready.keenfolk1.workers.dev/guides/ai-crawlers) · [GEO Checklist](https://citeready.keenfolk1.workers.dev/guides/geo-checklist)

---

## Features

- **5-Pillar Scoring (0–100):** AI Crawlers (25), `llms.txt` Manifest (25), Structured Data (20), Content Citability (15), Technical Hygiene (15).
- **7-Bot `robots.txt` Audit:** Explicit allow/block/unspecified checks for `GPTBot`, `OAI-SearchBot`, `ClaudeBot`, `PerplexityBot`, `Google-Extended`, `Applebot-Extended`, and `CCBot`. Respects `User-agent: CiteReadyBot` opt-out.
- **One-Click Fixes:** Generates `llms.txt`, `llms-full.txt`, AI-ready `robots.txt` snippet, and `Organization` + `WebSite` JSON-LD derived from the live site.
- **Live SVG Badges & Print-to-PDF Reports:** Embed `/badge/<domain>.svg` in READMEs and export agency client reports via `/r/<domain>?print=1`.
- **Hosted `llms.txt` Auto-Sync CDN & Drift Monitor (Pro/Agency):** Serves `/hosted/<slug>/llms.txt` updated daily by cron with webhook alerts on score drops or missing manifests.
- **Zero External Dependencies:** Worker backend, CLI, and MCP server all run on native Web APIs / Node.js built-ins.

---

## CLI Quickstart (Node.js 18+)

Run directly from this repo with no `npm install` needed:

```bash
# Scan a site and print a clean terminal report
node cli/citeready.mjs scan https://example.com

# JSON output + CI gate (exits with code 1 if score < 70)
node cli/citeready.mjs scan https://example.com --json --min-score 70

# Generate llms.txt, robots.ai.txt, and schema.jsonld.json locally
node cli/citeready.mjs generate https://example.com --out ./public

# Batch-audit public domains and write summary.csv + EN/RU audit briefs
node cli/citeready.mjs outreach ./domains.txt --out ./outreach_output
```

Optional flags & environment variables:

| Flag | Env Var | Default | Description |
| --- | --- | --- | --- |
| `--api <base>` | `CITEREADY_API_BASE` | `https://citeready.keenfolk1.workers.dev` | API base URL |
| `--key <key>` | `CITEREADY_API_KEY` | *(none)* | Optional Pro/Agency Bearer API key |
| `--json` | — | `false` | Print raw JSON response (`scan`) |
| `--min-score <n>` | — | *(none)* | Exit code `1` if score < `n` (`scan`) |
| `--out <dir>` | — | `.` / `./outreach_output` | Output directory (`generate` / `outreach`) |

---

## GitHub Action

Fail pull requests or scheduled workflows when your AI Search readiness drops below a threshold:

```yaml
name: AI Search Readiness Audit

on:
  push:
    branches: [main]
  schedule:
    - cron: '0 8 * * 1'

jobs:
  citeready:
    runs-on: ubuntu-latest
    steps:
      - name: Run CiteReady audit
        id: audit
        uses: keenfolk1-lgtm/citeready@v1
        with:
          url: https://example.com
          min-score: '75'
          api-key: ${{ secrets.CITEREADY_API_KEY }} # optional

      - name: Print outputs
        run: |
          echo "Score: ${{ steps.audit.outputs.score }}"
          echo "Grade: ${{ steps.audit.outputs.grade }}"
          echo "Report: ${{ steps.audit.outputs.report-url }}"
```

The action writes a Markdown Step Summary containing the live badge, score, grade, report URL, and top prioritized issues.

---

## MCP Server (Cursor / Claude Desktop / Antigravity)

CiteReady includes a zero-dependency stdio MCP server (`mcp/server.mjs`) exposing:

- `citeready_scan` — live 5-pillar GEO audit for any public URL
- `citeready_generate_llms_txt` — generate `llms.txt`, `robots.txt` snippet, and JSON-LD (optional `includeFull`)
- `citeready_get_report` — fetch the latest cached report for a domain

Add this to your MCP configuration (replace `<path-to-citeready>` with your local clone path):

```json
{
  "mcpServers": {
    "citeready": {
      "command": "node",
      "args": ["<path-to-citeready>/mcp/server.mjs"],
      "env": {
        "CITEREADY_API_BASE": "https://citeready.keenfolk1.workers.dev",
        "CITEREADY_API_KEY": ""
      }
    }
  }
}
```

---

## Public API Overview

| Method | Endpoint | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/api/v1/health` | Public | Service health & timestamp |
| `POST` | `/api/v1/scan` | Public (5/24h/IP) or Bearer | Scan `{ "url": "https://example.com" }` |
| `GET` | `/api/v1/report/:domain` | Public | Latest stored scan report |
| `GET` | `/api/v1/me` | Bearer | API key plan & monthly usage |
| `GET` / `POST` | `/api/v1/monitors` | Bearer | List or create drift monitors & hosted `llms.txt` |
| `DELETE` | `/api/v1/monitors/:id` | Bearer | Remove a monitor |
| `GET` | `/badge/:domain.svg` | Public | Embeddable SVG score badge (1h edge cache) |
| `GET` | `/hosted/:slug/llms.txt` | Active monitor | Hosted auto-synced `llms.txt` CDN |

---

## Self-Hosting on Cloudflare Workers

1. Clone this repository and copy `worker/wrangler.jsonc.example` to `worker/wrangler.jsonc`.
2. Create a D1 database and KV namespace, update IDs in `worker/wrangler.jsonc`, and apply `worker/src/db/schema.sql`.
3. Set the required admin secret (and any billing webhook secrets you enable) — never commit them:
   ```bash
   npx wrangler secret put ADMIN_TOKEN
   # Optional billing webhook secrets (only for providers you enable):
   # LEMONSQUEEZY_WEBHOOK_SECRET, POLAR_WEBHOOK_SECRET, STRIPE_WEBHOOK_SECRET,
   # LAVA_WEBHOOK_SECRET, YOOKASSA_WEBHOOK_SECRET, TRIBUTE_WEBHOOK_SECRET
   ```
4. Bundle and verify locally:
   ```bash
   npm run build:worker
   node --check worker/dist/worker.mjs
   ```
5. Deploy with `npx wrangler deploy`.

---

## Compliance & Privacy

CiteReady scans only publicly accessible HTTP/HTTPS pages using `User-Agent: CiteReadyBot/1.0 (+https://citeready.keenfolk1.workers.dev/compliance)`, enforces strict SSRF protections, respects `User-agent: CiteReadyBot` opt-out rules in `robots.txt`, and stores no personal browsing data. See [Compliance](https://citeready.keenfolk1.workers.dev/compliance) and [Privacy Policy](https://citeready.keenfolk1.workers.dev/privacy).

## Testing

```bash
npm run test:dist     # CLI, action.yml, and stdio MCP roundtrip tests
npm run test:engine   # SSRF, robots.txt parser, scoring, webhooks, router tests
npm test              # Full test suite
```

## License

MIT © 2026 CiteReady Contributors. See [LICENSE](LICENSE).
