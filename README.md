# Body's Trades

A trading journal app, split from a single large `index.html` into separate CSS and JS files.
No build step and no npm needed to run it. Just open `index.html` in a browser.

```
index.html            HTML structure only + links to the CSS/JS files
css/
  base.css            reset, color variables, body
  journal.css         Journal page styles
  layout.css          main layout, cards, stats, tables
  components.css      filters, modal
  daily-log.css       Daily Log page
  calendar.css        calendar + monthly table
  chart-lightbox.css  chart pills + lightbox
  theme.css           banner, background, theme panel, toast
  tags.css            tags + tag filter page
  examples.css        Examples page
js/                   (load order matters, same order as in index.html)
  utils.js            esc() / jsAttr() HTML escaping, newId(), safeColor(), num()
  stats.js            pure stat functions (win rate, profit factor, drawdown...) - unit tested
  image-store.js      IndexedDB image storage
  supabase.js         Supabase configuration
  cloud-images.js     all cloud sync: images, trades, logs, tags, delete queue
  data.js             core data + startup migration
  navigation.js       page navigation + calcResult
  daily-log.js        Daily Log + linking images to trades
  sidebar.js          sidebar
  daily-trades.js     day's trades + quick inline trade form
  trade-modal.js      trade modal
  dashboard.js        dashboard
  calendar.js         calendar
  monthly-table.js    monthly table
  lightbox.js         image lightbox
  theme.js            themes
  ui.js               toast / confirm dialog / refreshAll
  banner.js           banner and background
  theme-effects.js    visual effects engine
  tags.js             tag system
  tag-filter.js       tag filter page
  tips.js             trading tips
  examples.js         Examples (chart gallery) page
  bidi.js             automatic text direction for Arabic/English
  storage.js          quota-safe writes, automatic safety copies, crash recovery (loads right after image-store.js)
  backup.js           JSON export / import, cloud copy, safety-copy list (loads last)
vendor/               supabase-js 2.45.4 and chart.js 4.4.3, bundled locally (no CDN, works offline)
css/polish.css        visual refinement layer, loaded last
```

## Notes

- The scripts are plain `<script>` files, not ES modules. This keeps the global variables and the inline `onclick` handlers in the HTML working, and lets the app open directly via `file://`.
- Keep the `<script>` order in `index.html`. Later files depend on variables and functions defined in earlier ones (for example, most files use `accounts` and `dailyLogs` from `data.js`).

## Rules for contributors

- **Always escape user text** before putting it in `innerHTML`: `${esc(t.symbol)}`. Inside an inline handler use `onclick="fn(${jsAttr(id)})"`. Colours from storage go through `safeColor()`.
- **New ids** come from `newId('prefix')`, never `Date.now()`.
- **Stats** live in `js/stats.js` (pure functions, no DOM). Add a test when you change one.
- **Cloud rows** for trades are built by `tradeToRow()` in `cloud-images.js` - don't hand-write them.

## Sync & deletion model

- Every id known to exist in the cloud is remembered locally (`tp_synced_ids::<url>`).
- Deleting locally deletes in the cloud. If that fails (offline) it is queued (`tp_pending_deletes::<url>`) and retried; a queued delete is never resurrected by a pull.
- On **Pull**, anything that was synced before but is now missing in the cloud was deleted on another device - the app asks whether to remove it here too (choosing *Keep* re-uploads it on the next push).
- Pull reads tables in pages of 1000 rows and stops without touching local data if any request fails.
- Deleting a trade / journal day / strategy also removes its images from the cloud. Settings -> **Clean orphaned cloud images** removes leftovers from older versions.

## Storage & backups

- **Download backup** (Settings) writes one JSON file: trades, journal, tags, colours, settings and chart images. **Import** can merge it into, or replace, the data on a device. **Download cloud copy** dumps every Supabase table; the same Import button reads it, so the app can be rebuilt from the cloud copy alone.
- **Safety copies** live in IndexedDB: the latest auto-save (`auto`) and a pre-action copy before pull / import / clear / restore (`prev`). If localStorage is wiped or corrupt at start-up the `auto` copy is restored automatically. They do not survive clearing the browser's site data - the downloaded file does.
- New chart images are downscaled to 2560 px and re-encoded (WebP) before saving. The banner image lives in IndexedDB, not localStorage.
- Always write app data through `Persist.set()` (never raw `localStorage.setItem`) so a full disk shows a warning instead of silently losing the change. Always read it with `safeJsonParse()`.
- Dates: use `localDateStr()` / `localDateTimeStr()`, never `toISOString()` (that is UTC and shifts the day after midnight outside UTC).

## Settings

- **Breakeven threshold** (default 0.1 %): a result whose absolute value is below it is classed BE. *Re-classify existing trades* applies a new value to old trades.

## Tests

```
node tests/run.js                      # unit tests, no dependencies
cd tests/browser && npm i && npm test  # jsdom: hostile-data render, sync with a fake Supabase, backup/storage checks
```
