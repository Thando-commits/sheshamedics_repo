const tabButtons = Array.from(document.querySelectorAll(".tab-btn"));
const tabPanels = Array.from(document.querySelectorAll(".tab-panel"));
const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

function activateTab(name) {
  const nextPanel = tabPanels.find((panel) => panel.dataset.panel === name);
  const currentPanel = tabPanels.find((panel) => panel.classList.contains("is-active"));
  if (!nextPanel || nextPanel === currentPanel) return;

  tabButtons.forEach((btn) => btn.setAttribute("aria-selected", String(btn.dataset.tab === name)));
  if (name === "stats" && typeof ensureHeatmapPaginated === "function") ensureHeatmapPaginated();

  const showNext = () => {
    nextPanel.hidden = false;
    nextPanel.classList.add("is-active");
    if (!prefersReducedMotion) {
      nextPanel.classList.add("is-entering");
      nextPanel.addEventListener("animationend", () => nextPanel.classList.remove("is-entering"), { once: true });
    }
  };

  if (!currentPanel) {
    showNext();
    return;
  }

  if (prefersReducedMotion) {
    currentPanel.classList.remove("is-active");
    currentPanel.hidden = true;
    showNext();
    return;
  }

  currentPanel.classList.add("is-leaving");
  currentPanel.addEventListener("animationend", () => {
    currentPanel.classList.remove("is-active", "is-leaving");
    currentPanel.hidden = true;
    showNext();
  }, { once: true });
}

tabButtons.forEach((btn) => {
  btn.addEventListener("click", () => activateTab(btn.dataset.tab));
});

// Generic pager: renders one page of `items` at a time via `renderPage`,
// with Prev/Next controls in `container` and a directional slide transition
// applied to `transitionEl` on every page change.
function createPaginator({ items, pageSize, container, renderPage, transitionEl }) {
  let page = 0;
  const totalPages = Math.max(1, Math.ceil(items.length / pageSize));

  function renderControls() {
    if (totalPages <= 1) {
      container.innerHTML = "";
      return;
    }
    container.innerHTML = `
      <button type="button" class="page-btn" data-dir="prev" ${page === 0 ? "disabled" : ""}>&larr; Prev</button>
      <span class="page-indicator">Page ${page + 1} of ${totalPages}</span>
      <button type="button" class="page-btn" data-dir="next" ${page === totalPages - 1 ? "disabled" : ""}>Next &rarr;</button>
    `;
    container.querySelector('[data-dir="prev"]')?.addEventListener("click", () => goTo(page - 1));
    container.querySelector('[data-dir="next"]')?.addEventListener("click", () => goTo(page + 1));
  }

  function goTo(nextPage) {
    if (nextPage < 0 || nextPage >= totalPages || nextPage === page) return;
    const direction = nextPage > page ? "next" : "prev";
    page = nextPage;

    if (transitionEl && !prefersReducedMotion) {
      transitionEl.classList.remove("page-slide-next", "page-slide-prev");
      void transitionEl.offsetWidth;
      transitionEl.classList.add(direction === "next" ? "page-slide-next" : "page-slide-prev");
    }
    renderPage(items.slice(page * pageSize, page * pageSize + pageSize));
    renderControls();
  }

  renderPage(items.slice(0, pageSize));
  renderControls();
  return { goTo, currentPage: () => page };
}

// Estimates how many rows fit below `el`'s current position without the
// page needing to scroll vertically, given an average row height.
function computeRowsPerPage(el, rowHeightPx, reserveBottomPx) {
  const top = el.getBoundingClientRect().top;
  const available = window.innerHeight - top - reserveBottomPx;
  return Math.max(5, Math.floor(available / rowHeightPx));
}

const tbody = document.getElementById("stock-body");

function flagBadges(row) {
  const badges = [];
  if (row.controlledSubstance) badges.push('<span class="flag controlled">controlled</span>');
  if (row.nearExpiry) badges.push(`<span class="flag expiry">near-expiry (${row.daysUntilExpiry}d)</span>`);
  if (row.lowStock) badges.push('<span class="flag low">low stock</span>');
  return badges.join(" ") || "-";
}

