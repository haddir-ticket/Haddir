"use client";

import { useCallback, useEffect, useState } from "react";

import { enablePush, readPushState, type PushState } from "@/lib/push-client";
import { useDisplayMode } from "@/lib/display-mode";

export type PushController = {
  /** What this browser can do right now, or "hidden" while it is not our turn. */
  state: PushState;
  setState: (state: PushState) => void;
  /** Ask, subscribe and store. Returns the state the browser ended in. */
  enable: () => Promise<PushState>;
};

type Options = {
  /** Read the browser only when the surface is actually going to show something. */
  enabled?: boolean;
  /** What to report when the browser cannot be read at all. */
  errorState?: PushState;
};

/**
 * The state machine the three phone-notification surfaces share: the first-open
 * prompt, the notifications screen and the settings screen. Each of them used to
 * carry its own copy of the same read-then-ask logic; what differs between them
 * is only what they draw for a state, which stays in the component.
 */
export function usePush({ enabled = true, errorState = "unsupported" }: Options = {}): PushController {
  const mode = useDisplayMode();
  const [state, setState] = useState<PushState>(enabled ? "checking" : "hidden");

  useEffect(() => {
    if (!enabled || mode === null) return;
    let live = true;
    void readPushState(mode === "installed")
      .then((next) => {
        if (live) setState(next);
      })
      .catch(() => {
        if (live) setState(errorState);
      });
    return () => {
      live = false;
    };
  }, [enabled, errorState, mode]);

  const enable = useCallback(async () => {
    setState("working");
    const next = await enablePush();
    setState(next);
    return next;
  }, []);

  return { state, setState, enable };
}
