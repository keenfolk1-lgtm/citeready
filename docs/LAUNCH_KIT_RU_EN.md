# CiteReady — Launch Kit (EN & RU)

Ready-to-post, low-hype, high-signal launch templates using live URLs:
- Web app: `https://citeready.keenfolk1.workers.dev`
- Directory: `https://citeready.keenfolk1.workers.dev/directory`
- Pricing: `https://citeready.keenfolk1.workers.dev/pricing`
- Guides: `https://citeready.keenfolk1.workers.dev/guides/llms-txt` · `/guides/ai-crawlers` · `/guides/geo-checklist`
- Repo: `https://github.com/keenfolk1-lgtm/citeready`

Replace bracketed metrics (like your own test site scores) with real numbers right before posting.

---

## 1. Show HN (English)

**Title:**  
`Show HN: CiteReady – Zero-dependency AI Search (GEO) and llms.txt scanner`

**Body:**
```text
Hi HN,

I built CiteReady (https://citeready.keenfolk1.workers.dev), an open-source, zero-dependency scanner that audits how well a public website is prepared for AI search crawlers and citation engines (GPTBot, OAI-SearchBot, ClaudeBot, PerplexityBot, Google-Extended, Applebot-Extended, CCBot).

What it checks (0–100 across 5 pillars):
- AI crawler permissions in robots.txt (25 pts)
- llms.txt & llms-full.txt manifest availability and structure (25 pts)
- Validated JSON-LD structured data (20 pts)
- Content citability: headings, meta descriptions, word count (15 pts)
- Technical hygiene: HTTPS, canonical, OpenGraph, sitemap (15 pts)

Instead of just flagging errors, it generates ready-to-copy llms.txt, an AI-friendly robots.txt snippet, and Organization/WebSite JSON-LD derived from the scanned site.

Technical bits you might care about:
- Runs on Cloudflare Workers + D1 + KV with zero external npm dependencies
- Strict SSRF guard (blocks private/loopback/link-local/metadata/hex/octal IPs)
- Respects User-agent: CiteReadyBot opt-out in robots.txt
- Ships with a Node CLI, composite GitHub Action (fails CI below --min-score), and a stdio MCP server (citeready_scan, citeready_generate_llms_txt, citeready_get_report)

Repo (MIT): https://github.com/keenfolk1-lgtm/citeready
Live example (self-scan): https://citeready.keenfolk1.workers.dev/r/citeready.keenfolk1.workers.dev

Would love feedback on the scoring weights — especially whether CCBot should weigh differently from search-oriented bots like OAI-SearchBot and PerplexityBot.
```

---

## 2. Product Hunt (English)

**Tagline (<= 60 chars):**  
`Audit AI search readiness & generate llms.txt in seconds`

**Description:**  
```text
CiteReady scans any public site across 7 AI crawlers, llms.txt, JSON-LD, citability, and technical hygiene — then outputs copy-paste fixes, live SVG badges, a GitHub Action gate, and an MCP server. Optional Pro/Agency plans add daily drift monitoring and a hosted auto-synced llms.txt CDN.
```

**Maker First Comment:**
```text
Hey Product Hunt!

More buyers now discover tools through ChatGPT, Perplexity, and Claude instead of scrolling through 10 blue links. Yet many sites accidentally block OAI-SearchBot/ClaudeBot in robots.txt or ship no llms.txt or Organization JSON-LD.

I built CiteReady to fix that in one pass:
1. Paste your URL → get a 0–100 score and 7-bot permissions matrix in seconds.
2. Copy or download generated llms.txt, robots.txt snippet, and JSON-LD.
3. Add a live SVG badge to your README or enforce a minimum score in CI with the GitHub Action.
4. Use the MCP server directly inside Cursor, Claude Desktop, or Antigravity.

The scanner, CLI, GitHub Action, and MCP server are MIT-licensed and free to self-host on Cloudflare Workers. For teams that don't want to maintain manifests manually, Pro ($19/mo) and Agency ($49/mo) include daily drift alerts and hosted auto-syncing llms.txt URLs.

Try it on your site: https://citeready.keenfolk1.workers.dev
Public directory: https://citeready.keenfolk1.workers.dev/directory
Repo: https://github.com/keenfolk1-lgtm/citeready
```

---

## 3. Reddit — r/SideProject & r/SEO (English)

**Title (`r/SideProject`):**  
`I built a zero-dependency scanner that checks if ChatGPT/Perplexity/Claude can crawl your site and generates llms.txt`

