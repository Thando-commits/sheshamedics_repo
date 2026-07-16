# TASKS: SheshaMedics

## Day 1 — Skeleton

- [x] Confirm SPEC.md FRs/ACs and open assumptions
- [x] Create PLAN.md with simple architecture
- [x] Scaffold Express server + static frontend (`server.js`, `public/`)
- [x] Build mobile-responsive station logging form: item, quantity, batch (auto FEFO), controlled-substance two-person confirm, optional job reference — FR1, FR10
- [x] Add in-memory stock store + `GET /api/dashboard` — FR2 (local update only; real offline queue is Day 3)
- [x] Add `POST /api/log-usage` with controlled-substance two-person gate — FR4
- [x] Add patient-data keyword rejection check — FR9, AC8
- [x] Add README run steps
- [x] Commit skeleton

## Day 2 — Core logic + AI

- [x] Add batch/expiry tracking + first-expired-first-out (FEFO) selection — FR5
- [x] Add near-expiry and low-stock flags on the dashboard — FR5, FR6
- [x] Add dashboard page (aggregate view across simulated stations) — FR6
- [x] Add cross-station usage-anomaly flag (rule-based placeholder) — FR7
- [x] Add `POST /api/explain` Gemini route with offline fallback — Runtime AI Feature
- [x] Add dashboard chat bot (`POST /api/chat`) analyzing trends across current stock + session usage, with patient-data and clinical-advice refusal guards — FR11, AC10
- [x] Add rule-based case-type mix stats (`GET /api/case-stats`) from item-category tags on transactions — FR12, AC11
- [x] Add graphical dashboard: hand-rolled SVG bar charts for stock-by-item and case-type mix, plus flag-count stat tiles — FR13, AC12
- [x] Add `POST /api/case-analysis` for AI operational analysis of the case-type trend, with an outcome-fabrication refusal guard — FR13, AC12
- [ ] Add 3 TESTS.md scenarios (offline fallback, two-person gate, patient-data rejection)

## Day 3 — Hardening (post-skeleton, real deployment concerns)

- [ ] Replace in-memory store with real local-first storage (IndexedDB/local DB) + store-and-forward sync — FR2, FR3, AC1, AC2
- [ ] Add real barcode/QR scan input (camera) — Optional Interaction Feature
- [ ] Add SMS fallback for critical zero-stock — FR8, AC7
- [ ] Verify every acceptance criterion in SPEC.md
- [ ] Update limitations in README
- [ ] Tag demo version
