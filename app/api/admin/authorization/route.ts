import { NextResponse } from "next/server";
import { auth } from "@/auth";

export async function GET() {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ allowed: false }, { status: 401 });

  const email = session.user.email?.trim().toLowerCase();
  const allowedEmails = (process.env.ADMIN_EMAILS ?? "")
    .split(",")
    .map((value) => value.trim().toLowerCase())
    .filter(Boolean);

  return NextResponse.json({ allowed: Boolean(email && allowedEmails.includes(email)) });
}