**Title (`r/SEO`):**  
`Free tool to audit robots.txt AI crawler rules, llms.txt, and JSON-LD readiness (no signup)`

**Body:**
```text
Quick share for anyone tracking AI Search / GEO:

I noticed a lot of sites accidentally block AI search bots in robots.txt or have missing canonical/JSON-LD/llms.txt setups that make them harder for LLM search engines to cite cleanly.

So I shipped CiteReady — free web scanner, no login required:
https://citeready.keenfolk1.workers.dev

It checks:
- 7 bots in robots.txt (GPTBot, OAI-SearchBot, ClaudeBot, PerplexityBot, Google-Extended, Applebot-Extended, CCBot)
- llms.txt & llms-full.txt
- JSON-LD schema
- Headings/meta/citability
- HTTPS, canonical, OpenGraph, sitemap

Then it generates ready-to-paste llms.txt, robots.txt snippet, and JSON-LD from your actual pages. Also includes a CLI, a GitHub Action to block regressions, and a tiny stdio MCP server (MIT repo: https://github.com/keenfolk1-lgtm/citeready).

If you run it on your domain, I'd genuinely appreciate feedback on whether the prioritized issues match what you'd actually fix first.
```

---

## 4. IndieHackers (English)

**Title:**  
`Built a $0/mo SaaS on Cloudflare Workers: AI Search (GEO) scanner + hosted llms.txt CDN`

**Body:**
```text
Most side projects die on infra bills before getting their first 5 customers. For CiteReady (https://citeready.keenfolk1.workers.dev), I wanted the entire stack — backend, D1 database, KV caching, cron drift monitor, UI, CLI, GitHub Action, and MCP server — to run at $0/mo with zero external npm dependencies.

The wedge:
1. Free scanner + shareable /r/<domain> reports + embeddable SVG badges bring organic devs/SEOs.
2. CLI outreach command audits public sites and drafts value-first audit briefs for done-for-you GEO setup gigs ($50–$150).
3. Pro ($19/mo) & Agency ($49/mo) monetize the boring recurring part: auto-syncing /hosted/<slug>/llms.txt over CDN and alerting teams on webhooks when a deploy breaks robots.txt or drops their score.

Links:
- Live app: https://citeready.keenfolk1.workers.dev
- Pricing: https://citeready.keenfolk1.workers.dev/pricing
- Source (MIT): https://github.com/keenfolk1-lgtm/citeready

Curious how other solo builders handle the balance between free open-source distribution (CLI/Action/MCP) and paid managed hosting/monitoring.
```

---

## 5. Habr / VC.ru (Русский)

**Заголовок:**  
`Сделал бесплатный zero-dependency сканер готовности сайтов к AI-поиску (GEO), генератор llms.txt, GitHub Action и MCP-сервер`

**Текст (скелет статьи / поста):**
```markdown
Пользователи всё чаще ищут продукты и документацию не через 10 ссылок в поиске, а через ChatGPT, Perplexity и Claude. При этом на практике многие сайты случайно режут `OAI-SearchBot` или `ClaudeBot` в `robots.txt`, не имеют `llms.txt` и теряют структурированные сигналы (`JSON-LD`, canonical, заголовки).

Чтобы проверять это быстро и без платных комбайнов, я собрал **CiteReady**: https://citeready.keenfolk1.workers.dev

### Что проверяется (0–100, 5 блоков)
1. Доступность для 7 AI-краулеров (`GPTBot`, `OAI-SearchBot`, `ClaudeBot`, `PerplexityBot`, `Google-Extended`, `Applebot-Extended`, `CCBot`) — 25 баллов.
2. Наличие и качество `llms.txt` и `llms-full.txt` — 25 баллов.
3. Валидность `JSON-LD` разметки — 20 баллов.
4. Цитируемость контента (структура заголовков, meta description, объём текста) — 15 баллов.
5. Техническая гигиена (HTTPS, canonical, OpenGraph, sitemap) — 15 баллов.

На выходе — не просто список замечаний, а готовые к копированию `llms.txt`, сниппет `robots.txt` и `Organization + WebSite` JSON-LD, собранные по реальным метаданным сайта.

### Инструменты для разработчиков (MIT)
- **CLI** (`node cli/citeready.mjs scan https://example.com --min-score 75`) — можно встроить в любой пайплайн.
- **GitHub Action** (`keenfolk1-lgtm/citeready@v1`) — пишет сводку с SVG-бейджем прямо в PR Summary и валит сборку при падении оценки.
- **MCP-сервер** (`mcp/server.mjs`) — подключается к Cursor, Claude Desktop и Antigravity без единой npm-зависимости.
- **Архитектура:** весь бэкенд и UI работают на Cloudflare Workers + D1 + KV + Cron при себестоимости **$0/мес**, с жёстким SSRF-фильтром и соблюдением opt-out (`User-agent: CiteReadyBot`).

