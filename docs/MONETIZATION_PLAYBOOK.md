# CiteReady — Плейбук монетизации (US / EU / CIS)

> Практический план запуска выручки на базе готового SaaS **CiteReady** (`https://citeready.keenfolk1.workers.dev`).  
> Инфраструктурная себестоимость: **$0/мес** (Cloudflare Workers + D1 + KV + Cron на бесплатном тарифе).

---

## 1. Настройка приёма оплат за 3 шага (ручной KYC)

Оплата настраивается без переделки кода: создаёте товары у провайдера → задаёте **Webhook Secrets** через `wrangler secret put` → вставляете Checkout URL и контакты в `/admin` → включаете вебхук.

> **Важно:** секреты вебхуков **НЕ хранятся в `/admin` (D1 `settings`)**. Если их не задать как Worker Secrets, эндпоинт `/api/v1/webhooks/:provider` вернёт HTTP `503 Webhook secret not configured`.

### A. Глобальные продажи US / EU (Merchant of Record — налоги/VAT на стороне провайдера)

Рекомендуемый выбор для старта без юрлица в США/ЕС: **LemonSqueezy** или **Polar.sh**.

1. **Регистрация и KYC:**
   - Создайте аккаунт на LemonSqueezy (`lemonsqueezy.com`) или Polar.sh (`polar.sh`).
   - Пройдите верификацию личности/бизнеса (паспорт + подтверждение адреса/выписки) и привяжите реквизиты выплат.
   - Укажите домен продукта `https://citeready.keenfolk1.workers.dev` и ссылки на уже встроенные страницы `/terms`, `/privacy`, `/refund`, `/compliance`.
2. **Создание 2 подписок (SaaS):**
   - **CiteReady Pro** — `$19/мес` (расширенный лимит сканирований, Drift-мониторинг, Hosted `llms.txt` CDN).
   - **CiteReady Agency** — `$49/мес` (повышенные лимиты, несколько доменов, Print-to-PDF отчёты `?print=1`, приоритетные алерты).
   - Скопируйте публичные Checkout URL для обоих тарифов.
3. **Подключение вебхука, Worker Secret и маппинг в `/admin`:**
   - В панели провайдера создайте Signing Secret (случайная строка ≥ 24 символа) и добавьте endpoint:
     - LemonSqueezy: `https://citeready.keenfolk1.workers.dev/api/v1/webhooks/lemonsqueezy`
     - Polar.sh: `https://citeready.keenfolk1.workers.dev/api/v1/webhooks/polar`
     - Stripe (опционально, если есть US/EU LLC): `https://citeready.keenfolk1.workers.dev/api/v1/webhooks/stripe`
   - События подписки: создание, оплата/продление, апгрейд/изменение, отмена, возврат (refund).
   - Запишите секрет провайдера в Cloudflare Worker (только нужных провайдеров):
     ```bash
     npx wrangler secret put LEMONSQUEEZY_WEBHOOK_SECRET
     npx wrangler secret put POLAR_WEBHOOK_SECRET
     npx wrangler secret put STRIPE_WEBHOOK_SECRET
     ```
   - Войдите в `https://citeready.keenfolk1.workers.dev/admin` (введите `ADMIN_TOKEN` — хранится только в `sessionStorage`):
     - Заполните поля настроек (`checkout_url_pro_global`, `checkout_url_agency_global`, `support_email`).
     - Нажмите кнопку тестового вебхука (`POST /api/admin/test-webhook`) и проверьте, что создаётся тестовый API-ключ `cr_live_...`, а затем отзывается без ошибок.

### B. Продажи в РФ / СНГ

Поддерживаемые маршруты вебхуков:
- **Lava.top:** `https://citeready.keenfolk1.workers.dev/api/v1/webhooks/lava`
- **YooKassa:** `https://citeready.keenfolk1.workers.dev/api/v1/webhooks/yookassa`
- **Tribute (Telegram):** `https://citeready.keenfolk1.workers.dev/api/v1/webhooks/tribute`

