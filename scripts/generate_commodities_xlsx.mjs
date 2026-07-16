// Generates data/commodities.xlsx: one row per commodity (from the CSV seed
// data) with an auto-generated QR code image embedded per row, encoding a
// SHESHAMEDICS:<commodity_id> payload. Also writes the same QR codes as
// standalone PNGs to public/images/qr/<commodity_id>.png for printing or
// reuse. Run with: node scripts/generate_commodities_xlsx.mjs
import fs from "node:fs";
import path from "node:path";
import { parse } from "csv-parse/sync";
import QRCode from "qrcode";
import ExcelJS from "exceljs";

const csvPath = new URL("../data/ems_commodity_stock_test_data.csv", import.meta.url);
const qrDir = new URL("../public/images/qr/", import.meta.url);
const xlsxPath = new URL("../data/commodities.xlsx", import.meta.url);

fs.mkdirSync(qrDir, { recursive: true });

const csvContent = fs.readFileSync(csvPath, "utf8");
const rows = parse(csvContent, { columns: true, skip_empty_lines: true });

const commodities = new Map();
rows.forEach((row) => {
  if (!commodities.has(row.commodity_id)) {
    commodities.set(row.commodity_id, {
      id: row.commodity_id,
      name: row.commodity_name,
      category: row.category,
      scope: row.scope,
      controlled: row.controlled_substance === "Y",
      unit: row.unit
    });
  }
});

const workbook = new ExcelJS.Workbook();
const sheet = workbook.addWorksheet("Commodities");
sheet.columns = [
  { header: "Commodity ID", key: "id", width: 14 },
  { header: "Name", key: "name", width: 36 },
  { header: "Category", key: "category", width: 14 },
  { header: "Scope", key: "scope", width: 10 },
  { header: "Controlled Substance", key: "controlled", width: 18 },
  { header: "Unit", key: "unit", width: 10 },
  { header: "QR Code", key: "qr", width: 16 }
];
sheet.getRow(1).font = { bold: true };

let rowIndex = 2;
for (const commodity of commodities.values()) {
  const qrPayload = `SHESHAMEDICS:${commodity.id}`;
  const pngBuffer = await QRCode.toBuffer(qrPayload, { width: 160, margin: 1 });

  fs.writeFileSync(new URL(`${commodity.id}.png`, qrDir), pngBuffer);

  sheet.addRow({
    id: commodity.id,
    name: commodity.name,
    category: commodity.category,
    scope: commodity.scope,
    controlled: commodity.controlled ? "Y" : "N",
    unit: commodity.unit
  });

  const imageId = workbook.addImage({ buffer: pngBuffer, extension: "png" });
  sheet.addImage(imageId, {
    tl: { col: 6, row: rowIndex - 1 },
    ext: { width: 60, height: 60 }
  });
  sheet.getRow(rowIndex).height = 46;
  rowIndex += 1;
}

await workbook.xlsx.writeFile(xlsxPath.pathname.replace(/^\/([A-Za-z]:)/, "$1"));
console.log(`Wrote ${commodities.size} commodities to ${xlsxPath.pathname} and QR PNGs to ${qrDir.pathname}`);
