/**
 * A stand-in for the database the app reads, for browser tests only.
 *
 * The pay screen asks the server for one event with its tiers and payment
 * methods, and the booking route calls three functions on the way to a ticket.
 * This answers exactly those calls, with one free event and one paid event, so
 * the screens can be driven end to end without a Supabase account.
 *
 * It is not a database: nothing is stored, the booking numbers are fixed, and
 * the same answer comes back every time. Nothing in the app knows it exists;
 * the app is pointed at it the same way it is pointed at Supabase.
 */
import { createServer } from "node:http";

const port = Number(process.env.STUB_PORT || 54329);

const FREE_EVENT = "11111111-1111-4111-8111-111111111111";
const FREE_TIER = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const PAID_EVENT = "22222222-2222-4222-8222-222222222222";
const PAID_TIER = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const PAID_METHOD = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";

const events = [
  {
    id: FREE_EVENT, title: "فعالية مجانية للاختبار", category: "ورشة تدريبية", image: null,
    city: "الخرطوم", venue: "قاعة الاختبار", map_url: null,
    start_date: "2026-12-31", end_date: null, start_time: "18:00", end_time: null,
    is_ongoing: false, about: "فعالية بفئة سعرها صفر.", featured: false, platform_percent: null,
    ticket_tiers: [{ id: FREE_TIER, event_id: FREE_EVENT, name: "الأولى", price: 0, ticket_count: null, position: 0 }],
    payment_methods: [],
  },
  {
    id: PAID_EVENT, title: "فعالية مدفوعة للاختبار", category: "حفل جماهيري", image: null,
    city: "الخرطوم", venue: "قاعة الاختبار", map_url: null,
    start_date: "2026-12-30", end_date: null, start_time: "20:00", end_time: null,
    is_ongoing: false, about: "فعالية بفئة مدفوعة.", featured: false, platform_percent: null,
    ticket_tiers: [{ id: PAID_TIER, event_id: PAID_EVENT, name: "عادية", price: 15000, ticket_count: 50, position: 0 }],
    payment_methods: [{ id: PAID_METHOD, event_id: PAID_EVENT, bank: "بنكك", beneficiary: "حاضر", account: "1234567", position: 0 }],
  },
];

const server = createServer((request, response) => {
  const url = new URL(request.url ?? "/", "http://stub");
  const send = (status, body) => {
    response.writeHead(status, { "content-type": "application/json" });
    response.end(body === null ? "null" : JSON.stringify(body));
  };

  if (url.pathname.startsWith("/rest/v1/rpc/")) {
    const name = url.pathname.split("/").pop();
    if (name === "tier_availability") return send(200, []);
    if (name === "reserve_booking") return send(200, [{ out_booking_id: "dddddddd-dddd-4ddd-8ddd-dddddddddddd", out_booking_no: "HDR-20261211-0001" }]);
    if (name === "approve_free_booking" || name === "approve_booking") return send(200, [{ out_ticket_no: "TKT-20261211-0001", out_status: "approved" }]);
    return send(200, []);
  }
  if (url.pathname === "/rest/v1/events") {
    const id = (url.searchParams.get("id") ?? "").replace(/^eq\./, "");
    return send(200, events.find((event) => event.id === id) ?? null);
  }
  if (url.pathname === "/rest/v1/ticket_tiers") {
    const id = (url.searchParams.get("id") ?? "").replace(/^eq\./, "");
    const all = events.flatMap((event) => event.ticket_tiers);
    return send(200, id ? all.filter((tier) => tier.id === id) : all);
  }
  if (url.pathname === "/rest/v1/payment_methods") {
    const id = (url.searchParams.get("id") ?? "").replace(/^eq\./, "");
    const all = events.flatMap((event) => event.payment_methods);
    return send(200, id ? all.filter((method) => method.id === id) : all);
  }
  if (url.pathname === "/rest/v1/profiles") return send(201, null);
  if (url.pathname === "/rest/v1/bookings") return send(200, null);
  return send(404, { message: `stub has no route for ${url.pathname}` });
});

server.listen(port, "127.0.0.1", () => console.log(`supabase stub on http://127.0.0.1:${port}`));
