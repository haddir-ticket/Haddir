import "server-only";

import { createServerClient } from "@supabase/ssr";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";
export type EventItem = { id: number | string; title: string; category: string; date: string; time: string; place: string; price: string; image?: string; paymentMethods: { id: string; bank: string; beneficiary: string; account: string }[]; city: string; venue: string; mapUrl?: string; startDate: string; endDate?: string; startTime: string; endTime?: string; isOngoing: boolean; about: string; ticketTiers: { id: string; name: string; price: number; count?: number }[]; featured: boolean };

export type SupabaseEventItem = Omit<EventItem, "id"> & { id: string };
export type EventDraft = Omit<EventItem, "id">;

type EventRow = {
  id: string;
  title: string;
  category: string;
  image: string | null;
  city: string;
  venue: string;
  map_url: string | null;
  start_date: string;
  end_date: string | null;
  start_time: string;
  end_time: string | null;
  is_ongoing: boolean;
  about: string | null;
  featured: boolean;
  ticket_tiers: { id: string; name: string; price: number | string; ticket_count: number | null; position: number }[] | null;
  payment_methods: { id: string; bank: string; beneficiary: string; account: string; position: number }[] | null;
};

function getConfig() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !anonKey || !serviceRoleKey) {
    throw new Error("Missing Supabase configuration. Set NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY and SUPABASE_SERVICE_ROLE_KEY.");
  }
  return { url, anonKey, serviceRoleKey };
}

async function getReadClient() {
  const { url, anonKey } = getConfig();
  const cookieStore = await cookies();
  return createServerClient(url, anonKey, {
    cookies: {
      getAll: () => cookieStore.getAll(),
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) => cookieStore.set(name, value, options));
        } catch {
          // Server Components may not be able to write refreshed cookies.
        }
      },
    },
  });
}

