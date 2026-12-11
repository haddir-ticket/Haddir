// Checks for the long-press guard: the decision function, and the two places
// that make it real (the shell CSS and the component mounted in the app shell).
// Runs with node --experimental-strip-types so it can import the TypeScript
// module the app itself uses.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

import { blockContextMenu, shouldKeepNativeMenu } from "../../lib/long-press-guard.ts";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const read = (path) => readFileSync(join(root, path), "utf8");

const fakeEvent = (target) => {
  const event = { target, prevented: false, preventDefault() { event.prevented = true; } };
  return event;
};

test("a long press on ordinary page content is refused", () => {
  const event = fakeEvent({ tagName: "DIV", nodeType: 1, closest: () => null });
  assert.equal(blockContextMenu(event), true);
  assert.equal(event.prevented, true);
});

test("a long press on text inside a card is refused", () => {
  const text = { nodeType: 3, parentElement: { tagName: "SPAN", nodeType: 1, closest: () => null } };
  assert.equal(shouldKeepNativeMenu(text), false);
});

test("the native menu survives inside a typing field", () => {
  for (const tagName of ["INPUT", "TEXTAREA", "SELECT"]) {
    const event = fakeEvent({ tagName, nodeType: 1, closest: () => null });
    assert.equal(blockContextMenu(event), false, tagName);
    assert.equal(event.prevented, false, tagName);
  }
});

test("the native menu survives inside a contenteditable area", () => {
  const event = fakeEvent({ tagName: "DIV", nodeType: 1, isContentEditable: true, closest: () => null });
  assert.equal(blockContextMenu(event), false);
  assert.equal(event.prevented, false);
});

test("the native menu survives on a node marked data-native-menu", () => {
  const event = fakeEvent({ tagName: "P", nodeType: 1, closest: () => ({}) });
  assert.equal(blockContextMenu(event), false);
});

test("an event with no target is still page content, and a missing event is not an error", () => {
  // A contextmenu event always has a target in a browser; when it does not, the
  // safe reading is page content, so the menu is refused rather than allowed.
  const noTarget = fakeEvent(null);
  assert.equal(blockContextMenu(noTarget), true);
  assert.equal(noTarget.prevented, true);
  // Nothing to prevent on: no crash, and no claim of having blocked anything.
  assert.equal(blockContextMenu(undefined), false);
  assert.equal(blockContextMenu({ target: null }), false);
});

test("the shell turns off selection and the iOS callout, and turns them back on for typing", () => {
  const css = read("app/globals.css");
  assert.match(css, /html,body\{[^}]*user-select:none/, "html/body must set user-select:none");
  assert.match(css, /html,body\{[^}]*-webkit-touch-callout:none/, "html/body must set -webkit-touch-callout:none");
  const exception = css.match(/input,textarea,select,\[contenteditable="true"\][^{]*\{[^}]*\}/);
  assert.ok(exception, "a rule must re-enable selection for typing fields");
  assert.match(exception[0], /user-select:text/, "typing fields must keep user-select:text");
});

test("the guard is mounted in the app shell", () => {
  const shell = read("components/AppShell.tsx");
  assert.match(shell, /import LongPressGuard from "\.\/LongPressGuard"/, "AppShell must import the guard");
  assert.match(shell, /<LongPressGuard \/>/, "AppShell must render the guard");
});

test("the guard blocks the contextmenu event through the shared decision", () => {
  const component = read("components/LongPressGuard.tsx");
  assert.match(component, /addEventListener\("contextmenu"/, "the guard must listen for contextmenu");
  assert.match(component, /blockContextMenu\(/, "the guard must use the shared decision");
  assert.match(component, /removeEventListener\("contextmenu"/, "the guard must clean up its listener");
});