async function explain(row, outputEl) {
  outputEl.textContent = "Thinking...";
  const context = `Station ${row.station} has ${row.quantity} units of batch ${row.batch} (expires ${row.expiry}). ` +
    `${row.nearExpiry ? "This batch is near expiry. " : ""}${row.lowStock ? "This is low stock. " : ""}`;
  try {
    const response = await fetch("/api/explain", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ itemName: row.itemName, station: row.station, context })
    });
    const data = await response.json();
    outputEl.textContent = data.text || data.error || "No response.";
  } catch (error) {
    outputEl.textContent = "Network error calling /api/explain.";
  }
}

function renderStockRows(rows) {
  tbody.innerHTML = "";
  rows.forEach((row) => {
    const tr = document.createElement("tr");
    tr.innerHTML = `
      <td>${row.station}</td>
      <td>${row.itemName}</td>
      <td>${row.batch}</td>
      <td>${row.quantity}</td>
      <td>${flagBadges(row)}</td>
      <td><button class="explain-btn" type="button">Explain</button></td>
    `;
    const button = tr.querySelector("button");
    const outputRow = document.createElement("tr");
    const outputCell = document.createElement("td");
    outputCell.colSpan = 6;
    outputCell.className = "explain-output";
    outputRow.appendChild(outputCell);
    outputRow.classList.add("hidden");

    button.addEventListener("click", () => {
      outputRow.classList.remove("hidden");
      explain(row, outputCell);
    });

    tbody.appendChild(tr);
    tbody.appendChild(outputRow);
  });
}

async function loadDashboard() {
  const response = await fetch("/api/dashboard");
  const data = await response.json();

  const wrap = document.getElementById("stock-table-wrap");
  const pageSize = computeRowsPerPage(wrap, 33, 170);
  createPaginator({
    items: data.stock,
    pageSize,
    container: document.getElementById("stock-pagination"),
    renderPage: renderStockRows,
    transitionEl: wrap
  });

  const belowThreshold = data.stock.filter((s) => s.belowRefillThreshold).length;
  if (belowThreshold > 0) {
    showToast(`${belowThreshold} station item${belowThreshold === 1 ? "" : "s"} at or below the low-stock threshold. See the Stock tab.`, {
      actionLabel: "View Stock",
      onAction: () => activateTab("stock")
    });
  }
}

loadDashboard();

async function restockRow(id) {
  await fetch("/api/restock", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ id })
  });
}

function ambulanceStatusBadge(row) {
  if (!row.belowRefillThreshold) return '<span class="flag ok-flag">healthy</span>';
  return '<span class="flag low">refill needed</span>';
}

function renderAmbulanceRows(rows) {
  const tbody = document.getElementById("ambulance-body");
  tbody.innerHTML = "";
  rows.forEach((row) => {
    const tr = document.createElement("tr");
    tr.innerHTML = `
      <td>${row.station}</td>
      <td>${row.locationLabel.split("— ")[1] || row.locationLabel}</td>
      <td>${row.itemName}</td>
      <td>${row.quantity} / ${row.startingQuantity}</td>
      <td>${ambulanceStatusBadge(row)}</td>
      <td>${row.belowRefillThreshold ? '<button type="button" class="explain-btn refill-row-btn">Refill</button>' : ""}</td>
    `;
    const refillBtn = tr.querySelector(".refill-row-btn");
    if (refillBtn) {
      refillBtn.addEventListener("click", async () => {
        refillBtn.disabled = true;
        await restockRow(row.id);
        row.quantity = row.startingQuantity;
        row.belowRefillThreshold = false;
        tr.children[3].textContent = `${row.quantity} / ${row.startingQuantity}`;
        tr.children[4].innerHTML = ambulanceStatusBadge(row);
        tr.children[5].innerHTML = "";
      });
    }
    tbody.appendChild(tr);
  });
}

async function loadAmbulanceStock() {
  const response = await fetch("/api/ambulance-stock");
  const data = await response.json();

  const wrap = document.getElementById("ambulance-table-wrap");
  const pageSize = computeRowsPerPage(wrap, 33, 220);
  createPaginator({
    items: data.stock,
    pageSize,
    container: document.getElementById("ambulance-pagination"),
    renderPage: renderAmbulanceRows,
    transitionEl: wrap
  });

  const belowThreshold = data.stock.filter((s) => s.belowRefillThreshold).length;
  if (belowThreshold > 0) {
    showToast(`${belowThreshold} ambulance item${belowThreshold === 1 ? "" : "s"} at or below ${data.refillThresholdPct}% of starting stock. See the Ambulances tab.`, {
      actionLabel: "View Ambulances",
      onAction: () => activateTab("ambulances")
    });
  }
}

