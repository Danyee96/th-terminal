# TH Terminal

A market terminal for the **TH Toolkit**, with two modules:

- **Stocks:** heat map, screener, charts, watchlists and alerts for 68 large-cap US stocks.
- **Crypto:** the same toolkit views for 46 coins, plus derivatives (funding, open interest, long/short, liquidations), a whale tracker, and DeFi & DEX research.

Every view is driven by the toolkit's indicators: HCI, HCI Heatmap, Hill Zones, Divergence and Golden Zone. When the app opens, customers pick **Stocks** or **Crypto**; they can switch any time from the top bar (or press **M**).

- **Backend:** Node.js + Express. It loads price history, polls live quotes, and pushes updates to browsers over WebSocket.
- **Frontend:** plain HTML, CSS and JavaScript in `public/`, with no build step.
- **Indicators:** `src/shared/indicators.js`. The server and the browser run the same file.

> Prices come from free public sources and can be delayed. Nothing here is investment advice.

---

## Quick start

You need **Node.js 18.17 or newer** (20 recommended): https://nodejs.org

```bash
npm install
cp .env.example .env      # skip if .env already exists
npm run dev               # restarts automatically when you save a file
```

Open **http://localhost:3000**. The first start downloads about 2 years of daily history for every stock, which takes around 5–30 seconds. After that it loads from `data/cache/`.

| Command | What it does |
|---|---|
| `npm run dev` | Development server with auto-restart, using live Nasdaq data |
| `npm start` | Production start |
| `npm run clear-cache` | Delete cached history so it downloads fresh on the next start |

### In Visual Studio Code
1. **File → Open Folder…** and choose `th-terminal`.
2. Install the recommended extensions when VS Code asks.
3. Press **F5** and pick **TH Terminal (live data)**. Breakpoints work in all server files.
4. Open `api.http` and click **Send Request** above any line to try the API.

---

## Where the data comes from

| Source | Key needed? | Provides | Notes |
|---|---|---|---|
| **Nasdaq public API** (default) | No | Daily history (2 yrs), live last-sale quotes polled every 15 s, market caps | The API behind nasdaq.com. Free and unofficial, so it can change or rate-limit without notice. |
| **Finnhub** (optional) | Free key | Real-time trade stream (WebSocket), up to 50 symbols on the free plan | Add `FINNHUB_API_KEY` to `.env`. The largest 50 stocks stream; the rest keep polling. |

If history cannot be downloaded, the server retains previously fetched real candles and marks them stale. Without real history the instrument is excluded and listed under `unavailable` in `/api/status`. No random candles or hardcoded valuations are substituted.

**Before charging users:** redistributing exchange data to paying customers needs a licensed feed. Good options are Polygon.io, Alpaca, Finnhub's paid plans, and Twelve Data. Each can be added as a provider (see below) without touching the UI.

### Crypto data sources (all free, no keys)

| Layer | Source | What it powers |
|---|---|---|
| Prices | **Binance** spot: 2 yrs of daily candles + live WebSocket stream | Charts, HCI, zones, live prices (24/7) |
| Market data | **CoinGecko** | Market cap, rank, supply, ATH, global market cap, BTC dominance, trending coins |
| Derivatives | **Binance futures** (Bybit fallback) | Funding rates, open interest + 24h/7d change, long/short account ratio |
| Liquidations | **Bybit** WebSocket | Liquidation totals per coin, large liquidations in the whale feed |
| Whales | **Binance spot + Bybit perps** trade streams, **blockchain.info** | Large single trades, large on-chain BTC transactions |
| Sentiment | **alternative.me** | Crypto Fear & Greed index (30 days) |
| DeFi | **DeFiLlama** | Total TVL, TVL by chain, stablecoin supply, DEX volume |
| DEX | **GeckoTerminal** | Trending DEX pools across networks |

Whale thresholds are set in `.env` (`WHALE_TRADE_USD`, `WHALE_TRADE_USD_ALTS`, `WHALE_BTC_ONCHAIN`, `LIQUIDATION_WHALE_USD`).
To track more chains or label wallets (exchange names, funds), add a paid on-chain API such as Whale Alert, Arkham or Nansen as a new provider in `src/providers/crypto/`.

