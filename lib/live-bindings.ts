/**
 * Which tables each screen watches, and how those watches are shared.
 *
 * The app used to open one socket for every table on every screen, with no
 * filter, so each client was checked against every booking, ticket, notice and
 * event change in the database. This module is the small bookkeeping layer that
 * replaces that: a screen declares what it shows, a filter narrows it to the
 * rows that screen is allowed to care about, and two screens asking for the same
 * rows share one subscription instead of opening a second one.
 *
 * Pure on purpose: no browser, no socket, no React. That is what the check in
 * scripts/checks/live-realtime.test.mjs can exercise without a database.
 */

export type LiveBinding = {
  /** Table name in the public schema. */
  table: string;
  /**
   * Postgres filter for the subscription, for example "user_email=eq.a@b".
   * Omitted only for staff screens, where the row-level rules already limit
   * what the socket may deliver.
   */
  filter?: string;
  /** Cached resources to refresh when a row in this table changes. */
  keys: string[];
};

export type LiveEntry = {
  table: string;
  filter?: string;
  keys: string[];
  /** How many mounted screens are asking for this entry. */
  refs: number;
};

/** One identity per table+filter pair, so equal asks collapse into one. */
export function bindingId(binding: { table: string; filter?: string }): string {
  return binding.filter ? `${binding.table}?${binding.filter}` : binding.table;
}

/** The exact filter value a per-person row must carry, or null without an email. */
export function userFilter(column: string, email: string | null | undefined): string | null {
  const value = String(email ?? "").trim().toLowerCase();
  if (!value) return null;
  return `${column}=eq.${value}`;
}

export class BindingRegistry {
  private readonly map = new Map<string, LiveEntry>();

  /** Add a screen's asks. Repeat asks only raise the reference count. */
  add(bindings: readonly LiveBinding[]): void {
    for (const binding of bindings) {
      const id = bindingId(binding);
      const existing = this.map.get(id);
      if (existing) {
        existing.refs += 1;
        for (const key of binding.keys) {
          if (!existing.keys.includes(key)) existing.keys.push(key);
        }
        continue;
      }
      this.map.set(id, {
        table: binding.table,
        filter: binding.filter,
        keys: [...new Set(binding.keys)],
        refs: 1,
      });
    }
  }

  /** Drop a screen's asks. The entry survives until the last screen leaves. */
  remove(bindings: readonly LiveBinding[]): void {
    for (const binding of bindings) {
      const id = bindingId(binding);
      const existing = this.map.get(id);
      if (!existing) continue;
      existing.refs -= 1;
      if (existing.refs <= 0) this.map.delete(id);
    }
  }

  entries(): LiveEntry[] {
    return [...this.map.values()].sort((a, b) => bindingId(a).localeCompare(bindingId(b)));
  }

  get size(): number {
    return this.map.size;
  }

  /** Changes whenever the set of entries changes, and only then. */
  signature(): string {
    return this.entries().map((entry) => `${bindingId(entry)}#${entry.keys.join(",")}`).join("|");
  }
}

/** The payload handed to supabase.channel(...).on("postgres_changes", ...). */
export function changePayload(entry: { table: string; filter?: string }): {
  event: "*";
  schema: string;
  table: string;
  filter?: string;
} {
  const payload: { event: "*"; schema: string; table: string; filter?: string } = {
    event: "*",
    schema: "public",
    table: entry.table,
  };
  if (entry.filter) payload.filter = entry.filter;
  return payload;
}

/* ------------------------------------------------------------------ screens */

/** A customer's own tickets and notices: filtered to their email, always. */
export function customerBindings(email: string | null | undefined): LiveBinding[] {
  const filter = userFilter("user_email", email);
  if (!filter) return [];
  return [
    { table: "tickets", filter, keys: ["tickets"] },
    { table: "notifications", filter, keys: ["notifications"] },
  ];
}

/** The header bell: the signed-in person's own notices only. */
export function bellBindings(email: string | null | undefined): LiveBinding[] {
  const filter = userFilter("user_email", email);
  if (!filter) return [];
  return [{ table: "notifications", filter, keys: ["notifications"] }];
}

/**
 * Staff screens. No filter on purpose: the row-level rules on bookings and
 * tickets already limit the socket to the events that person is assigned to,
 * and the dashboard needs every booking for its own event.
 */
export function adminSalesBindings(): LiveBinding[] {
  return [
    { table: "bookings", keys: ["admin-bookings", "dashboard-pending-count"] },
    { table: "tickets", keys: ["admin-bookings"] },
  ];
}

/** The admin events list only cares about the events table. */
export function adminEventsBindings(): LiveBinding[] {
  return [{ table: "events", keys: ["admin-events"] }];
}

/**
 * The advertiser screens. Unfiltered like the staff ones: the row-level rules
 * already limit an advertiser to the events assigned to them, and their numbers
 * are the same bookings and tickets the dashboard reads.
 */
export const ADVERTISER_KEY = "advertiser-events";

export function advertiserBindings(): LiveBinding[] {
  return [
    { table: "bookings", keys: [ADVERTISER_KEY] },
    { table: "tickets", keys: [ADVERTISER_KEY] },
  ];
}

/** The pending-approvals badge in the dashboard header. */
export function pendingBadgeBindings(): LiveBinding[] {
  return [{ table: "bookings", keys: ["dashboard-pending-count"] }];
}
