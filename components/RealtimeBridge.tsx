"use client";

import { useEffect } from "react";
import { useSession } from "next-auth/react";
import { bellBindings } from "@/lib/live-bindings";
import { subscribeLive } from "@/lib/realtime";

/**
 * The header bell. It is the one watch that is not tied to a single screen, so
 * it lives here: this person's own notices, filtered by their email, and
 * nothing else. Every other subscription belongs to the screen that shows it.
 */
export default function RealtimeBridge() {
  const { data: session } = useSession();
  const email = session?.user?.email ?? "";

  useEffect(() => {
    if (!email) return;
    return subscribeLive(bellBindings(email));
  }, [email]);

  return null;
}