**Hosting note:** Binance blocks requests from US-based servers. When you deploy, choose an EU or Asia region (Render: Frankfurt or Singapore). Binance's futures *WebSocket* is also blocked in some regions, which is why liquidations and futures trades come from Bybit.

### Market hours
Today's candle only updates during the regular session (9:30–16:00 ET). Before and after hours, the terminal shows the last close, and the top bar says which session it is.

---

## Adding a new data API

1. Copy `src/providers/_template.js` to `src/providers/<name>.js` and fill in `history()`, `quotes()` and (optionally) `marketCap()`.
2. Register it in `src/providers/index.js`:
   ```js
   import { createPolygonProvider } from "./polygon.js";
   const PROVIDERS = {
     nasdaq: () => createNasdaqProvider(),
     polygon: (cfg) => createPolygonProvider({ apiKey: process.env.POLYGON_API_KEY }),
   };
   ```
3. Add the key to `.env` and set `DATA_PROVIDER=polygon`.

Every provider returns the same shapes, so caching, live candles, indicators and the UI work unchanged.

## Source-derived TA Toolkit calculations

`src/shared/toolkit.js` ports the supplied Pine Script v6 rules, with Pine-style rolling primitives in `src/shared/pine-math.js`. `src/shared/indicators.js` adapts this same engine for APIs, dashboard, screener, charts and alerts. The reference script is retained at `references/ta-toolkit-original.pine`; it is attributed to fluxchart and licensed under MPL 2.0 (`LICENSES/MPL-2.0.txt`).

The Price Meter blends RSI(14), SMA(3) of Stochastic RSI(14), MACD(12,26,9) normalized by the histogram's 100-bar population standard deviation, and Bollinger %B(20,2). The source's per-sensitivity denominators, EMA smoothing and display scaling replace the old approximations. All other terminal readings use the canonical −5 to +5 scale; the Toolkit can display −1 to +1.

Liquidity Zones use Wilder ATR(14), equal-high/low and high-volume merge contributions, 0.1 ATR padding, a 0.8 ATR merge-height cap, 100-zone retention, one inversion, historical invalidation and nearest-zone display filtering. Fibonacci discovery uses the prior 200-bar high, swing-low anchor, 100-bar cooldown and 0.15 ATR zone padding. The supplied source hardcodes confirmation mode off: liquidity/volume signals merge into existing zones but do not independently create unmatched zones.

Momentum Signals appear as pending MS labels, then require a directional close on the next completed candle. Failed candidates are removed and the reference can retry. Golden Zones follow developing legs from confirmed anchor swings, use 0.618–0.786 linear/log retracements, retain optional history, and stop five bars beyond the first close through the 0.786 boundary. The heat ribbon follows EMA(3) highs/lows ±0.4 ATR, using the source's 0.125 conviction cutoff and opacity.

First use migrates older browser preferences to the original defaults and backs them up under `toolkitBeforeSourcePort`. Momentum Signals, connecting lines, Golden Zones and invalidated-zone display start off; Golden Zone log calculations start on. Existing account data, watchlists and no-gap preferences remain intact. Optional features such as the extra Price Meter pane, search, source-vote breakdown and no-gap candles are terminal enhancements.

Tests cover independently calculated numeric references and signal lifecycle rules. They include a user-exported Pyth SPY daily history fixture; broader numerical/chart parity still requires identical OHLCV, session settings, warmup history and reference outputs. Undefined flat-price RSI/Stochastic RSI values remain unavailable as in the source equations; they are not replaced with a synthetic neutral reading. Callers identify completed daily/weekly/monthly bars; today's stock daily candle is eligible after the regular 16:00 New York close. Live or unsupported intervals remain conservative. This validates implementation behavior, not predictive trading performance.

---

## REST API

