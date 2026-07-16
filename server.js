import "dotenv/config";
import fs from "node:fs";
import express from "express";
import session from "express-session";
import PDFDocument from "pdfkit";
import { parse } from "csv-parse/sync";
import { GoogleGenerativeAI } from "@google/generative-ai";

const app = express();
app.use(express.json({ limit: "8kb" }));

// Local-testing-only login gate: a single hardcoded credential pair (no user
// database, no password hashing - see README limitations). Do not reuse this
// pattern beyond local testing.
app.use(session({
  secret: process.env.SESSION_SECRET || "sheshamedics-local-dev-secret-change-me",
  resave: false,
  saveUninitialized: false,
  cookie: { httpOnly: true, maxAge: 1000 * 60 * 60 * 8 }
}));

const PUBLIC_PATHS = new Set(["/login.html", "/api/login", "/styles.css", "/images/logo.png", "/images/masthead.jpg"]);

app.get("/", (req, res) => {
  res.redirect(req.session.authenticated ? "/index.html" : "/login.html");
});

app.post("/api/login", (req, res) => {
  const { username, password } = req.body || {};
  const validUsername = process.env.AUTH_USERNAME || "admin";
  const validPassword = process.env.AUTH_PASSWORD || "sheshamedics-demo";
  if (username === validUsername && password === validPassword) {
    req.session.authenticated = true;
    return res.json({ ok: true });
  }
  res.status(401).json({ error: "Invalid username or password." });
});

app.post("/api/logout", (req, res) => {
  req.session.destroy(() => res.json({ ok: true }));
});

app.use((req, res, next) => {
  if (PUBLIC_PATHS.has(req.path) || req.session.authenticated) return next();
  if (req.path.startsWith("/api/")) return res.status(401).json({ error: "Not authenticated." });
  return res.redirect("/login.html");
});

app.use(express.static("public"));

const NEAR_EXPIRY_DAYS = 30;
const LOW_STOCK_THRESHOLD = 5;

// Stock is seeded from data/ems_commodity_stock_test_data.csv (10 base
// stations x 51 commodities). ITEM_META holds each commodity's authoritative
// category/scope/controlled-substance flag, keyed by item name, so the
// server never has to trust a client-supplied controlled-substance flag.
const DATA_CSV_PATH = new URL("./data/ems_commodity_stock_test_data.csv", import.meta.url);
const ITEM_META = new Map();

function loadStockFromCsv() {
  const csvContent = fs.readFileSync(DATA_CSV_PATH, "utf8");
  const records = parse(csvContent, { columns: true, skip_empty_lines: true });

  return records.map((row) => {
    const controlledSubstance = row.controlled_substance === "Y";
    if (!ITEM_META.has(row.commodity_name)) {
      ITEM_META.set(row.commodity_name, { category: row.category, scope: row.scope, controlledSubstance });
    }
    return {
      id: `${row.commodity_id}-${row.base_station_id}`,
      station: row.base_station_name,
      itemName: row.commodity_name,
      batch: row.batch_lot_number,
      expiry: row.expiry_date,
      quantity: Number(row.quantity_on_hand),
      controlledSubstance
    };
  });
}

// In-memory stock store. Stands in for the local station device for this
// first skeleton (FR2/FR3 real offline queue + sync is TASKS.md Day 3).
let stock = loadStockFromCsv();

// Second batch of an existing item/station, expiring earlier than its
// naturally-loaded batch, so first-expired-first-out selection (FR5) is
// actually observable (TESTS.md T07) - the source CSV has exactly one batch
// per item/station combination.
{
  const fefoTarget = stock.find((s) => s.itemName === "Adenosine 6mg/2mL" && s.station === "Central Metro Station");
  if (fefoTarget) {
    stock.push({
      id: `${fefoTarget.id}-fefo-test`,
      station: fefoTarget.station,
      itemName: fefoTarget.itemName,
      batch: "LOT-TEST-FEFO",
      expiry: "2026-08-15",
      quantity: 4,
      controlledSubstance: fefoTarget.controlledSubstance
    });
  }
}

const transactions = [];

