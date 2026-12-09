import { NextResponse } from "next/server";
import { isCurrentUserAdmin } from "@/lib/admin-authorization";
import { createEvent, deleteEvent, listEvents, updateEvent, type EventDraft } from "@/lib/events";

async function authorized() {
  const session = await auth();
  const email = session?.user?.email?.trim().toLowerCase();
  const allowedEmails = (process.env.ADMIN_EMAILS ?? "")
    .split(",")
    .map((value) => value.trim().toLowerCase())
    .filter(Boolean);
  return Boolean(email && allowedEmails.includes(email));
}

export async function GET() {
  if (!(await isCurrentUserAdmin())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  try {
    return NextResponse.json(await listEvents());
  } catch {
    return NextResponse.json({ error: "Failed to load events" }, { status: 500 });
  }
}

export async function POST(request: Request) {
  if (!(await authorized())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  try {
    const draft = (await request.json()) as EventDraft;
    return NextResponse.json(await createEvent(draft), { status: 201 });
  } catch {
    return NextResponse.json({ error: "Failed to save event" }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  if (!(await authorized())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  try {
    const { id, draft } = (await request.json()) as { id: string; draft: EventDraft };
    return NextResponse.json(await updateEvent(id, draft));
  } catch {
    return NextResponse.json({ error: "Failed to save event" }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  if (!(await authorized())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  try {
    const { id } = (await request.json()) as { id: string };
    await deleteEvent(id);
    return NextResponse.json({ success: true });
  } catch {
    return NextResponse.json({ error: "Failed to save event" }, { status: 500 });
  }
}
