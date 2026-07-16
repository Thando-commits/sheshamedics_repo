const tabButtons = Array.from(document.querySelectorAll(".tab-btn"));
const tabPanels = Array.from(document.querySelectorAll(".tab-panel"));
const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

function activateTab(name) {
  const nextPanel = tabPanels.find((panel) => panel.dataset.panel === name);
  const currentPanel = tabPanels.find((panel) => panel.classList.contains("is-active"));
  if (!nextPanel || nextPanel === currentPanel) return;

  tabButtons.forEach((btn) => btn.setAttribute("aria-selected", String(btn.dataset.tab === name)));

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

async function loadDashboard() {
  const response = await fetch("/api/dashboard");
  const data = await response.json();
  tbody.innerHTML = "";

  data.stock.forEach((row) => {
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

loadDashboard();

const SVG_NS = "http://www.w3.org/2000/svg";
const BAR_COLOR = "#d81f26";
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
    bar.setAttribute("fill", BAR_COLOR);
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
    <div class="stat-tile"><span class="stat-value">${stats.totalTransactions}</span><span class="stat-label">Transactions logged</span></div>
    <div class="stat-tile"><span class="stat-value">${stats.mostCommonCategory || "-"}</span><span class="stat-label">Most common case type</span></div>
    <div class="stat-tile"><span class="stat-value">${stats.flagCounts.nearExpiry}</span><span class="stat-label">Near-expiry batches</span></div>
    <div class="stat-tile"><span class="stat-value">${stats.flagCounts.lowStock}</span><span class="stat-label">Low-stock batches</span></div>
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

async function loadHeatmap() {
  const [dashboardRes, stationsRes] = await Promise.all([fetch("/api/dashboard"), fetch("/api/stations")]);
  const dashboardData = await dashboardRes.json();
  const { stations } = await stationsRes.json();
  const heatmap = document.getElementById("heatmap");

  const byItem = new Map();
  dashboardData.stock.forEach((row) => {
    if (!byItem.has(row.itemName)) byItem.set(row.itemName, new Map());
    byItem.get(row.itemName).set(row.station, row);
  });
  const items = [...byItem.keys()].sort((a, b) => a.localeCompare(b));

  const headerCells = stations.map((s) => `<th>${s.replace(" Station", "")}</th>`).join("");
  const bodyRows = items.map((itemName) => {
    const stationMap = byItem.get(itemName);
    const cells = stations.map((station) => {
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

loadHeatmap();

function renderRankedList(container, entries, formatValue, emptyText) {
  if (!entries.length) {
    container.innerHTML = `<p class="chat-hint">${emptyText}</p>`;
    return;
  }
  container.innerHTML = entries.map(([label, value, extraClass]) => `
    <div class="ranked-row">
      <span class="ranked-label">${label}</span>
      <span class="ranked-value ${extraClass || ""}">${formatValue(value)}</span>
    </div>
  `).join("");
}

async function loadSupplyMetrics() {
  const response = await fetch("/api/supply-metrics");
  const metrics = await response.json();

  const itemsMeetingTarget = metrics.itemAvailability.filter((i) => i.meetsTarget).length;
  const totalItems = metrics.itemAvailability.length;
  const topBurn = metrics.burnRate[0];

  document.getElementById("supply-kpi-tiles").innerHTML = `
    <div class="stat-tile">
      <span class="stat-value">${metrics.orderFillRatePct === null ? "-" : metrics.orderFillRatePct + "%"}</span>
      <span class="stat-label">Order fill rate${metrics.fillRateSampleSize ? ` (${metrics.fillRateSampleSize} attempts)` : ""}</span>
    </div>
    <div class="stat-tile">
      <span class="stat-value">${itemsMeetingTarget}/${totalItems}</span>
      <span class="stat-label">Items meeting ${metrics.availabilityTargetPct}% availability target</span>
    </div>
    <div class="stat-tile">
      <span class="stat-value">${topBurn ? topBurn.burnRatePct + "%" : "-"}</span>
      <span class="stat-label">${topBurn ? `Highest burn rate — ${topBurn.itemName}` : "Highest burn rate (no usage yet)"}</span>
    </div>
  `;

  document.getElementById("service-line-tiles").innerHTML = ["BAA", "ILS", "ALS", "ECP"].map((line) => {
    const entry = metrics.serviceLineBreakdown[line] || { label: line, itemCount: 0, totalStock: 0 };
    return `
      <div class="stat-tile">
        <span class="stat-value">${entry.itemCount}</span>
        <span class="stat-label">${line} — ${entry.label} (${entry.totalStock} units on hand)</span>
      </div>
    `;
  }).join("");

  const belowTarget = metrics.itemAvailability.filter((i) => !i.meetsTarget);
  const availabilityEntries = (belowTarget.length ? belowTarget : metrics.itemAvailability.slice(0, 10))
    .map((i) => [i.itemName, i, i.meetsTarget ? "ok" : "warn"]);
  renderRankedList(
    document.getElementById("availability-list"),
    availabilityEntries,
    (i) => `${i.availabilityPct}% (${i.stationsWithStock}/${i.totalStations} stations)`,
    "No availability data yet."
  );

  const burnEntries = metrics.burnRate.slice(0, 10).map((b) => [b.itemName, b, null]);
  renderRankedList(
    document.getElementById("burn-rate-list"),
    burnEntries,
    (b) => `${b.burnRatePct}% used (${b.used} of ${b.used + b.remaining})`,
    "No usage logged yet this session."
  );

  const stationEntries = metrics.topConsumingStations.slice(0, 10).map((s) => [s.station, s.totalQuantity, null]);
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

const downloadPdfButton = document.getElementById("download-pdf");

downloadPdfButton.addEventListener("click", async () => {
  const caseAnalysisText = caseAnalysisOutput.classList.contains("hidden") ? null : caseAnalysisOutput.textContent;
  downloadPdfButton.disabled = true;
  try {
    const response = await fetch("/api/report/pdf", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ caseAnalysisText })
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
  row.querySelector(".wa-bubble-text").textContent = text;
  chatLog.appendChild(row);
  chatLog.scrollTop = chatLog.scrollHeight;
  return row;
}

chatForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const question = chatInput.value.trim();
  if (!question) return;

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
});

document.getElementById("logout-btn")?.addEventListener("click", async () => {
  await fetch("/api/logout", { method: "POST" });
  location.href = "/login.html";
});
