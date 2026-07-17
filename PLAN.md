# PLAN: SheshaMedics

## Architecture

- Frontend: static HTML/CSS/JS in `public/`, mobile-responsive (FR10) — a station/ambulance logging page (`index.html`), a multi-tab dashboard (`dashboard.html`: Stock, Ambulances, Statistics, Advisor Chat), and a login page (`login.html`) offering simulated facial-recognition or password sign-in
- Backend/proxy: Express server in `server.js` holding an in-memory stock store (station main stores + independent per-ambulance stock) that stands in for the local station device for this first skeleton
- Runtime LLM API: Gemini API called only from `server.js` via `POST /api/explain`, `/api/chat`, and `/api/case-analysis`, with a labeled offline fallback if `GEMINI_API_KEY` is missing
- QR scanning: vendored jsQR (`public/vendor/jsQR.js`, no CDN, no build step) decodes camera frames client-side; the server resolves the decoded `SHESHAMEDICS:<commodity_id>` payload via `GET /api/commodity-lookup/:commodityId`
- Seed/report generation: `scripts/generate_seed_data.mjs` (station/ambulance CSV) and `scripts/generate_commodities_xlsx.mjs` (QR-embedded `data/commodities.xlsx`) are one-off data-generation scripts, not part of the request path

## Data Flow

1. User input: crew member signs in (face-scan simulation or password), then fills the logging form — picks a location (station main store or one of its two ambulances), item (via dropdown or QR scan), quantity, batch auto-selected FEFO, controlled-substance two-person confirm, optional job reference
2. Frontend validation: required fields checked client-side; controlled-substance items require two different confirming names before submit is allowed
3. Backend/API call: `POST /api/log-usage` resolves `locationId`, validates, rejects obvious patient-data fields, applies the two-person gate for controlled substances, and decrements the earliest-expiring batch (FEFO) *within that location only*; `GET /api/dashboard` and `GET /api/ambulance-stock` aggregate stock per location type; `POST /api/explain`/`/api/chat`/`/api/case-analysis` call Gemini (or return the offline fallback); `POST /api/restock` resets one location's item to its starting quantity (the demo "Refill" action)
4. Response rendering: the dashboard re-fetches its data and renders paginated stock tables, a stock-level heat map, radial-gauge KPIs, and service-line tiles; refill-threshold pop-up alerts fire client-side (station vs. ambulance thresholds); the chat panel renders rich-text (bold/headings/lists) replies plus suggested questions; "Download as PDF" rasterizes the on-screen charts and POSTs them to `/api/report/pdf` for embedding in a red/white-themed report
5. Logging/testing: every transaction is kept in an in-memory list and logged server-side; `TESTS.md` scenarios cover the offline fallback, the controlled-substance two-person gate, patient-data rejection, ambulance stock isolation, facial-recognition login, QR-code resolution, and refill alerts

## Files

- `public/index.html`, `public/app.js` — station/ambulance logging form, QR-scan flow
- `public/dashboard.html`, `public/dashboard.js` — Stock/Ambulances/Statistics/Advisor Chat tabs
- `public/login.html`, `public/login.js` — facial-recognition (simulated) and password sign-in
- `public/toast.js` — shared refill-alert pop-up component
- `public/vendor/jsQR.js` — vendored QR decoder
- `public/styles.css`
- `server.js`
- `scripts/generate_seed_data.mjs`, `scripts/generate_commodities_xlsx.mjs`
- `data/ems_commodity_stock_test_data.csv`, `data/commodities.xlsx`
- `package.json`, `.env.example`
- `SPEC.md`, `TESTS.md`

## Risks

- API key leakage: `GEMINI_API_KEY` is read only server-side from `.env`; `.gitignore` already excludes `.env`; never sent to the client
- Hallucination: the AI explanation and chat replies are advisory-only text shown to the coordinator, never an action the app takes itself; the chat is grounded only in the current in-memory dashboard snapshot, not free general knowledge
- Chat scope creep: server-side keyword guards refuse patient-identifiable questions and medical/clinical-advice questions before they reach Gemini (same pattern as the log-usage patient-data guard)
- Privacy: server rejects any logged field containing an obvious patient-data keyword (name/MRN/DOB) — a keyword check only, not real PII detection; flagged as a known limitation in `README.md`
- False sense of security: the facial-recognition login performs no real biometric matching — it is a simulated UX flow, not an authentication control, and this is called out in the UI's own context, not just the docs
- Demo-convenience actions mistaken for real ones: the "Refill" action resets a location's stock to its own seeded starting quantity — a stand-in for a real resupply workflow, not a procurement/dispatch integration
- Scope creep: real offline queueing/sync and SMS alerting are still deferred to `TASKS.md` Day 3
- Demo instability: offline fallback text is always available if `GEMINI_API_KEY` is missing, so the demo never hard-fails on a missing key

## Build Order

1. Static UI: logging form + dashboard, mobile-responsive.
2. Mock response: in-memory seeded stock, dashboard renders without Gemini.
3. Real API call through proxy: `POST /api/explain` calls Gemini when a key is present.
4. Scenario tests: add to `TESTS.md`.
5. Fleet model: regenerate seed data for named stations, add independent per-ambulance stock and a location picker.
6. Identity & scanning: simulated facial-recognition login, camera-based QR scanning tied to `data/commodities.xlsx`.
7. Operational polish: station/ambulance refill alerts, dashboard infographics/pagination, red/white PDF redesign, rich-text chat + suggestions.
8. Still deferred: real offline sync, SMS fallback (see `TASKS.md` Day 3).
