// Shared pop-up alert component for both the logging page and the dashboard.
// Used for stock refill alerts (FR15): a station or ambulance item dropping
// at/below its refill threshold surfaces one of these instead of requiring
// the user to notice it in a table.
function showToast(message, { actionLabel, onAction, tone = "warn" } = {}) {
  let stack = document.getElementById("toast-stack");
  if (!stack) {
    stack = document.createElement("div");
    stack.id = "toast-stack";
    document.body.appendChild(stack);
  }

  const toast = document.createElement("div");
  toast.className = `refill-toast ${tone}`;
  toast.innerHTML = `
    <span class="refill-toast-msg"></span>
    ${actionLabel ? `<button type="button" class="refill-toast-btn"></button>` : ""}
    <button type="button" class="refill-toast-close" aria-label="Dismiss">&times;</button>
  `;
  toast.querySelector(".refill-toast-msg").textContent = message;
  if (actionLabel) toast.querySelector(".refill-toast-btn").textContent = actionLabel;

  stack.appendChild(toast);
  requestAnimationFrame(() => toast.classList.add("show"));

  const remove = () => {
    toast.classList.remove("show");
    setTimeout(() => toast.remove(), 200);
  };

  if (actionLabel && onAction) {
    toast.querySelector(".refill-toast-btn").addEventListener("click", async () => {
      await onAction();
      remove();
    });
  }
  toast.querySelector(".refill-toast-close").addEventListener("click", remove);
  return { remove };
}
