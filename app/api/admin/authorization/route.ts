import { NextResponse } from "next/server";
import { isCurrentUserAdmin, isCurrentUserBookingsReviewer } from "@/lib/admin-authorization";

export async function GET(request: Request) {
  const scope = new URL(request.url).searchParams.get("scope");
  const allowed =
    scope === "bookings" ? await isCurrentUserBookingsReviewer() : await isCurrentUserAdmin();
  return NextResponse.json(
    { allowed },
    {
      status: allowed ? 200 : 403,
      headers: { "Cache-Control": "no-store" },
    },
  );
}