// Rule-based service-line classification, approximating WHO-aligned EMS
// scope-of-practice tiers (Basic Ambulance Assistance / Intermediate Life
// Support / Advanced Life Support / Emergency Care Practitioner). This is a
// static, auditable lookup - not a clinical governance sign-off - and should
// be reviewed against the real formulary before use beyond this prototype.
const SERVICE_LINE_MAP = {
  "Aspirin 325mg (chewable)": "BAA",
  "Cervical Collar (Adult)": "BAA",
  "Combat Application Tourniquet (CAT)": "BAA",
  "Nasal Cannula": "BAA",
  "Nitrile Exam Gloves (box)": "BAA",
  "Non-Rebreather Mask": "BAA",
  "Oral Glucose Gel 15g": "BAA",
  "Oxygen Cylinder D-size": "BAA",
  "Sterile Gauze 4x4in": "BAA",
  "Trauma Dressing 5x9in": "BAA",
  "Defibrillator Pads (Adult)": "BAA",

  "Activated Charcoal 50g": "ILS",
  "IV Administration Set": "ILS",
  "IV Catheter 18G": "ILS",
  "IV Catheter 20G": "ILS",
  "Normal Saline 0.9% 1000mL": "ILS",
  "Lactated Ringer's 1000mL": "ILS",
  "Dextrose 10% (D10W) 250mL": "ILS",
  "Diphenhydramine 50mg/mL": "ILS",
  "Ipratropium Bromide 0.5mg/2.5mL": "ILS",
  "Albuterol 2.5mg/3mL Nebule": "ILS",
  "Naloxone 0.4mg/mL": "ILS",
  "Nitroglycerin 0.4mg SL": "ILS",
  "Glucagon 1mg": "ILS",

  "Adenosine 6mg/2mL": "ALS",
  "Amiodarone 150mg/3mL": "ALS",
  "Atropine Sulfate 1mg/10mL": "ALS",
  "Calcium Chloride 10%": "ALS",
  "Dextrose 50% (D50W) 25g": "ALS",
  "Diltiazem 25mg/5mL": "ALS",
  "Endotracheal Tube 7.5mm": "ALS",
  "Epinephrine 1:1,000 1mg/mL": "ALS",
  "Epinephrine 1:10,000 1mg/10mL": "ALS",
  "Lidocaine 100mg/5mL (cardiac)": "ALS",
  "Magnesium Sulfate 2g/5mL": "ALS",
  "Methylprednisolone 125mg": "ALS",
  "Midazolam 5mg/mL": "ALS",
  "Morphine Sulfate 10mg/mL": "ALS",
  "Norepinephrine 4mg/4mL": "ALS",
  "Ondansetron 4mg/2mL": "ALS",
  "Sodium Bicarbonate 8.4% 50mEq": "ALS",
  "Supraglottic Airway (i-gel) Size 4": "ALS",
  "Tranexamic Acid (TXA) 1g/10mL": "ALS",
  "Vasopressin 20 units/mL": "ALS",
  "Verapamil 5mg/2mL": "ALS",
  "Hydroxocobalamin (Cyanokit) 5g": "ALS",

  "Etomidate 20mg/10mL": "ECP",
  "Fentanyl Citrate 100mcg/2mL": "ECP",
  "Ketamine 500mg/5mL": "ECP",
  "Rocuronium 50mg/5mL": "ECP",
  "Succinylcholine 200mg/10mL": "ECP"
};

const SERVICE_LINE_LABELS = {
  BAA: "Basic Ambulance Assistance",
  ILS: "Intermediate Life Support",
  ALS: "Advanced Life Support",
  ECP: "Emergency Care Practitioner"
};

function serviceLineFor(itemName) {
  return SERVICE_LINE_MAP[itemName] || "Unclassified";
}

// Order fill rate: tracks log-usage attempts that failed specifically
// because requested stock wasn't available, versus ones that succeeded.
// Attempts rejected for other reasons (validation, patient-data guard,
// controlled-substance sign-off) aren't demand-vs-supply events, so they
// don't count toward this KPI.
const fillRateCounter = { attempted: 0, fulfilled: 0 };

const AVAILABILITY_TARGET_PCT = 80;