| Endpoint | Returns |
|---|---|
| `GET /api/health` | `{ ok: true }` |
| `GET /api/status` | Data source, market session, last quote time, load progress, unavailable instruments |
| `GET /api/stocks` | Every stock with its toolkit readings |
| `GET /api/stocks/:ticker` | One stock, plus daily bars and the HCI series |
| `GET /api/screener` | Filtered list. Query: `signals=os,bz` · `group=AI` · `hciMin` · `hciMax` · `sort=hci\|change\|marketCap` · `dir=asc\|desc` · `limit` |
| `GET /api/signals` | Signal ids for the screener |
| `GET /api/bootstrap` | Everything the browser needs at start-up |
| `WS /ws` | Live messages `{ type, market, data }`: `quotes`, `history`, `meta`, `status`, and for crypto also `deriv`, `whales`, `research` |
| `GET /api/crypto/coins` | Every coin with toolkit readings + derivatives |
| `GET /api/crypto/coins/:symbol` | One coin with daily bars and the HCI series |
| `GET /api/crypto/screener` | Same filters as the stock screener |
| `GET /api/crypto/derivatives` | Funding, open interest, long/short, liquidations for every coin |
| `GET /api/crypto/whales` | Whale feed. Query: `kind=trade\|liquidation\|onchain` · `symbol` · `minUsd` · `limit` |
| `GET /api/crypto/research` | Global market, Fear & Greed, DeFi TVL, stablecoins, DEX volume, trending |

Server-side readings use the default thresholds (HCI ±3, 1.5 % zone distance).

---

## Project layout

```
th-terminal/
├─ src/
│  ├─ server.js            Express + WebSocket entry point
│  ├─ config.js            Reads settings from .env
│  ├─ universe.js          The list of tracked stocks (edit to add/remove)
│  ├─ crypto/universe.js   The list of tracked coins (edit to add/remove)
│  ├─ routes/api.js        Stock REST endpoints
│  ├─ routes/crypto.js     Crypto REST endpoints
│  ├─ services/market.js   Stocks: history cache, quote polling, live candles
│  ├─ services/crypto.js   Crypto: Binance stream, derivatives, whales, research feeds
│  ├─ providers/           Stock sources: nasdaq, finnhub, _template
│  │  └─ crypto/           Crypto sources: binance, bybit, coingecko, research
│  ├─ shared/indicators.js Toolkit indicators (server + browser)
│  └─ lib/                 HTTP helpers and logger
├─ public/                 The web app (index.html, css/, js/app.js, img/)
├─ data/cache/             Downloaded history (ignored by git)
├─ api.http                Clickable API examples for VS Code
├─ Dockerfile
└─ .env.example
```

Watchlists, alerts and settings are currently saved in each user's browser (localStorage). Moving them to a database with user accounts is the natural next step.

---

## Git and GitHub

```bash
git add .
git commit -m "Initial TH Terminal"
git branch -M main
git remote add origin https://github.com/<you>/th-terminal.git
git push -u origin main
```

`.env` and `data/cache/` are in `.gitignore`, so your API keys and downloaded data stay off GitHub.

## Going live

Any host that runs Node works. Two easy options:

**Render** (render.com) → New → Web Service → connect the GitHub repo
- Build command: `npm install`
- Start command: `npm start`
- Add environment variables from `.env.example` (`PORT` is set by Render)

**Railway** (railway.app) → New Project → Deploy from GitHub. It detects Node automatically; add your environment variables in the Variables tab.

**Docker** (VPS, Fly.io and similar):
```bash
docker build -t th-terminal .
docker run -p 3000:3000 --env-file .env th-terminal
```

The server keeps a WebSocket open to every browser, so choose a plan that doesn't sleep when idle if you want prices to stay live.

## Accounts and superadmin

The main link opens `/login.html`. Signing in opens `/terminal`. Superadmins have Users and API settings links at the bottom left, opening `/admin.html#users` and `/admin.html#api`, where they can create and edit users, choose full/stocks/crypto access, set unlimited access, a duration (7/30/90/365 days), or a custom expiry, disable accounts, and reset passwords. User changes invalidate that user's sessions. The last enabled superadmin cannot be disabled or demoted.

