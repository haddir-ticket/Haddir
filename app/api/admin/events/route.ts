import { NextResponse } from "next/server";
import { isCurrentUserAdmin } from "@/lib/admin-authorization";
import { EventDeleteBlockedError, createEvent, deleteEvent, listEvents, updateEvent, type EventDraft } from "@/lib/events";

export async function GET() {
  if (!(await isCurrentUserAdmin())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  try {
    return NextResponse.json(await listEvents());
  } catch {
    return NextResponse.json({ error: "Failed to load events" }, { status: 500 });
  }
}

export async function POST(request: Request) {
  if (!(await isCurrentUserAdmin())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  try {
    const draft = (await request.json()) as EventDraft;
    return NextResponse.json(await createEvent(draft), { status: 201 });
  } catch {
    return NextResponse.json({ error: "Failed to save event" }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  if (!(await isCurrentUserAdmin())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  try {
    const { id, draft } = (await request.json()) as { id: string; draft: EventDraft };
    return NextResponse.json(await updateEvent(id, draft));
  } catch {
    return NextResponse.json({ error: "Failed to save event" }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  if (!(await isCurrentUserAdmin())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  try {
    const { id } = (await request.json()) as { id: string };
    if (!id || typeof id !== "string") {
      return NextResponse.json({ error: "Missing event id" }, { status: 400 });
    }
    await deleteEvent(id);
    return NextResponse.json({ success: true });
  } catch (error) {
    if (error instanceof EventDeleteBlockedError) {
      return NextResponse.json(
        { error: "event_has_bookings", bookingCount: error.bookingCount },
        { status: 409 },
      );
    }
    return NextResponse.json({ error: "Failed to delete event" }, { status: 500 });
  }
}