loadAmbulanceStock();

const SVG_NS = "http://www.w3.org/2000/svg";
// A varied palette instead of a single red for every bar, so multi-category
// charts are easier to visually distinguish at a glance.
const CHART_PALETTE = ["#d81f26", "#1a2340", "#e08a2c", "#1a7a34", "#26398a", "#8a5a00", "#7a1418", "#3b8a99"];
const ROW_HEIGHT = 28;
const LABEL_WIDTH = 160;
const CHART_WIDTH = 440;

function renderBarChart(svg, dataObj) {
  const entries = Object.entries(dataObj).sort((a, b) => b[1] - a[1]);
  svg.innerHTML = "";

  if (entries.length === 0) {
    svg.setAttribute("viewBox", `0 0 ${CHART_WIDTH} ${ROW_HEIGHT}`);
    svg.setAttribute("height", ROW_HEIGHT);
    const text = document.createElementNS(SVG_NS, "text");
    text.setAttribute("x", 0);
    text.setAttribute("y", 18);
    text.setAttribute("fill", "#5c5c5c");
    text.setAttribute("font-size", "13");
    text.textContent = "No data yet.";
    svg.appendChild(text);
    return;
  }

  const maxValue = Math.max(...entries.map(([, value]) => value), 1);
  const barAreaWidth = CHART_WIDTH - LABEL_WIDTH - 40;
  const height = entries.length * ROW_HEIGHT;

  svg.setAttribute("viewBox", `0 0 ${CHART_WIDTH} ${height}`);
  svg.setAttribute("width", "100%");
  svg.setAttribute("height", height);

  entries.forEach(([label, value], index) => {
    const y = index * ROW_HEIGHT;
    const barWidth = (value / maxValue) * barAreaWidth;

    const labelText = document.createElementNS(SVG_NS, "text");
    labelText.setAttribute("x", 0);
    labelText.setAttribute("y", y + ROW_HEIGHT / 2 + 4);
    labelText.setAttribute("font-size", "12");
    labelText.setAttribute("fill", "#1a1a1a");
    labelText.textContent = label;
    svg.appendChild(labelText);

    const bar = document.createElementNS(SVG_NS, "rect");
    bar.setAttribute("x", LABEL_WIDTH);
    bar.setAttribute("y", y + 4);
    bar.setAttribute("width", Math.max(barWidth, 2));
    bar.setAttribute("height", ROW_HEIGHT - 10);
    bar.setAttribute("rx", 4);
    bar.setAttribute("fill", CHART_PALETTE[index % CHART_PALETTE.length]);
    svg.appendChild(bar);

    const valueText = document.createElementNS(SVG_NS, "text");
    valueText.setAttribute("x", LABEL_WIDTH + barWidth + 8);
    valueText.setAttribute("y", y + ROW_HEIGHT / 2 + 4);
    valueText.setAttribute("font-size", "12");
    valueText.setAttribute("fill", "#5c5c5c");
    valueText.textContent = value;
    svg.appendChild(valueText);
  });
}

async function loadCaseStats() {
  const response = await fetch("/api/case-stats");
  const stats = await response.json();

  const tiles = document.getElementById("stat-tiles");
  tiles.innerHTML = `
    <div class="stat-tile icon-tile"><span class="tile-icon">📋</span><span class="stat-value">${stats.totalTransactions}</span><span class="stat-label">Transactions logged</span></div>
    <div class="stat-tile icon-tile"><span class="tile-icon">🏷️</span><span class="stat-value">${stats.mostCommonCategory || "-"}</span><span class="stat-label">Most common case type</span></div>
    <div class="stat-tile icon-tile"><span class="tile-icon">⏳</span><span class="stat-value">${stats.flagCounts.nearExpiry}</span><span class="stat-label">Near-expiry batches</span></div>
    <div class="stat-tile icon-tile"><span class="tile-icon">📉</span><span class="stat-value">${stats.flagCounts.lowStock}</span><span class="stat-label">Low-stock batches</span></div>
  `;

  renderBarChart(document.getElementById("stock-chart"), stats.stockByItem);
  renderBarChart(document.getElementById("case-chart"), stats.categoryCounts);
}

