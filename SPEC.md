# SPEC: SheshaMedics — National EMS Commodity Tracker

## Assumptions to confirm before PLAN.md

These three questions are still open; the spec below makes an explicit, labeled assumption for each so drafting can proceed. Correct any of them and the spec gets revised accordingly.

- Fleet/station scale: **resolved** — 17 named base stations (Manzini, Mbabane, Ezulwini, Mpaka, Mshinande, Matata, Ngwenya, Malkerns, Mankayane, Piggs Peak, Nhlangano, Nkhaba, Buhleni, Siphofaneni, Hlathikhulu, Rockhill, Dumako), each with two ambulances tracked as independent stock locations (FR15).
- ePCR/dispatch integration: assumed **standalone, inventory-only** for this phase — no integration with an existing ePCR/dispatch system yet; the job/incident reference field stays an opaque, non-patient-linked code so integration can be added later without rework.
- Hardware split: **partially resolved** — ambulance stock is now tracked in software as its own location (FR15), but a ruggedized ambulance-mounted device/kiosk is still a phase-2 stretch goal; today an ambulance's stock is logged the same way as a station's (any smartphone browser, FR10), just against a different `locationId`.

## Overview

SheshaMedics gives an EMS logistics team real-time-local, eventually-national visibility into emergency medical commodity stock. A scan-based device at each base station lets paramedics log item usage in seconds instead of the current manual weekly count. Because stations are mostly offline, the system is store-and-forward: local stock updates instantly, national stock updates whenever connectivity appears. It adds two things a generic stock app wouldn't: two-person sign-off and an immutable audit trail for controlled substances, and expiry-aware, first-expired-first-out tracking so HQ can redistribute stock before it's wasted instead of just reordering more.

## ESG Domain

- Environmental: reduces medication waste from expiry via first-expired-first-out prompts and cross-station redistribution of near-expiry surplus.
- Social: keeps emergency medical commodities available at every station, supports equitable redistribution instead of each station over-ordering out of caution.
- Governance: auditable, tamper-evident chain-of-custody for controlled substances (two-person sign-off), transparent national stock visibility for regulators and leadership.
- Healthcare/public-health relation: directly supports pre-hospital emergency care availability; cross-station usage-anomaly visibility can also surface a possible mass-casualty event or regional health trend for human follow-up.

## Users

- Primary user: paramedic/EMS crew member logging item usage at point of care (station, and later ambulance).
- Secondary user: base-station stock officer, reconciling local stock and handling shortages.
- Secondary user: regional/national logistics coordinator, monitoring aggregate stock, expiry, and redistribution across stations.
- Stakeholders affected: patients (indirectly, via commodity availability), controlled-substance regulators/auditors, procurement, national health authority.

## Need Statement

<b>Improving data accuracy and auditing of emergency services commodities </b> across all base stations and emergency services vehicles for <b>EMS station staff</b> in order to <b>reduce commodity stockouts</b>.

## User Stories

- As a paramedic, I want to scan an item's barcode/QR code as I use it, so that I can log usage in seconds without manual entry mid-shift.
- As a paramedic, I want to log a controlled substance with a second staff member's sign-off, so that chain-of-custody is preserved without extra paperwork.
- As a base-station stock officer, I want my station's stock count to update instantly after a scan even with no connectivity, so that I always know what's on hand.
- As a base-station stock officer, I want a first-expired-first-out prompt when multiple batches of an item are in stock, so that older stock gets used before it expires.
- As a national logistics coordinator, I want to see aggregate stock and near-expiry flags across all stations, so that I can redistribute surplus before it's wasted.
- As a national logistics coordinator, I want to be alerted when a station is trending toward a stockout, so that I can resupply before it happens.
- As a national logistics coordinator, I want to see a usage spike for one commodity across multiple stations, so that I can flag a possible mass-casualty event or regional trend for follow-up.
- As a station with no connectivity, I want a critical zero-stock item to trigger an SMS alert to HQ, so that a genuine emergency gap isn't silent until the next sync.

## Functional Requirements