Ссылки:
- Демо: https://citeready.keenfolk1.workers.dev
- Каталог публичных отчётов: https://citeready.keenfolk1.workers.dev/directory
- Гайд по `llms.txt`: https://citeready.keenfolk1.workers.dev/guides/llms-txt
- GitHub: https://github.com/keenfolk1-lgtm/citeready

Буду рад фидбеку по весам скоринга и тому, каких ещё краулеров/проверок не хватает для рунета и западных сайтов.
```

---

## 6. Kwork Gig Description (Русский)

**Название кворка:**  
`Настрою сайт для AI-поиска (GEO): llms.txt, robots.txt и JSON-LD`

**Описание:**
```text
Подготовлю ваш сайт к корректному сканированию и цитированию в ChatGPT, Perplexity, Claude и Google AI.

Что входит в услугу:
1. Полный аудит готовности до и после настройки (публичный отчёт на CiteReady с оценкой 0–100 по 5 критериям и статусом 7 AI-ботов).
2. Подготовка и проверка спецификации llms.txt (и llms-full.txt для пакета Стандарт/Бизнес) по реальным страницам сайта.
3. Безопасный сниппет robots.txt для GPTBot, OAI-SearchBot, ClaudeBot, PerplexityBot, Google-Extended, Applebot-Extended без поломки основного SEO.
4. Валидная JSON-LD разметка (Organization / WebSite) для главной страницы.
5. Финальный PDF/онлайн-отчёт с инструкцией по размещению файлов или готовый PR (если нужен доступ к репозиторию).

Примеры отчётов и бесплатная проверка вашего домена:
https://citeready.keenfolk1.workers.dev

Важно: я не гарантирую позиции в ответах ИИ (их определяют сами модели), но полностью устраняю технические преграды для индексации и цитирования.

Бонус (пакет Бизнес): помогу подключить ежедневный мониторинг регрессий и автообновляемый CDN для llms.txt.
```

**Пакеты (ориентир):**
- **Эконом (~4 500 ₽ / $50):** аудит + `llms.txt` + `robots.txt` + JSON-LD (готовые файлы + инструкция).
- **Стандарт (~8 500 ₽ / $95):** всё из Эконом + `llms-full.txt` + внедрение на сайт / PR + повторный скан «после».
- **Бизнес (~13 500 ₽ / $150):** до 3 доменов или мультиязычный сайт + настройка GitHub Action + мониторинг изменений.

---

## 7. Upwork Proposal / Project Catalog (English)

**Title:**  
`AI Search (GEO) Optimization: llms.txt, AI Crawler robots.txt & JSON-LD Setup`

**Overview:**
```text
I will audit and optimize your website's technical readiness for ChatGPT Search, Perplexity, Claude, and Google AI Overviews — with verifiable before/after scores.

Deliverables:
- Before/after AI Search (GEO) audit report via CiteReady (0–100 score across 5 pillars & 7 major AI bots)
- Spec-compliant llms.txt (and optional llms-full.txt digest) generated from your real site pages
- Clean robots.txt AI crawler configuration (GPTBot, OAI-SearchBot, ClaudeBot, PerplexityBot, Google-Extended, Applebot-Extended) preserving existing SEO rules
- Validated Organization + WebSite JSON-LD structured data
- Optional CI regression gate (GitHub Action) and print-ready PDF summary for stakeholders

You can preview a live sample report here:
https://citeready.keenfolk1.workers.dev/r/citeready.keenfolk1.workers.dev

Note: This is technical GEO hygiene (making your content accessible, structured, and easy for LLM search engines to cite accurately) — I never make false ranking guarantees.

Pricing options:
- Starter ($50): Audit + custom llms.txt, robots.txt snippet, and JSON-LD handoff pack
- Standard ($95): Starter + llms-full.txt + direct PR/CMS deployment + verified re-scan
- Agency ($150): Up to 3 domains + GitHub Action CI gate + automated drift monitoring setup
```