loadCaseStats();

async function loadAnomalies() {
  const response = await fetch("/api/anomalies");
  const data = await response.json();
  const list = document.getElementById("anomaly-list");

  if (!data.anomalies.length) {
    list.innerHTML = `<p class="chat-hint">No cross-station usage anomaly flagged in the last ${data.windowMinutes} minutes.</p>`;
    return;
  }

  list.innerHTML = data.anomalies.map((a) => `
    <div class="anomaly-item">
      <strong>${a.itemName}</strong> - ${a.totalQuantity} units across ${a.stations.join(", ")}
      <div class="chat-hint">Window: ${new Date(a.windowStart).toLocaleTimeString()} - ${new Date(a.windowEnd).toLocaleTimeString()} (pattern flagged, cause not asserted)</div>
    </div>
  `).join("");
}

loadAnomalies();

function stockHealthClass(row) {
  if (row.quantity <= 0) return "out";
  if (row.lowStock) return "low";
  return "healthy";
}

let heatmapPaginator = null;
let heatmapSetupDone = false;
let heatmapItems = [];
let heatmapStations = [];
let heatmapByItem = new Map();

function renderHeatmapRows(items) {
  const heatmap = document.getElementById("heatmap");
  const headerCells = heatmapStations.map((s) => `<th>${s.replace(" Station", "")}</th>`).join("");
  const bodyRows = items.map((itemName) => {
    const stationMap = heatmapByItem.get(itemName);
    const cells = heatmapStations.map((station) => {
      const row = stationMap.get(station);
      if (!row) return `<td class="heat-cell none">-</td>`;
      return `<td class="heat-cell ${stockHealthClass(row)}" title="${itemName} @ ${station}: ${row.quantity} units">${row.quantity}</td>`;
    }).join("");
    return `<tr><th class="heat-row-label">${itemName}</th>${cells}</tr>`;
  }).join("");

  heatmap.innerHTML = `
    <table class="heatmap-table">
      <thead><tr><th class="heat-row-label"></th>${headerCells}</tr></thead>
      <tbody>${bodyRows}</tbody>
    </table>
    <div class="heat-legend">
      <span class="heat-legend-item"><span class="heat-swatch out"></span> Stockout</span>
      <span class="heat-legend-item"><span class="heat-swatch low"></span> Low stock</span>
      <span class="heat-legend-item"><span class="heat-swatch healthy"></span> Healthy</span>
    </div>
  `;
}

// The heat map lives in a hidden tab panel at load time, so its viewport
// height can't be measured yet - pagination is (re)computed the first time
// the Statistics tab actually becomes visible.
function ensureHeatmapPaginated() {
  if (heatmapSetupDone || !heatmapItems.length) return;
  heatmapSetupDone = true;
  const heatmap = document.getElementById("heatmap");
  const pageSize = computeRowsPerPage(heatmap, 27, 460);
  heatmapPaginator = createPaginator({
    items: heatmapItems,
    pageSize,
    container: document.getElementById("heatmap-pagination"),
    renderPage: renderHeatmapRows,
    transitionEl: heatmap
  });
}

async function loadHeatmap() {
  const [dashboardRes, stationsRes] = await Promise.all([fetch("/api/dashboard"), fetch("/api/stations")]);
  const dashboardData = await dashboardRes.json();
  const { stations } = await stationsRes.json();
  heatmapStations = stations;

  heatmapByItem = new Map();
  dashboardData.stock.forEach((row) => {
    if (!heatmapByItem.has(row.itemName)) heatmapByItem.set(row.itemName, new Map());
    heatmapByItem.get(row.itemName).set(row.station, row);
  });
  heatmapItems = [...heatmapByItem.keys()].sort((a, b) => a.localeCompare(b));

  if (document.getElementById("panel-stats").classList.contains("is-active")) {
    ensureHeatmapPaginated();
  } else {
    renderHeatmapRows(heatmapItems.slice(0, 10));
  }
}

loadHeatmap();

