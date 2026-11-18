# PROJECT.md — история и устройство NeraLens

Документ-карта: что это за проект, как он появился, какой файл за что отвечает, как данные текут
от CSV до пикселя, где формулы метрик и какие ловушки в коде. Дизайн-правила — в
[`DESIGN.md`](DESIGN.md), порядок работы агента — в [`AGENTS.md`](AGENTS.md).

Всё описание составлено по фактическому коду на 2026-10-14 (`main`, 43 коммита).
Ссылки вида `selectors.ts:36` — относительные пути от `src/` и реальные номера строк.

---

## 1. Что это

**NeraLens** — закрытая внутренняя аналитическая панель (`neralens.ru`, репозиторий
`github.com/digital-servicepipe/neralens`). Отвечает на два вопроса:

1. **Кто из ИИ-ботов ходит на сайт и что они читают** — по логам HTTP-запросов Servicepipe.
2. **Как обстоят дела с атаками и ботовым трафиком по отраслям** — по агрегированным
   отраслевым выгрузкам (проценты + объём трафика).

Технически это **чистый фронтенд**: React 18 + TypeScript + Vite, без роутера, без бэкенда,
без базы, без API-ключей. Всё состояние живёт в браузере пользователя. Приложение закрыто от
индексирования (`noindex`-мета в `index.html`, `Disallow: /` в `public/robots.txt`) и защищено
паролем на клиенте (`AuthGate`) — это ширма от случайных посетителей, а не защита.

---

## 2. Хронология

Работа велась короткими заходами; сообщения коммитов — `upd`, `upd.`, `ai`, поэтому историю
приходилось собирать по диффам. Вехи:

| Дата | Что произошло |
| --- | --- |
| **2026-07-10** | `Initial commit` + 4 коммита в тот же день: сразу появился весь каркас — `App.tsx` с сайдбаром и экранами, `selectors.ts`, `botDictionary.ts`, `logParser.ts`, `SettingsPage`, `SiteMapBoard`, `urlState.ts`, сгенерированные `servicepipePageTitles.ts` / `servicepipeSitemap.ts`, `styles.css` (~2,9 тыс. строк), конфиг Vite с прокси Neurly. На этом этапе `node_modules` ошибочно попал в коммит. |
| **2026-07-22** | Санация и первый рост. `588d252` — удалены `node_modules/` и `tsconfig.tsbuildinfo`. `64e41b5` — добавлен **`AuthGate`** (пароль + SHA-256, `sessionStorage`). `ff7d0a0` *«Polish settings and harden client storage»* — **удалена зависимость `xlsx`** (небезопасный парсер в браузере), добавлен lz-string fallback в `storage.ts`, правки `logParser`, `url.ts`. Тогда же удалена самая первая AI-фича (`ai/AiChat.tsx`, `ai/aiContext.ts`), `skills-lock.json` и временно `docker-compose.yml`. |
| **2026-07-28/29** | Доработка сайдбара, фильтров и таблицы страниц; `f08f8ab` — точка в истории. |
| **2026-08-17** | `24b540e` — переписан `README.md`; добавлены `Dockerfile` и `.dockerignore` (dev-контейнер на Node 22, порт 5177). |
| **2026-08-21** | **Рождение отраслевого режима.** За один заход (10 коммитов) появились `IndustryDashboard.tsx`, `industrySelectors.ts`, `industryParser.ts`, `IndustryRow` в домене, второй набор `screenMeta` в `App.tsx`, переключатель режима в настройках, `--ui-*` токены и массовая типографическая правка CSS. Одновременно перегенерирован `servicepipePageTitles.ts`. |
| **2026-08-29** | `9b7764c` *«ai»* — эксперимент с ИИ-чатом (`ai/NeraLensAiChat.tsx` 198 строк, `ai/neraLensAi.ts` 141 строка) поверх dev-прокси Neurly, и `industry/IndustryPrRadar.tsx` (716 строк) на `@xyflow/react`. Локально появился пустой каталог `workers/` (под будущий бэкенд) — в git не попал. |
| **2026-09-02** | Две правки отраслевой панели. |
| **2026-09-29** | `4e19e2d` — добавлен `@fontsource/manrope` (кириллица в бандле вместо зависимости от Google Fonts), +327 строк CSS. `18cbc88` — **AI-чат и PR-радар удалены** вместе с 716 строк радарa; создан `IndustryReportPage.tsx` и `format.test.ts`. С этого момента чата в продукте нет. |
| **2026-10-02** | Крупная ревизия отраслевой математики: в `IndustryRow` добавлен `checkPercent`, введены `trafficCheckPercent`, `combinedBadBotsPercent`, `metricWeight` и `maliciousTrafficDenominatorMetrics` — атаки теперь считаются **от объёма вредоносного трафика**, а не от всего; в `industryParser` добавлен контроль «сумма = 100%». `5cfda22` — мелкая правка `AuthGate`. |
| **2026-10-13** | `e32adf6` + `fbfa554` — реестр угроз `industryThreats.ts` (7 метрик, свои цвета, «ключевая угроза/отрасль»), создана **`IndustryHelpPage.tsx`** (+519 строк CSS, секция «Help»). `7de3fa4`/`5b89a15` — два тун-апа CSS по 255 строк. |
| **2026-10-14** | `3f3bd71` — чистка: −55 строк в `IndustryDashboard`, упрощение `industrySelectors`, удаление мёртвых стилей. |
| **2026-11-18** | Ревью скорости + редизайн под flowkit (по запросу пользователя). `AuthGate` вынесен в `main.tsx` **выше** ленивого `App` (`React.lazy` + `Suspense`): до ввода пароля не грузятся ни тяжёлый бандл дашборда, ни данные из IDB. Первый сейв после гидратации пропускается (`skipInitialSaveRef`), редиректы экранов ждут `isReady` (чинит потерю `?screen=` при перезагрузке). Из `index.html` убраны render-blocking ссылки Google Fonts (Manrope уже локальный), добавлен инлайновый тёмный фон. Палитра полностью переведена на flowkit: фон `#030303`, панели `#0f0f0f`/`#171717`, сплошные границы `#222222`/`#333333`, акцент зелёный `#7cff5a` вместо бирюзового `#2dd4bf`; доменные цвета (группы ботов, угрозы, статусы, группы метрик) сохранены. Починено горизонтальное переполнение на узком экране (`minmax(0,1fr)` в сетках). Шрифт заменён с Manrope на **Onest** (`@fontsource/onest`, начертания 400/500/600/700). Добавлен оверлей обработки (`ProcessingIndicator` в `shared/ui/`): анимированное SVG-лого + «Обработка…» + затенение фона при импорте, гидратации и lazy-загрузке. Веса шрифтов снижены по всему CSS (заголовки/цифры 600, меню 400/500). Цель интерфейса — **только ПК и ноутбуки** (мобилки/планшеты не дорабатываются). Текущее состояние `main`. |

