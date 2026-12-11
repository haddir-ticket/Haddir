import Link from "next/link";
import { qrMatrix } from "@/lib/qr";
import TicketLinkSave from "@/components/TicketLinkSave";

export type TicketLinkTicket = { ticketNo: string; qr: string; code: string; used: boolean };

export type TicketLinkData = {
  state: "ok" | "invalid" | "unavailable";
  eventTitle?: string;
  when?: string;
  place?: string;
  bookingNo?: string;
  holder?: string;
  tier?: string;
  quantity?: number;
  tickets?: TicketLinkTicket[];
};

const shell: React.CSSProperties = {
  minHeight: "100vh",
  background: "var(--dark-page)",
  color: "var(--light-white)",
  padding: "22px 16px 40px",
};

function Qr({ value }: { value: string }) {
  const modules = qrMatrix(value);
  const size = modules.length;
  let path = "";
  for (let row = 0; row < size; row += 1) {
    for (let col = 0; col < size; col += 1) {
      if (modules[row][col]) path += "M" + col + " " + row + "h1v1h-1z";
    }
  }
  return (
    <svg viewBox={"0 0 " + size + " " + size} width="210" height="210" role="img" aria-label="رمز QR للتذكرة" shapeRendering="crispEdges">
      <rect width={size} height={size} fill="var(--light-white)" />
      <path d={path} fill="var(--dark-page)" />
    </svg>
  );
}

function Notice({ title, body }: { title: string; body: string }) {
  return (
    <main dir="rtl" style={{ ...shell, display: "grid", placeItems: "center" }}>
      <section style={{ maxWidth: 420, textAlign: "center", background: "var(--dark-page)", border: "1px solid color-mix(in srgb, var(--light-white) 10%, transparent)", borderRadius: 22, padding: 26 }}>
        <h1 style={{ margin: "0 0 10px", fontSize: 19 }}>{title}</h1>
        <p style={{ margin: "0 0 18px", fontSize: 13.5, lineHeight: 1.8, color: "var(--ink-faint)" }}>{body}</p>
        <Link href="/" style={{ display: "inline-flex", minHeight: 44, alignItems: "center", padding: "0 18px", borderRadius: 14, background: "var(--brand-blue)", color: "var(--light-white)", textDecoration: "none", fontWeight: 800, fontSize: 13.5 }}>افتح حاضر</Link>
      </section>
    </main>
  );
}

export default function TicketLinkView({ data }: { data: TicketLinkData }) {
  if (data.state === "invalid") {
    return <Notice title="الرابط منتهي أو غير صالح" body="لو عندك حساب في حاضر، افتح التطبيق وتذكرتك موجودة في «تذاكري»." />;
  }
  if (data.state === "unavailable") {
    return <Notice title="التذكرة مو متاحة" body="هذا الحجز مو معتمد أو اتلغى. تواصل مع إدارة الفعالية." />;
  }

  const fileName = "ticket-"
    + String(data.bookingNo || data.tickets?.[0]?.ticketNo || "haddir").replace(/[^a-zA-Z0-9-]/g, "_")
    + ".png";

  return (
    <main dir="rtl" style={shell}>
      <div style={{ maxWidth: 460, margin: "0 auto", display: "grid", gap: 16 }}>
        <header style={{ display: "grid", gap: 4 }}>
          <small style={{ fontSize: 11, letterSpacing: 1, color: "var(--ink-faint)" }}>HADDIR / حاضر</small>
          <h1 style={{ margin: 0, fontSize: 21, fontWeight: 900 }}>{data.eventTitle || "فعالية"}</h1>
          <span style={{ fontSize: 12.5, color: "var(--ink-faint)" }}>{[data.when, data.place].filter(Boolean).join(" · ")}</span>
        </header>

        <section style={{ background: "var(--dark-page)", border: "1px solid color-mix(in srgb, var(--light-white) 8%, transparent)", borderRadius: 22, padding: 18, display: "grid", gap: 6 }}>
          <span style={{ fontSize: 12, color: "var(--ink-faint)" }}>الحجز {data.bookingNo || ""}</span>
          <strong style={{ fontSize: 15 }}>{data.tier || "تذكرة"} · {data.quantity ?? 1} {Number(data.quantity) === 1 ? "شخص" : "أشخاص"}</strong>
          <span style={{ fontSize: 12.5, color: "var(--ink-faint)" }}>{data.holder || ""}</span>
        </section>

        {(data.tickets ?? []).length ? (
          <TicketLinkSave fileName={fileName}>
            {(data.tickets ?? []).map((ticket) => (
              <section key={ticket.ticketNo} style={{ background: "var(--light-white)", color: "var(--dark-page)", borderRadius: 22, padding: 18, display: "grid", gap: 12, justifyItems: "center" }}>
                <Qr value={ticket.qr} />
                {ticket.code ? <span style={{ fontFamily: "ui-monospace, monospace", fontSize: 17, letterSpacing: 2, direction: "ltr" }}>{ticket.code}</span> : null}
                <span style={{ fontSize: 12, color: "var(--ink-muted)" }}>تذكرة {ticket.ticketNo}</span>
                {ticket.used ? <span style={{ fontSize: 12, fontWeight: 800, color: "var(--state-error)" }}>استُخدمت</span> : null}
              </section>
            ))}
          </TicketLinkSave>
        ) : null}

        <p style={{ margin: 0, fontSize: 11.5, lineHeight: 1.9, color: "var(--ink-faint)" }}>
          هذا الرابط يفتح تذكرة هذا الحجز فقط. أي شخص عنده الرابط يقدر يشوفها ويستخدمها، فخليه عندك.
        </p>
      </div>
    </main>
  );
}
