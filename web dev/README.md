# Metra — Personal Finance Tracker

A clean, lightweight personal expense & income tracker built for a Web
Application Development course (CSIT A2). It is a single-page application with
no framework, no build step, and no server-side code: everything runs in the
browser using **HTML5, CSS3, vanilla JavaScript (ES modules), Chart.js, and
LocalStorage**.

The app lets you record income and expense transactions, organise them into
accounts and categories, set monthly and per-category budgets, and explore your
spending through charts and analytics. All data lives in your browser only —
nothing is sent anywhere.

---

## How to run

Because the app uses **ES modules** (`<script type="module">`) and loads
Chart.js from a CDN, it must be served over HTTP(S) — opening `index.html`
directly via a `file://` URL will fail module loading in most browsers.

Pick any one of these:

```bash
# Option 1 — Python (simplest)
cd "C:\Users\Abhishek\Desktop\web dev"
python -m http.server 8000
# then open http://localhost:8000
```

```bash
# Option 2 — Node (npx serve)
npx serve .
```

```bash
# Option 3 — VS Code "Live Server"
# right-click index.html → "Open with Live Server"
```

**Requirements:** an internet connection (for the Chart.js CDN and the
Inter/Manrope fonts). If you are offline, the app still works — it just falls
back to system fonts and the charts render with their default styling.

---

## Features

| Area | What you can do |
|---|---|
| **Dashboard** | Four summary cards (Total Balance, Income, Expenses, Monthly Savings) with a "vs last period" comparison that only appears when there is data to compare. Three live Chart.js charts: Income vs Expenses, Expense Breakdown, and a 6-month Spending Trend. Date-range picker (Week / Month / Last month / Year / All). Your six most recent transactions with a "View all" shortcut. |
| **Transactions** | Add, view, edit, delete. Search, plus every facet filter at once: type, category, account, date range, and min/max amount. Sort by newest, oldest, highest, or lowest. One-click "Clear filters". Every transaction records title, amount, type, category, account, date, payment method, and an optional note. |
| **Accounts** | Cash, Bank, Savings, UPI, and Credit cards. **Balances are always derived** from your transactions (opening balance + net of income/expenses) — never stored, so they can never drift out of sync. |
| **Categories** | A sensible default set plus your own custom categories (name, emoji, colour). Categories that still have transactions attached cannot be deleted — you must reassign them first, so no data is orphaned. |
| **Budgets** | A monthly budget and unlimited per-category budgets, each with a progress bar and a warning at 80% / 100% of the limit. |
| **Analytics** | Monthly income / expense / savings, your top spending category, average daily spend, and an all-time category distribution, with supporting charts. |
| **Settings** | Currency (defaults to INR), light/dark theme (remembered), date format, default dashboard range, and a name/email profile. Export & import your data as CSV, full JSON backup & restore, and a "clear all data" option. |
| **CSV import/export** | Export a clean, re-importable CSV. Import with validation, a preview step, and duplicate detection so you can skip or keep repeated rows. |

### What was deliberately *not* included

To keep the app focused and easy to explain, it does **not** include
crypto/stocks, bank-sync, AI advice, complex double-entry accounting,
microservices, or heavy animations.

---

## Project structure

```
web dev/
├── index.html          # App shell: sidebar, topbar, mobile nav, FAB, modal/toast mounts
├── css/
│   └── styles.css      # Design system (CSS custom properties, light & dark themes, responsive)
└── js/
    ├── app.js          # Router + shell bootstrap. Lazily imports page modules.
    ├── storage.js      # All LocalStorage persistence (the single source of truth)
    ├── calculations.js# Pure, read-only helpers that compute numbers from storage
    ├── csv.js          # CSV import/export + a tiny RFC-4180 parser
    ├── utils.js        # Dates, currency formatting, range math, HTML escaping
    ├── ui.js           # Reusable modal, toast, confirm-dialog, and empty-state helpers
    ├── dashboard.js    # Summary cards + 3 charts + recent transactions
    ├── transactions.js # The core list: search, filters, sort, add/edit/delete
    ├── accounts.js     # Accounts (derived balances)
    ├── categories.js   # Category management + safe delete
    ├── budgets.js      # Monthly + category budgets with progress bars
    ├── analytics.js    # KPIs and three more charts
    └── settings.js     # Preferences, data export/import/backup, theme, clear
```

### Architecture notes

- **Storage is the single source of truth.** `storage.js` is the only module
  that reads or writes LocalStorage. Every other module gets its data by
  calling `storage.js` helpers, and writes go through it too. This keeps the
  persistence rules (key names, validation, seeding defaults) in one place and
  makes it easy to swap LocalStorage for a real backend later — you only
  change this one module.
- **Derived data, not stored data.** Account balances, all dashboard totals,
  and every analytics figure are *computed* from the transaction list at render
  time (see `calculations.js`). Nothing is cached. The upside: delete a
  transaction and every number updates correctly with zero extra bookkeeping.
- **Lazy page routing.** `app.js` does `await import('./dashboard.js')` only
  when you navigate to that page. The shell stays tiny and each page module is
  self-contained.
- **Charts are destroyed before re-rendering.** Each page keeps its own
  Chart.js registry and calls `.destroy()` before creating new charts, which
  avoids the "canvas in use" error when you refresh a page with fresh data.

---

## Limitations

- **Single-browser, no accounts.** Data is stored in this browser's
  LocalStorage only. Clearing site data wipes it. There is no login, no
  syncing across devices, and no shared accounts.

> **IMPORTANT SECURITY LIMITATION:** LocalStorage is suitable for a
> single-browser educational prototype, not secure multi-user financial
> storage. Do not claim that it provides private accounts or strong
> authentication. Do not store passwords, authentication secrets or sensitive
> personal information in plain LocalStorage. Keep the application architecture
> easy to extend to a real backend in the future.

- **CSV import maps by name.** When importing, categories and accounts are
  matched by their name (case-insensitive). If a name doesn't match an existing
  one, that field is left blank rather than guessing.
- **Charts need the CDN.** If you are fully offline, the Chart.js and font
  CDNs won't load; the rest of the app still works.

### Extending it later

Because all persistence is isolated in `storage.js` and all derived numbers
live in `calculations.js`, adding a real backend later mostly means: replace
the LocalStorage calls in `storage.js` with `fetch` calls to an API, and keep
everything else as-is. The UI modules don't need to change.