- FR1: The station device lets a user scan (barcode/QR) or manually enter an item to log usage, capturing quantity, batch/lot number, expiry date, and an optional job/incident reference.
- FR2: The device updates the station's local stock count instantly on logging and works fully offline, queuing unsynced transactions for later push (store-and-forward).
- FR3: The sync layer pushes queued transactions to the national system whenever connectivity is available (wifi, cellular window, or scheduled sync) and flags conflicting concurrent edits for human reconciliation rather than silently overwriting.
- FR4: Logging a controlled substance (a defined list, e.g. morphine, fentanyl, ketamine, midazolam) requires a second staff member's confirmation before the transaction is accepted, and every controlled-substance transaction is immutable and individually auditable.
- FR5: The system tracks batch/lot and expiry per item per station, prompts first-expired-first-out at the point of use when multiple batches exist, and flags near-expiry stock (configurable window) at both the station and the national dashboard.
- FR6: The national dashboard shows aggregate stock per commodity across stations, highlights stations trending toward a stockout based on usage rate versus on-hand stock, and highlights near-expiry/surplus stock to support redistribution decisions.
- FR7: The national dashboard flags cross-station usage anomalies for a given commodity (e.g. a synchronized spike) for human review, without asserting a specific cause.
- FR8: A lightweight SMS-based alert fires for a defined critical zero-stock condition (a station reaching zero units of a designated critical item) even without data connectivity.
- FR9: The system does not require or store patient-identifiable data; the optional job/incident reference is an opaque code, not linked to a patient record in this phase.
- FR10: The station logging interface (scan, quantity, batch/expiry, sign-off) must be smartphone-enabled — usable on a standard smartphone browser or app, not only the fixed station screen — so a crew member can log usage from a personal or issued phone if the station device is unavailable.
- FR11: The national dashboard includes a chat interface where a logistics coordinator can ask free-form questions about current aggregate stock and usage trends, and receive an AI-drafted analysis and advisory recommendation grounded only in that aggregate data — never raw controlled-substance chain-of-custody records or patient data.
- FR12: The system computes a rule-based, aggregate case-type mix (e.g. "Trauma / Injury", "Pain Management") from which commodities were used together in each transaction, labeled as a statistical pattern rather than a diagnosis, and never tied to an individual patient.
- FR13: The dashboard presents key statistics graphically (charts for stock by item, case-type mix, and flag counts), not table-only, and offers an AI-drafted operational analysis of the case-type trend — covering whether stock demand was met and whether redistribution is advisable — that explicitly states it holds no clinical/patient outcome data rather than inferring one.
- FR14: The dashboard surfaces supply-chain KPIs beyond raw stock counts: an order fill rate (successful vs. attempted log-usage transactions), per-item availability against an 80% station-coverage target, per-item utilization/burn rate for the session, a stock-level heat map across every commodity × station combination, and a ranking of the highest-consuming stations. Every commodity is also classified into one of four rule-based service-line tiers (BAA, ILS, ALS, ECP) approximating WHO-aligned EMS scope-of-practice levels, so stock can be read per care level as well as per item.
- FR15: Each of the 17 named base stations has two ambulances, each an independent stock location (its own randomized subset of commodities, its own quantities) separate from the station's main store and from each other. The logging form lets a user pick any location (station store or a specific ambulance) before logging usage; FEFO batch selection and all stock mutations are scoped to that one location only.
- FR16: The login page offers a simulated facial-recognition option (camera preview, a timed "scanning" state, then sign-in) as an alternative to the existing username/password form, which remains available as a fallback. Neither method is real-world-grade authentication (see Safety and Limitations).
- FR17: Every commodity has an auto-generated QR code (encoding `SHESHAMEDICS:<commodity_id>`), published as `data/commodities.xlsx` (one row per commodity, QR image embedded) and as individual PNGs. The logging form can open the device camera to scan a commodity's QR code, which selects that item in the form (equivalent to picking it from the dropdown) rather than logging usage by itself.
- FR18: Station and ambulance stock are each monitored against their own refill threshold - a station item at or below the existing low-stock threshold, or an ambulance item at or below 25% of its starting/seeded quantity - and trigger a dismissible pop-up alert (with a "Refill" action that resets that item to its starting quantity) whenever a log-usage transaction or the dashboard load crosses that threshold.

## Acceptance Criteria

