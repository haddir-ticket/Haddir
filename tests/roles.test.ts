import assert from "node:assert/strict";
import { test } from "node:test";

import {
  USER_ROLES,
  canChangeRole,
  canReviewBookings,
  canScanTickets,
  canUseDashboard,
  canViewAdvertiserDashboards,
  isUserRole,
  roleHome,
  type UserRole,
} from "../lib/roles.ts";

/** Everyone the app knows about, plus the two states a request can arrive in. */
const everyCaller: (UserRole | null | undefined)[] = [...USER_ROLES, null, undefined];

function allowed(predicate: (role: UserRole | null | undefined) => boolean): UserRole[] {
  return USER_ROLES.filter((role) => predicate(role));
}

test("the dashboard is the owner and the administrative supervisor, nobody else", () => {
  assert.deepEqual(allowed(canUseDashboard), ["owner", "admin_supervisor"]);
  assert.equal(canUseDashboard(null), false);
  assert.equal(canUseDashboard(undefined), false);
});

test("the gate belongs to the owner, the administrative supervisor, the gate role and the event supervisor", () => {
  assert.deepEqual(allowed(canScanTickets), ["owner", "admin_supervisor", "event_supervisor", "organizer"]);
  for (const caller of [null, undefined]) {
    assert.equal(canScanTickets(caller), false, "an anonymous request must never scan a ticket");
  }
  assert.equal(canScanTickets("customer"), false);
  assert.equal(canScanTickets("advertiser"), false, "an advertiser must not check tickets in");
});

test("booking review belongs to the dashboard and the event supervisor, not the gate and not the advertiser", () => {
  assert.deepEqual(allowed(canReviewBookings), ["owner", "admin_supervisor", "event_supervisor"]);
  assert.equal(canReviewBookings("organizer"), false, "the gate scans tickets, it does not approve bookings");
  assert.equal(canReviewBookings("advertiser"), false);
  assert.equal(canReviewBookings("customer"), false);
  assert.equal(canReviewBookings(null), false);
});

test("advertiser numbers belong to the dashboard and the advertiser alone", () => {
  assert.deepEqual(allowed(canViewAdvertiserDashboards), ["owner", "admin_supervisor", "advertiser"]);
  assert.equal(canViewAdvertiserDashboards("event_supervisor"), false);
  assert.equal(canViewAdvertiserDashboards("organizer"), false);
  assert.equal(canViewAdvertiserDashboards("customer"), false);
  assert.equal(canViewAdvertiserDashboards(null), false);
});

test("no role reaches a screen it has no business in, and no caller is allowed everywhere by accident", () => {
  for (const caller of everyCaller) {
    const reachesSomething =
      canUseDashboard(caller) || canScanTickets(caller) || canReviewBookings(caller) || canViewAdvertiserDashboards(caller);
    if (caller === null || caller === undefined || caller === "customer") {
      assert.equal(reachesSomething, false, `${String(caller)} must reach nothing`);
    }
  }
  // The gate role must not drift into the dashboard, which is how a scanner
  // ends up able to approve the bookings it is meant to check.
  assert.equal(canUseDashboard("organizer"), false);
  assert.equal(canReviewBookings("organizer"), false);
});

test("only the owner can touch the owner role", () => {
  assert.equal(canChangeRole("owner", "customer", "advertiser"), true);
  assert.equal(canChangeRole("owner", "owner", "customer"), true, "the owner may hand over their own role");
  assert.equal(canChangeRole("owner", "advertiser", "owner"), true);

  assert.equal(canChangeRole("admin_supervisor", "customer", "advertiser"), true);
  assert.equal(canChangeRole("admin_supervisor", "owner", "advertiser"), false, "a supervisor cannot demote the owner");
  assert.equal(canChangeRole("admin_supervisor", "advertiser", "owner"), false, "a supervisor cannot create an owner");

  for (const role of ["organizer", "event_supervisor", "advertiser", "customer"] as UserRole[]) {
    assert.equal(canChangeRole(role, "customer", "advertiser"), false, `${role} must not change roles`);
  }
  assert.equal(canChangeRole(null, "customer", "advertiser"), false);
});

test("a role screen sends each role somewhere it can actually open", () => {
  assert.equal(roleHome("customer"), "/");
  assert.equal(roleHome("owner"), "/admin");
  assert.equal(roleHome("admin_supervisor"), "/admin");
  assert.equal(roleHome("event_supervisor"), "/admin/bookings");
  assert.equal(roleHome("advertiser"), "/advertiser");
  assert.equal(roleHome("organizer"), "/role/organizer");
  assert.equal(roleHome(null), null, "an anonymous caller has nowhere better to go");
});

test("only a known role string counts as a role", () => {
  for (const role of USER_ROLES) assert.equal(isUserRole(role), true);
  for (const junk of ["", "Owner", "admin", "root", null, undefined, 7, {}, []]) {
    assert.equal(isUserRole(junk), false, `${JSON.stringify(junk)} must not pass as a role`);
  }
});
