"use client";

import { useEffect, useRef } from "react";
import { useSession } from "next-auth/react";
import { getFavorites, clearLocalFavorites } from "@/lib/favorites";
import { importFavorites } from "@/lib/favorites-api";

/**
 * Moves a visitor's old browser-only favourites into the table once, the first
 * time we see him signed in, then clears the local copy so it does not run twice.
 */
export default function FavoritesImporter() {
  const { status } = useSession();
  const done = useRef(false);

  useEffect(() => {
    if (status !== "authenticated" || done.current) return;
    const local = getFavorites();
    if (!local.length) { clearLocalFavorites(); return; }
    done.current = true;
    void importFavorites(local).then((ok) => {
      if (ok) clearLocalFavorites();
    });
  }, [status]);

  return null;
}
