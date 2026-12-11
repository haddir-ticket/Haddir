"use client";

import Link from "next/link";
import { House } from "lucide-react";

/**
 * The way out of a role screen that does not end the session.
 * Same words, same shape, same place on every screen that can trap a user.
 */
export default function BackToSite({ variant = "header", className }: { variant?: "header" | "drawer"; className?: string }) {
  const style: React.CSSProperties = {
    display: "inline-flex",
    alignItems: "center",
    justifyContent: variant === "drawer" ? "flex-start" : "center",
    gap: 8,
    minHeight: 44,
    padding: "0 14px",
    width: variant === "drawer" ? "100%" : undefined,
    margin: variant === "drawer" ? "4px 0 10px" : undefined,
    border: "1px solid var(--border-subtle)",
    borderRadius: 14,
    background: "var(--surface)",
    color: "var(--text-primary)",
    font: "inherit",
    fontSize: 13,
    fontWeight: 700,
    textDecoration: "none",
  };
  return (
    <Link href="/" className={className} style={style} aria-label="رجوع للموقع">
      <House size={18} />
      رجوع للموقع
    </Link>
  );
}
