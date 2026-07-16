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
- Branded masthead and logo across every page, cropped from the SheshaMedics brand collage (`design-source/`), plus an African EMT-styled advisor avatar in the chat (FR14 supporting branding, not a functional requirement itself)
- Supply-chain KPI tiles: order fill rate (successful vs. attempted log-usage transactions this session) and a count of items meeting an 80% station-availability target (FR14)
- Per-item availability list against the 80% target, and a per-item utilization/burn-rate list for the session (FR14)
- Stock-level heat map across every commodity × station combination, colour-coded stockout (red) / low (amber) / healthy (green) (FR14)
- Top-consuming stations ranking for the session (FR14)
- Service-line breakdown of stock into BAA / ILS / ALS / ECP tiers — a rule-based approximation of WHO-aligned EMS scope-of-practice levels (FR14; see Safety and Limitations)
- 17 named base stations, each with two ambulances tracked as independent stock locations (their own randomized subset of commodities and quantities, separate from the station's main store) — a location picker on the logging form selects which one a transaction applies to (FR15)
- Simulated facial-recognition login (camera preview, timed "scanning" state) as an alternative to the username/password form, which remains available via "Use password instead" (FR16)
- Camera-based QR scanning on the logging form: scanning a commodity's QR code (see `data/commodities.xlsx` / `public/images/qr/`) selects that item in the form, using a vendored jsQR decoder — no CDN, no build step (FR17)
- Station and ambulance stock refill pop-up alerts (station: at/below the low-stock threshold; ambulance: at/below 25% of its starting quantity) with a demo "Refill" action, plus a dedicated Ambulances tab on the dashboard (FR18)
- Dashboard stat tiles rendered as infographics (radial gauges, icon tiles); the stock table and stock-level heat map are paginated to fit the viewport instead of scrolling, with slide transitions between pages/tabs
- A varied chart color palette (bar charts, ranked lists) and horizontal-scrolling nav/tabs instead of a single red and vertical wrapping
- Advisor Chat replies render as rich text (bold, italics, headings, bullet lists) instead of plain text, and offer "you might also want to ask" quick-reply suggestions
- "Download as PDF" now produces a red/white-themed report with real bordered/shaded tables and the actual dashboard charts embedded as images, not just numbers
- A page-border photo treatment with a translucent main app surface, so the border image shows through around the content areas

Not yet built: real offline queue/sync, SMS fallback alerting (`TASKS.md` Day 3 — see `TESTS.md`), and the drug-lookup AI insight feature (no drugs spreadsheet has been added to the project yet).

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

1. Log in (see Login above) - try "Scan Face" for the simulated facial-recognition flow, or "Use password instead" for the standard form.
2. Open the logging form, pick a Station/Ambulance location, and log a non-controlled item (e.g. Normal Saline 0.9% 1000mL) - only that location's stock updates.
3. Try "Scan commodity QR code" instead of the Item dropdown (needs a webcam) - point it at a QR from `data/commodities.xlsx` or `public/images/qr/` and the matching item is selected automatically.
4. Log a controlled substance (Fentanyl, Ketamine, Midazolam, or Morphine Sulfate) with only one confirming name - it is rejected; add a second, different name and it succeeds.
5. If the item/location you just logged usage against drops to its refill threshold, a pop-up alert appears with a "Refill" action.
6. Open the dashboard - several stations show near-expiry, low-stock, or overstock conditions out of the box, in a paginated table (no vertical scrolling). Click "Explain" on a flagged row to see the AI advisory (or offline fallback).
7. Check the Ambulances tab for per-ambulance stock and refill-needed flags, independent of each station's main store.
8. On the Statistics tab, click "Download as PDF" for a red/white-themed export of the current stock/stats/anomalies/charts (and the AI analysis, if you ran it first).
9. On the Advisor Chat tab, ask a question (or tap a suggested question) - replies render as rich text (bold/headings/lists) in WhatsApp-style bubbles with the advisor avatar (`public/images/bot-avatar.jpg` - swap this file, or change `BOT_AVATAR_SRC` in `dashboard.js`, to use a different image). An in-scope stock/trend question gets a direct answer with no disclaimer; asking it something out of scope (patient identity, clinical advice, a clinical outcome) is the only time it flags the question and explains why.
10. On the Statistics tab, scroll past the case-mix chart to see the supply-chain KPIs as radial-gauge infographics — order fill rate, the 80%-target availability list, burn rate, the paginated stockout/healthy heat map, top-consuming stations, and the BAA/ILS/ALS/ECP service-line breakdown.

## Safety and Limitations

- This is a prototype, not a production EMS logistics system.
- The login gate is for local testing only: one hardcoded credential pair, no hashing, no user accounts, session state is in-memory and resets on restart. Do not expose this server beyond your own machine as-is.
- Facial-recognition login performs no real face detection or matching - it always succeeds after a timed camera preview, and grants the same demo-only session as the password form. It is not a security control.
- The patient-data guard is a keyword check only (`patient`, `MRN`, `DOB`, `SSN`, "date of birth", "medical record"), not real PII detection - do not rely on it as a compliance control.
- Stock is in-memory and resets on server restart; there is no real offline-first sync yet. This applies to ambulance stock too - each ambulance's randomized starting stock is deterministic (same seed every restart), not synced with anything.
- The AI explanation is advisory text only; no redistribution, reorder, or dispatch action is ever taken automatically.
- Not a medical device and not clinical guidance.
- The BAA/ILS/ALS/ECP service-line classification is a static, rule-based lookup by item name approximating WHO-aligned scope-of-practice tiers - a demo approximation, not a clinical-governance-reviewed formulary mapping. Verify against the real formulary before relying on it beyond this prototype.
- The 80% availability target, item burn rate, order fill rate, and top-consuming-stations ranking are all computed from this prototype's seed data and in-memory session usage only - not a real par-level or historical demand dataset - and reset on server restart along with the rest of the in-memory store.
- The commodity QR codes only carry meaning within this prototype (`SHESHAMEDICS:<commodity_id>`) - they aren't a real barcode/GTIN standard or linked to any external inventory system.
- The "Refill" action (station or ambulance) resets a location's stock to its own starting/seeded quantity - a demo convenience, not a real procurement or resupply workflow.
- The Advisor Chat avatar and dashboard masthead are AI-generated stock-style imagery, not photographs of real identifiable people. The page-border photo (`public/images/ems-border.png`) is cropped from an unlicensed Shutterstock preview to remove its watermark band - replace it with a properly licensed image before any real deployment.

## Files

- `SPEC.md`
- `PLAN.md`
- `TASKS.md`
- `TESTS.md`
- `data/ems_commodity_stock_test_data.csv` - seed data (17 stations x 51 commodities), loaded at server startup; regenerate with `node scripts/generate_seed_data.mjs` if the station list changes
- `data/commodities.xlsx` - one row per commodity with an embedded QR code; regenerate with `node scripts/generate_commodities_xlsx.mjs` (also writes `public/images/qr/*.png`)
- `scripts/` - the two generator scripts above
- `design-source/` - raw brand collage image the masthead, logo, and avatar were cropped from (not served by the app)
- `public/vendor/jsQR.js` - vendored QR-decoding library (no CDN, no build step) used by the commodity-scan feature
- `public/images/ems-border.png` - the cropped page-border photo (see Safety and Limitations)