On the first startup, four testing accounts are created:

| Email | Role / access |
|---|---|
| admin@thterminal.test | Superadmin, all markets |
| full@thterminal.test | User, all markets |
| stocks@thterminal.test | User, stocks only |
| crypto@thterminal.test | User, crypto only |

Their initial password is `ThTerminal@123`, or the `TEST_ACCOUNT_PASSWORD` environment variable when provided before the first startup. Test accounts begin with unlimited access. Change their passwords in the admin panel before deploying publicly.

Passwords are stored as salted scrypt hashes; sessions use random tokens in HttpOnly, SameSite cookies and expire after 24 hours. Market permissions and account expiry are checked by the REST APIs and WebSocket broadcasts. Browser settings and watchlists are separated by account ID.

User accounts, sessions and API settings persist in `data/auth/store.json` (override the directory with `AUTH_DATA_DIR`). Keep this directory on persistent storage when hosting and restrict access to backups: saved provider keys are stored here. This file store is intended for one server instance; multiple replicas require shared transactional storage.

The admin panel supports Nasdaq stock provider selection, polling intervals, Finnhub keys and CoinGecko Demo keys. Saved settings override `.env` and apply on the next server restart. Adding a different provider requires implementing its adapter. The terminal remains powered by Binance/Bybit for crypto.

Run `npm test` to verify authentication, market permissions, user management, expiry, session revocation, provider settings and persistence.

When HTTPS is terminated by one trusted reverse proxy, set `TRUST_PROXY=1` so secure session cookies and origin checks use the forwarded protocol. Preserve both `data/auth` and `data/cache` using persistent hosting storage or Docker volumes.

If incoming WebSockets are unavailable on the host, the browser uses authenticated HTTP snapshots every 10 seconds and displays “feed · polling”. WebSocket reconnection continues in the background.

The login screen temporarily offers four testing-account autofill buttons. The server verifies the configured `TEST_ACCOUNT_PASSWORD` (or the original default) against each test account before offering credentials, so live deployments use their configured initial password. Accounts with changed passwords are unavailable. Set `TEST_LOGIN_BUTTONS=false` to remove these public credential shortcuts when testing ends.

## Dollar Index and Bitcoin dominance feed

The terminal now includes an auto-updating TradingView ticker above the dashboards. Dollar Index uses `CAPITALCOM:DXY`, explicitly labelled as a CFD quote; the free widget does not provide the ICE DXY cash-index quote. BTC dominance uses `CRYPTOCAP:BTC.D` and appears for accounts with crypto access. Values and daily changes update directly from the widget's provider, independently of the application's WebSocket/HTTP transport. Source delays and exchange hours still apply. This embedded feed is for display and does not feed the TH indicator engine or alert conditions.

CoinGecko BTC dominance remains available in the crypto overview's global market card, refreshed every five minutes. CoinGecko and TradingView use different market coverage and may report different dominance figures. If the widget cannot load, the market-data link remains available; third-party scripts must be permitted by the browser.

## Data integrity and mobile navigation

Home opens the current market dashboard for single-market users and superadmins, or the market picker for full-access users. Back returns to the previous view or closes an open detail panel. Both controls remain visible on phones.

Only real provider data is served. Invalid candles are rejected; unavailable instruments and stale cached histories are identified. Nasdaq quote timestamps preserve their actual exchange time, older quotes cannot overwrite newer trades, and no market-cap estimates are seeded. Binance daily kline streams provide official OHLCV updates alongside its live ticker stream. Crypto return periods use 7/30/90 calendar days; stock periods use 5/21/63 sessions. Crypto candle precision is preserved to twelve decimal places. Alerts are skipped when price timestamps are stale or history refreshes have failed.

The formulas are derived from the supplied original source. Real price data does not prove signal reliability. Numerical parity requires identical data and reference outputs; predictive accuracy requires a defined backtest protocol. There is no claim of validated trading accuracy. Data-source delay and regional availability still apply.

## Pattern recognition

