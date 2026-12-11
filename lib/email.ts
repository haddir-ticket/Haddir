/**
 * Transactional email through Resend. The key lives in the environment
 * (RESEND_API_KEY), never in the repo; with no key the send is skipped and the
 * caller carries on, so a missing key can never block an approval.
 */
const RESEND_ENDPOINT = "https://api.resend.com/emails";

export type BookingConfirmation = {
  to: string;
  customerName?: string | null;
  eventTitle: string;
  when: string;
  place?: string | null;
  tier: string;
  quantity: number;
  total?: number | null;
  bookingNo?: string | null;
  link: string;
};

export type SendResult = { ok: boolean; id?: string; skipped?: boolean; error?: string };

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function money(value?: number | null): string {
  if (value === null || value === undefined || Number.isNaN(Number(value))) return "";
  return new Intl.NumberFormat("ar-SD-u-nu-latn", { maximumFractionDigits: 0 }).format(Number(value)) + " ج.س";
}

function layout(rows: string[], link: string, footerNote: string): string {
  return `<!doctype html><html dir="rtl" lang="ar"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>حاضر</title></head>
<body style="margin:0;padding:0;background:#0b1020;">
<div style="background:#0b1020;padding:28px 16px;font-family:'Segoe UI',Tahoma,Arial,sans-serif;">
  <div style="max-width:480px;margin:0 auto;background:#151d36;border:1px solid #ffffff1a;border-radius:20px;padding:24px;color:#ffffff;">
    <div style="font-size:11px;letter-spacing:2px;color:#8fa2d0;margin-bottom:14px;">HADDIR / حاضر</div>
    <h1 style="margin:0 0 6px;font-size:20px;font-weight:800;color:#ffffff;">تم اعتماد حجزك</h1>
    <p style="margin:0 0 18px;font-size:13px;color:#c6d0eb;line-height:1.8;">تذكرتك جاهزة. افتحها من الزر تحت، وبتلقاها كمان في «تذاكري» داخل التطبيق.</p>
    <table role="presentation" cellpadding="0" cellspacing="0" style="width:100%;border-collapse:collapse;font-size:13px;color:#e8edfb;">
      ${rows.join("")}
    </table>
    <div style="margin:22px 0 6px;">
      <a href="${escapeHtml(link)}" style="display:inline-block;background:#3A4EFB;color:#ffffff;text-decoration:none;font-weight:800;font-size:14px;padding:13px 26px;border-radius:14px;">افتح تذكرتك</a>
    </div>
    <p style="margin:14px 0 0;font-size:11px;line-height:1.9;color:#8fa2d0;">${footerNote}</p>
  </div>
  <div style="max-width:480px;margin:14px auto 0;font-size:11px;color:#5f6f9a;text-align:center;">حاضر — haddir.net</div>
</div>
</body></html>`;
}

function row(label: string, value: string): string {
  if (!value) return "";
  return `<tr><td style="padding:7px 0;color:#8fa2d0;white-space:nowrap;vertical-align:top;">${escapeHtml(label)}</td><td style="padding:7px 10px 7px 0;font-weight:700;">${escapeHtml(value)}</td></tr>`;
}

export async function sendBookingConfirmation(data: BookingConfirmation): Promise<SendResult> {
  const key = process.env.RESEND_API_KEY;
  if (!key) return { ok: false, skipped: true, error: "RESEND_API_KEY is not set" };

  const from = process.env.RESEND_FROM || "حاضر <bookings@haddir.net>";
  const subject = "تذكرتك جاهزة — " + data.eventTitle;
  const rows = [
    row("الفعالية", data.eventTitle),
    row("التاريخ", data.when),
    row("المكان", data.place ?? ""),
    row("الفئة", data.tier),
    row("العدد", String(data.quantity)),
    row("الإجمالي", money(data.total)),
    row("رقم الحجز", data.bookingNo ?? ""),
  ];
  const html = layout(rows, data.link, "الرابط يفتح تذكرة هذا الحجز بس. لا تشاركه: أي شخص يفتحه يقدر يستخدم التذكرة.");
  const text = [
    "تم اعتماد حجزك" + (data.customerName ? "، " + data.customerName : "") + ".",
    "الفعالية: " + data.eventTitle,
    "التاريخ: " + data.when,
    data.place ? "المكان: " + data.place : "",
    "الفئة: " + data.tier,
    "العدد: " + data.quantity,
    money(data.total) ? "الإجمالي: " + money(data.total) : "",
    data.bookingNo ? "رقم الحجز: " + data.bookingNo : "",
    "",
    "تذكرتك: " + data.link,
    "",
    "الرابط يفتح تذكرة هذا الحجز بس. لا تشاركه.",
  ].filter(Boolean).join("\n");

  try {
    const response = await fetch(RESEND_ENDPOINT, {
      method: "POST",
      headers: { Authorization: "Bearer " + key, "Content-Type": "application/json" },
      body: JSON.stringify({ from, to: [data.to], subject, html, text }),
    });
    const payload = (await response.json().catch(() => null)) as { id?: string; message?: string } | null;
    if (!response.ok) return { ok: false, error: payload?.message || "Resend responded " + response.status };
    return { ok: true, id: payload?.id };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "send failed" };
  }
}
