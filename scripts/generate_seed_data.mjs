// Regenerates data/ems_commodity_stock_test_data.csv for the current base-station
// list. Uses a seeded PRNG so re-running this script (e.g. after editing the
// station list) produces stable, reviewable output instead of reshuffling on
// every run. Run with: node scripts/generate_seed_data.mjs
import fs from "node:fs";

// Fixed seed -> deterministic output. Mulberry32 is a small, dependency-free PRNG.
function mulberry32(seed) {
  return function () {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rand = mulberry32(20260715);
const randInt = (min, max) => Math.floor(rand() * (max - min + 1)) + min;
const pick = (arr) => arr[Math.floor(rand() * arr.length)];

// The 51 commodities tracked by this prototype, unchanged from the original
// seed data - only the station list below is new.
const COMMODITIES = [
  ["C001", "Adenosine 6mg/2mL", "Medication", "BLS", "N", "unit"],
  ["C002", "Amiodarone 150mg/3mL", "Medication", "BLS", "N", "unit"],
  ["C003", "Atropine Sulfate 1mg/10mL", "Medication", "BLS", "N", "unit"],
  ["C004", "Calcium Chloride 10%", "Medication", "BLS", "N", "unit"],
  ["C005", "Dextrose 10% (D10W) 250mL", "Medication", "BLS", "N", "unit"],
  ["C006", "Dextrose 50% (D50W) 25g", "Medication", "BLS", "N", "unit"],
  ["C007", "Diphenhydramine 50mg/mL", "Medication", "BLS", "N", "unit"],
  ["C008", "Epinephrine 1:1,000 1mg/mL", "Medication", "BLS", "N", "unit"],
  ["C009", "Epinephrine 1:10,000 1mg/10mL", "Medication", "BLS", "N", "unit"],
  ["C010", "Etomidate 20mg/10mL", "Medication", "BLS", "N", "unit"],
  ["C011", "Fentanyl Citrate 100mcg/2mL", "Medication", "ALS", "Y", "unit"],
  ["C012", "Glucagon 1mg", "Medication", "BLS", "N", "unit"],
  ["C013", "Ketamine 500mg/5mL", "Medication", "ALS", "Y", "unit"],
  ["C014", "Lidocaine 100mg/5mL (cardiac)", "Medication", "BLS", "N", "unit"],
  ["C015", "Magnesium Sulfate 2g/5mL", "Medication", "BLS", "N", "unit"],
  ["C016", "Methylprednisolone 125mg", "Medication", "BLS", "N", "unit"],
  ["C017", "Midazolam 5mg/mL", "Medication", "ALS", "Y", "unit"],
  ["C018", "Morphine Sulfate 10mg/mL", "Medication", "ALS", "Y", "unit"],
  ["C019", "Naloxone 0.4mg/mL", "Medication", "BLS", "N", "unit"],
  ["C020", "Nitroglycerin 0.4mg SL", "Medication", "BLS", "N", "unit"],
  ["C021", "Norepinephrine 4mg/4mL", "Medication", "BLS", "N", "unit"],
  ["C022", "Ondansetron 4mg/2mL", "Medication", "BLS", "N", "unit"],
  ["C023", "Rocuronium 50mg/5mL", "Medication", "BLS", "N", "unit"],
  ["C024", "Sodium Bicarbonate 8.4% 50mEq", "Medication", "BLS", "N", "unit"],
  ["C025", "Succinylcholine 200mg/10mL", "Medication", "BLS", "N", "unit"],
  ["C026", "Tranexamic Acid (TXA) 1g/10mL", "Medication", "BLS", "N", "unit"],
  ["C027", "Vasopressin 20 units/mL", "Medication", "BLS", "N", "unit"],
  ["C028", "Verapamil 5mg/2mL", "Medication", "BLS", "N", "unit"],
  ["C029", "Diltiazem 25mg/5mL", "Medication", "BLS", "N", "unit"],
  ["C030", "Hydroxocobalamin (Cyanokit) 5g", "Medication", "BLS", "N", "unit"],
  ["C031", "Aspirin 325mg (chewable)", "Medication", "BLS", "N", "unit"],
  ["C032", "Albuterol 2.5mg/3mL Nebule", "Medication", "BLS", "N", "unit"],
  ["C033", "Ipratropium Bromide 0.5mg/2.5mL", "Medication", "BLS", "N", "unit"],
  ["C034", "Activated Charcoal 50g", "Medication", "BLS", "N", "unit"],
  ["C035", "Oral Glucose Gel 15g", "Medication", "BLS", "N", "unit"],
  ["C036", "Normal Saline 0.9% 1000mL", "Medication", "BLS", "N", "unit"],
  ["C037", "Lactated Ringer's 1000mL", "Medication", "BLS", "N", "unit"],
  ["C038", "IV Catheter 18G", "Medication", "BLS", "N", "unit"],
  ["C039", "IV Catheter 20G", "Medication", "BLS", "N", "unit"],
  ["C040", "IV Administration Set", "Medication", "BLS", "N", "unit"],
  ["C041", "Trauma Dressing 5x9in", "Medication", "BLS", "N", "unit"],
  ["C042", "Combat Application Tourniquet (CAT)", "Medication", "BLS", "N", "unit"],
  ["C043", "Cervical Collar (Adult)", "Medication", "BLS", "N", "unit"],
  ["C044", "Defibrillator Pads (Adult)", "Medication", "BLS", "N", "unit"],
  ["C045", "Oxygen Cylinder D-size", "Medication", "BLS", "N", "unit"],
  ["C046", "Nasal Cannula", "Medication", "BLS", "N", "unit"],
  ["C047", "Non-Rebreather Mask", "Medication", "BLS", "N", "unit"],
  ["C048", "Supraglottic Airway (i-gel) Size 4", "Medication", "BLS", "N", "unit"],
  ["C049", "Endotracheal Tube 7.5mm", "Medication", "BLS", "N", "unit"],
  ["C050", "Sterile Gauze 4x4in", "Medication", "BLS", "N", "unit"],
  ["C051", "Nitrile Exam Gloves (box)", "Medication", "BLS", "N", "unit"]
];

export const STATION_NAMES = [
  "Manzini", "Mbabane", "Ezulwini", "Mpaka", "Mshinande", "Matata", "Ngwenya",
  "Malkerns", "Mankayane", "Piggs Peak", "Nhlangano", "Nkhaba", "Buhleni",
  "Siphofaneni", "Hlathikhulu", "Rockhill", "Dumako"
];

const TODAY = new Date("2026-07-15T00:00:00Z");
const NEAR_EXPIRY_DAYS = 30;
const LOW_STOCK_THRESHOLD = 5;

function randomBatchLot() {
  const digits = randInt(10000, 99999);
  const suffix = pick(["A", "B", "C", "D", "E", "F"]);
  return `LOT-${digits}${suffix}`;
}

function randomExpiry() {
  // ~15% of batches land in the near-expiry window so the dashboard's
  // near-expiry flag is demonstrable out of the box, same as the original data.
  const daysOut = rand() < 0.15 ? randInt(3, NEAR_EXPIRY_DAYS - 1) : randInt(45, 900);
  const date = new Date(TODAY.getTime() + daysOut * 86400000);
  return { expiryDate: date.toISOString().slice(0, 10), daysToExpiry: daysOut };
}

function statusFor(quantity, daysToExpiry) {
  if (quantity <= LOW_STOCK_THRESHOLD) return "low";
  if (daysToExpiry <= NEAR_EXPIRY_DAYS) return "near_expiry";
  return "ok";
}

const rows = [];
rows.push([
  "commodity_id", "commodity_name", "category", "scope", "controlled_substance", "unit",
  "base_station_id", "base_station_name", "par_level", "quantity_on_hand",
  "quantity_used_last_7_days", "batch_lot_number", "expiry_date", "days_to_expiry",
  "last_restock_date", "status"
]);

STATION_NAMES.forEach((stationName, stationIndex) => {
  const stationId = `BS-${String(stationIndex + 1).padStart(2, "0")}`;
  COMMODITIES.forEach(([id, name, category, scope, controlled, unit]) => {
    const quantity = randInt(0, 25);
    const { expiryDate, daysToExpiry } = randomExpiry();
    rows.push([
      id, name, category, scope, controlled, unit,
      stationId, stationName, "", quantity, "",
      randomBatchLot(), expiryDate, daysToExpiry, "",
      statusFor(quantity, daysToExpiry)
    ]);
  });
});

const csv = rows.map((row) => row.map((cell) => {
  const value = String(cell);
  return /[",\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
}).join(",")).join("\n") + "\n";

const outPath = new URL("../data/ems_commodity_stock_test_data.csv", import.meta.url);
fs.writeFileSync(outPath, csv, "utf8");
console.log(`Wrote ${rows.length - 1} rows for ${STATION_NAMES.length} stations to ${outPath.pathname}`);
