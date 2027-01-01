// Service worker: app network-first (updates right away), vendor cache-first.
// Bump CACHE_VERSION on every release and add every new served file to APP_SHELL.
const CACHE_VERSION = "v12";
const CACHE = `cadenza-${CACHE_VERSION}`;

const APP_SHELL = [
  "./",
  "index.html",
  "manifest.webmanifest",
  "style.css",
  "icons/icon.svg",
  "icons/icon-192.png",
  "icons/icon-512.png",
  "src/audio/mic.js",
  "src/audio/player.js",
  "src/audio/sounds.js",
  "src/engine/beat.js",
  "src/engine/practice.js",
  "src/engine/session.js",
  "src/engine/settings.js",
  "src/engine/spring.js",
  "src/engine/tempo.js",
  "src/engine/timer.js",
  "src/main.js",
  "src/scene/clock.js",
  "src/scene/dial.js",
  "src/scene/icons.js",
  "src/scene/reflection.js",
  "src/scene/surfaces.js",
  "src/scene/model.js",
  "src/scene/shapes.js",
  "src/scene/stage.js",
  "src/scene/textures.js",
  "src/theory/pitch.js",
  "src/ui/loading.js",
  "src/ui/pwa.js",
  "src/ui/reset.js",
  "src/ui/toast.js",
  "src/ui/tuner.js",
  "vendor/sounds/ticks.wav",
  "vendor/textures/room.hdr",
  "vendor/textures/smudges.jpg",
  "vendor/textures/table-color.jpg",
  "vendor/textures/table-normal.jpg",
  "vendor/textures/table-rough.jpg",
  "vendor/textures/mogano-color.jpg",
  "vendor/textures/mogano-normal.jpg",
  "vendor/textures/mogano-rough.jpg",
  "vendor/textures/noce-color.jpg",
  "vendor/textures/noce-normal.jpg",
  "vendor/textures/noce-rough.jpg",
  "vendor/three/addons/controls/OrbitControls.js",
  "vendor/three/addons/environments/RoomEnvironment.js",
  "vendor/three/addons/geometries/RoundedBoxGeometry.js",
  "vendor/three/addons/loaders/HDRLoader.js",
  "vendor/three/addons/objects/Reflector.js",
  "vendor/three/three.core.min.js",
  "vendor/three/three.module.min.js",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) => cache.addAll(APP_SHELL.map((url) => new Request(url, { cache: "reload" })))),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((key) => key.startsWith("cadenza-") && key !== CACHE).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("message", (event) => {
  if (event.data === "skipWaiting") void self.skipWaiting();
});

async function fromNetwork(request, options) {
  const response = await fetch(request, options);
  if (response.ok) {
    const cache = await caches.open(CACHE);
    await cache.put(request, response.clone());
  }
  return response;
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin) return;

  const cached = () => caches.match(request, { ignoreSearch: true });
  if (url.pathname.includes("/vendor/")) {
    event.respondWith(cached().then((hit) => hit || fromNetwork(request)));
  } else {
    // "no-cache" revalidates with the server: without it the HTTP cache can mix old and new modules
    event.respondWith(fromNetwork(request, { cache: "no-cache" }).catch(async () => (await cached()) || Response.error()));
  }
});
