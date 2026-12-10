import { NextResponse } from "next/server";
import { getCurrentUserRole, isCurrentUserAdmin, isCurrentUserBookingsReviewer } from "@/lib/admin-authorization";

export async function GET(request: Request) {
  const scope = new URL(request.url).searchParams.get("scope");
  const role = await getCurrentUserRole();
  const allowed =
    scope === "bookings" ? await isCurrentUserBookingsReviewer() : await isCurrentUserAdmin();
  // `role` is the caller's own role; the role screens use it to gate themselves.
  return NextResponse.json(
    { allowed, role },
    {
      status: allowed ? 200 : 403,
      headers: { "Cache-Control": "no-store" },
    },
  );
}
