# PLAN: SheshaMedics

## Architecture

- Frontend: static HTML/CSS/JS in `public/`, mobile-responsive (FR10) — a station logging page (`index.html`) and a national-style dashboard page (`dashboard.html`)
- Backend/proxy: Express server in `server.js` holding an in-memory stock store that stands in for the local station device for this first skeleton
- Runtime LLM API: Gemini API called only from `server.js` via `POST /api/explain`, with a labeled offline fallback if `GEMINI_API_KEY` is missing
- Optional MediaPipe/rPPG module: none — the "optional interaction feature" here is barcode/QR scanning, not MediaPipe/rPPG; scanning hardware integration is deferred past this skeleton (manual item selection stands in for a scan for now)

## Data Flow

1. User input: crew member fills the logging form (station, item, quantity, batch auto-selected FEFO, controlled-substance two-person confirm, optional job reference) on any smartphone or the station screen
2. Frontend validation: required fields checked client-side; controlled-substance items require two different confirming names before submit is allowed
3. Backend/API call: `POST /api/log-usage` validates, rejects obvious patient-data fields, applies the two-person gate for controlled substances, and decrements the earliest-expiring batch (FEFO); `GET /api/dashboard` aggregates stock across stations; `POST /api/explain` calls Gemini (or returns the offline fallback) for a flagged item; `POST /api/chat` answers free-form coordinator questions about the same aggregate data (FR11)
4. Response rendering: the dashboard re-fetches `GET /api/dashboard` and renders stock, near-expiry flags, and low-stock flags per station; an "Explain" button renders the AI advisory text inline; a chat panel renders the coordinator's question and the advisory reply
5. Logging/testing: every transaction is kept in an in-memory list and logged server-side; `TESTS.md` scenarios cover the offline fallback, the controlled-substance two-person gate, and patient-data rejection

## Files

- `public/index.html` — station/smartphone logging form
- `public/dashboard.html` — aggregate dashboard view
- `public/styles.css`
- `public/app.js` — logging form logic
- `public/dashboard.js` — dashboard fetch/render, explain-button logic, and chat panel logic
- `server.js`
- `package.json`, `.env.example`
- `SPEC.md`
- `TESTS.md`

## Risks

- API key leakage: `GEMINI_API_KEY` is read only server-side from `.env`; `.gitignore` already excludes `.env`; never sent to the client
- Hallucination: the AI explanation and chat replies are advisory-only text shown to the coordinator, never an action the app takes itself; the chat is grounded only in the current in-memory dashboard snapshot, not free general knowledge
- Chat scope creep: server-side keyword guards refuse patient-identifiable questions and medical/clinical-advice questions before they reach Gemini (same pattern as the log-usage patient-data guard)
- Privacy: server rejects any logged field containing an obvious patient-data keyword (name/MRN/DOB) — a keyword check only, not real PII detection; flagged as a known limitation in `README.md`
- Scope creep: real offline queueing/sync, barcode hardware, and SMS alerting are explicitly deferred to `TASKS.md` Day 3, not built into this skeleton
- Demo instability: offline fallback text is always available if `GEMINI_API_KEY` is missing, so the demo never hard-fails on a missing key

## Build Order

1. Static UI: logging form + dashboard, mobile-responsive.
2. Mock response: in-memory seeded stock, dashboard renders without Gemini.
3. Real API call through proxy: `POST /api/explain` calls Gemini when a key is present.
4. Scenario tests: add to `TESTS.md`.
5. Polish and final demo: real offline sync, barcode scanning, SMS fallback (see `TASKS.md` Day 3).
