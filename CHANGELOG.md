# Changelog

All notable changes to SheshaMedics are logged here. See `SPEC.md`/`PLAN.md`/`TASKS.md`/`TESTS.md` for the spec-driven trail behind each entry.

## Unreleased

- Filled the `TESTS.md` coverage gap for AC9–AC13 (mobile-viewport logging, chat guards, case-type stats, charts/case-mix limitation statement, supply KPIs) with live test runs against the running app; two chat/case-mix tests are marked partial pass because the Gemini round-trip itself couldn't be reached from this environment's network (guards, validation, and chart rendering were verified live).
- Updated `PLAN.md` to reflect the current architecture (17 stations, ambulances, face login, QR scanning, PDF redesign) instead of the original 10-station skeleton description.
- Added a project-local `CLAUDE.md` with run commands.

## 2026-07-16 — Fleet, identity, and UI overhaul (`b1c6d87`)

- 17 named base stations, each with 2 independently stocked ambulances (FR15).
- Simulated facial-recognition login with password fallback (FR16).
- Camera-based QR scanning tied to commodities, backed by a generated `data/commodities.xlsx` and a vendored `jsQR` decoder — no CDN, no build step (FR17).
- Station and ambulance refill pop-up alerts, plus a dedicated Ambulances dashboard tab (FR18).
- Red/white-themed PDF report redesign with real tables and embedded dashboard charts.
- Dashboard infographics (radial gauges, icon tiles), pagination instead of scrolling, and slide transitions.
- Broader chart color palette and horizontal-scrolling nav/tabs.
- Advisor Chat rich-text replies (bold/headings/lists) and "you might also want to ask" suggestions.
- Page-border photo treatment with a translucent app surface (watermark cropped out of the source image).

## 2026-07-16 — Advisor naming (`eb6337f`)

- Named the advisor chatbot "Rujira".

## 2026-07-16 — Branding and analytics (`3c2ba00`)

- Real branding assets (masthead, logo, advisor avatar) cropped from the brand collage.
- Denser dashboard layout.
- Supply-chain analytics: order fill rate, 80%-availability target list, burn rate, stock-level heat map, top-consuming stations, BAA/ILS/ALS/ECP service-line breakdown (FR14).

## 2026-07-16 — Initial commit (`cee2d1d`)

- Recovered the SheshaMedics EMS commodity-tracker skeleton: 10-station logging form, controlled-substance two-person sign-off, patient-data guard, dashboard, Gemini-backed explain/chat/case-analysis with offline fallback, PDF export, login gate.