// Small radial-gauge infographic for percentage-shaped KPIs, in place of a
// flat number. Falls back to a dashed "no data" ring when pct is null.
function gaugeSVG(pct, color) {
  const size = 84;
  const strokeWidth = 9;
  const radius = (size - strokeWidth) / 2;
  const center = size / 2;
  const circumference = 2 * Math.PI * radius;
  const clamped = pct === null ? 0 : Math.max(0, Math.min(100, pct));
  const offset = circumference * (1 - clamped / 100);

  return `
    <svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" class="gauge-svg" role="img" aria-label="${pct === null ? "no data" : clamped + " percent"}">
      <circle cx="${center}" cy="${center}" r="${radius}" fill="none" stroke="#f0d6d6" stroke-width="${strokeWidth}" />
      ${pct === null ? "" : `
        <circle cx="${center}" cy="${center}" r="${radius}" fill="none" stroke="${color}" stroke-width="${strokeWidth}"
          stroke-dasharray="${circumference}" stroke-dashoffset="${offset}" stroke-linecap="round"
          transform="rotate(-90 ${center} ${center})" />
      `}
      <text x="${center}" y="${center + 6}" text-anchor="middle" font-size="18" font-weight="700" fill="${color}">${pct === null ? "-" : Math.round(clamped) + "%"}</text>
    </svg>
  `;
}

// Each ranked list is now a small horizontal-bar chart (label + value on
// top, a proportional colored bar underneath) instead of plain text rows.
function renderRankedList(container, entries, formatValue, emptyText) {
  if (!entries.length) {
    container.innerHTML = `<p class="chat-hint">${emptyText}</p>`;
    return;
  }
  container.innerHTML = entries.map(([label, value, extraClass, pct], index) => `
    <div class="ranked-row">
      <div class="ranked-row-top">
        <span class="ranked-label">${label}</span>
        <span class="ranked-value ${extraClass || ""}">${formatValue(value)}</span>
      </div>
      <div class="ranked-bar-track">
        <div class="ranked-bar-fill" style="width:${Math.max(2, Math.min(100, pct || 0))}%; background:${CHART_PALETTE[index % CHART_PALETTE.length]}"></div>
      </div>
    </div>
  `).join("");
}

async function loadSupplyMetrics() {
  const response = await fetch("/api/supply-metrics");
  const metrics = await response.json();

  const itemsMeetingTarget = metrics.itemAvailability.filter((i) => i.meetsTarget).length;
  const totalItems = metrics.itemAvailability.length;
  const topBurn = metrics.burnRate[0];

  const availabilityPct = totalItems ? Math.round((itemsMeetingTarget / totalItems) * 100) : null;

  document.getElementById("supply-kpi-tiles").innerHTML = `
    <div class="stat-tile infographic">
      ${gaugeSVG(metrics.orderFillRatePct, "#d81f26")}
      <span class="stat-label">Order fill rate${metrics.fillRateSampleSize ? ` (${metrics.fillRateSampleSize} attempts)` : ""}</span>
    </div>
    <div class="stat-tile infographic">
      ${gaugeSVG(availabilityPct, "#1a2340")}
      <span class="stat-label">${itemsMeetingTarget}/${totalItems} items meeting ${metrics.availabilityTargetPct}% availability target</span>
    </div>
    <div class="stat-tile infographic">
      ${gaugeSVG(topBurn ? topBurn.burnRatePct : null, "#8a5a00")}
      <span class="stat-label">${topBurn ? `Highest burn rate — ${topBurn.itemName}` : "Highest burn rate (no usage yet)"}</span>
    </div>
  `;

  const SERVICE_LINE_ICONS = { BAA: "🩹", ILS: "💉", ALS: "🚑", ECP: "⚕️" };
  document.getElementById("service-line-tiles").innerHTML = ["BAA", "ILS", "ALS", "ECP"].map((line) => {
    const entry = metrics.serviceLineBreakdown[line] || { label: line, itemCount: 0, totalStock: 0 };
    return `
      <div class="stat-tile icon-tile">
        <span class="tile-icon">${SERVICE_LINE_ICONS[line] || "📦"}</span>
        <span class="stat-value">${entry.itemCount}</span>
        <span class="stat-label">${line} — ${entry.label} (${entry.totalStock} units on hand)</span>
      </div>
    `;
  }).join("");

  const belowTarget = metrics.itemAvailability.filter((i) => !i.meetsTarget);
  const availabilityEntries = (belowTarget.length ? belowTarget : metrics.itemAvailability.slice(0, 10))
    .map((i) => [i.itemName, i, i.meetsTarget ? "ok" : "warn", i.availabilityPct]);
  renderRankedList(
    document.getElementById("availability-list"),
    availabilityEntries,
    (i) => `${i.availabilityPct}% (${i.stationsWithStock}/${i.totalStations} stations)`,
    "No availability data yet."
  );

  const burnEntries = metrics.burnRate.slice(0, 10).map((b) => [b.itemName, b, null, b.burnRatePct]);
  renderRankedList(
    document.getElementById("burn-rate-list"),
    burnEntries,
    (b) => `${b.burnRatePct}% used (${b.used} of ${b.used + b.remaining})`,
    "No usage logged yet this session."
  );

  const maxStationQty = Math.max(...metrics.topConsumingStations.map((s) => s.totalQuantity), 1);
  const stationEntries = metrics.topConsumingStations.slice(0, 10)
    .map((s) => [s.station, s.totalQuantity, null, (s.totalQuantity / maxStationQty) * 100]);
  renderRankedList(
    document.getElementById("top-stations-list"),
    stationEntries,
    (v) => `${v} units used`,
    "No usage logged yet this session."
  );
}