Итог по объёму: **49 файлов в `src/`, ~14,5 тыс. строк**, из них 5756 — один CSS-файл,
2130 — два сгенерированных файла данных сайта.

---

## 3. Карта репозитория

### 3.1 Корень

| Файл | Что |
| --- | --- |
| `package.json` | имя `neralens-react-dev`, `private`, ESM. Скрипты: `dev` (vite), `build` (`tsc -b && vite build`), `preview`, `test` (`vitest run`) |
| `vite.config.ts` | `@vitejs/plugin-react` + **мёртвый** dev- middleware прокси `/api/neurly/chat/completions → https://neurly.ru/...` (наследие удалённой AI-фичи) |
| `tsconfig.json` | `strict`, target ES2022, `moduleResolution: Bundler`, `jsx: react-jsx`, `noEmit`, типы `vitest/globals`, include `src` + `vite.config.ts` |
| `index.html` | `lang="ru"`, title `NeraLens`, `noindex`-меты (включая `yandex`), инлайновый тёмный фон в `<head>` (без внешних шрифтов: Onest локальный через `@fontsource`), `/favicon.svg`, точка входа `src/app/main.tsx` |
| `Dockerfile` / `docker-compose.yml` | dev-контейнер: `node:22-alpine`, `npm ci`, `vite --host 0.0.0.0 --port 5177`, volume-mount исходников, `CHOKIDAR_USEPOLLING` |
| `.github/workflows/pages.yml` | GitHub Pages: push в `main` → Node 22 → `npm ci` → `npm run build` → артефакт `dist/` → deploy |
| `.gitignore` | `node_modules`, `dist`, `.env*`, `*.tsbuildinfo`, `.agents`, `_reference`, `outputs`, `work` |
| `README.md` | **частично устарел**: обещает поддержку XLSX-«CSV-потока», которой больше нет |
| `public/` | `CNAME` (`neralens.ru`), `robots.txt` (`Disallow: /`), `favicon.svg`, `.nojekyll` |
| `dist/` | локальный артефакт сборки, в git не входит |
| `outputs/` | **не в git**: скриншоты панельных экранов (2026-10-02) и образец `industry-report-q3-2026-with-check.xlsx` + его ndjson-дамп (23 МБ) |
| `workers/` | пустой локальный каталог, никогда не был в git — задел под будущий бэкенд |
| `AGENTS.md`, `DESIGN.md`, `PROJECT.md` | эти три документа |

### 3.2 `src/app/` — оболочка

| Файл | Строки | Назначение |
| --- | --- | --- |
| `App.tsx` | 395 | корень состояния: 8 полей `PersistedState` в `useState`, `activeScreen`, `filters`, `industryFilters`, гидратация/сейв (первый сейв после загрузки пропускается), обработчики импорта, оверлей `.processing-overlay` при `isParsing`, сайдбар с навигацией, `screenMeta` и `industryScreenMeta`, `EmptyImportScreen`, `ImportChoiceCard`, `NeraLensLogo` (инлайновый SVG), `LoadingScreen` |
| `AuthGate.tsx` | 70 | клиентский парольный затвор: соль `neralens-pages-lock-v1`, SHA-256 хеш, `sessionStorage['neralens-pages-authenticated']`, форма `.auth-card` |
| `main.tsx` | 22 | `createRoot` + `StrictMode`, `AuthGate` **снаружи**, `App` через `React.lazy` + `Suspense` (fallback — `ProcessingIndicator`), единственный импорт `./styles.css` |
| `styles.css` | 5756 | вся дизайн-система (см. `DESIGN.md`); палитра flowkit, акцент `#7cff5a`, шрифт Onest |

### 3.3 `src/entities/filter/urlState.ts`

61 строка. Двусторонняя сериализация `{screen, filters}` в query-строку: плоские параметры
(`dateFrom, dateTo, pathQuery, agentGroups, agentDetails, companies, requestStatuses, sections,
excludedSections, countries`), списки через запятую, запись только отличных от дефолта,
`screen` пишется только если он не `overview`. Если итоговая длина > 400 символов — всё одним
параметром `?s=` через `LZString.compressToEncodedURIComponent`. `history.replaceState`,
чтобы не плодить историю браузера.

### 3.4 `src/features/` — фичи

**`analytics/`** — вся математика, никаких React-хуков кроме одного:

| Файл | Строки | Назначение |
| --- | --- | --- |
| `selectors.ts` | 387 | логи по фильтрам, KPI, серии, топы, сводки по URL, применение robots.txt |
| `selectors.test.ts` | 318 | 14 тестов: классификация, компании, blockedHits, промоушен разделов, servicepipe-режим |
| `industrySelectors.ts` | 242 | отраслевые метрики: взвешивание, доли, композиции, суточные серии, сводки по отраслям |
| `industrySelectors.test.ts` | 113 | 8 тестов: средневзвешенное, знаменатель атак, довычисление `checkPercent`, точная сумма 100% |
| `useAnalytics.ts` | 19 | единственная обёртка: 9 `useMemo`, возвращает `{filteredRows, kpis, filterOptions, daily, hourly, top, urlSummaries}` |

**`import/`** — чтение файлов:

| Файл | Строки | Назначение |
| --- | --- | --- |
| `logParser.ts` | 97 | CSV логов → `LogRow[]` (PapaParse), обязательные колонки, отбраковка XLS |
| `columnMapping.ts` | 59 | таблица алиасов заголовков → канонические поля + `normalizeColumnName` |
| `industryParser.ts` | 179 | CSV/TSV отраслей → `IndustryRow[]`, свои алиасы, валидация каждой строки |
| `logParser.test.ts` / `industryParser.test.ts` | 111 / 53 | 9 и 5 тестов, включая тексты ошибок |

**`dashboard/`** — экраны логи-режима:

| Файл | Строки | Назначение |
| --- | --- | --- |
| `DashboardPage.tsx` | 100 | условная раздача экранов по `screen` × `analysisMode`, сборка `pageTitleCatalog` |
| `filters/FiltersPanel.tsx` | 479 | 6 поповер-фильтров + поиск по пути + сброс; календарь, колесо-переключение месяцев, пресеты 7/30 дней, три-стейт «разделы» |
| `kpi/KpiCards.tsx` | 28 | 6 карточек: ЗАПРОСЫ, ПУТИ, ГРУППЫ, USER-AGENT, РАЗДЕЛЫ, ДНИ |
| `charts/ChartsGrid.tsx` | 361 | графики обзора: дни/недели/месяцы, разделы, компании, группы, топ UA, статусы |
| `charts/ChartExport.tsx` | 100 | `ExportableChart` + кнопки PNG/SVG, сериализация SVG, canvas scale 4 |
| `tables/PagesTable.tsx` | 141 | таблица путей + 3 `StatCard`, лимиты 10/25/50/Все |
| `tables/TablesGrid.tsx` | 52 | **мёртвый код** — нигде не импортируется |
| `overview/OverviewBottom.tsx` | 138 | «Топ путей» с лимитами + блок справки по группам ИИ-ботов |
| `industry/IndustryDashboard.tsx` | 1272 | весь отраслевой экран: фильтры, 6 KPI, 2 area-графика, DOM-бары, 4 доната, таблица на 12 колонок, 4 тултипа, ~15 дат-хелперов |
| `industry/IndustryReportPage.tsx` | 26 | тонкая обёртка «одна отрасль на страницу» (`.industry-pr-page`) |
| `industry/industryThreats.ts` | 85 | реестр 7 метрик угроз: ключ, русская метка, цвет, список «атак» |

**`sitemap-board/`** — `SiteMapBoard.tsx` (292): двухпанельная карта сайта Servicepipe
(дерево разделов слева, список страниц справа), статусы `empty|low|active`, табы
Все/Слабые/Без запросов/С запросами, поиск, клик по разделу, ссылки на страницы в новой вкладке.
`sitemapParser.ts` (82): `parseSitemapXml`, `parseRobotsTxt`, `disallowMatches`,
`pathMatchesDisallow` через `DOMParser`. Тест — 79 строк, 7 тестов.

**`settings/SettingsPage.tsx`** (197) — счётчики данных, тумблер «Это файл Servicepipe»,
выбор режима анализа (`ИИ-боты` / `Отраслевой`), две карточки источников данных,
`.danger-button` «Очистить данные» **без подтверждения**.

**`bots/`** — `botDictionary.ts` (119): метки, описания, цвета групп, сигнатуры UA и компаний,
`classifyAgentGroup`, `getBotDisplayName`, `getBotCompany`, `getBotColor`.
`BotTokenList.tsx` (32) — пилюли user-agent с `--bot-color` и `+N`.
`BotReferencePanel.tsx` (39) — **мёртвый код**, к тому же последний потребитель Tailwind-подобных
утилит в инлайн-стилях.

**`help/IndustryHelpPage.tsx`** (100) — статичная справка отраслевого режима, 4 раздела
(«Состав общего трафика», «Классификация ботов», «Атаки», «Источники и география трафика»),
пропсов не принимает.

**Пустые каталоги** `src/features/ai/` и `src/features/seo/` — следы удалённых фич,
в git их нет (git не хранит пустые директории).

### 3.5 `src/shared/`

| Файл | Строки | Назначение |
| --- | --- | --- |
| `types/domain.ts` | 153 | все типы домена + `emptyFilters` + `normalizeFilters` |
| `lib/url.ts` | 229 | `normalizePath`, `getSectionAndPageType`, `isTechnicalPath`, `getServicepipeSection`, `titleFromPath` |
| `lib/pageTitles.ts` | 180 | `buildPageTitleCatalog`, `displayTitleForPath`, `cleanTitle`, чтение JSON-выгрузок с заголовками |
| `lib/storage.ts` | 119 | IndexedDB + localStorage-fallback, `normalizePersistedState`, компактификация при гидратации |
| `lib/compactRows.ts` | 33 | `compactLogRows` — дедупликация по 14 полям с суммированием `requestCount` |
| `lib/logDate.ts` | 35 | `parseLogDate` — regex-разбор даты, `date`, `hour`, `minute` |
| `lib/format.ts` | 52 | `formatNumber`, `formatCompactNumber`, `formatPercent`, `truncateMiddle`, склонения |
| `theme/tokens.ts` | 26 | `palette`, `chartColors`, `agentGroupChartColors` — зеркало CSS-токенов для recharts |
| `ui/Panel.tsx` | 26 | `.panel .ui-panel` + шапка с `title/subtitle/action` |
| `ui/Button.tsx` | 9 | **мёртвый код** — не импортируется |
| `ui/ProcessingIndicator.tsx` | 14 | анимированное лого + «Обработка…»: оверлей импорта, `LoadingScreen`, Suspense-fallback |
| `data/servicepipePageTitles.ts` | 1528 | **сгенерированный** snapshot: 1525 соответствий «путь → title» сайта Servicepipe |
| `data/servicepipeSitemap.ts` | 602 | **сгенерированный** snapshot: 590 URL с `lastmod/changefreq/priority/source` |
| `data/servicepipePageTitles.ts` + `servicepipeSitemap.ts` | 232 + 135 КБ | почти половина бандла (JS выходит ~1,1 МБ / 265 КБ gzip) |

---

## 4. Основной поток данных

```
File (CSV/TSV)
  └─ App.tsx:199-200  hidden <input accept>  /  drag-drop на EmptyImportScreen
      └─ parseLogFile | parseIndustryFile                 (features/import)
           PapaParse, header:true, skipEmptyLines:'greedy', transformHeader
           └─ normalizeColumnName + таблица алиасов
               └─ toLogRow → normalizePath → getSectionAndPageType → parseLogDate
                   └─ classifyAgentGroup(uaGroup, botType, ua)   ← классификация здесь, ОДИН РАЗ
                       └─ compactLogRows (сумма requestCount)
  └─ persist(state) → setRows/... + savePersistedState     (App.tsx:99-109)
       └─ localStorage (lz-string UTF-16) И IndexedDB ai-analytics-dashboard/state/snapshot
  └─ при загрузке: loadPersistedState → normalizePersistedState (перепарсинг дат, путей, компактификация)

filters (useState) ──► useDeferredValue ──► useAnalytics(rows, deferredFilters, robotsTxt, screen, servicepipeLogs)
                          └─ селекторы → {filteredRows, kpis, filterOptions, daily, hourly, top, urlSummaries}
                              └─ DashboardPage → экраны → recharts / таблицы
       └─ writeUrlState(screen, filters) → ?s=…  (replaceState)  и  localStorage['neralens-active-screen']
```

Экран-обёртка: `main.tsx → AuthGate → (после входа) lazy App → .app-shell → aside.sidebar + main.workspace → DashboardPage`.
До входа `App` не смонтирован: ни гидратации IDB, ни селекторов, ни тяжёлого чанка.
Отдельного роутера нет: `Screen = 'overview' | 'pages' | 'sitemap' | 'industries' | 'help' | 'settings'`.