function computeSupplyMetrics() {
  const stations = [...new Set(stock.map((s) => s.station))];
  const totalStations = stations.length;

  const byItem = new Map();
  stock.forEach((s) => {
    if (!byItem.has(s.itemName)) byItem.set(s.itemName, []);
    byItem.get(s.itemName).push(s);
  });

  const itemAvailability = [...byItem.entries()].map(([itemName, batches]) => {
    const stationsWithStock = new Set(batches.filter((b) => b.quantity > 0).map((b) => b.station)).size;
    const availabilityPct = totalStations ? Math.round((stationsWithStock / totalStations) * 100) : 0;
    return {
      itemName,
      serviceLine: serviceLineFor(itemName),
      stationsWithStock,
      totalStations,
      availabilityPct,
      meetsTarget: availabilityPct >= AVAILABILITY_TARGET_PCT
    };
  }).sort((a, b) => a.availabilityPct - b.availabilityPct);

  const usedByItem = {};
  transactions.forEach((t) => {
    usedByItem[t.itemName] = (usedByItem[t.itemName] || 0) + t.quantity;
  });
  const burnRate = Object.entries(usedByItem).map(([itemName, used]) => {
    const remaining = (byItem.get(itemName) || []).reduce((sum, b) => sum + b.quantity, 0);
    const startingStock = used + remaining;
    const burnRatePct = startingStock ? Math.round((used / startingStock) * 100) : 0;
    return { itemName, used, remaining, burnRatePct };
  }).sort((a, b) => b.burnRatePct - a.burnRatePct);

  const usedByStation = {};
  transactions.forEach((t) => {
    usedByStation[t.station] = (usedByStation[t.station] || 0) + t.quantity;
  });
  const topConsumingStations = Object.entries(usedByStation)
    .map(([station, totalQuantity]) => ({ station, totalQuantity }))
    .sort((a, b) => b.totalQuantity - a.totalQuantity);

  const serviceLineBreakdown = {};
  Object.keys(SERVICE_LINE_LABELS).forEach((line) => {
    serviceLineBreakdown[line] = { label: SERVICE_LINE_LABELS[line], itemCount: 0, totalStock: 0 };
  });
  byItem.forEach((batches, itemName) => {
    const line = serviceLineFor(itemName);
    if (!serviceLineBreakdown[line]) serviceLineBreakdown[line] = { label: "Unclassified", itemCount: 0, totalStock: 0 };
    serviceLineBreakdown[line].itemCount += 1;
    serviceLineBreakdown[line].totalStock += batches.reduce((sum, b) => sum + b.quantity, 0);
  });

  const orderFillRatePct = fillRateCounter.attempted
    ? Math.round((fillRateCounter.fulfilled / fillRateCounter.attempted) * 100)
    : null;

  return {
    orderFillRatePct,
    fillRateSampleSize: fillRateCounter.attempted,
    availabilityTargetPct: AVAILABILITY_TARGET_PCT,
    itemAvailability,
    burnRate,
    topConsumingStations,
    serviceLineBreakdown
  };
}

// Known-bad keywords for the patient-data guard (FR9, AC8). This is a
// keyword check only, not real PII detection - see README limitations.
const PATIENT_DATA_PATTERN = /patient|\bmrn\b|\bdob\b|\bssn\b|date of birth|medical record/i;

// Refuses medical/clinical guidance requests before they reach Gemini (FR11, AC10).
const CLINICAL_ADVICE_PATTERN = /diagnos|treatment plan|prescri|dosage|clinical advice|medical advice|is (it|this) safe to (give|administer)/i;

// Refuses requests for a specific patient's clinical outcome - the system has
// no ePCR/outcome data source, so it must say so instead of guessing (FR13, AC12).
const OUTCOME_PATTERN = /\boutcome\b|did (he|she|they) (survive|recover|die)|patient.*(survive|recover|die|improve|deteriorat)|prognosis/i;

