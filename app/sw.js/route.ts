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

// Phone notifications. A push payload carries the same words the bell shows, and
// the tap opens the screen it belongs to: /notifications for a broadcast, the
// ticket link for an approved booking. Nothing here runs for a person who never
// turned notifications on, so the shell behaves exactly as before.
self.addEventListener("push", (event) => {
  let data = {};
  try { data = event.data ? event.data.json() : {}; } catch (error) { data = {}; }
  const options = {
    body: data.body || "",
    icon: "/icons/icon-192.png",
    badge: "/icons/icon-192.png",
    lang: "ar",
    dir: "rtl",
    data: { url: data.url || "/notifications" },
  };
  if (data.tag) options.tag = data.tag;
  event.waitUntil(self.registration.showNotification(data.title || "حاضر", options));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const target = (event.notification.data && event.notification.data.url) || "/notifications";
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    const path = target.split("?")[0];
    for (const client of windows) {
      if (new URL(client.url).pathname === path && "focus" in client) return client.focus();
    }
    return self.clients.openWindow(target);
  })());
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
