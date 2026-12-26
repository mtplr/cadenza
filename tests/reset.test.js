import test from "node:test";
import assert from "node:assert/strict";
import { resetEverything } from "../src/ui/reset.js";

const SCOPE = "https://example.test/cadenza/";
function fakeStorage(entries) {
  const map = new Map(Object.entries(entries));
  return { get length() { return map.size; }, key: (i) => [...map.keys()][i] ?? null, removeItem: (k) => map.delete(k), keys: () => [...map.keys()] };
}
function world({ scope = SCOPE } = {}) {
  const storage = fakeStorage({ "cadenza.settings": "{}", other: "1", "cadenza.session": "5", "cadenzaX": "2" });
  const names = ["cadenza-v10", "chordaloopa-v3", "cadenza-v11"];
  const cacheStorage = { keys: async () => [...names], delete: async (name) => names.splice(names.indexOf(name), 1) };
  let unregistered = false;
  const serviceWorker = { getRegistration: async () => ({ scope, unregister: async () => { unregistered = true; } }) };
  return { storage, cacheStorage, serviceWorker, names, unregistered: () => unregistered };
}

test("reset: removes only what belongs to Cadenza", async () => {
  const w = world();
  assert.equal(await resetEverything({ ...w, scope: SCOPE, reachable: async () => true }), "all");
  assert.deepEqual(w.storage.keys(), ["other", "cadenzaX"]);
  assert.deepEqual(w.names, ["chordaloopa-v3"]);
  assert.equal(w.unregistered(), true);
});

test("reset: offline keeps the downloaded app, or it could not open again", async () => {
  const w = world();
  assert.equal(await resetEverything({ ...w, scope: SCOPE, reachable: async () => false }), "data");
  assert.deepEqual(w.storage.keys(), ["other", "cadenzaX"]);
  assert.equal(w.names.length, 3);
  assert.equal(w.unregistered(), false);
});

test("reset: leaves the service worker of another app of the same origin", async () => {
  const w = world({ scope: "https://example.test/" });
  await resetEverything({ ...w, scope: SCOPE, reachable: async () => true });
  assert.equal(w.unregistered(), false);
});

test("reset: works without caches and service worker", async () => {
  const w = world();
  assert.equal(await resetEverything({ storage: w.storage, cacheStorage: undefined, serviceWorker: undefined, scope: SCOPE, reachable: async () => true }), "all");
});