function computeCaseStats() {
  const categoryCounts = {};
  const itemUsageTotals = {};

  // Rule-based, aggregate-only case-type tag per item (FR12): the commodity's
  // category + scope from the source data (e.g. "Medication (ALS)"). This is
  // a statistical pattern based on which commodities were used, not a
  // diagnosis, and is never tied to an individual patient.
  transactions.forEach((t) => {
    itemUsageTotals[t.itemName] = (itemUsageTotals[t.itemName] || 0) + t.quantity;
    const meta = ITEM_META.get(t.itemName);
    const category = meta ? `${meta.category} (${meta.scope})` : "Uncategorized";
    categoryCounts[category] = (categoryCounts[category] || 0) + 1;
  });

  const flagged = stock.map(withFlags);
  const flagCounts = {
    nearExpiry: flagged.filter((s) => s.nearExpiry).length,
    lowStock: flagged.filter((s) => s.lowStock).length,
    controlled: flagged.filter((s) => s.controlledSubstance).length
  };

  const stockByItem = {};
  stock.forEach((s) => {
    stockByItem[s.itemName] = (stockByItem[s.itemName] || 0) + s.quantity;
  });

  const mostCommonCategory = Object.entries(categoryCounts).sort((a, b) => b[1] - a[1])[0]?.[0] || null;

  return { totalTransactions: transactions.length, categoryCounts, itemUsageTotals, stockByItem, flagCounts, mostCommonCategory };
}

// Cross-station usage-anomaly flag (FR7, rule-based placeholder per TASKS.md).
// A synchronized spike is: the same item used at 2+ stations, totalling at
// least ANOMALY_MIN_TOTAL_QTY units, within a rolling ANOMALY_WINDOW_MINUTES
// window. Flags the pattern only - never asserts a cause (AC6).
const ANOMALY_WINDOW_MINUTES = 15;
const ANOMALY_MIN_STATIONS = 2;
const ANOMALY_MIN_TOTAL_QTY = 3;

function computeCrossStationAnomalies() {
  const windowMs = ANOMALY_WINDOW_MINUTES * 60 * 1000;
  const now = Date.now();
  const recent = transactions.filter((t) => now - new Date(t.timestamp).getTime() <= windowMs);

  const byItem = {};
  recent.forEach((t) => {
    (byItem[t.itemName] ||= []).push(t);
  });

  return Object.entries(byItem)
    .map(([itemName, txs]) => {
      const stations = [...new Set(txs.map((t) => t.station))];
      const totalQuantity = txs.reduce((sum, t) => sum + t.quantity, 0);
      const timestamps = txs.map((t) => new Date(t.timestamp).getTime());
      return {
        itemName,
        stations,
        totalQuantity,
        transactionCount: txs.length,
        windowStart: new Date(Math.min(...timestamps)).toISOString(),
        windowEnd: new Date(Math.max(...timestamps)).toISOString()
      };
    })
    .filter((a) => a.stations.length >= ANOMALY_MIN_STATIONS && a.totalQuantity >= ANOMALY_MIN_TOTAL_QTY);
}

function daysUntil(dateStr) {
  const today = new Date("2026-07-15T00:00:00Z");
  const target = new Date(`${dateStr}T00:00:00Z`);
  return Math.round((target - today) / (1000 * 60 * 60 * 24));
}

function withFlags(batch) {
  const daysLeft = daysUntil(batch.expiry);
  return {
    ...batch,
    nearExpiry: daysLeft <= NEAR_EXPIRY_DAYS,
    daysUntilExpiry: daysLeft,
    lowStock: batch.quantity <= LOW_STOCK_THRESHOLD
  };
}

function buildDashboardContext() {
  const stockLines = stock.map(withFlags).map((s) => {
    const tags = [
      s.controlledSubstance ? "CONTROLLED" : null,
      s.nearExpiry ? `NEAR-EXPIRY in ${s.daysUntilExpiry}d` : null,
      s.lowStock ? "LOW-STOCK" : null
    ].filter(Boolean).join(", ");
    return `- ${s.station} | ${s.itemName} | batch ${s.batch} | qty ${s.quantity} | expires ${s.expiry}${tags ? ` [${tags}]` : ""}`;
  }).join("\n");

  const usageByKey = {};
  transactions.forEach((t) => {
    const key = `${t.station} | ${t.itemName}`;
    usageByKey[key] = (usageByKey[key] || 0) + t.quantity;
  });
  const usageLines = Object.entries(usageByKey)
    .map(([key, qty]) => `- ${key}: ${qty} units used this session`)
    .join("\n") || "- No usage logged yet this session.";

  const anomalies = computeCrossStationAnomalies();
  const anomalyLines = anomalies.length
    ? anomalies.map((a) => `- ${a.itemName}: ${a.totalQuantity} units across ${a.stations.join(", ")} between ${a.windowStart} and ${a.windowEnd} (pattern flagged, cause not asserted)`).join("\n")
    : "- No cross-station usage anomaly flagged in the current window.";

  return `Current aggregate stock:\n${stockLines}\n\nUsage this session (trend signal):\n${usageLines}\n\nCross-station usage anomalies (FR7):\n${anomalyLines}`;
}