The Chart view has a Patterns overlay and a Pattern recognition card, available on daily and weekly stock/crypto charts. It detects heuristic double bottoms/tops, rounded cups with handles, and bull/bear flags using confirmed swing points, price geometry, and a volatility buffer. It displays forming, awaiting-close, price-confirmed and invalidated candidates, breakout levels and a 0.25-ATR invalidation band around structural support/resistance. Recent shapes are drawn on the chart; the overlay can be toggled off.

The latest candle is conservatively excluded from confirmation to prevent unfinished bars from confirming a breakout. Detection is price-based and does not claim volume confirmation or predictive accuracy. Pattern recognition does not alter the existing TH confluence score, place trades, or prescribe position size. Invalidated candidates may disappear once the invalidation closes. Formulas need historical evaluation and visual review before relying on them; no success probability is assigned.

REST stock and crypto summaries also include a `patterns` array. Tests exercise each pattern, incomplete-candle confirmation, invalidation and flat/malformed data.

## TA Toolkit workspace

The **TA Toolkit** navigation tab provides a dedicated candlestick workspace with Liquidity Zones, Price Meter (meter + heat ribbon), Momentum Signal (divergences), and Golden Zone Detector. The chart supports daily, weekly and monthly candles, pan/zoom, crosshairs, logarithmic price scale, fullscreen and PNG export. Weekly/monthly candles aggregate the existing daily feed; tick, intraday and range feeds are not implemented. Visibility preferences for those intervals are stored for future feed support.

Use **Customize toolkit** or the chart's gear to edit Inputs, Style and Visibility. Each setting has an accessible info button; reference help text is transcribed from the supplied screenshots. Apply saves preferences per account in this browser; Cancel discards edits. Settings changes recalculate both this workspace and the terminal's other views through the shared engine. The top settings button opens Toolkit settings while this tab is active.

The source-derived engine and its calculation details are documented above. The Toolkit, standard charts and screener share the same formulas and browser settings; server APIs use source defaults unless configured otherwise.

Toolkit threshold alerts use this workspace's scaled Price Meter. Optional source-event notifications cover zone creation, retests, breaks, price discovery, confirmed Momentum Signals and extreme-meter transitions without replaying history on enable. The main Alerts view also exposes these event types. They run in the open browser for the selected symbol/timeframe and require a timestamped fresh quote and non-stale history; they are not background/push notifications. Run `npm test` for the indicator and existing app checks.

## Current production deployment (Hostinger)

Production is `https://terminal.thetatoolkit.com/`, using SSH account `u308679597@81.16.31.128`, port `65002`. The app root is `/home/u308679597/domains/terminal.thetatoolkit.com/public_html`.

The root `.htaccess` configures LiteSpeed's managed Node handler with Node 22. `app.cjs` bridges its CommonJS startup loader to `src/server.js`. Without this routing configuration, Hostinger's static/PHP Git publishing flow copies the repository into the document root but returns 403 at `/` because no static index exists. Application-private directories are denied by the web server; static UI files and authenticated APIs are served by Express.

After publishing a new Git revision, install locked dependencies with `/opt/alt/alt-nodejs22/root/usr/bin/node /opt/alt/alt-nodejs22/root/usr/lib/node_modules/npm/bin/npm-cli.js ci --omit=dev --ignore-scripts`, then create/touch `tmp/restart.txt` in the app root. LiteSpeed manages the process; do not run a separate `npm start` daemon. Logs are stored outside the document root at `../node-runtime.log`.

Preserve `.env`, `data/auth` and `data/cache` when updating the deployment. Verify `/api/health`, login, an authenticated market API and Toolkit navigation after each release. If the hosting account, app directory, or Node installation changes, update the absolute paths in `.htaccess`.

## TradingView reference verification

