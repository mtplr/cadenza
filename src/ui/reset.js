// "Reset everything": forgets what Cadenza has stored in this browser, and nothing else.
// The origin may be shared with other apps (GitHub Pages), so only our own names are touched.

const PREFIX = "cadenza."; // localStorage keys
const CACHE_PREFIX = "cadenza-"; // see sw.js

/** True if the server answers. The service worker lets HEAD requests through to the network. */
async function serverReachable() {
  try {
    return (await fetch("sw.js", { method: "HEAD", cache: "no-store" })).ok;
  } catch {
    return false;
  }
}

/**
 * @returns "all", or "data" when offline: the downloaded app is then kept, or it could not open again.
 */
export async function resetEverything({
  storage = globalThis.localStorage,
  cacheStorage = globalThis.caches,
  serviceWorker = globalThis.navigator?.serviceWorker,
  scope = new URL("./", globalThis.location.href).href,
  reachable = serverReachable,
} = {}) {
  const keys = Array.from({ length: storage.length }, (_, i) => storage.key(i));
  for (const key of keys) if (key.startsWith(PREFIX)) storage.removeItem(key);
  if (!(await reachable())) return "data";
  const names = (await cacheStorage?.keys()) ?? [];
  await Promise.all(names.filter((name) => name.startsWith(CACHE_PREFIX)).map((name) => cacheStorage.delete(name)));
  // getRegistration() may answer with the worker of a parent folder: that one is not ours
  const registration = await serviceWorker?.getRegistration();
  if (registration?.scope === scope) await registration.unregister();
  return "all";
}
