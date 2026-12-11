// Checks for the scoped realtime subscriptions: the sharing bookkeeping, the
// filters each screen asks for, and the places that wire it up. The socket
// itself needs a real Supabase project, so it is not opened here; everything
// that decides what the socket is built from is.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

import {
  ADVERTISER_KEY,
  BindingRegistry,
  adminEventsBindings,
  advertiserBindings,
  adminSalesBindings,
  bellBindings,
  bindingId,
  changePayload,
  customerBindings,
  pendingBadgeBindings,
  userFilter,
} from "../../lib/live-bindings.ts";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const read = (path) => readFileSync(join(root, path), "utf8");

test("two screens asking for the same rows share one subscription", () => {
  const registry = new BindingRegistry();
  registry.add(customerBindings("a@b.com"));
  registry.add(customerBindings("a@b.com"));
  assert.equal(registry.size, 2, "tickets and notifications, not four entries");
  const tickets = registry.entries().find((entry) => entry.table === "tickets");
  assert.equal(tickets.refs, 2);
  assert.deepEqual(tickets.keys, ["tickets"]);
});

test("an entry survives until the last screen leaves", () => {
  const registry = new BindingRegistry();
  const bindings = customerBindings("a@b.com");
  registry.add(bindings);
  registry.add(bindings);
  registry.remove(bindings);
  assert.equal(registry.size, 2, "the other screen still holds both tables");
  registry.remove(bindings);
  assert.equal(registry.size, 0, "nothing left, the socket should close");
});

test("keys from both screens merge onto the shared entry", () => {
  const registry = new BindingRegistry();
  registry.add([{ table: "bookings", keys: ["admin-bookings"] }]);
  registry.add([{ table: "bookings", keys: ["dashboard-pending-count"] }]);
  const entry = registry.entries()[0];
  assert.equal(registry.size, 1);
  assert.deepEqual(entry.keys.sort(), ["admin-bookings", "dashboard-pending-count"]);
});

test("the same person written two ways is one subscription", () => {
  const registry = new BindingRegistry();
  registry.add(customerBindings("A@B.com"));
  registry.add(customerBindings("  a@b.com "));
  assert.equal(registry.size, 2);
  assert.equal(bindingId({ table: "tickets", filter: userFilter("user_email", "A@B.com") }), "tickets?user_email=eq.a@b.com");
});

test("without an email a customer watches nothing at all", () => {
  assert.deepEqual(customerBindings(""), []);
  assert.deepEqual(customerBindings(null), []);
  assert.deepEqual(bellBindings(undefined), []);
});

test("a customer only ever asks for their own tickets and notices", () => {
  const bindings = customerBindings("a@b.com");
  assert.equal(bindings.length, 2);
  for (const binding of bindings) {
    assert.ok(binding.filter, `${binding.table} must carry a filter`);
    assert.match(binding.filter, /^user_email=eq\.a@b\.com$/);
  }
  assert.deepEqual(bindings.map((binding) => binding.table).sort(), ["notifications", "tickets"]);
});

test("the header bell asks only for the signed-in person's notices", () => {
  const bindings = bellBindings("a@b.com");
  assert.equal(bindings.length, 1);
  assert.equal(bindings[0].table, "notifications");
  assert.equal(bindings[0].filter, "user_email=eq.a@b.com");
});

test("staff screens are unfiltered on purpose, and only on staff tables", () => {
  const sales = adminSalesBindings();
  assert.deepEqual(sales.map((binding) => binding.table).sort(), ["bookings", "tickets"]);
  for (const binding of sales) assert.equal(binding.filter, undefined, "the row-level rules do the limiting");
  assert.deepEqual(adminEventsBindings().map((binding) => binding.table), ["events"]);
  assert.deepEqual(pendingBadgeBindings().map((binding) => binding.keys), [["dashboard-pending-count"]]);
});

test("a change payload carries the filter, and the schema is always public", () => {
  const filtered = changePayload({ table: "tickets", filter: "user_email=eq.a@b.com" });
  assert.deepEqual(filtered, { event: "*", schema: "public", table: "tickets", filter: "user_email=eq.a@b.com" });
  const unfiltered = changePayload({ table: "bookings" });
  assert.equal("filter" in unfiltered, false);
  assert.equal(unfiltered.event, "*");
});

test("the signature only moves when the set of watches moves", () => {
  const registry = new BindingRegistry();
  registry.add(customerBindings("a@b.com"));
  const first = registry.signature();
  registry.add(customerBindings("a@b.com"));
  assert.equal(registry.signature(), first, "a second screen on the same rows is not a rebuild");
  registry.add(bellBindings("c@d.com"));
  assert.notEqual(registry.signature(), first, "a different person is a rebuild");
});