3 шага:
1. Создайте аккаунт (Lava.top / YooKassa для самозанятого/ИП / Tribute) и пройдите базовую верификацию.
2. Заведите 2 рекуррентных товара/подписки эквивалентно **$19/мес** (Pro) и **$49/мес** (Agency) в рублях или USDT/USD.
3. Сохраните секрет вебхука нужного провайдера как Cloudflare Worker Secret:
   ```bash
   npx wrangler secret put LAVA_WEBHOOK_SECRET
   npx wrangler secret put YOOKASSA_WEBHOOK_SECRET
   npx wrangler secret put TRIBUTE_WEBHOOK_SECRET
   ```
   Затем внесите ссылки оплаты (`checkout_url_pro_cis`, `checkout_url_agency_cis`) в `/admin`, пропишите URL вебхука выше в кабинете провайдера и сделайте тестовый прогон через `/admin` → `Test Webhook`.

### Таблица настроек `/admin` (ровно 7 поддерживаемых ключей D1 `settings`)

| Ключ в D1 / поле `/admin` | Откуда брать / что писать | Зачем нужно |
| --- | --- | --- |
| `support_email` | Рабочий email поддержки | Подставляется на `/terms`, `/privacy`, `/refund`, `/compliance` |
| `brand_tagline` | Короткий слоган бренда (опционально) | Отображается в шапке/мета-подписях сайта |
| `checkout_url_pro_global` | Checkout URL тарифа **Pro ($19/мес)** (LemonSqueezy / Polar / Stripe) | Кнопка оплаты на `/pricing` и в отчётах |
| `checkout_url_agency_global` | Checkout URL тарифа **Agency ($49/мес)** (Global) | Кнопка оплаты на `/pricing` |
| `checkout_url_pro_cis` | Checkout URL тарифа **Pro** (Lava.top / YooKassa / Tribute) | Альтернативная оплата для РФ/СНГ на `/pricing` |
| `checkout_url_agency_cis` | Checkout URL тарифа **Agency** (CIS) | Альтернативная оплата для РФ/СНГ на `/pricing` |
| `announcement_banner` | Текст баннера-объявления (опционально, пусто = скрыт) | Промо/статусная полоса на сайте |

### Таблица Cloudflare Worker Secrets (НЕ в `/admin`!)

| Провайдер | Имя Worker Secret (`npx wrangler secret put ...`) | Webhook Endpoint |
| --- | --- | --- |
| LemonSqueezy | `LEMONSQUEEZY_WEBHOOK_SECRET` | `/api/v1/webhooks/lemonsqueezy` |
| Polar.sh | `POLAR_WEBHOOK_SECRET` | `/api/v1/webhooks/polar` |
| Stripe | `STRIPE_WEBHOOK_SECRET` | `/api/v1/webhooks/stripe` |
| Lava.top | `LAVA_WEBHOOK_SECRET` | `/api/v1/webhooks/lava` |
| YooKassa | `YOOKASSA_WEBHOOK_SECRET` | `/api/v1/webhooks/yookassa` |
| Tribute | `TRIBUTE_WEBHOOK_SECRET` | `/api/v1/webhooks/tribute` |

> После любой правки в `/admin` откройте `/pricing` в режиме инкогнито и убедитесь, что кнопки ведут на живые страницы оплаты, а не на заглушки.

---

## 2. Юнит-экономика (как быстро окупить подписку и выйти на MRR)

| Сценарий | Чек | Кол-во продаж | Валовая выручка | Расход на инфраструктуру |
| --- | --- | --- | --- | --- |
| **Быстрая окупаемость (Горизонт 1):** настройка GEO под ключ (Kwork / Upwork / outreach) | $50–$150 разово | 2–3 заказа | **$100–$450** | $0 |
| **Быстрая окупаемость через SaaS:** подписки Pro / Agency | $19 / $49 в мес | 2–5 подписок | **$38–$245 MRR** | $0 |
| **Рост (месяц 2–3):** 30 Pro + 10 Agency | $19 / $49 в мес | 40 подписок | **$1 060 MRR** | $0 (запас Workers/D1 бесплатный) |
| **Масштаб (месяц 6+):** 100 Pro + 45 Agency | $19 / $49 в мес | 145 подписок | **$4 105 MRR** | $0–$5 (Workers Paid при росте) |

