// Service worker, installation, offline badge and screen wake lock (from Chordaloopa).
import { toast } from "./toast.js";

function registerServiceWorker() {
  if (!("serviceWorker" in navigator)) return;
  let reloading = false;
  navigator.serviceWorker.register("./sw.js").then((registration) => {
    const offer = (worker) => toast("Nuova versione disponibile.", {
      duration: 0,
      action: { label: "Ricarica", onClick: () => { reloading = true; worker.postMessage("skipWaiting"); } },
    });
    if (registration.waiting && navigator.serviceWorker.controller) offer(registration.waiting);
    registration.addEventListener("updatefound", () => {
      const worker = registration.installing;
      worker?.addEventListener("statechange", () => {
        if (worker.state === "installed" && navigator.serviceWorker.controller) offer(worker);
      });
    });
  }).catch((error) => console.error("Service worker:", error));
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (reloading) window.location.reload();
  });
}

let wakeLock = null;
const awake = new Set();

async function requestWakeLock() {
  try {
    if (wakeLock && !wakeLock.released) return;
    wakeLock = await navigator.wakeLock?.request("screen");
    if (!awake.size) await wakeLock?.release();
  } catch (error) {
    console.warn("Wake lock:", error.message);
  }
}

export function setKeepAwake(source, on) {
  if (on === awake.has(source)) return;
  if (on) awake.add(source);
  else awake.delete(source);
  if (awake.size) void requestWakeLock();
  else void wakeLock?.release();
}

export function initPwa() {
  registerServiceWorker();
  const button = document.getElementById("installBtn");
  let prompt = null;
  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    prompt = event;
    button.hidden = false;
  });
  button.addEventListener("click", async () => {
    await prompt?.prompt();
    prompt = null;
    button.hidden = true;
  });
  window.addEventListener("appinstalled", () => {
    button.hidden = true;
    toast("App installata.");
  });
  const badge = document.getElementById("offlineChip");
  const update = () => { badge.hidden = navigator.onLine; };
  window.addEventListener("online", update);
  window.addEventListener("offline", update);
  update();
  document.addEventListener("visibilitychange", () => {
    if (awake.size && document.visibilityState === "visible") void requestWakeLock();
  });
}