---

## 5. Модель домена (`shared/types/domain.ts`)

- `AgentGroup` — 4 значения: `ai_data_scraper_bot`, `ai_assistant_bot`, `ai_agent_bot`,
  `ai_bot_search_crawler`.
- `AnalysisMode` — `'logs' | 'industry'`. `PageType` — `'technical' | 'service' | 'file' | 'other'`.
- **`LogRow`** (34 строки полей) — `sid?`, `datetimeRaw` (исходная строка даты дословно),
  `dateRaw?`, `parsedAt: Date | null`, `date` (`YYYY-MM-DD` или `'Unknown'`), `requestCount?`
  (вес агрегированной строки), `hour`/`minute: number | null`, `httpUserAgent`, `uniqId`,
  `path` (нормализованный), `country`, `asn`, `subnet`, `netname`, `requestStatus` (`pass`/`block`),
  `botType`, `agentGroup`, `host?`, `sslsignName?`, `uaGroup?`, `section`, `pageType`.
- **`IndustryRow`** — `industry`, `date`, `allTrafic` (опечатка в исходной выгрузке, оставлена как есть),
  17 полей `*Percent` и опциональный производный `checkPercent`.
- `ImportedFileMeta` — `{id, kind, name, rowCount, uploadedAt}` (только для списка «какие файлы загружены»).
- `TextFilePayload` `{name, content}` — для sitemap/robots, **в UI пока не используется**.
- `FiltersState` — 10 полей (см. §11). `SitemapUrl`, `RobotsRule` — результаты парсеров.
- **`PersistedState`** — `version` (всегда 5, миграций нет), `analysisMode`, `rows`, `industryRows`,
  `files`, `sitemapFiles`, `robotsTxt`, `servicepipeLogs`.

---

## 6. Импорт данных

### 6.1 Логи (`features/import/logParser.ts` + `columnMapping.ts`)

- Принимаем `.csv,text/csv` (мульти-загрузка). `.xls`/`.xlsx` **отклоняются намеренно**:
  `'Загрузите логи в CSV. XLS/XLSX отключены, чтобы не тянуть небезопасный парсер в браузер.'`
- Обязательные колонки после маппинга: `datetime`, `http_user_agent`, `path`.
- Алиасы заголовков (→ канон): `ua|user agent|user_agent|useragent|http_ua|agent → http_user_agent`;
  `datetime_utc|timestamp|time|date_time|request_time|request_datetime → datetime`;
  `id|request_id|hit_id|event_id → uniq_id`; `url|uri|request_uri|request_path|page → path`;
  `country|country_code|geo_country → cresp_country`; `asn → cresp_asn`;
  `subnet|network → cresp_subnet`; `netname|provider|isp → cresp_netname`;
  `status|request_status|response_status → action`; `bot|crawler|agent_type → bot_type`;
  `uaGroup|ua group|group → ua_group`; `count → count`; `sid|date|host|sslsign_name` проходят как есть.
- Нормализация имени колонки: trim → снять BOM → lowercase → поиск алиаса.
- Если в файле есть `ua_group`, группа берётся из него; иначе определяется по UA.
  От этого зависит текст нотиса: «Группы ботов определены из файла.» / «…автоматически.»
- Строка без `uniq_id` получает синтетический id, агрегированная — вес `requestCount` из `count`.
- После разбора — `compactLogRows` (`shared/lib/compactRows.ts`): ключ из 14 полей через `\u001f`,
  веса суммируются. Одна и та же строка логов не превращается в 10 000 объектов в памяти.
- Сообщения: `'Файл пустой или в нём нет строк с данными.'`,
  `` `Файл загружен, но структура не подходит. Не хватает колонок: ${missing}.` ``,
  `'Не удалось распознать структуру CSV. Загрузите исходную выгрузку логов с заголовками колонок.'`

### 6.2 Отрасли (`features/import/industryParser.ts`)

- Принимаем `.csv,.tsv,text/csv,text/tab-separated-values`. **Заменяет**, а не добавляет:
  новые `industryRows` перезаписывают старые (`App.tsx:165`), в отличие от логов, которые конкатенируются.
- Нужны все 20 канонических метрик; алиасы — snake_case от camelCase полей, плюс опечатка-алиас
  `scanner_percent → scanerPercent`.
- Дробная часть допускает запятую (`"1,88" → 1.88`). `DD.MM.YYYY` / `DD/MM/YYYY` читаются
  как день-первым, ISO проходит как есть.
- Валидация каждой строки: отрасль непустая и не `'Неизвестно'`; дата реальная (round-trip через
  `Date.parse` + `toISOString`); `all_trafic > 0`; каждая метрика — конечное число 0…100;
  четыре проверки «сумма = 100» с допуском `0.11`. Ошибки:
  `` `Строка ${n}: не указана отрасль.` ``, `` `Строка ${n}: некорректная дата «…».` ``,
  `` `Строка ${n}: <метка> должны составлять 100%, сейчас X%. Данные не нормализованы автоматически.` ``
- `checkPercent` отсутствует в файле → довычисляется (`100 − humans − goodBots − badBots`),
  если задан — используется как явное.

### 6.3 Sitemap и robots

`sitemapParser.ts` умеет `parseSitemapXml`, `parseRobotsTxt`, `disallowMatches`,
`pathMatchesDisallow`, но **файла-инпута для них в UI нет**: `PersistedState.sitemapFiles` и
`robotsTxt` только гидратируются и очищаются. `disallowMatches` реально работает — он считает
`blockedHits` в KPI, но источник robots.txt в текущей сборке пуст. Карта сайта на экране
рисуется из **вшитого** `shared/data/servicepipeSitemap.ts`.

---

## 7. Классификация ИИ-ботов

Происходит **на импорте** (`logParser.ts:44`), результат — поле `LogRow.agentGroup`.
Порядок поиска в `classifyAgentGroup(uaGroup, botType, ua)`:

1. `ua_group` из файла, приведённый к нижнему регистру, ищется в `normalizedGroupAliases`
   (`скраперы → ai_data_scraper_bot`, `search|crawler → ai_bot_search_crawler`, и т. д., включая
   английские/русские варианты и сами коды).
2. Иначе по `agentGroups` в порядке «скраперы → ассистенты → агенты → поисковые» подстрокой
   ищется сигнатура в `haystack = (botType + ' ' + httpUserAgent).toLowerCase()`.
3. Иначе — фолбэк `ai_data_scraper_bot`.

