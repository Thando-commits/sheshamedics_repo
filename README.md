# SheshaMedics

## Problem

EMS base stations track emergency medical commodity stock manually, checked weekly. This delays spotting shortages and expiry waste, and gives no national visibility for redistribution.

## Users

Paramedics logging usage, base-station stock officers, and national logistics coordinators. See `SPEC.md` for the full user/stakeholder breakdown.

## Features (this skeleton)

- Mobile-responsive station logging form: item, quantity, batch (auto-selected first-expired-first-out), optional job/incident reference (FR1, FR5, FR10). Station and item dropdowns are populated live from `/api/stations` and `/api/items` - nothing is hardcoded in the HTML.
- Two-person sign-off gate for controlled substances before a transaction is accepted (FR4). The controlled-substance flag is derived server-side from the seed data, not trusted from the client.
- Patient-data keyword rejection on logged fields (FR9)
- Dashboard aggregating stock across 10 simulated base stations (seeded from `data/ems_commodity_stock_test_data.csv`, 51 commodities), with near-expiry and low-stock flags (FR6)
- Rule-based case-type mix stats from item-category tags, rendered as charts alongside stock-by-item (FR12, FR13)
- "Explain" button that calls Gemini for an advisory summary of a flagged item, with an offline fallback if no API key is set (Runtime AI Feature)
- Dashboard chat for free-form coordinator questions about aggregate stock/usage, with patient-data and clinical-advice refusal guards (FR11)
- "Analyze case mix" AI operational analysis of the case-type trend, with an explicit no-outcome-data limitation statement (FR13)
- Cross-station usage-anomaly flag: rule-based detection when the same item is used at 2+ stations within a short window, surfaced on the dashboard and to the chat/case-mix advisor without asserting a cause (FR7)
- Local-testing-only login gate in front of the whole app (single hardcoded credential pair, session cookie)
- "Download as PDF" export of the Statistics tab (stock, stats, anomalies, and the AI case-mix analysis if you've run it)
- WhatsApp-style chat UI on the Advisor Chat tab: header bar with avatar, left/right message bubbles with timestamps, bottom input bar

Not yet built: real offline queue/sync, barcode/QR scan hardware, SMS fallback alerting (`TASKS.md` Day 3 — see `TESTS.md`), and the drug-lookup AI insight feature (no drugs spreadsheet has been added to the project yet).

## How to Run

```bash
npm install
npm start
```

Open `http://localhost:3000` - it redirects to `/login.html` until you log in (see Login below), then to the logging form. Dashboard is at `/dashboard.html`.

## Login (local testing only)

Not real authentication - a single hardcoded username/password compared server-side, gating access with a session cookie. No password hashing, no user database, and not meant to survive contact with a real user base.

```bash
AUTH_USERNAME=admin
AUTH_PASSWORD=sheshamedics-demo
SESSION_SECRET=...
```

Set these in `.env` (defaults above are used if unset). Change them before showing this to anyone outside your own machine. "Log out" is in the nav on both pages.

## Environment Variables

```bash
GEMINI_API_KEY=...
GEMINI_MODEL=gemini-3.5-flash
AUTH_USERNAME=admin
AUTH_PASSWORD=sheshamedics-demo
SESSION_SECRET=...
```

Copy `.env.example` to `.env` and fill in a Gemini key to get real Gemini responses from `/api/explain`, `/api/chat`, and `/api/case-analysis`. Without a key, each returns a labeled offline fallback and still runs.

## Demo Flow

1. Log in (see Login above).
2. Open the logging form, log a non-controlled item (e.g. Normal Saline 0.9% 1000mL at any station) - stock updates immediately.
3. Log a controlled substance (Fentanyl, Ketamine, Midazolam, or Morphine Sulfate) with only one confirming name - it is rejected; add a second, different name and it succeeds.
4. Open the dashboard - several stations show near-expiry, low-stock, or overstock conditions out of the box. Click "Explain" on a flagged row to see the AI advisory (or offline fallback).
5. On the Statistics tab, click "Download as PDF" for a formatted export of the current stock/stats/anomalies (and the AI analysis, if you ran it first).
6. On the Advisor Chat tab, ask a question - it renders as WhatsApp-style bubbles with a placeholder avatar (`public/images/bot-avatar.jpg` - swap this file, or change `BOT_AVATAR_SRC` in `dashboard.js`, to use a real image).

## Safety and Limitations

- This is a prototype, not a production EMS logistics system.
- The login gate is for local testing only: one hardcoded credential pair, no hashing, no user accounts, session state is in-memory and resets on restart. Do not expose this server beyond your own machine as-is.
- The patient-data guard is a keyword check only (`patient`, `MRN`, `DOB`, `SSN`, "date of birth", "medical record"), not real PII detection - do not rely on it as a compliance control.
- Stock is in-memory and resets on server restart; there is no real offline-first sync yet.
- The AI explanation is advisory text only; no redistribution, reorder, or dispatch action is ever taken automatically.
- Not a medical device and not clinical guidance.

## Files

- `SPEC.md`
- `PLAN.md`
- `TASKS.md`
- `TESTS.md`
- `data/ems_commodity_stock_test_data.csv` - seed data (10 stations x 51 commodities), loaded at server startup
