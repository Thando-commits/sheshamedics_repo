const form = document.getElementById("log-form");
const locationSelect = document.getElementById("location");
const itemSelect = document.getElementById("itemName");
const controlledFields = document.getElementById("controlled-fields");
const result = document.getElementById("result");

function isControlledSelected() {
  const option = itemSelect.options[itemSelect.selectedIndex];
  return option?.dataset.controlled === "true";
}

function syncControlledFields() {
  controlledFields.classList.toggle("hidden", !isControlledSelected());
}

async function loadFormOptions() {
  const [locationsRes, itemsRes] = await Promise.all([fetch("/api/locations"), fetch("/api/items")]);
  const { locations } = await locationsRes.json();
  const { items } = await itemsRes.json();

  const stationGroups = new Map();
  locations.forEach((loc) => {
    if (!stationGroups.has(loc.station)) stationGroups.set(loc.station, []);
    stationGroups.get(loc.station).push(loc);
  });
  locationSelect.innerHTML = [...stationGroups.entries()].map(([station, locs]) => `
    <optgroup label="${station}">
      ${locs.map((loc) => `<option value="${loc.id}">${loc.type === "station" ? "Main Store" : loc.label.split("— ")[1]}</option>`).join("")}
    </optgroup>
  `).join("");

  itemSelect.innerHTML = items.map((item) => `
    <option value="${item.itemName}" data-controlled="${item.controlledSubstance}">
      ${item.itemName}${item.controlledSubstance ? " (controlled)" : ""}
    </option>
  `).join("");

  syncControlledFields();
}

itemSelect.addEventListener("change", syncControlledFields);
loadFormOptions();

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  const controlledSubstance = isControlledSelected();

  const payload = {
    locationId: locationSelect.value,
    itemName: itemSelect.value,
    quantity: Number(document.getElementById("quantity").value),
    jobRef: document.getElementById("jobRef").value,
    controlledSubstance,
    confirmedBy1: document.getElementById("confirmedBy1").value,
    confirmedBy2: document.getElementById("confirmedBy2").value
  };

  if (controlledSubstance && (!payload.confirmedBy1 || !payload.confirmedBy2)) {
    result.textContent = "Controlled substances need two different confirming staff members before submitting.";
    return;
  }

  result.textContent = "Logging...";
  try {
    const response = await fetch("/api/log-usage", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    });
    const data = await response.json();
    if (!response.ok) {
      result.textContent = `Rejected: ${data.error}`;
      return;
    }
    result.textContent = `Logged ${data.transaction.quantity} x ${data.transaction.itemName} from batch ${data.transaction.batchUsed}. Remaining in that batch: ${data.batch.quantity}.`;
    form.reset();
    syncControlledFields();

    if (data.batch.belowRefillThreshold) {
      const isAmbulance = data.batch.locationType === "ambulance";
      const thresholdText = isAmbulance ? "25% of its starting stock" : "the station low-stock threshold";
      showToast(
        `${isAmbulance ? "Ambulance" : "Station"} stock low: ${data.batch.itemName} at ${data.batch.locationLabel} is at or below ${thresholdText} (${data.batch.quantity} left).`,
        {
          actionLabel: "Refill now",
          onAction: async () => {
            await fetch("/api/restock", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ id: data.batch.id })
            });
          }
        }
      );
    }
  } catch (error) {
    result.textContent = "Network error. Confirm the server is running at http://localhost:3000.";
  }
});

document.getElementById("logout-btn")?.addEventListener("click", async () => {
  await fetch("/api/logout", { method: "POST" });
  location.href = "/login.html";
});

// QR scanning: each commodity's QR (see data/commodities.xlsx and
// public/images/qr/) encodes "SHESHAMEDICS:<commodity_id>". Scanning one
// just selects that item in the form above - it doesn't log usage by
// itself, so quantity/location/sign-off still go through the normal flow.
const scanModal = document.getElementById("qr-scan-modal");
const scanVideo = document.getElementById("qr-scan-video");
const scanCanvas = document.getElementById("qr-scan-canvas");
const scanResult = document.getElementById("scan-result");
let scanStream = null;
let scanRafId = null;

function stopScan() {
  if (scanRafId) cancelAnimationFrame(scanRafId);
  scanRafId = null;
  if (scanStream) {
    scanStream.getTracks().forEach((track) => track.stop());
    scanStream = null;
  }
  scanModal.classList.add("hidden");
}

async function selectItemByCommodityId(commodityId) {
  try {
    const response = await fetch(`/api/commodity-lookup/${encodeURIComponent(commodityId)}`);
    const data = await response.json();
    if (!response.ok) {
      scanResult.textContent = data.error || "QR code not recognized.";
      scanResult.classList.remove("hidden");
      return false;
    }
    itemSelect.value = data.itemName;
    itemSelect.dispatchEvent(new Event("change"));
    scanResult.textContent = `Scanned: ${data.itemName}`;
    scanResult.classList.remove("hidden");
    return true;
  } catch (error) {
    scanResult.textContent = "Network error looking up scanned commodity.";
    scanResult.classList.remove("hidden");
    return false;
  }
}

function scanFrame() {
  if (!scanStream) return;
  const ctx = scanCanvas.getContext("2d");
  if (scanVideo.readyState === scanVideo.HAVE_ENOUGH_DATA && scanVideo.videoWidth) {
    scanCanvas.width = scanVideo.videoWidth;
    scanCanvas.height = scanVideo.videoHeight;
    ctx.drawImage(scanVideo, 0, 0, scanCanvas.width, scanCanvas.height);
    const imageData = ctx.getImageData(0, 0, scanCanvas.width, scanCanvas.height);
    const code = typeof jsQR === "function" ? jsQR(imageData.data, imageData.width, imageData.height) : null;
    if (code?.data?.startsWith("SHESHAMEDICS:")) {
      const commodityId = code.data.slice("SHESHAMEDICS:".length);
      stopScan();
      selectItemByCommodityId(commodityId);
      return;
    }
  }
  scanRafId = requestAnimationFrame(scanFrame);
}

document.getElementById("scan-qr-btn").addEventListener("click", async () => {
  scanResult.classList.add("hidden");
  scanModal.classList.remove("hidden");
  try {
    scanStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" }, audio: false });
    scanVideo.srcObject = scanStream;
    scanRafId = requestAnimationFrame(scanFrame);
  } catch (error) {
    scanResult.textContent = "Camera access denied or unavailable - use the Item dropdown instead.";
    scanResult.classList.remove("hidden");
    scanModal.classList.add("hidden");
  }
});

document.getElementById("qr-scan-cancel").addEventListener("click", stopScan);