Комиссии MoR (ориентировочно ~5% + фикс на транзакцию в LemonSqueezy/Polar; ~3–8% в СНГ-шлюзах) оставляют маржу **> 90%**.

### Почему разовая услуга хорошо конвертирует в подписку
1. Вы запускаете `node cli/citeready.mjs outreach ./domains.txt` по 20–50 публичным сайтам вашей ниши (SaaS, агентства, документация).
2. Получаете готовые отчёты `/r/<domain>`, CSV-сводку и EN/RU-письма с CAN-SPAM/GDPR opt-out.
3. Клиент получает бесплатный разбор, заказывает внедрение `llms.txt` + `robots.txt` + JSON-LD за **$50–$150** (причём файлы уже сгенерированы через `citeready generate`).
4. На сдаче работы предлагаете **Pro ($19/мес)** или **Agency ($49/мес)**: «я подключу автообновляемый `/hosted/<slug>/llms.txt` и ежедневный мониторинг, чтобы релизы не уронили видимость».

---

## 3. Минимальный недельный операционный цикл (1–2 часа в неделю)

- **Понедельник (30 мин):** добавить 25–40 новых публичных доменов в файл → прогнать `citeready outreach` → вручную проверить и отправить 10–15 самых релевантных value-first писем со ссылкой на `/r/<domain>`.
- **Среда (20 мин):** проверить `/admin` (ошибки вебхуков, новые API-ключи, активные мониторы), ответить на тикеты поддержки и запросы opt-out.
- **Пятница (30 мин):** обновить 1 гиг на Kwork/Upwork или сделать 1 органический пост с реальным кейсом («было 42/100 → стало 96/100 после добавления `llms.txt` и разблокировки `OAI-SearchBot`») и ссылкой на `/directory` или `/guides/llms-txt`.

---

## 4. Практический чеклист по праву и налогам (US / EU / CIS)

> *Дисклеймер: это практический операционный чеклист, а не формальная юридическая или налоговая консультация. При росте выручки согласуйте схему с бухгалтером/юристом вашей юрисдикции.*

- **Чистота продукта:** CiteReady — обычный B2B SaaS / dev-tool для анализа публичных веб-страниц. Без гемблинга, беттинга, VPN, парсинга закрытых кабинетов и сбора ПДн.
- **Краулинг и добросовестность:** бот честно представляется `CiteReadyBot/1.0`, уважает `User-agent: CiteReadyBot` Disallow opt-out и не обходит защиту от ботов.
- **Обязательные страницы:** `/terms`, `/privacy`, `/refund`, `/compliance` доступны без авторизации и должны содержать ваш реальный рабочий email поддержки.
- **Налоги US / EU:** использование **Merchant of Record** (LemonSqueezy / Polar.sh) снимает с вас ручной сбор и перечисление sales tax (США) и VAT (ЕС). Вам остаётся декларировать собственные выплаты по законам страны резидентства.
- **Налоги РФ / СНГ:** для приёма локальных платежей через YooKassa/аналоги проверьте актуальный статус (самозанятый / ИП) и лимиты оборота; всегда выдавайте чеки через платёжный шлюз.
- **Холодный outreach (CAN-SPAM / GDPR):** отправляйте только разовые деловые B2B-сообщения по публично указанным рабочим контактам, указывайте реального отправителя, добавляйте понятный opt-out (уже встроен в шаблоны `citeready outreach`) и немедленно удаляйте из базы любого, кто отказался.
- **Возвраты (Chargeback prevention):** держите простую прозрачную политику на `/refund` (например, отмена в 1 клик + возврат по обращению в течение 7–14 дней при отсутствии злоупотребления). Один честный рефанд дешевле спора в банке.