app.get("/api/dashboard", (req, res) => {
  res.json({ stock: stock.map(withFlags), transactionCount: transactions.length });
});

app.get("/api/case-stats", (req, res) => {
  res.json(computeCaseStats());
});

app.get("/api/anomalies", (req, res) => {
  res.json({ anomalies: computeCrossStationAnomalies(), windowMinutes: ANOMALY_WINDOW_MINUTES });
});

app.get("/api/supply-metrics", (req, res) => {
  res.json(computeSupplyMetrics());
});

app.get("/api/items", (req, res) => {
  const items = [...ITEM_META.entries()]
    .map(([itemName, meta]) => ({ itemName, controlledSubstance: meta.controlledSubstance }))
    .sort((a, b) => a.itemName.localeCompare(b.itemName));
  res.json({ items });
});

app.get("/api/stations", (req, res) => {
  const stations = [...new Set(stock.map((s) => s.station))].sort();
  res.json({ stations });
});

// Renders the same data shown on the Statistics tab as a downloadable PDF.
// caseAnalysisText is passed in from the client (the text already on screen,
// if the coordinator ran the AI analysis) so the PDF matches what they saw
// rather than triggering a second, possibly different, Gemini call.
app.post("/api/report/pdf", (req, res) => {
  const { caseAnalysisText } = req.body || {};
  const flaggedStock = stock.map(withFlags);
  const stats = computeCaseStats();
  const anomalies = computeCrossStationAnomalies();

  res.setHeader("Content-Type", "application/pdf");
  res.setHeader("Content-Disposition", `attachment; filename="sheshamedics-report-${Date.now()}.pdf"`);

  const doc = new PDFDocument({ margin: 50 });
  doc.pipe(res);

  doc.fontSize(20).fillColor("#d81f26").text("SheshaMedics Stock Report");
  doc.fontSize(10).fillColor("#5c5c5c").text(`Generated ${new Date().toLocaleString()}`);
  doc.moveDown();

  doc.fontSize(14).fillColor("#1a1a1a").text("Current Stock");
  doc.moveDown(0.3);
  flaggedStock.forEach((s) => {
    const flags = [
      s.controlledSubstance ? "controlled" : null,
      s.nearExpiry ? `near-expiry (${s.daysUntilExpiry}d)` : null,
      s.lowStock ? "low stock" : null
    ].filter(Boolean).join(", ") || "-";
    doc.fontSize(10).fillColor("#1a1a1a").text(`${s.station} | ${s.itemName} | batch ${s.batch} | qty ${s.quantity} | ${flags}`);
  });
  doc.moveDown();

  doc.fontSize(14).text("Statistics");
  doc.moveDown(0.2);
  doc.fontSize(10);
  doc.text(`Transactions logged: ${stats.totalTransactions}`);
  doc.text(`Most common case type: ${stats.mostCommonCategory || "-"}`);
  doc.text(`Near-expiry batches: ${stats.flagCounts.nearExpiry}`);
  doc.text(`Low-stock batches: ${stats.flagCounts.lowStock}`);
  doc.moveDown(0.4);
  doc.text("Case-type mix (this session):");
  const categoryEntries = Object.entries(stats.categoryCounts);
  if (categoryEntries.length === 0) {
    doc.text("  - No data yet.");
  } else {
    categoryEntries.forEach(([category, count]) => doc.text(`  - ${category}: ${count}`));
  }
  doc.moveDown();

  doc.fontSize(14).text("Cross-Station Usage Anomalies (FR7)");
  doc.fontSize(10).moveDown(0.2);
  if (anomalies.length === 0) {
    doc.text("No cross-station usage anomaly flagged in the current window.");
  } else {
    anomalies.forEach((a) => doc.text(`${a.itemName}: ${a.totalQuantity} units across ${a.stations.join(", ")} (${a.windowStart} to ${a.windowEnd}) - pattern flagged, cause not asserted.`));
  }

  if (caseAnalysisText) {
    doc.moveDown();
    doc.fontSize(14).fillColor("#1a1a1a").text("AI Case-Mix Analysis (advisory only)");
    doc.fontSize(10).moveDown(0.2).text(caseAnalysisText);
  }

  doc.end();
});