Сигнатуры (`botSignatures`, `bots/botDictionary.ts:26-29`):

| Группа | Сигнатуры |
| --- | --- |
| Скраперы | GPTBot, ClaudeBot, Bytespider, CCBot, Diffbot, FacebookBot, Meta-ExternalAgent, cohere-ai, Coherebot, Brightbot |
| Ассистенты | ChatGPT-User, Claude-User, Perplexity-User, MistralAI-User, YouBot, GigaChat |
| Агенты | ChatGPT Agent, Claude-Web, Operator, OpenAI-Operator, **Agent** |
| Поисковые боты | OAI-SearchBot, PerplexityBot, Amazonbot, Applebot, Claude-SearchBot, Google-Extended, PetalBot, TikTokSpider, DuckAssistBot |

Голый токен `Agent` в группе «Агенты» — известный риск пере-матча: любое UA со словом `agent`
раньше матчится со скраперами/ассистентами, но если нет — попадёт в «Агенты».

Компании (`companySignatures`, 18 записей): OpenAI, Яндекс, Anthropic, Perplexity, Google, Meta,
ByteDance / TikTok, Huawei, Сбер, DuckDuckGo, Cohere, Bright Data, Amazon, Apple, Mistral AI,
You.com, Common Crawl, Diffbot. Без доказательства — `'Не определено'`
(обычный `Mozilla/5.0` ≠ компания; это зафиксировано тестом).
`getBotDisplayName` возвращает найденную сигнатуру дословно, иначе `botType`, иначе первое слово UA,
иначе `'Unknown bot'`. Меток и описаний **на бота** нет — только на группу:
`Скраперы / Ассистенты / Агенты / Поисковые боты`
(«Сборщики данных и обучающие краулеры AI-систем.» и т. д.).

---

## 8. Пути, разделы, заголовки (`shared/lib/url.ts`, `pageTitles.ts`)

`normalizePath`: trim → пустое = `/`; полный URL разбирается через `new URL()` с базой
`https://placeholder.invalid`; снимается query и hash, **включая закодированные** `%3f`/`%23`;
`decodeURIComponent` с фолбэком на `decodeURI`; ведущий слэш; хвостовые слэши снимаются (кроме `/`).

`getSectionAndPageType` — порядок: `/` → раздел `'/'`; технический путь → `Технические`/`technical`;
`.pdf` → `PDF`/`file`; прочее расширение → `Файлы`/`file`; иначе первый сегмент `/<first>`/`other`.
Техничность определяется списками (`technicalPrefixes` — `/_`, `/wp-`, `/bitrix/`, `/api/`,
`/admin`, `/debug`, `/robots.txt`, `/sitemap`, `/ssl/`, `/xpvnsulc`; плюс exact-пути `/graphql`,
`/server-status`, расширения, сегменты с `.`/`_`, `serviceaccountkey`, `.env`, PHP-мусор).

`getServicepipeSection(path)` — человекочитаемая метка раздела Servicepipe или `null`:
префиксные совпадения для `blog`, `press-center`, `news` и «прочее», точные — для продуктовых,
отраслевых, компании и партнёров.

`buildPageTitleCatalog(files, {includeServicepipeTitles})` — каталог заголовков с приоритетом:
встроенный `servicepipePageTitles` (`source 'builtin'`) → маршрутные заголовки (`'route'`) →
заголовки из загруженных JSON-файлов (`'json'`, поздние записи побеждают). `cleanTitle` схлопывает
пробелы/nbsp и срезает 4 суффикса (`|`, `—`, `-` плюс хвосты «Блог», «Пресс-релиз(ы)», «Новости»,
«Servicepipe»). Для `news`-slug регистрируются и `/press-center/<slug>`, и `/slug`, и `/news/<slug>`.
**Wildcards нет**; неизвестный путь даёт `titleFromPath` — последнее сегмент, `[-_] → пробел`,
`/` → `Главная`.

---

## 9. Метрики логов (`features/analytics/selectors.ts`)

**Вес важнее строк.** `requestCountFor(row) = row.requestCount > 0 ? row.requestCount : 1`;
`totalRequestCount` — сумма. Все KPI, серии и доли взвешены по нему, а не по `rows.length`.
Это зафиксировано тестом: 5 строк CSV → 2 объекта, но `totalRequests === 10`.

- `refineSections(rows, includeServicepipeSections)` → `AnalyticsRow[]` (дополняет `botName`,
  `company`, `pathLower`, уточняет `section` и `pageType`). «Раздел-кандидат» из `pageType === 'other'`
  с URL-подобной секцией повышается **только если внутри ≥ 3 вложенных путей** (`/` повышается всегда) —
  поэтому одинокий `/docs` не засоряет фильтр разделов.
  В servicepipe-режиме раздел `Прочее` поглощает всё непонятное (`/@fs`, `/actuator`, `/aws`).
- `filterRows` — условия **И** между полями, **ИЛИ** внутри одного списка; пустой список нейтрален;
  `excludedSections` применяется безусловно; даты сравниваются как строки `YYYY-MM-DD`;
  `pathQuery` — подстрока по `pathLower`.
- `buildKpis(rows, robotsTxt)` → `totalRequests`, `uniqueUrls`, `uniqueAgents` (по `botName`),
  `countries`, `activeDays`, `blockedHits` (+`requestCountFor` на каждую строку, которую блокировал бы
  robots.txt из `robotsTxt`). **Соотношения pass/block нигде не считается** — только сырой `blockedHits`.
- `buildFilterOptions(refinedRows)` — уникальные `agentGroups / agentDetails / companies /
  requestStatuses / countries / sections`, карта `activeDates {дата: Σ запросов}` для календаря и
  `agentDetailGroups {botName: AgentGroup[]}`. Считается по **нефильтрованным** строкам, поэтому
  варианты в фильтрах не исчезают после выбора. Порядок разделов задаёт `sectionSortKey`:
  сначала спецразделы (`/`, Технические, PDF, Файлы), затем фиксированный русский список
  (Блог, Пресс-центр, Новости, Продуктовые страницы, Отраслевые страницы, Компания, Партнёрам, Прочее),
  дальше всё по `localeCompare('ru')`.
- `dailySeries(rows)` — по датам (`Unknown` отбрасывается), по колонке на `agentGroup`, метка `dd.MM`
  в `ru-RU`. Это и есть единственная агрегация по группам.
  `ChartsGrid` поверх этого даёт grains день/неделя/месяц.
- `hourlySeries(rows, dateFrom, dateTo)` — 24 корзины; значение = **среднее в сутки**
  (`Σ по часу / число различных дат`, округление до 0,1), плюс `totalCount` и `daysCount`.
