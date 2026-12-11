import { buildId } from "@/lib/build-id";

/**
 * The service worker, generated per deploy so its cache name carries the build
 * id. A static sw.js never changes, so the browser would never see a new worker
 * and no update prompt could ever appear.
 *
 * Two deliberate choices:
 *  - no skipWaiting on install: a new worker waits until the person taps تحديث,
 *    so nobody is moved onto a new build mid-session;
 *  - cache-first for /_next/static: the chunks of the running build stay in the
 *    cache, so a person who ignores the prompt keeps a working shell instead of
 *    hitting 404s for chunks the CDN has already dropped.
 */
const SOURCE = `const VERSION = "__BUILD__";
const CACHE_NAME = "haddir-shell-" + VERSION;
const SHELL = ["/", "/manifest.webmanifest", "/offline.html"];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.addAll(SHELL)));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("message", (event) => {
  const data = event.data || {};
  if (data.type === "SKIP_WAITING") self.skipWaiting();
  if (data.type === "VERSION" && event.source) event.source.postMessage({ type: "VERSION", version: VERSION });
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET" || new URL(request.url).origin !== self.location.origin) return;
  const url = new URL(request.url);
  if (url.pathname.startsWith("/api/") || url.pathname.includes("/auth") || url.pathname === "/sw.js") return;

  if (request.mode === "navigate") {
    event.respondWith(fetch(request).then((response) => {
      if (response.ok) caches.open(CACHE_NAME).then((cache) => cache.put("/", response.clone()));
      return response;
    }).catch(async () => (await caches.match(request)) || (await caches.match("/")) || (await caches.match("/offline.html"))));
    return;
  }

  if (SHELL.includes(url.pathname) || url.pathname.startsWith("/_next/static/")) {
    event.respondWith(caches.match(request).then((cached) => cached || fetch(request).then((response) => {
      if (response.ok) caches.open(CACHE_NAME).then((cache) => cache.put(request, response.clone()));
      return response;
    })));
  }
});
`;

export const dynamic = "force-dynamic";

export function GET() {
  return new Response(SOURCE.replace("__BUILD__", buildId()), {
    headers: {
      "Content-Type": "application/javascript; charset=utf-8",
      "Cache-Control": "no-cache, no-store, must-revalidate",
      "Service-Worker-Allowed": "/",
    },
  });
}
