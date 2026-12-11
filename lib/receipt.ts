/**
 * What counts as a payment receipt.
 *
 * The browser sends a type and the file bytes, and both have to agree: a file
 * renamed to .png but holding a PDF is refused, because the storage bucket is
 * served back to the review screen and a mislabelled file is how an upload
 * becomes something other than an image.
 */
export const MAX_RECEIPT_BYTES = 5 * 1024 * 1024;

export const RECEIPT_TYPES = new Map([
  ["image/jpeg", "jpg"],
  ["image/png", "png"],
  ["image/webp", "webp"],
  ["application/pdf", "pdf"],
]);

/** The stored extension for a receipt type, or undefined when the type is not one we take. */
export function receiptExtension(mimeType: string): string | undefined {
  return RECEIPT_TYPES.get(mimeType);
}

/** Empty files and files over the limit are refused before anything is uploaded. */
export function isReceiptSizeAllowed(byteSize: number): boolean {
  return byteSize > 0 && byteSize <= MAX_RECEIPT_BYTES;
}

/** The first bytes of the file must match the type the browser declared. */
export function hasValidFileSignature(bytes: Uint8Array, mimeType: string): boolean {
  if (mimeType === "image/jpeg") return bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  if (mimeType === "image/png") return bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47;
  if (mimeType === "image/webp") return String.fromCharCode(...bytes.slice(0, 4)) === "RIFF" && String.fromCharCode(...bytes.slice(8, 12)) === "WEBP";
  if (mimeType === "application/pdf") return String.fromCharCode(...bytes.slice(0, 5)) === "%PDF-";
  return false;
}