function getAdminClient() {
  const { url, serviceRoleKey } = getConfig();
  return createSupabaseClient(url, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

function formatDate(value: string) {
  const date = new Date(value + "T00:00:00.000Z");
  return new Intl.DateTimeFormat("ar-SD-u-nu-latn", {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: "UTC",
  }).format(date);
}

function formatTime(value: string) {
  const [hourValue, minuteValue = "00"] = value.split(":");
  const hour = Number(hourValue);
  const minute = Number(minuteValue);
  const suffix = hour < 12 ? "صباحًا" : hour < 16 ? "ظهرًا" : "مساءً";
  const displayHour = hour % 12 || 12;
  return `${displayHour}${minute ? `:${String(minute).padStart(2, "0")}` : ""} ${suffix}`;
}

function formatPrice(value: number) {
  return value <= 0 ? "مجانًا" : `${new Intl.NumberFormat("en-US").format(value)} ج.س`;
}

function mapEvent(row: EventRow): SupabaseEventItem {
  const tiers = [...(row.ticket_tiers ?? [])].sort((a, b) => a.position - b.position);
  const payments = [...(row.payment_methods ?? [])].sort((a, b) => a.position - b.position);
  const cheapest = [...tiers].sort((a, b) => Number(a.price) - Number(b.price))[0];
  return {
    id: row.id,
    title: row.title,
    category: row.category,
    date: formatDate(row.start_date),
    time: formatTime(row.start_time),
    place: `${row.city} — ${row.venue}`,
    price: formatPrice(Number(cheapest?.price ?? 0)),
    image: row.image ?? undefined,
    paymentMethods: payments.map((method) => ({
      id: method.id,
      bank: method.bank,
      beneficiary: method.beneficiary,
      account: method.account,
    })),
    city: row.city,
    venue: row.venue,
    mapUrl: row.map_url ?? undefined,
    startDate: row.start_date,
    endDate: row.end_date ?? undefined,
    startTime: row.start_time.slice(0, 5),
    endTime: row.end_time?.slice(0, 5) ?? undefined,
    isOngoing: row.is_ongoing,
    about: row.about ?? "",
    ticketTiers: tiers.map((tier) => ({
      id: tier.id,
      name: tier.name,
      price: Number(tier.price),
      count: tier.ticket_count ?? undefined,
    })),
    featured: row.featured,
  };
}

const eventSelect = "*, ticket_tiers(*), payment_methods(*)";

function throwIfError(error: { message: string } | null) {
  if (error) throw new Error(error.message);
}

function eventPayload(draft: EventDraft) {
  return {
    title: draft.title,
    category: draft.category,
    image: draft.image || null,
    city: draft.city,
    venue: draft.venue,
    map_url: draft.mapUrl || null,
    start_date: draft.startDate,
    end_date: draft.endDate || null,
    start_time: draft.startTime,
    end_time: draft.endTime || null,
    is_ongoing: draft.isOngoing,
    about: draft.about || null,
    featured: draft.featured,
  };
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function replaceChildren(client: ReturnType<typeof getAdminClient>, eventId: string, draft: EventDraft) {
  const existingTiers = await client.from("ticket_tiers").select("id").eq("event_id", eventId);
  throwIfError(existingTiers.error);
  const keptTierIds = draft.ticketTiers.map((tier) => tier.id).filter((id) => UUID_RE.test(String(id)));
  const staleTierIds = ((existingTiers.data ?? []) as { id: string }[])
    .map((row) => row.id)
    .filter((id) => !keptTierIds.includes(id));
  if (staleTierIds.length) {
    const tierDelete = await client.from("ticket_tiers").delete().in("id", staleTierIds);
    throwIfError(tierDelete.error);
  }
  for (const [position, tier] of draft.ticketTiers.entries()) {
    const payload = {
      event_id: eventId,
      name: tier.name,
      price: tier.price,
      ticket_count: tier.count ?? null,
      position,
    };
    if (UUID_RE.test(String(tier.id)) && keptTierIds.includes(tier.id)) {
      const updated = await client.from("ticket_tiers").update(payload).eq("id", tier.id);
      throwIfError(updated.error);
    } else {
      const inserted = await client.from("ticket_tiers").insert(payload);
      throwIfError(inserted.error);
    }
  }

  const existingMethods = await client.from("payment_methods").select("id").eq("event_id", eventId);
  throwIfError(existingMethods.error);
  const keptMethodIds = draft.paymentMethods.map((method) => method.id).filter((id) => UUID_RE.test(String(id)));
  const staleMethodIds = ((existingMethods.data ?? []) as { id: string }[])
    .map((row) => row.id)
    .filter((id) => !keptMethodIds.includes(id));
  if (staleMethodIds.length) {
    const methodDelete = await client.from("payment_methods").delete().in("id", staleMethodIds);
    throwIfError(methodDelete.error);
  }
  for (const [position, method] of draft.paymentMethods.entries()) {
    const payload = {
      event_id: eventId,
      bank: method.bank,
      beneficiary: method.beneficiary,
      account: method.account,
      position,
    };
    if (UUID_RE.test(String(method.id)) && keptMethodIds.includes(method.id)) {
      const updated = await client.from("payment_methods").update(payload).eq("id", method.id);
      throwIfError(updated.error);
    } else {
      const inserted = await client.from("payment_methods").insert(payload);
      throwIfError(inserted.error);
    }
  }
}

async function fetchAdminEvent(id: string) {
  const { data, error } = await getAdminClient().from("events").select(eventSelect).eq("id", id).single();
  throwIfError(error);
  return mapEvent(data as unknown as EventRow);
}

export async function listEvents(): Promise<SupabaseEventItem[]> {
  const { data, error } = await (await getReadClient()).from("events").select(eventSelect).order("created_at", { ascending: true }).order("id", { ascending: true });
  throwIfError(error);
  return ((data ?? []) as unknown as EventRow[]).map(mapEvent);
}

export async function getEvent(id: string | number): Promise<SupabaseEventItem | null> {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(id))) return null;
  const { data, error } = await (await getReadClient()).from("events").select(eventSelect).eq("id", String(id)).maybeSingle();
  throwIfError(error);
  return data ? mapEvent(data as unknown as EventRow) : null;
}

export async function createEvent(draft: EventDraft): Promise<SupabaseEventItem> {
  const client = getAdminClient();
  const { data, error } = await client.from("events").insert(eventPayload(draft)).select("id").single();
  throwIfError(error);
  if (!data) throw new Error("Supabase did not return the created event.");
  const id = data.id as string;
  try {
    await replaceChildren(client, id, draft);
    return await fetchAdminEvent(id);
  } catch (error) {
    await client.from("events").delete().eq("id", id);
    throw error;
  }
}

export async function updateEvent(id: string, draft: EventDraft): Promise<SupabaseEventItem> {
  const client = getAdminClient();
  const { data, error } = await client.from("events").update(eventPayload(draft)).eq("id", id).select("id").maybeSingle();
  throwIfError(error);
  if (!data) throw new Error(`Event ${id} was not found.`);
  await replaceChildren(client, id, draft);
  return fetchAdminEvent(id);
}

export class EventDeleteBlockedError extends Error {
  bookingCount: number;

  constructor(bookingCount: number) {
    super(`Event has ${bookingCount} booking(s) and cannot be deleted.`);
    this.name = "EventDeleteBlockedError";
    this.bookingCount = bookingCount;
  }
}

export async function deleteEvent(id: string): Promise<void> {
  const client = getAdminClient();
  const { count, error: countError } = await client
    .from("bookings")
    .select("id", { count: "exact", head: true })
    .eq("event_id", id);
  throwIfError(countError);
  if (count && count > 0) throw new EventDeleteBlockedError(count);

  const { error } = await client.from("events").delete().eq("id", id);
  if (error && (error.code === "23503" || error.code === "23001")) throw new EventDeleteBlockedError(count ?? 0);
  throwIfError(error);
}