- `buildTopLists` — единый `toCountShare` с лимитами: botGroups 10, agents 10, companies 20,
  sections 12, statuses 16, countries 12, netnames 12, urls 80. Пустой ключ → `'Неизвестно'`.
- `buildUrlSummaries` — группировка по `path`: `{path, rawPath, total, bots{botName: Σ}, firstSeen,
  lastSeen, disallowedBy[]}`; считается **только для экрана `pages`**.
- `normalizeSectionFilter` — таблица легаси-алиасов разделов (рус/англ), чтобы старые URL-ссылки
  продолжали работать.

---

## 10. Метрики отраслевого режима (`features/analytics/industrySelectors.ts`)

Три вещи, которые нужно знать прежде чем «исправлять»:

1. **Колонки в исходной выгрузке инвертированы**: `botsPercent` = продвинутые боты,
   `strongBotsPercent` = обычные. Комментарий в коде `:13-15`, подтверждено тестом.
2. **Вредоносный трафик — знаменатель для атак.** `combinedBadBotsPercent = badBotsPercent +
   trafficCheckPercent(r)`; для шести метрик (`apiPercent`, `parsersPercent`, `credsPercent`,
   `scanerPercent`, `paymentsCrackPercent`, `smsPushBomberPercent`) вес строки
   `allTrafic × combinedBadBotsPercent / 100`, для остальных — просто `allTrafic`.
   Отсюда «Атаки считаются от объёма вредоносного трафика» в справке и на тултипах.
3. **Среднее — средневзвешенное по трафику**, а не arithmetic mean:
   `weightedAverage = Σ(value × weight) / Σ(weight)`. 1000 при 80% и 3000 при 60% → **65**, не 70.

Прочее:

- `normalizedMetricShares` — метод наибольшего остатка на 10 000 единиц (связка по индексу),
  поэтому доли **всегда дают ровно 100%** без ручных поправок (`[86,52 / 7,02 / 6,46]` в тесте).
- `buildTrafficComposition` — три составляющие: люди / обелённые боты / вредоносный трафик
  (`roundPercent(..., 2)`).
- `buildIndustrySummaries` — строка на отрасль: `{industry, rows, totalTraffic, firstDate, lastDate,
  17 средневзвешенных метрик}`, сортировка по убыванию трафика;
  `buildIndustryTotalSummary` — та же функция со значением `'Итого'` (нога таблицы).
- `buildIndustryDailySeries` — по датам: `traffic`, средневзвешенные метрики и
  `*PercentCount` — **абсолютное число** запросов атаки (`metricTrafficCount`).
- `totalIndustryTraffic(rows)` — сумма `allTrafic`; используется как «число строк» в шапке.
- `industryThreats.ts` — не логика, а реестр: `industryThreatMetricKeys` (7),
  `industryApiAttackMetricKeys = ['apiPercent']`, `industryMaliciousActivityMetricKeys` (5),
  `industryThreatLabels`, `industryThreatColors`.
  «Ключевая угроза» и «ключевая отрасль» считаются прямо в `IndustryDashboard.tsx`
  как максимум по метрике (дефолт `{key: 'badBotsPercent', value: 0}`), порогов нет.

---

## 11. Фильтры и URL-состояние

`FiltersState`: `dateFrom, dateTo, agentGroups, agentDetails, companies, requestStatuses, sections,
excludedSections, countries, pathQuery` (дефолты — пустые строки и массивы).

`FiltersPanel` рисует 6 кнопок-поповеров (`Дата`, `Компании`, `Группы`, `Боты`, `Статусы`,
`Разделы сайта`) + поле `Путь` (`placeholder «Найти URL или часть пути»`) + `Сброс`,
и пилюлю `{n} активных`. Календарь: неделя с понедельника, 42 ячейки, дни с данными подсвечены
по `options.activeDates`, легенда «Выбрано / Есть логи / Нет данных», пресеты **7 дней / 30 дней /
Очистить**, колесо мыши листает месяцы (порог `|deltaY| < 8`, троттлинг 180 мс).
Разделы — три состояния: включить → исключить → вернуть.
Эффект `FiltersPanel.tsx:197-205` чистит `agentDetails`, выпавшие из выбранных групп.

Отраслевые фильтры (`emptyIndustryFilters`, живут внутри `IndustryDashboard.tsx`) — **свой**,
параллельный набор: он не сериализуется в URL и не связан с логи-фильтрами. `IndustryDashboard`
умеет работать и со своими, и с внешними (`filters ?? localFilters`), поэтому одна и та же
компания обслуживает и экран, и `IndustryReportPage`.

`writeUrlState` вызывается из `App.tsx:111-114` на каждое изменение экрана и фильтров.
Порядок чтения при старте: `?s=`/плоские параметры → если экрана нет, `localStorage['neralens-active-screen']`
→ иначе `overview`.
Производительность: `filters` → `useDeferredValue` → `analyticsPending` рисует «Обновляем...»,
пока тяжёлый пересчёт не готов.

---

## 12. Экраны и как они раздаются

`App.tsx:74-79` — состояние экрана, `App.tsx:121-125` — принудительные переходы (industry не пускает
на `pages`/`sitemap`, logs не пускает на `industries`, `sitemap` гаснет без тумблера Servicepipe).
`DashboardPage.tsx:44-100` — вся «маршрутизация»:

| `screen` | `analysisMode = 'logs'` | `analysisMode = 'industry'` |
| --- | --- | --- |
| `overview` | Фильтры + 6 KPI + ChartsGrid + OverviewBottom | `IndustryDashboard` |
| `pages` | Фильтры + `PagesTable` | (недоступен) |
| `sitemap` | Фильтры + `SiteMapBoard`, только если `servicepipeLogs` | (недоступен) |
| `industries` | (недоступен) | `IndustryReportPage` |
| `help` | `IndustryHelpPage` | `IndustryHelpPage` |
| `settings` | `SettingsPage` | `SettingsPage` |

`help` и `settings` проверяются **до** режима. Если данных нет и экран не `help`/`settings`,
`App.tsx:241` показывает `EmptyImportScreen` с двумя карточками-зоной drag-drop:
«ИИ-боты» (CSV) и «Отраслевой отчёт» (CSV/TSV).

Заголовки и подзаголовки экранов лежат в `screenMeta` / `industryScreenMeta`
(`App.tsx:19-35`) — переключение режима меняет их, в industry-режиме почти на всех экранах
один и тот же заголовок «Отраслевой отчёт».

---

## 13. Хранилище (`shared/lib/storage.ts`)