The user-exported Pyth SPY daily Pine Logs history (1,227 consecutive completed bars beginning at bar index zero) matches all 21 exported diagnostic fields within absolute tolerance 1e-8 after correcting SMA-seeded EMA initialization and retaining pre-ATR zones with undefined bounds. The fixture is `tests/fixtures/tradingview/pyth-spy-1d-full-logs.csv`; the hashed comparison report is `references/pyth-spy-1d-verification-report.json`. This verifies this history with identical OHLC inputs and original default settings, selected zone slot zero. Volume is absent, momentum is disabled in default inputs, other zone slots and configurations are not captured, and live rollback/rendering/provider data equality remain unverified. Whole-toolkit parity is therefore **not certified**. A successful independent equation translation alone does not establish TradingView parity. The previously supplied chart URL `https://www.tradingview.com/chart/GbcemEfR/` returned “Chart Not Found” without an authenticated session; no chart readings were extracted from it.

For an audit, add `references/ta-toolkit-verification.pine` to the reference TradingView chart. It preserves the original source prefix and appends data-window diagnostic plots for volume, meter components, ATR, zone state, Golden Zone legs and momentum confirmation. The diagnostic script has not yet been compiled in TradingView. Use ordinary candles, record the exact exchange:ticker, timeframe, session, price adjustment and inputs, load the full reference history, then export chart data as CSV. Export each relevant zone slot (the Verification input selects 0–99) to verify individual retained zones; the normal export's Price Meter plot alone cannot verify boxes and labels.

Run `node scripts/verify-tradingview.mjs export.csv --settings settings.json --out report.json`. Settings use the engine keys from `TOOLKIT_DEFAULTS`; omit the settings argument only for original defaults. `--input-bars bars.json` also compares a separately supplied provider history, allowing input-data differences to be distinguished from formula differences. All histories must be aligned and contain the same full warmup; exporting only a visible tail is not sufficient. `--tolerance 0` requests strict equality of the parsed numbers; the default absolute tolerance is 1e-8 to accommodate export precision. The JSON report lists numeric errors, missing fields, missing warmup and source-data differences, and never declares whole-toolkit verification.

The diagnostic exporter and verifier are local audit tools; passing a single symbol/interval or zone slot cannot prove all chart rendering and real-time behavior. TradingView CSV export instructions: https://www.tradingview.com/support/solutions/43000537255-how-to-export-chart-data/.

Binance candle `v` uses base-asset volume (`klines[5]`, stream `k.v`) rather than quote/USDT volume. Old caches without `volumeUnit: "base"` are refreshed and never reused as matching-volume input. Ticker messages update quotes only; official klines supply OHLCV, avoiding fabricated rollover candles. Candle transport preserves supplied numeric precision.

When CSV export is unavailable, `references/ta-toolkit-log-verification.pine` appends a Pine Logs logger to the exact original script. It emits tagged JSON records (`TA_VERIFY|`) for up to 10,000 completed bars. The original source prefix remains unchanged. Compile it in the user's Pine Editor, match the original settings, and copy complete log entries into a text file. `scripts/verify-tradingview.mjs` recognizes either CSV or these log records. The user compiled and ran this logger in TradingView and supplied its Date/Message CSV export, which the verifier now imports directly. Logs that omit the source's initial history remain explicitly marked as partial verification.

The second user export, `tests/fixtures/tradingview/pyth-spy-1d-ms-logs.csv`, enables Momentum Signals and again matches all 21 fields over all 1,227 bars at tolerance 1e-8. It contains 20 bullish and 41 bearish confirmation bars, plus 32 bullish and 88 bearish pending-state bars, with zero mismatches. Report: `references/pyth-spy-1d-ms-verification-report.json`. This extends the verified configuration to MS enabled; it does not resolve missing volume, other zone slots, or provider/rendering/live-tick differences.

The user's Binance BTCUSDT daily MS-enabled export contains 3,403 completed bars, including base-asset volume and initial bar zero. All 21 exported diagnostics match within 1e-8 after requiring the full 200-bar prior-high window before Fibonacci discovery. Fixture: `tests/fixtures/tradingview/binance-btcusdt-1d-ms-logs.csv`; report: `references/binance-btcusdt-ms-verification-report.json`. A separate exact OHLCV comparison against Binance REST found historical differences (13 opens, 1 high, 1 low, 9 closes, 69 volumes); these are input-feed differences, not engine mismatches. See `references/binance-btcusdt-candle-comparison.json`. Reproduce with `node scripts/verify-binance-candles.mjs export.csv report.json`. This checks closed historical bars, not live tick synchronization.