loadSupplyMetrics();

const analyzeButton = document.getElementById("analyze-cases");
const caseAnalysisOutput = document.getElementById("case-analysis-output");

analyzeButton.addEventListener("click", async () => {
  caseAnalysisOutput.classList.remove("hidden");
  caseAnalysisOutput.textContent = "Analyzing...";
  try {
    const response = await fetch("/api/case-analysis", { method: "POST" });
    const data = await response.json();
    caseAnalysisOutput.textContent = data.text || data.error || "No response.";
  } catch (error) {
    caseAnalysisOutput.textContent = "Network error calling /api/case-analysis.";
  }
});

// Rasterizes an inline SVG chart to a PNG data URL (via an offscreen canvas)
// so the server can embed the actual dashboard chart in the PDF report,
// rather than just the underlying numbers.
function svgToPngDataUrl(svgEl) {
  return new Promise((resolve) => {
    const width = svgEl.viewBox.baseVal.width || svgEl.clientWidth || 440;
    const height = svgEl.viewBox.baseVal.height || svgEl.clientHeight || 28;
    if (!width || !height) return resolve(null);

    const xml = new XMLSerializer().serializeToString(svgEl);
    const svgBlob = new Blob([xml], { type: "image/svg+xml;charset=utf-8" });
    const url = URL.createObjectURL(svgBlob);
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d");
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, width, height);
      ctx.drawImage(img, 0, 0, width, height);
      URL.revokeObjectURL(url);
      resolve(canvas.toDataURL("image/png"));
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      resolve(null);
    };
    img.src = url;
  });
}

const downloadPdfButton = document.getElementById("download-pdf");

downloadPdfButton.addEventListener("click", async () => {
  const caseAnalysisText = caseAnalysisOutput.classList.contains("hidden") ? null : caseAnalysisOutput.textContent;
  downloadPdfButton.disabled = true;
  try {
    const [stockChart, caseChart] = await Promise.all([
      svgToPngDataUrl(document.getElementById("stock-chart")),
      svgToPngDataUrl(document.getElementById("case-chart"))
    ]);
    const response = await fetch("/api/report/pdf", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ caseAnalysisText, charts: { stockChart, caseChart } })
    });
    const blob = await response.blob();
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "sheshamedics-report.pdf";
    link.click();
    URL.revokeObjectURL(url);
  } finally {
    downloadPdfButton.disabled = false;
  }
});

// Single swap point for the advisor's avatar image - replace this file (or
// change this path) to use a real image everywhere it appears.
const BOT_AVATAR_SRC = "images/bot-avatar.jpg";
document.getElementById("wa-header-avatar").src = BOT_AVATAR_SRC;

const chatForm = document.getElementById("chat-form");
const chatInput = document.getElementById("chat-message");
const chatLog = document.getElementById("chat-log");