- **IndexedDB**: база `ai-analytics-dashboard`, версия `1`, store `state`, ключ `snapshot` —
  основной источник, хранится **без сжатия**.
- **localStorage** — запасной вариант: `ai-analytics-dashboard:snapshot:compressed`
  (lz-string `compressToUTF16`), старый ключ `ai-analytics-dashboard:snapshot` вытирается при записи.
  Сжатие нужно из-за лимита ~5 МБ и UTF-16-природы localStorage.
- Ключ `neralens-active-screen` (localStorage) — последний экран.
- Чтение: IDB → при исключении fallback на localStorage. Все ошибки проглатываются;
  **квота и переполнение не обрабатываются**, пользователю про это не сообщается.
- Запись: `savePersistedState` вызывается и из `persist()`, и из эффекта `App.tsx:116-119`,
  поэтому импорт даёт две полные записи подряд. Дебаунса нет.
- `version: 5` — константа, **миграций нет**. `normalizePersistedState` при каждой гидратации
  перепарсит `datetimeRaw`, заново вызывает `normalizePath`, `requestCount ?? 1` и
  `compactLogRows`; неизвестный `file.kind` приводит к `'logs'`; отраслевые строки фильтруются
  по наличию `industry`.
- `clearPersistedState` (кнопка «Очистить данные») вытирает IDB-ключ и оба localStorage-ключа,
  `neralens-active-screen` при этом остаётся.

Ограничение по объёму — только память браузера и лимит IDB: **жесткого кэпа на число строк в импорте
нет**. Ограничения только отображаемые: лимиты таблиц (10/25/50, 5/15/30/50/Все) и `truncateMiddle`.

---

## 14. Аутентификация (`app/AuthGate.tsx`)

`sha256('neralens-pages-lock-v1' + ':' + password)` сравнивается с хардкодным хешем в бандле;
успех → `sessionStorage['neralens-pages-authenticated'] = 'true'`, то есть разовый вход на вкладку.
Неверный пароль → `'Неверный пароль'`, поле очищается; **нет ни задержки, ни счётчика попыток,
ни lockout**. С 2026-11-18 `AuthGate` живёт в `main.tsx` **выше** ленивого `App`: хуки `App`,
гидратация IDB и загрузка тяжёлого чанка происходят **только после** ввода пароля — форма входа
рисуется из лёгкого entry-чанка без фоновой работы. Это по-прежнему косметический затвор:
данные видны любому, кто откроет бандл. Никаких cookie, токенов, сервера.

---

## 15. Дизайн-система

Полный свод — [`DESIGN.md`](DESIGN.md). Здесь только факты о месте: один CSS-файл
`src/app/styles.css` (5756 строк, импорт в `main.tsx`), единственный токено-файл для JS
`src/shared/theme/tokens.ts`, тёмная тема без переключателя, Onest локальный (`@fontsource`),
два поколения токенов (`--ui-*` актуальное, `--fk-*` легаси), палитра flowkit с зелёным акцентом
`#7cff5a`, recharts с выключенной анимацией
и руками собранные донаты/бары в отраслевом экране.

---

## 16. Сборка, запуск, деплой

```bash
npm ci
npm run dev          # :5173 (или :5177 в контейнере)
npm run build        # tsc -b && vite build → dist/
npm run preview
docker compose up    # node:22-alpine, порт 5177, hot-reload через volume + CHOKIDAR_USEPOLLING
```

Прод: GitHub Pages. `.github/workflows/pages.yml` на push в `main` собирает `dist/` на Node 22
и публикует его; `public/CNAME` закрепляет домен `neralens.ru`, `public/.nojekyll` отключает Jekyll.
Поскольку роутера нет, «маршруты» живут в query-строке — Pages их отдаёт без правил редиректа.

Бандл разделён границей авторизации: entry `index.js ≈ 149 КБ (48 КБ gzip)` + `index.css ≈ 144 КБ (22 КБ gzip)`
грузятся сразу, тяжёлый `App-*.js ≈ 956 КБ (217 КБ gzip)` — только после входа.
Vite предупреждает о размере App-чанка (>500 КБ) — это ожидаемо.
Причина — два встроенных файла данных сайта (232 КБ + 135 КБ) и отсутствие код-сплиттинга.
Не «чинить» заглушкой предупреждения; уменьшать только удалением реально неиспользуемого.

---

## 17. Тесты

`npm test` → vitest, **6 файлов / 46 тестов**, окружение `node` (jsdom и `@testing-library/react`
в devDependencies есть, но не используются — тестов компонентов нет). Тесты покрывают чистые функции:

| Файл | Тестов | Что зафиксировано |
| --- | --- | --- |
| `analytics/selectors.test.ts` | 14 | `OAI-SearchBot` → `ai_bot_search_crawler`; `GigaChat` → Сбер; `Mozilla` → «Не определено»; `blockedHits === 1` по robots-правилу; промоушен разделов (`['/', 'Технические', 'PDF', 'Файлы', '/blog', '/docs']`); `Прочее` поглощает мусор |
| `analytics/industrySelectors.test.ts` | 8 | `weightedAverage` = 65 (не 70); атаки как `apiPercentCount === 14` от вредоносного трафика; довычисление `checkPercent`; сумма долей ровно 100 |
| `import/logParser.test.ts` | 9 | алиасы; снятие `%3F…` и query из URL; 5 строк CSV → 2 строки с весом 3; полночная строка (`hour 0`); `datetime` важнее колонки `date`; отказ XLSX |
| `import/industryParser.test.ts` | 5 | `"1,88" → 1.88`; ошибка «не хватает колонок»; `Строка 2: bad_bots_percent…`; «должны составлять 100%» |
| `sitemap-board/sitemapParser.test.ts` | 7 | группа `catalog`, заголовки из `articles.json`, wildcard-матч `/catalog/*/item`, 3 правила robots, `disallowMatches → ['GPTBot: /private*']` |
| `shared/lib/format.test.ts` | 3 | `'70,45%'`, `0,004%`, `0,00457%`, `-0,00042`, `0%` |

---

## 18. Мёртвый код, устаревшие тексты, ловушки

### Мёртвое (не удалять без отдельного запроса)

