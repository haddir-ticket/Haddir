import { NextResponse } from "next/server";
import { isCurrentUserAdmin } from "@/lib/admin-authorization";

export async function GET() {
  const allowed = await isCurrentUserAdmin();
  return NextResponse.json(
    { allowed },
    {
      status: allowed ? 200 : 403,
      headers: { "Cache-Control": "no-store" },
    },
  );
}
