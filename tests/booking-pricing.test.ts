import assert from "node:assert/strict";
import { test } from "node:test";

import { bookingTotal, isFreeBooking } from "../lib/booking-pricing.ts";

test("a zero-price tier costs nothing and is free", () => {
  assert.equal(bookingTotal(0, 2), 0);
  assert.equal(isFreeBooking(0, 2), true);
  assert.equal(isFreeBooking(0, 1), true);
});

test("a paid tier multiplies by the quantity and is not free", () => {
  assert.equal(bookingTotal(15000, 3), 45000);
  assert.equal(isFreeBooking(15000, 3), false);
  assert.equal(isFreeBooking(70000, 2), false);
});

test("a paid tier for one person is not free", () => {
  assert.equal(bookingTotal(15000, 1), 15000);
  assert.equal(isFreeBooking(15000, 1), false);
});

test("a numeric string from the database is charged like a number", () => {
  assert.equal(bookingTotal("25000", 2), 50000);
  assert.equal(isFreeBooking("25000", 2), false);
});

test("a missing or unusable price is free, never a charge of NaN", () => {
  assert.ok(Number.isNaN(bookingTotal(undefined, 1)));
  assert.equal(isFreeBooking(undefined, 1), true);
  assert.equal(isFreeBooking(null, 2), true);
  assert.equal(isFreeBooking("abc", 2), true);
});

test("the free decision is the total being zero, not the price being small", () => {
  assert.equal(isFreeBooking(1, 1), false);
  assert.equal(isFreeBooking(0.5, 2), false);
});
