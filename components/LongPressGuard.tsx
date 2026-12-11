"use client";

import { useEffect } from "react";

import { blockContextMenu } from "@/lib/long-press-guard";

/**
 * Stops the browser's long-press menu (copy link, open in Chrome, download the
 * link) everywhere in the app, and leaves it alone inside anything a person
 * types or pastes into. The CSS in globals.css turns off the text selection and
 * the iOS callout that go with a long press; this covers the menu itself.
 */
export default function LongPressGuard() {
  useEffect(() => {
    const onContextMenu = (event: MouseEvent) => {
      blockContextMenu(event);
    };
    document.addEventListener("contextmenu", onContextMenu);
    return () => document.removeEventListener("contextmenu", onContextMenu);
  }, []);

  return null;
}
