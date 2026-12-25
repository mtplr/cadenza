// Confirmation message for every action that changes something.
let container = null;

// `key`: a new message with the same key takes the place of the previous one
export function toast(message, { error = false, duration = 2600, action, key } = {}) {
  if (!container) {
    container = document.createElement("div");
    container.className = "toasts";
    container.setAttribute("role", "status");
    container.setAttribute("aria-live", "polite");
  }
  // a modal dialog covers the body: the message goes inside the open one
  const host = document.querySelector("dialog[open]") || document.body;
  if (container.parentNode !== host) host.appendChild(container);
  if (key) for (const old of container.querySelectorAll(`[data-key="${key}"]`)) old.remove();
  const item = document.createElement("div");
  if (key) item.dataset.key = key;
  item.className = error ? "toast error" : "toast";
  item.textContent = message;
  if (action) {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = action.label;
    button.addEventListener("click", () => {
      action.onClick();
      item.remove();
    });
    item.appendChild(button);
  }
  container.appendChild(item);
  if (duration) setTimeout(() => item.remove(), duration);
}
