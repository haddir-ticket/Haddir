"use client";

import { useEffect } from "react";
import { subscribeToDataChanges } from "@/lib/realtime";

/** One socket for the whole app; screens just read the shared cache. */
export default function RealtimeBridge() {
  useEffect(() => subscribeToDataChanges(), []);
  return null;
}