- AC1 maps to FR1/FR2: Given the device is offline, when a user scans an item and confirms quantity, then the local stock count updates immediately and the transaction is queued locally.
- AC2 maps to FR3: Given queued transactions and a connectivity window, when the device reconnects, then all queued transactions sync to the national system in order, and any conflicting concurrent update is flagged for review rather than silently overwritten.
- AC3 maps to FR4: Given a controlled substance is being logged, when only one staff member confirms, then the transaction stays pending and is not accepted as complete; given two-person confirmation, then it is recorded immutably with both identities and a timestamp.
- AC4 maps to FR5: Given multiple batches of an item with different expiry dates in stock, when a user logs usage, then the app prompts them to use the earliest-expiring batch first; given a batch is within the near-expiry window, then it is flagged at both station and national dashboard.
- AC5 maps to FR6: Given usage and stock data from multiple stations, when a coordinator opens the national dashboard, then they see aggregate stock per commodity, stations trending toward stockout, and near-expiry/surplus stock available for redistribution.
- AC6 maps to FR7: Given a synchronized usage spike for one commodity across multiple stations, when the coordinator views the dashboard, then the anomaly is flagged with affected stations and time window, without the app asserting a specific cause.
- AC7 maps to FR8: Given a station has zero data connectivity, when it reaches zero units of a critical commodity, then an SMS alert is sent to a designated HQ contact.
- AC8 maps to FR9: Given a scan, manual entry, or job reference containing a patient name or identifier, when submitted, then the app rejects it or strips the field before storing.
- AC9 maps to FR10: Given a user opens the logging interface on a standard smartphone browser or app, when they scan or enter an item, then the same logging flow (quantity, batch/expiry, sign-off) completes successfully as it would on the fixed station screen.
- AC10 maps to FR11: Given a coordinator asks the dashboard chat a question about stock or trends, when no Gemini API key is set, then the app returns a labeled offline fallback and does not crash; given a valid key, then it returns an advisory analysis with a limitation statement and no medical/clinical advice; given the question asks it to identify a specific patient or requests medical/clinical guidance, then the app refuses and explains why.
- AC11 maps to FR12: Given a set of logged transactions across items with different category tags, when the dashboard requests case-type stats, then the app returns aggregate category counts (not per-patient) labeled as a statistical pattern, not a diagnosis.
- AC12 maps to FR13: Given the coordinator opens the dashboard statistics section, then stock and case-type data render as charts, not only a table; given the coordinator asks for the case-mix AI analysis, then the response covers operational stock implications and includes an explicit statement that no clinical/patient outcome data exists in the system, and never asserts a specific patient's clinical outcome.
- AC13 maps to FR14: Given the coordinator opens the Statistics tab, then they see the order fill rate, a count of items meeting the 80% availability target, per-item burn rate, a colour-coded stockout/healthy heat map across all stations, the top-consuming stations this session, and a BAA/ILS/ALS/ECP service-line breakdown of current stock, each clearly labeled as rule-based/approximate where the underlying formulary data doesn't exist in this prototype.
- AC14 maps to FR15: Given a station's main store and its two ambulances all hold the same item, when a user logs usage against one specific location, then only that location's quantity changes - the other two remain untouched.
- AC15 maps to FR16: Given a user opens the login page, when they choose "Scan Face", then a camera preview and a timed scanning state appear followed by a successful sign-in; given they choose "Use password instead", then the existing username/password form completes the same sign-in.
- AC16 maps to FR17: Given a commodity's QR code (from `data/commodities.xlsx` or `public/images/qr/`) is scanned on the logging form, when the payload matches a known commodity, then that item is selected in the form (and controlled-substance fields appear if applicable); given an unrecognized payload, then the form shows an error and the item selection is unchanged.
- AC17 maps to FR18: Given a station item's quantity is at or below the low-stock threshold, or an ambulance item is at or below 25% of its starting quantity, when that state is reached (via log-usage) or the dashboard loads, then a pop-up alert appears identifying the location and item, with a "Refill" action that resets it to its starting quantity.

## Runtime AI Feature

- What the LLM does: (a) given an already-flagged cross-station usage anomaly or a station trending toward stockout, drafts a short plain-language summary of the pattern and a safe advisory next step (e.g. "consider redistributing from Station B") for the coordinator to review; (b) via the dashboard chat, answers free-form coordinator questions about current aggregate stock and usage trends with the same advisory framing. It never initiates a redistribution, order, or dispatch itself.
- What model/API: Gemini API (free tier), called from a backend/proxy so the API key is never exposed client-side; runs only on already-flagged, aggregate data, never on raw controlled-substance chain-of-custody records.
- What prompt constraints: no clinical/medical advice, no patient inference, must phrase any redistribution or reorder idea as a suggestion for human decision, never as a final action; the chat must refuse questions that ask it to identify a specific patient or individual, or that ask for medical/clinical guidance, or that ask for a clinical outcome, and only *those* refusals carry a scope/limitation flag — an in-scope stock or trend question gets a direct answer, not a blanket disclaimer. The case-mix analysis (FR13) is the exception: it always states the no-outcome-data limitation, since that's a specific acceptance criterion (AC12), not general chat framing.

