import assert from "node:assert/strict";
import { test } from "node:test";

/**
 * What the browser is actually served, checked as text.
 *
 * Every one of these has gone wrong on this project already:
 *  - the manifest link rendered at the top of the body, so Chrome reported
 *    no-manifest and "add to home screen" made a shortcut instead of an app;
 *  - the ticket card painted itself with theme variables, so in dark mode it
 *    went black and its QR modules turned near-white on white.
 * A green build does not catch either, because neither is a type error.
 *
 * Runs against SMOKE_URL, which the workflow points at a local next start.
 * Without it the test skips, so a plain `npm test` needs no server.
 */
const base = process.env.SMOKE_URL?.replace(/\/+$/, "");
const skip = base ? false : "set SMOKE_URL to a running server, for example http://127.0.0.1:3000";

async function text(path: string): Promise<string> {
  const response = await fetch(base + path);
  assert.equal(response.status, 200, `${path} answered ${response.status}`);
  return response.text();
}

test("the served page carries exactly one manifest link, inside the head", { skip }, async () => {
  const html = await text("/");
  const headEnd = html.indexOf("</head>");
  assert.ok(headEnd > 0, "the page has no closing head tag");

  const links = html.match(/<link[^>]+rel="manifest"[^>]*>/g) ?? [];
  assert.equal(links.length, 1, `expected one manifest link, found ${links.length}`);

  const at = html.indexOf(links[0]);
  assert.ok(at < headEnd, "the manifest link is outside the head, so Chrome will not read it");
});

test("the manifest parses and carries what an install needs", { skip }, async () => {
  const manifest = JSON.parse(await text("/manifest.webmanifest"));

  assert.equal(typeof manifest.name, "string");
  assert.ok(manifest.name.length > 0, "the manifest has no name");
  assert.equal(manifest.start_url, "/");
  assert.equal(manifest.scope, "/");
  assert.equal(manifest.display, "standalone");

  const sizes = (manifest.icons ?? []).map((icon: { sizes?: string }) => icon.sizes);
  assert.ok(sizes.includes("192x192"), "no 192 icon");
  assert.ok(sizes.includes("512x512"), "no 512 icon");
  assert.ok(
    (manifest.icons ?? []).some((icon: { purpose?: string }) => (icon.purpose ?? "").includes("maskable")),
    "no maskable icon",
  );
});

test("the ticket is paper in both themes, with a fixed dark QR", { skip }, async () => {
  const html = await text("/tickets");
  const assets = [...html.matchAll(/\/_next\/static\/[^"']+\.(?:css|js)/g)].map((match) => match[0]);
  assert.ok(assets.length > 0, "the tickets page loads no assets");

  const bodies = await Promise.all(assets.map((asset) => text(asset)));
  const all = bodies.join("\n");

  assert.ok(all.includes("--ticket-paper:#FFFFFF"), "the ticket no longer pins its paper colour");
  assert.ok(all.includes("--ticket-paper-ink:#252943"), "the ticket no longer pins its ink colour");
  assert.ok(
    all.includes('fill="#0B0B0F"') || all.includes('"#0B0B0F"'),
    "the QR modules are not a fixed dark colour, so dark mode can wash them out",
  );
});
