import { createHmac } from "node:crypto";
import { auth } from "@/auth";
import { NextResponse } from "next/server";

const base64url = (value: string | Buffer) =>
  Buffer.from(value).toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");

/**
 * A short-lived Supabase token for the signed-in user, so the realtime socket
 * is not anonymous. The socket still only receives rows that the RLS policies
 * in 20261211000100_stock_reservation_and_realtime.sql allow this user to read.
 */
export async function GET() {
  const session = await auth();
  const email = session?.user?.email?.trim().toLowerCase();
  if (!email) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const secret = process.env.SUPABASE_JWT_SECRET;
  if (!secret) {
    return NextResponse.json({ error: "Realtime is not configured", code: "no_jwt_secret" }, { status: 501 });
  }

  const issuedAt = Math.floor(Date.now() / 1000);
  const header = base64url(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const payload = base64url(JSON.stringify({
    aud: "authenticated",
    role: "authenticated",
    sub: email,
    email,
    iat: issuedAt,
    exp: issuedAt + 900,
  }));
  const signature = base64url(createHmac("sha256", secret).update(`${header}.${payload}`).digest());

  return NextResponse.json(
    { token: `${header}.${payload}.${signature}` },
    { headers: { "Cache-Control": "no-store" } },
  );
}