## Optional Interaction Feature

- **Implemented** (FR17): camera-based QR scanning on the logging form, using a vendored jsQR decoder (no CDN, no build step) - not MediaPipe/rPPG/Gemini Live.
- What data it uses: the scanned `SHESHAMEDICS:<commodity_id>` payload is resolved server-side (`/api/commodity-lookup/:commodityId`) against `ITEM_META`, which is keyed from the same CSV that generates `data/commodities.xlsx`.
- What it displays: a live camera preview while scanning, then a "Scanned: <item name>" confirmation that selects the item in the logging form (batch/expiry/FEFO selection still happens server-side at log-usage time, same as manual entry) and reveals the second sign-off prompt if that commodity is controlled.
- Also used for the simulated facial-recognition login (FR16): a camera preview and timed "scanning" state, with no real face-detection/matching model involved (see Safety and Limitations).

## Out of Scope

- Not a medical device; does not replace clinical judgment.
- Not a dispatch, ordering, or procurement/purchasing system — no automated reordering or redistribution execution.
- No integration with an existing ePCR/dispatch system in this phase (see assumption above); logging stays inventory-only.
- No real patient-identifiable data.
- No clinical patient outcome tracking (survival, recovery, deterioration) — there is no ePCR/outcome data source in this system, so none can be reported; the case-type mix is a commodity-usage pattern, not a diagnosis or an outcome.
- A ruggedized, ambulance-mounted device/kiosk is still a phase-2 stretch goal (see assumption above) - ambulance *stock tracking* is in scope and implemented (FR15), but not ambulance-specific hardware.
- No autonomous SMS-triggered resupply — SMS is alert-only, not a transactional channel.
- No real biometric authentication - the facial-recognition login (FR16) is a simulated UX flow only, not a security control.
- No real procurement/resupply workflow - the "Refill" action (FR18) is a demo convenience that resets a location's stock to its own starting/seeded quantity, not a real restock/dispatch process.

## Safety and Limitations

- What can go wrong: sync conflicts if two devices edit the same batch record while offline; a paramedic could scan the wrong item or batch under time pressure; miscalibrated near-expiry/stockout thresholds could cause alert fatigue or a missed critical shortage; an unauthenticated SMS fallback could fail or be spoofed.
- What must be reviewed by a human: every controlled-substance transaction requires two-person sign-off by design; every AI-drafted redistribution suggestion must be approved by a logistics coordinator before any physical resupply action; conflicting synced records must be manually reconciled, not auto-resolved silently.
- What should the app refuse: logging a controlled-substance transaction with only one confirming user, storing patient-identifiable data, any AI-drafted output that asserts a redistribution/reorder decision as final rather than advisory, and any question or output that asserts or infers a specific patient's clinical outcome — the system has no outcome/ePCR data and must say so instead of guessing.
- The BAA/ILS/ALS/ECP service-line classification (FR14) is a static, rule-based lookup by item name approximating WHO-aligned scope-of-practice tiers — it is a demo approximation, not a clinical-governance-reviewed formulary mapping, and must be verified against the real formulary before use beyond this prototype. The 80% availability target and per-item burn rate are likewise computed from this prototype's seed data and in-memory session usage only, not a real par-level or historical demand dataset.
- The Advisor Chat avatar and dashboard masthead are AI-generated stock-style imagery, not photographs of real identifiable people. The page-border photograph (`public/images/ems-border.png`) is cropped from an unlicensed Shutterstock preview image to remove its watermark band - replace it with a properly licensed image before any real deployment.
- Facial-recognition login (FR16) performs no real face detection or matching - it always succeeds after the timed camera preview. It is not a security control and grants the same demo-only session as the password login; do not mistake it for authentication.
- Ambulance stock (FR15) is seeded with a deterministic-random subset of commodities per ambulance for demo purposes, not a real jump-bag inventory standard, and - like station stock - resets on server restart.
- The commodity QR codes (FR17) are generated by and only meaningful to this prototype (`SHESHAMEDICS:<commodity_id>`) - they are not linked to any real barcode/GTIN standard or external inventory system.
- The "Refill" action (FR18) resets a location's stock to its own starting/seeded quantity - it is a demo convenience standing in for a real resupply workflow, not an actual procurement or dispatch action.

---

```
     /\_/\
    ( o.o )
     > ^ <
    /|   |\
   (_|   |_)
      " "
```

