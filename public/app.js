const form = document.getElementById("log-form");
const stationSelect = document.getElementById("station");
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
  const [stationsRes, itemsRes] = await Promise.all([fetch("/api/stations"), fetch("/api/items")]);
  const { stations } = await stationsRes.json();
  const { items } = await itemsRes.json();

  stationSelect.innerHTML = stations.map((name) => `<option value="${name}">${name}</option>`).join("");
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
    station: document.getElementById("station").value,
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
  } catch (error) {
    result.textContent = "Network error. Confirm the server is running at http://localhost:3000.";
  }
});

document.getElementById("logout-btn")?.addEventListener("click", async () => {
  await fetch("/api/logout", { method: "POST" });
  location.href = "/login.html";
});
