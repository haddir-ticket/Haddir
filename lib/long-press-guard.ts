/**
 * Long press in a web app should feel like an app, not like a web page. This is
 * the one decision the guard makes: the browser's own menu and text selection
 * stay available where a person actually types or pastes, and are refused
 * everywhere else.
 *
 * Kept as a pure function with no imports so it can be tested directly.
 */

const TYPING_TAGS = new Set(["INPUT", "TEXTAREA", "SELECT"]);

/** Anything a person types or pastes into, including contenteditable areas. */
const KEEP_NATIVE_MENU = [
  "input",
  "textarea",
  "select",
  'textarea[contenteditable]',
  '[contenteditable="true"]',
  '[contenteditable=""]',
  "[data-native-menu]",
].join(", ");

type Nodeish = {
  nodeType?: number;
  tagName?: string;
  isContentEditable?: boolean;
  parentElement?: Nodeish | null;
  closest?: (selector: string) => unknown;
};

export function shouldKeepNativeMenu(target: unknown): boolean {
  let node = target as Nodeish | null | undefined;
  if (!node || typeof node !== "object") return false;

  // A long press on text can land on a text node rather than an element.
  if (node.nodeType === 3 && node.parentElement) node = node.parentElement;

  const tag = typeof node.tagName === "string" ? node.tagName.toUpperCase() : "";
  if (TYPING_TAGS.has(tag)) return true;
  if (node.isContentEditable === true) return true;

  if (typeof node.closest === "function") {
    try {
      return Boolean(node.closest(KEEP_NATIVE_MENU));
    } catch {
      return false;
    }
  }
  return false;
}

/**
 * Returns true when the event was blocked, false when the browser keeps its own
 * behaviour. Takes the two things it needs, so a test can call it without a DOM.
 */
export function blockContextMenu(event: { target: unknown; preventDefault: () => void }): boolean {
  if (!event || typeof event.preventDefault !== "function") return false;
  if (shouldKeepNativeMenu(event.target)) return false;
  event.preventDefault();
  return true;
}