function formatMessageTime(date) {
  return date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

function escapeHtml(str) {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function inlineMarkdown(line) {
  return line
    .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
    .replace(/__(.+?)__/g, "<strong>$1</strong>")
    .replace(/(?<!\*)\*(?!\*)(.+?)(?<!\*)\*(?!\*)/g, "<em>$1</em>")
    .replace(/(?<!_)_(?!_)(.+?)(?<!_)_(?!_)/g, "<em>$1</em>");
}

// A small hand-rolled renderer for the advisor's replies - headings, bold,
// italics, and bullet lists - not a full markdown parser. Input is HTML-
// escaped first so nothing the model returns can inject markup of its own;
// only the tags this function adds itself ever reach the DOM.
function renderMarkdownLite(text) {
  const lines = escapeHtml(text).split("\n");
  const htmlParts = [];
  let inList = false;

  lines.forEach((rawLine) => {
    const headingMatch = rawLine.match(/^(#{1,3})\s+(.*)$/);
    const bulletMatch = rawLine.match(/^[-*]\s+(.*)$/);

    if (bulletMatch) {
      if (!inList) {
        htmlParts.push('<ul class="wa-md-list">');
        inList = true;
      }
      htmlParts.push(`<li>${inlineMarkdown(bulletMatch[1])}</li>`);
      return;
    }
    if (inList) {
      htmlParts.push("</ul>");
      inList = false;
    }

    if (headingMatch) {
      htmlParts.push(`<div class="wa-md-heading">${inlineMarkdown(headingMatch[2])}</div>`);
    } else if (rawLine.trim() === "") {
      htmlParts.push("<br>");
    } else {
      htmlParts.push(`<div>${inlineMarkdown(rawLine)}</div>`);
    }
  });
  if (inList) htmlParts.push("</ul>");
  return htmlParts.join("");
}

function appendChatMessage(role, text) {
  const row = document.createElement("div");
  row.className = `wa-msg-row ${role}`;
  row.innerHTML = `
    ${role === "assistant" ? `<img src="${BOT_AVATAR_SRC}" alt="" class="wa-avatar wa-avatar-sm" />` : ""}
    <div class="wa-bubble ${role}">
      <div class="wa-bubble-text"></div>
      <div class="wa-bubble-time">${formatMessageTime(new Date())}</div>
    </div>
  `;
  const textEl = row.querySelector(".wa-bubble-text");
  if (role === "assistant") {
    textEl.innerHTML = renderMarkdownLite(text);
  } else {
    textEl.textContent = text;
  }
  chatLog.appendChild(row);
  chatLog.scrollTop = chatLog.scrollHeight;
  return row;
}

async function sendChatMessage(question) {
  appendChatMessage("user", question);
  chatInput.value = "";
  const thinkingRow = appendChatMessage("assistant", "Thinking...");

  try {
    const response = await fetch("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message: question })
    });
    const data = await response.json();
    thinkingRow.remove();
    appendChatMessage("assistant", data.text || data.error || "No response.");
  } catch (error) {
    thinkingRow.remove();
    appendChatMessage("assistant", "Network error calling /api/chat.");
  }
}

chatForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const question = chatInput.value.trim();
  if (!question) return;
  sendChatMessage(question);
});

// "You might also want to ask..." quick-reply suggestions (stock levels,
// base stations, ambulances) so the coordinator isn't starting from a blank
// input every time.
const CHAT_SUGGESTIONS = [
  "Which items are below the 80% availability target?",
  "Which stations are consuming the most stock this session?",
  "Are any ambulances due for a refill?",
  "What's near expiry across all stations?"
];
const suggestionsEl = document.getElementById("chat-suggestions");
if (suggestionsEl) {
  suggestionsEl.innerHTML = CHAT_SUGGESTIONS.map((q, i) => `<button type="button" class="wa-suggestion-chip" data-q="${i}">${q}</button>`).join("");
  suggestionsEl.querySelectorAll(".wa-suggestion-chip").forEach((btn) => {
    btn.addEventListener("click", () => sendChatMessage(CHAT_SUGGESTIONS[Number(btn.dataset.q)]));
  });
}

document.getElementById("logout-btn")?.addEventListener("click", async () => {
  await fetch("/api/logout", { method: "POST" });
  location.href = "/login.html";
});
