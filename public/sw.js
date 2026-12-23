// Keeps the phone view working without signal. It handles only /day and the
// site's own scripts, styles and fonts. Everything else goes to the network.
const CACHE = "wedding-day-v1";

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

const keep = async (request, response) => {
  // A redirect means signed out, so there is nothing worth keeping.
  if (response.ok && !response.redirected) await (await caches.open(CACHE)).put(request, response.clone());
  return response;
};

self.addEventListener("message", (event) => {
  if (event.data?.type !== "keep") return;
  event.waitUntil(
    Promise.all(event.data.urls.map((url) => fetch(url).then((r) => keep(url, r)).catch(() => undefined))).then(() =>
      event.source?.postMessage({ type: "kept" }),
    ),
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin) return;

  if (request.mode === "navigate" && url.pathname === "/day") {
    event.respondWith(
      (async () => {
        const saved = await caches.match("/day");
        const live = fetch(request).then((r) => keep("/day", r));
        if (!saved) return live;
        // Weak signal: show the saved copy rather than a blank screen.
        const slow = new Promise((resolve) => setTimeout(() => resolve(saved), 4000));
        return Promise.race([live.catch(() => saved), slow]);
      })(),
    );
  } else if (url.pathname.startsWith("/_next/static/")) {
    event.respondWith(caches.match(request).then((hit) => hit ?? fetch(request)));
  }
});
