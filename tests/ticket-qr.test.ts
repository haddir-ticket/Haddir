import assert from "node:assert/strict";
import { test } from "node:test";

import { qrMatrix } from "../lib/qr.ts";
import { formatEntryCode, parseEntryCode, parseTicketQr, ticketQrPayload } from "../lib/ticket-qr.ts";

const token = "0cf72304f37c40b2b6dc28e79a9c4124";

test("the QR carries the ticket token behind a prefix, not the booking number", () => {
  assert.equal(ticketQrPayload(token), "HD2." + token);
  assert.equal(parseTicketQr(ticketQrPayload(token)), token);
  assert.equal(parseTicketQr(token), token, "a bare token is accepted");
  assert.equal(parseTicketQr("HDR-20261211-5488"), null, "a booking number must not scan as a ticket");
});

test("a malformed QR payload is refused instead of being looked up", () => {
  for (const value of ["HD2.", "HD2.xyz", "HD2.0cf72304", "", null, undefined, 42]) {
    assert.equal(parseTicketQr(value as unknown), null, `${String(value)} must not parse`);
  }
});

test("the gate code is ten digits, and spacing and dashes do not matter", () => {
  assert.equal(parseEntryCode("2641870353"), "2641870353");
  assert.equal(parseEntryCode("2641 870 353"), "2641870353");
  assert.equal(parseEntryCode("2641-870-353"), "2641870353");
  assert.equal(parseEntryCode("264187035"), null, "nine digits is not a code");
  assert.equal(parseEntryCode("26418703531"), null, "eleven digits is not a code");
  assert.equal(parseEntryCode(""), null);
});

test("a code is shown in the same three groups the ticket prints", () => {
  assert.equal(formatEntryCode("2641870353"), "2641 870 353");
  assert.equal(formatEntryCode("2641 870 353"), "2641 870 353");
});

test("the same ticket always draws the same QR", () => {
  const first = qrMatrix(ticketQrPayload(token));
  const second = qrMatrix(ticketQrPayload(token));
  assert.deepEqual(first, second, "the matrix must be deterministic or a saved ticket will not match");
  assert.equal(first.length, first[0].length, "the matrix must be square");
  assert.ok(first.length >= 21, "a QR is at least 21 modules on a side");
  const dark = first.flat().filter(Boolean).length;
  const total = first.length * first.length;
  assert.ok(dark > total * 0.2 && dark < total * 0.8, "the modules must not all be one colour");
});

test("a different ticket draws a different QR", () => {
  const one = qrMatrix(ticketQrPayload(token));
  const two = qrMatrix(ticketQrPayload("ffffffffffffffffffffffffffffffff"));
  assert.notDeepEqual(one, two);
});