### Broad market health audit

Run `node scripts/audit-market-universe.mjs report.json` to fetch all tracked markets and validate closed OHLCV, ordering and meter stability across six configurations. The saved `references/market-universe-audit.json` covers 68 stocks and 46 coins: 113 passed; BAC returned no history on the initial request and a separate retry. These are input/engine health checks, not per-symbol TradingView comparisons. Yahoo's comparison endpoint was rate limited, so no independent stock similarity percentage is asserted.

The Binance BTCUSDT reference comparison found 3,334 of 3,403 daily candles exactly equal on all OHLCV fields (97.9724%). Maximum relative differences: open 0.3185%, high 0.1377%, low 0.0099%, close 0.3985%, volume 4.5804%. See the full comparison report for counts and examples. This result cannot be generalized to other tickers or live ticks without corresponding reference captures.

### Candle integrity

Stock quote/trade updates update quotes only; daily chart OHLCV comes from the history provider. Sparse sampled prices cannot reconstruct the day's true open, extremes or volume. This favors accurate reported candles over a fabricated live stock candle; stock charts can lag until history refreshes, while quote cards continue updating. Older stock caches are refreshed before being considered fresh under `provider-history-v1`; real cache fallback remains marked stale on provider failure. Missing volume stays unavailable (`null` over JSON), rather than becoming a zero-volume observation. Crypto updates reject malformed OHLCV and stale ticker events; only official Binance klines mutate candles.

### Superchart workspace

Main stock/crypto charts and TA Toolkit have a **Superchart** button beside their timeframes. Ticker drawers also offer Superchart. It expands the existing chart with native drawing tools; **×** or Escape restores the prior view, timeframe, viewport, overlays and drawer context. Data feeds and toolkit calculations are unchanged.

The left toolbar provides pan/crosshair and selection plus 18 drawing tools: trend line, ray, extended line, horizontal/vertical lines, arrow, parallel channel, Fibonacci retracement/extension/fan/time zones, rectangle, ellipse, brush, text, date/price measurement, and long/short position planners. Channels and Fib extensions use three points; other tools accept clicks or a drag. Position planners start with 2:1 reward/risk; their target and stop handles can be adjusted independently. These are drawing/planning tools, not broker orders. This is a native workspace, not TradingView's licensed Supercharts product or its complete tool catalog.

Drawings are anchored to time and price, scoped to the signed-in user, market, symbol and timeframe, and saved in this browser. Main chart and Toolkit share annotations for matching contexts. Selection supports dragging objects or handles, colors/widths, OHLC snapping, lock/hide, undo/redo, deletion, and PNG export. Ordinary horizontal scrolling pans; pinch or zoom buttons zoom. Annotations do not sync between devices.

Run `npm test` for anchor/position regressions alongside engine tests. With the app running locally, `npm run test:superchart` runs desktop/mobile browser checks using `playwright-core` and Chrome (macOS system Chrome by default; set `CHROME_PATH` elsewhere and optionally `BASE_URL`). The browser checks use the existing development Superadmin test-account selector and require it to be enabled.

Terminal HTML uses a content-hashed `/assets/<version>/` prefix and an import map so entry modules, their dependencies, shared indicator code, and CSS always belong to the same deployment. `/terminal` is served with `Cache-Control: no-store`; versioned assets are immutable. The dynamically loaded Superchart stylesheet resolves relative to its versioned module URL. `check-superchart-cache.mjs` verifies both buttons still work when all old unversioned module URLs return unusable cached code.

### Weekly history depth correction