app.post("/api/log-usage", (req, res) => {
  const { station, itemName, quantity, jobRef, confirmedBy1, confirmedBy2 } = req.body || {};

  if (!station || !itemName || !Number.isFinite(quantity) || quantity <= 0) {
    return res.status(400).json({ error: "station, itemName, and a positive quantity are required." });
  }

  if (PATIENT_DATA_PATTERN.test(String(itemName)) || PATIENT_DATA_PATTERN.test(String(jobRef || ""))) {
    return res.status(400).json({ error: "Request rejected: field looks like patient-identifiable data. Use an opaque job/incident reference instead." });
  }

  // Derived server-side from ITEM_META, not trusted from the client - a
  // client can't bypass the two-person gate by sending controlledSubstance:false.
  const controlledSubstance = ITEM_META.get(itemName)?.controlledSubstance || false;

  if (controlledSubstance) {
    const first = String(confirmedBy1 || "").trim();
    const second = String(confirmedBy2 || "").trim();
    if (!first || !second || first.toLowerCase() === second.toLowerCase()) {
      return res.status(400).json({ error: "Controlled substances require two different confirming staff members before logging is accepted." });
    }
  }

  // First-expired-first-out: pick the earliest-expiring batch with stock (FR5).
  const candidates = stock
    .filter((b) => b.station === station && b.itemName === itemName && b.quantity > 0)
    .sort((a, b) => new Date(a.expiry) - new Date(b.expiry));

  if (candidates.length === 0) {
    fillRateCounter.attempted += 1;
    return res.status(400).json({ error: `No stock found for ${itemName} at ${station}.` });
  }

  const batch = candidates[0];
  if (batch.quantity < quantity) {
    fillRateCounter.attempted += 1;
    return res.status(400).json({ error: `Only ${batch.quantity} units of batch ${batch.batch} remain.` });
  }

  fillRateCounter.attempted += 1;
  fillRateCounter.fulfilled += 1;
  batch.quantity -= quantity;

  const transaction = {
    id: `tx${transactions.length + 1}`,
    timestamp: new Date().toISOString(),
    station,
    itemName,
    batchUsed: batch.batch,
    quantity,
    jobRef: jobRef || null,
    controlledSubstance: Boolean(controlledSubstance),
    confirmedBy1: controlledSubstance ? confirmedBy1 : null,
    confirmedBy2: controlledSubstance ? confirmedBy2 : null
  };
  transactions.push(transaction);
  console.log("Logged transaction:", transaction);

  res.json({ transaction, batch: withFlags(batch) });
});

app.post("/api/explain", async (req, res) => {
  try {
    const { itemName, station, context } = req.body || {};
    if (!itemName || !context) {
      return res.status(400).json({ error: "itemName and context are required." });
    }

    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      return res.json({
        text: `Offline fallback: set GEMINI_API_KEY to call Gemini. This mock response proves the UI and proxy route work. (Flag: ${itemName} at ${station || "unknown station"} - ${context})`
      });
    }

    const genAI = new GoogleGenerativeAI(apiKey);
    const modelName = process.env.GEMINI_MODEL || "gemini-3.5-flash";
    const model = genAI.getGenerativeModel({ model: modelName });

    const result = await model.generateContent([
      "You are Rujira, the SheshaMedics Advisor - a cautious EMS logistics prototype. You only see already-flagged, aggregate stock data - never raw controlled-substance chain-of-custody records or patient data. Draft a short plain-language likely cause and a safe advisory next step for a logistics coordinator to review. Never assert a final redistribution, reorder, or dispatch decision - phrase it as a suggestion for a human to approve. Never give medical or clinical advice. Always include one sentence stating the limitation of this analysis.",
      `Flagged item: ${itemName} at ${station || "unspecified station"}. Context: ${context}`
    ]);

    res.json({ text: result.response.text() });
  } catch (error) {
    res.status(500).json({ error: String(error?.message || error) });
  }
});

