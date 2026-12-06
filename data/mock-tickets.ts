import { mockEvents } from "@/data/mock-events";

export type TicketStatus = "new" | "used";
export type TicketItem = {
  ticketNumber: string;
  eventId: number;
  status: TicketStatus;
  attendees: number;
};

export const mockTickets: TicketItem[] = [
  { ticketNumber: "HD-2026-001842", eventId: 1, status: "new", attendees: 2 },
  { ticketNumber: "HD-2026-001396", eventId: 3, status: "used", attendees: 1 },
];

export const ticketEvents = mockEvents;