test("the socket is built from the registry, not from a fixed table list", () => {
  const source = read("lib/realtime.ts");
  assert.match(source, /registry\.entries\(\)/, "the channel loops over the registry");
  assert.match(source, /changePayload\(entry\)/, "each entry becomes one subscription payload");
  assert.equal(/TABLE_RESOURCES/.test(source), false, "the old four-table map is gone");
  assert.equal(/table: "tickets"|table: "notifications"/.test(source), false, "no table names hard-coded in the socket");
});

test("the customer screens subscribe with their own email", () => {
  const tickets = read("app/tickets/page.tsx");
  assert.match(tickets, /subscribeLive\(customerBindings\(/, "the tickets page asks for its own rows");
  const notifications = read("app/notifications/page.tsx");
  assert.match(notifications, /subscribeLive\(/, "the notifications page watches its own notices");
  const bridge = read("components/RealtimeBridge.tsx");
  assert.match(bridge, /bellBindings\(/, "the header bell is filtered to the signed-in person");
});

test("the admin screens subscribe to sales while they are open", () => {
  assert.match(read("app/admin/page.tsx"), /subscribeLive\(adminSalesBindings\(\)/, "dashboard: sales");
  assert.match(read("app/admin/finance/page.tsx"), /subscribeLive\(adminSalesBindings\(\)/, "finance: sales");
  assert.match(read("app/admin/events/page.tsx"), /subscribeLive\(adminEventsBindings\(\)/, "events list: events");
  assert.match(read("components/DashboardHeader.tsx"), /subscribeLive\(pendingBadgeBindings\(\)/, "header badge: bookings");
});

test("the payment confirmation is shown when a ticket appears while the page is open", () => {
  const tickets = read("app/tickets/page.tsx");
  assert.match(tickets, /تم تأكيد دفعك، تذكرتك جاهزة/, "the message the buyer should see");
});

test("the favourites answer is never stored by a browser or a shared cache", () => {
  const source = read("app/api/favorites/route.ts");
  assert.match(source, /"Cache-Control": "no-store"/, "the header is declared once");
  assert.match(source, /export const dynamic = "force-dynamic"/, "the route is dynamic");
  const bare = source.match(/return NextResponse\.json\(/g) ?? [];
  assert.equal(bare.length, 0, "every response goes through the helper that adds no-store");
  const wrapped = source.match(/return json\(/g) ?? [];
  assert.ok(wrapped.length >= 10, `all ${wrapped.length} responses use it`);
});

test("the booking status answer is the caller's own and never cached", () => {
  const source = read("app/api/bookings/status/route.ts");
  assert.match(source, /\.ilike\("user_email", email\)/, "scoped to the signed-in email");
  assert.match(source, /\.eq\("booking_no", bookingNo\)/, "one booking, looked up by number");
  assert.match(source, /"Cache-Control": "no-store"/, "no-store on the answer");
  assert.match(source, /export const dynamic = "force-dynamic"/, "the route is dynamic");
});

test("a stored waiting-for-approval notice is checked before it is shown", () => {
  const notice = read("app/notifications/pending-booking-notice.ts");
  assert.match(notice, /bookingNo\?: string/, "the notice carries the booking it belongs to");
  assert.match(notice, /export function clearPendingBookingNotice/, "and can be cleared");
  const page = read("app/notifications/page.tsx");
  assert.match(page, /\/api\/bookings\/status\?bookingNo=/, "the page asks the server first");
  assert.match(page, /payload\?\.status === "pending"/, "it only shows what is still pending");
  assert.match(page, /if \(!item\.bookingNo\) \{ clearPendingBookingNotice/, "an unverifiable notice is dropped, not shown");
  const pay = read("app/events/[id]/pay/PayView.tsx");
  assert.match(pay, /savePendingBookingNotice\(event\.title, count, bookingNo/, "the booking number is saved with it");
});

test("the advertiser screens watch their own numbers", () => {
  const bindings = advertiserBindings();
  assert.deepEqual(bindings.map((binding) => binding.table).sort(), ["bookings", "tickets"]);
  for (const binding of bindings) {
    assert.equal(binding.filter, undefined, "the row-level rules scope an advertiser to their events");
    assert.deepEqual(binding.keys, [ADVERTISER_KEY]);
  }
  for (const page of ["app/advertiser/page.tsx", "app/advertiser/[eventId]/page.tsx", "app/advertiser/[eventId]/report/page.tsx"]) {
    assert.match(read(page), /useAdvertiserLive\(/, `${page} must refresh on a live change`);
  }
  const hook = read("app/advertiser/owner-data.ts");
  assert.match(hook, /subscribeLive\(advertiserBindings\(\)\)/, "the hook opens the scoped subscription");
  assert.match(hook, /keys\.includes\(ADVERTISER_KEY\)/, "and refreshes only for its own key");
});