| Что | Где |
| --- | --- |
| `TablesGrid.tsx` (52 строки) | не импортируется |
| `BotReferencePanel.tsx` (39) | не импортируется; его живая копия — `OverviewBottom.BotReferenceOverview` |
| `shared/ui/Button.tsx` (9) | не импортируется |
| Прокси Neurly | `vite.config.ts:7-45`, callers удалены 2026-09-29 |
| `@xyflow/react` | только `@import` CSS (`styles.css:5`) и два правила `.react-flow`; компонентов нет |
| Пустые каталоги | `src/features/ai/`, `src/features/seo/`, `workers/` |
| Мёртвый CSS (~150 правил) | 58 правил `.ai-*`, 74 правила `.pr-*`/`.industry-pr-*` (кроме `IndustryReportPage`), 16 правил `.fk-map-*` |
| Мёртвые токены | `--fk-card-hover`, `--fk-elevated`, `--fk-danger-soft`, `--fk-warning`, `--fk-info`, `--ui-shadow-card-hover`, `--ease-in-out-strong` |
| `countBy` | `selectors.ts:173`, не вызывается |
| `sitemapFiles` / `robotsTxt` в state | гидратируются и очищаются, но файла-инпута для них нет |
| Пропсы `analyticsPending`, `onPathSelect` | принимаются `PagesTable`/`SiteMapBoard` и игнорируются (`_onPathSelect`) |

### Устаревшие тексты

- `README.md:17` обещает «XLSX/Excel-файлы, внутри которых фактически лежит CSV-поток» —
  с 2026-07-22 это отказ с ошибкой.
- Опечатка в подписи графика: «по группам ботов**ы**» (`ChartsGrid.tsx:160`).
- `allTrafic`, `scanerPercent` — намеренно сохранённые опечатки исходной выгрузки; исправлять нельзя,
  это имена колонок.

### Ловушки

1. `parsedAt` и `date` могут расходиться: `date` собирается из regex-групп (`logDate.ts:20`),
   а `parsedAt` создаёт `new Date(text)` по правилам движка (UTC при хвосте `Z`, иначе локально).
   Для бакетинга используется `date`.
2. `AuthGate` не блокирует работу хуков — IndexedDB читается до ввода пароля.
3. `filterOptions` считается по `refinedRows`, а не по `filteredRows`: варианты фильтров не сужаются.
   Это фича, но легко принять за баг.
4. Отраслевой `industryRows` **заменяется** при импорте, логи — дописываются.
5. Любое изменение `filters` — полный пересчёт всей цепочки `useMemo` (объект-зависимость).
   Отсюда `useDeferredValue` и «Обновляем...».
6. Импорт пишет состояние дважды (явный `persist` + эффект). Не «оптимизировать» молча.
7. Два параллельных набора фильтров (логи и отрасли) с разным поведением и только один в URL.
8. ~1500 строк дублей между `FiltersPanel.tsx:356-479` и `IndustryDashboard.tsx:634-1080`
   (поповеры, календарь, дат-хелперы, константы осей), плюс четыре копии карт подписей метрик,
   плюс три места цветовых констант (`tokens.ts`, `brandColors`/`industryMetricColors`,
   `industryThreatColors`). Правка одной детали обязана быть проверена во **всех** копиях.
9. CSS живёт append-only: `body`, `.app-shell`, `.sidebar`, `.panel`, `.kpi-grid` определены
   2–3 раза, `@media (max-width:1180px)` — дважды. Итоговый стиль определяется порядком,
   а не близостью к «логическому» месту.
10. Классы утилит врут по размеру (`.text-sm` = 15px), а веса 450/650/900 синтезируются браузером.
11. `crypto.randomUUID?.()` — id файла держится на этом API; в старом браузере фолбэк на `Math.random()`.

---

## 19. «Где что менять»

| Задача | Точки правки |
| --- | --- |
| Новый экран | `App.tsx`: `Screen`, `screenMeta`, `industryScreenMeta`, `isScreen`, навигация сайдбара, эффект принудительных переходов; `DashboardPage.tsx` — ветвь рендера |
| Новая метрика логов | `selectors.ts` (чистая функция) + тест + `ChartsGrid`/`KpiCards`/`OverviewBottom` |
| Новая отраслевая метрика | `IndustryRow` в `domain.ts` → алиасы в `industryParser.ts` → `industryMetrics` + `metricWeight`/`maliciousTrafficDenominatorMetrics` → `industryThreats.ts` (если угроза) → колонка и подписи в `IndustryDashboard.tsx` → текст в `IndustryHelpPage.tsx` |
| Поддержать новый колонко-алиас | `columnMapping.ts` (логи) или `INDUSTRY_ALIASES` в `industryParser.ts` (там своя копия `normalizeColumnName`) |
| Новый бот/компания | `botDictionary.ts`: `botSignatures` / `companySignatures` / `normalizedGroupAliases`; цвет — `tokens.ts:21-26` |
| Новый цвет/токен | `styles.css :root` (+ `tokens.ts`, если он для графика) |
| Фильтр | `FiltersState` + `emptyFilters` + `normalizeFilters` в `domain.ts` → `filterRows` и `buildFilterOptions` в `selectors.ts` → `FiltersPanel.tsx` → `activeKeys` в `urlState.ts` |
| Robot.txt / sitemap-инпут | добавить `<input>` в `App.tsx`, запись в `sitemapFiles`/`robotsTxt`; парсеры уже есть в `sitemapParser.ts` |
| Данные сайта | перегенерировать `shared/data/servicepipePageTitles.ts` и `servicepipeSitemap.ts` (не править руками) |
| Формат числа/даты | `shared/lib/format.ts` и тест рядом |
| Деплой/домен | `.github/workflows/pages.yml`, `public/CNAME` |

---

## 20. Словарь

- **AI-бот / ИИ-бот** — пользовательский агент, пришедший на сайт по запросу человека.
- **Группа ботов (`AgentGroup`)** — одна из четырёх; единица классификации и цвета.
- **`pass` / `block`** — значение `requestStatus`: пропущен или отбит (WAF/antibot).
- **`blockedHits`** — число запросов, которые robots.txt запретил бы соответствующему боту.
- **Раздел (`section`)** — группа путей: `/`, `Технические`, `PDF`, `Файлы`, `/blog`,
  или человекочитаемая метка Servicepipe (Блог, Пресс-центр, Новости, Продуктовые страницы,
  Отраслевые страницы, Компания, Партнёрам, Прочее).
- **Промоушен раздела** — повышение «other»-секции в фильтр, если в ней ≥ 3 вложенных путей.
- **Обелённые боты** — `goodBotsPercent`; **вредоносный трафик** — `badBotsPercent` + `checkPercent`.
- **Атака** — одна из шести метрик, считаемых от вредоносного трафика (API, парсеры, подбор
  учётных данных, сканирование, перебор платёжных данных, SMS-бомбер).
- **`servicepipeLogs`** — тумблер «Это файл Servicepipe»: включает понятные названия страниц
  и экран карты сайта.
- **Режим анализа** — `analysisMode`, переключается в Настройках, сбрасывает фильтры и экран.