app.post("/api/chat", async (req, res) => {
  try {
    const message = String(req.body?.message || "").trim().slice(0, 1200);
    if (!message) {
      return res.status(400).json({ error: "message is required." });
    }

    if (PATIENT_DATA_PATTERN.test(message)) {
      return res.json({
        text: "I can't help with that - this chat only discusses aggregate stock and usage trends, never patient-identifiable information. Try asking about a station, item, or trend instead."
      });
    }
    if (CLINICAL_ADVICE_PATTERN.test(message)) {
      return res.json({
        text: "I can't give medical or clinical advice - I only analyze aggregate stock and logistics trends. Try asking about stockout risk, expiry, or redistribution instead."
      });
    }
    if (OUTCOME_PATTERN.test(message)) {
      return res.json({
        text: "I don't have that information - this system tracks commodity stock only, with no ePCR or clinical outcome data source, so I can't say what happened to any patient. I can tell you about stock levels, usage trends, or case-type mix instead."
      });
    }

    const context = buildDashboardContext();
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      return res.json({
        text: `Offline fallback: set GEMINI_API_KEY to call Gemini. This mock response proves the chat UI and proxy route work.\n\n${context}`
      });
    }

    const genAI = new GoogleGenerativeAI(apiKey);
    const modelName = process.env.GEMINI_MODEL || "gemini-3.5-flash";
    const model = genAI.getGenerativeModel({ model: modelName });

    const result = await model.generateContent([
      "You are Rujira, the SheshaMedics Advisor - a cautious EMS logistics prototype. You only see the aggregate stock and usage-trend summary provided below - never raw controlled-substance chain-of-custody records or patient data. Analyze trends, stockout risk, and expiry across stations, and suggest safe advisory next steps (e.g. redistribution) for a logistics coordinator to review. Never assert a final redistribution, reorder, or dispatch decision - phrase it as a suggestion for a human to approve. Never give medical or clinical advice, and never speculate about individual patients or staff. Answer in-scope questions directly and plainly - don't append a limitation/disclaimer caveat unless the question itself is actually outside what this data can answer.",
      `Dashboard context:\n${context}`,
      `Coordinator question: ${message}`
    ]);

    res.json({ text: result.response.text() });
  } catch (error) {
    res.status(500).json({ error: String(error?.message || error) });
  }
});

app.post("/api/case-analysis", async (req, res) => {
  try {
    const stats = computeCaseStats();
    const categoryLines = Object.entries(stats.categoryCounts)
      .map(([category, count]) => `- ${category}: ${count} transaction(s)`)
      .join("\n") || "- No transactions logged yet this session.";
    const flagLine = `Flags: ${stats.flagCounts.nearExpiry} near-expiry batch(es), ${stats.flagCounts.lowStock} low-stock batch(es), ${stats.flagCounts.controlled} controlled-substance batch(es).`;
    const statsText = `Case-type mix (statistical pattern from commodities used, not a diagnosis):\n${categoryLines}\n\n${flagLine}\n\nTotal transactions this session: ${stats.totalTransactions}.`;

    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      return res.json({
        text: `Offline fallback: set GEMINI_API_KEY to call Gemini. This mock response proves the UI and proxy route work.\n\n${statsText}\n\nLimitation: this system has no ePCR or clinical outcome data, so it cannot report what happened to any patient - only stock and case-type-mix trends.`
      });
    }

    const genAI = new GoogleGenerativeAI(apiKey);
    const modelName = process.env.GEMINI_MODEL || "gemini-3.5-flash";
    const model = genAI.getGenerativeModel({ model: modelName });

    const result = await model.generateContent([
      "You are Rujira, the SheshaMedics Advisor - a cautious EMS logistics prototype. You only see the aggregate case-type mix and stock-flag counts below, computed from a rule-based mapping of which commodities were used together - never raw patient or clinical records. Summarize the case-type trend in plain language and give an OPERATIONAL analysis only: whether stock demand for that case-type mix was met, and whether redistribution or restocking is advisable. You have no ePCR or clinical outcome data - you must explicitly state that you cannot report what happened to any patient (survival, recovery, deterioration) rather than guessing or implying one. Never give medical or clinical advice. Always include one sentence stating the limitation of this analysis.",
      statsText
    ]);

    res.json({ text: result.response.text() });
  } catch (error) {
    res.status(500).json({ error: String(error?.message || error) });
  }
});

app.listen(3000, () => {
  console.log("SheshaMedics skeleton running at http://localhost:3000");
});
