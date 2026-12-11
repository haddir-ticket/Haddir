import assert from "node:assert/strict";
import { test } from "node:test";

import {
  MAX_RECEIPT_BYTES,
  hasValidFileSignature,
  isReceiptSizeAllowed,
  receiptExtension,
} from "../lib/receipt.ts";

const bytes = (...values: number[]) => new Uint8Array(values);
const ascii = (text: string) => new Uint8Array([...text].map((character) => character.charCodeAt(0)));

test("each type we accept maps to the extension it is stored under", () => {
  assert.equal(receiptExtension("image/png"), "png");
  assert.equal(receiptExtension("image/jpeg"), "jpg");
  assert.equal(receiptExtension("image/webp"), "webp");
  assert.equal(receiptExtension("application/pdf"), "pdf");
});

test("a type we do not accept has no extension, so the route refuses it", () => {
  for (const type of ["image/gif", "image/svg+xml", "text/plain", "application/zip", ""]) {
    assert.equal(receiptExtension(type), undefined, `${type} must not be accepted`);
  }
});

test("empty files and files over five megabytes are refused, the boundary itself is allowed", () => {
  assert.equal(isReceiptSizeAllowed(0), false);
  assert.equal(isReceiptSizeAllowed(1), true);
  assert.equal(isReceiptSizeAllowed(MAX_RECEIPT_BYTES), true);
  assert.equal(isReceiptSizeAllowed(MAX_RECEIPT_BYTES + 1), false);
});

test("a real png, jpeg, webp and pdf pass their own signature", () => {
  assert.equal(hasValidFileSignature(bytes(0x89, 0x50, 0x4e, 0x47, 0x0d), "image/png"), true);
  assert.equal(hasValidFileSignature(bytes(0xff, 0xd8, 0xff, 0xe0), "image/jpeg"), true);
  const webp = new Uint8Array([...ascii("RIFF"), 0, 0, 0, 0, ...ascii("WEBP")]);
  assert.equal(hasValidFileSignature(webp, "image/webp"), true);
  assert.equal(hasValidFileSignature(ascii("%PDF-1.7"), "application/pdf"), true);
});

test("a file whose bytes do not match its declared type is refused", () => {
  const pdfNamedPng = ascii("%PDF-1.7");
  assert.equal(hasValidFileSignature(pdfNamedPng, "image/png"), false);
  const pngNamedPdf = bytes(0x89, 0x50, 0x4e, 0x47);
  assert.equal(hasValidFileSignature(pngNamedPdf, "application/pdf"), false);
  const riffNotWebp = new Uint8Array([...ascii("RIFF"), 0, 0, 0, 0, ...ascii("WAVE")]);
  assert.equal(hasValidFileSignature(riffNotWebp, "image/webp"), false);
});

test("an empty or truncated file never passes a signature check", () => {
  for (const type of ["image/png", "image/jpeg", "image/webp", "application/pdf"]) {
    assert.equal(hasValidFileSignature(new Uint8Array(), type), false, `${type} must reject an empty file`);
    assert.equal(hasValidFileSignature(bytes(0x89), type), false, `${type} must reject one byte`);
  }
});