The NVDA weekly discrepancy reported on 2026-12-16 was reproduced: 105 weekly bars (two daily-history years) yielded Price Meter -3.625622 with a zero MACD vote. The MACD histogram standard deviation needs 100 finite observations after the 26/9 EMA initialization: at least 133 timeframe candles. Requesting deeper Nasdaq history yielded 523 weekly bars and -4.866958 with MACD vote -1, close to the user's TradingView screenshot -4.86. This provider-input regression is saved separately from actual TradingView CSV fixtures; screenshots alone do not establish exact numerical parity.

Stocks now request 20 calendar years (the current Nasdaq response may cap available history near ten years); Binance history paginates in batches of at most 1,000 to request 3,650 daily bars or all available listing history. Cache metadata includes the requested depth, so old two-year caches are refreshed. Insufficient timeframe history is labeled in the chart readout; this can still affect monthly stocks and recently listed coins. Weekly aggregation preserves unavailable volume instead of replacing it with zero.

The deeper audit, `references/market-deep-history-audit.json`, checks all 114 symbols using the same candle validation as runtime. All passed input/engine checks after filtering malformed provider candles. Sixteen malformed historical candles were rejected across the universe; 17 symbols had source anomalies including missing volume. There is enough weekly MACD history for 109 symbols; POL, ONDO, RENDER, VIRTUAL and TRUMP have shorter listing histories. This audit does not claim TradingView equality for every symbol, week, setting or source feed.

Stock candle history refreshes every 15 minutes by default (`HISTORY_REFRESH_MIN=15`), independently of quote polling. Indicators recalculate when updated provider candles arrive; upstream delay and revisions can still affect alignment.

Browser candle recovery now fetches a complete server snapshot on every WebSocket connection, on return to a visible tab, on network recovery, and once per minute while visible. A connected socket no longer prevents recovery of a history update missed during sleep or reconnection. History broadcasts include freshness metadata; main charts and drawers identify the last candle date and overdue/failed refreshes. Server history refreshes cannot overlap. This recovers server-available data; upstream publication delay remains possible.

### Live stock candle provider

`DATA_PROVIDER=alpaca` enables the Alpaca market-data adapter. Configure `ALPACA_API_KEY`, `ALPACA_API_SECRET` and `ALPACA_DATA_FEED=sip` securely on the server with the required real-time feed access. Missing credentials fail explicitly; subscription failures are surfaced rather than silently changing to IEX or delayed SIP. Historical pagination uses the same selected feed and split adjustment. Quote polling also retrieves complete provider daily bars from snapshots; those replace/append the current candle and automatically recalculate daily and weekly indicators. A current official candle received during a slower history request is retained. Broker order APIs are not used.

Until credentials and access are configured, Nasdaq remains the active provider. Fresh quotes are displayed separately from the candle close used by indicators. Charts, drawers and table meter cells flag a prior-session candle when the quote belongs to a newer session. Alerts are suppressed for that condition. Provider timestamps and matched TradingView inputs still need validation with real entitled responses before live-feed parity can be certified. Reference: https://docs.alpaca.markets/us/reference/stockbars and https://docs.alpaca.markets/us/docs/real-time-stock-pricing-data.

### Account-free stock candles (current default)

`DATA_PROVIDER=yahoo` now uses Yahoo's public chart endpoint for both historical OHLCV and the developing regular-session daily candle. No API key is required. Split-adjusted historical OHLC prices are used directly; dividend-adjusted close is not substituted. The live one-month chart supplies the previous daily close, OHLCV and publisher timestamp; snapshots are cached for 60 seconds. Both public hosts are tried on request failure. Current daily bars feed weekly/monthly calculations through the existing shared engine. Quote-only streams are not mixed into this provider.

This supersedes Nasdaq as the default stock source and does not require Alpaca activation. Alpaca remains optional. A live quote audit returned validated session candles for all 68 tracked symbols (`references/public-stock-session-audit.json`). Public Nasdaq session-field stitching was investigated but rejected because several published opens were outside the same day's high/low. Yahoo is an unofficial public service: availability, publication delay, source differences and future access changes remain possible. Missing/invalid responses retain delayed/unavailable indications; they do not produce synthetic candles. Exact equality with TradingView's indicative feed is not certified.
