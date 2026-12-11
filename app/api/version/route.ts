import { NextResponse } from "next/server";
import { buildId } from "@/lib/build-id";

export const dynamic = "force-dynamic";

export function GET() {
  return NextResponse.json({ build: buildId() }, { headers: { "Cache-Control": "no-store" } });
}
