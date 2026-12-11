import { readFile } from "node:fs/promises";
import path from "node:path";

import { ImageResponse } from "next/og";
import sharp from "sharp";

import { listEvents } from "@/lib/events";

/**
 * The share card for one event, drawn at request time: the event's own picture
 * on one side, and the facts a person needs before tapping (name, city, date,
 * price) on the other. A card built from the row cannot drift from the page.
 *
 * The Arabic font is shipped in the repo because the renderer has no fonts of
 * its own; without it every Arabic letter comes out as a box.
 */
export const alt = "كارت فعالية على حاضر";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

const BG = "#F5F6FA";
const INK = "#252943";
const MUTED = "#52566B";
const BLUE = "#3A4EFB";
const LIME = "#D7FF43";

async function readAsset(relative: string): Promise<ArrayBuffer> {
  const file = await readFile(path.join(process.cwd(), relative));
  return file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer;
}

/** Reads that do not change between requests are done once. */
let assets: Promise<{ regular: ArrayBuffer; bold: ArrayBuffer; logo: string }> | null = null;
function loadAssets() {
  if (!assets) {
    assets = (async () => {
      const [regular, bold, logo] = await Promise.all([
        readAsset("assets/fonts/plex-arabic-400.woff"),
        readAsset("assets/fonts/plex-arabic-700.woff"),
        readFile(path.join(process.cwd(), "public/logo/haddir-logo-light.png")),
      ]);
      return { regular, bold, logo: "data:image/png;base64," + logo.toString("base64") };
    })();
  }
  return assets;
}

/**
 * The event picture as a PNG data URI, cropped to the card.
 *
 * The renderer only understands PNG, JPEG and GIF, and most event pictures are
 * WebP, which fails the whole render. Converting here also means the crop is
 * decided by us rather than by whatever the platform does with a square image.
 */
async function picture(url: string | undefined): Promise<string | null> {
  if (!url) return null;
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(5000) });
    if (!response.ok) return null;
    const source = Buffer.from(await response.arrayBuffer());
    const png = await sharp(source)
      .resize(468, 630, { fit: "cover", position: "attention" })
      .png()
      .toBuffer();
    return `data:image/png;base64,${png.toString("base64")}`;
  } catch {
    return null;
  }
}

/**
 * One line of Arabic, laid out word by word from the right.
 *
 * The renderer splits a mixed Arabic line into runs and spreads them across the
 * width, which turns "فيلم الدفن الأخير" into three words with holes between
 * them. Handing it one word per item in a reversed row keeps the order right
 * and the spacing ours.
 */
function Line({ text, style }: { text: string; style: React.CSSProperties }) {
  return (
    <div style={{ display: "flex", flexDirection: "row-reverse", flexWrap: "wrap", justifyContent: "flex-start", columnGap: 10, rowGap: 4, ...style }}>
      {text.split(" ").filter(Boolean).map((word, index) => (
        <span key={index}>{word}</span>
      ))}
    </div>
  );
}

function fromPrice(event: { ticketTiers: { price: number }[] }): string {
  const prices = event.ticketTiers.map((tier) => Number(tier.price)).filter((value) => Number.isFinite(value));
  if (!prices.length) return "";
  const cheapest = Math.min(...prices);
  if (cheapest <= 0) return "الدخول مجاني";
  return "من " + cheapest.toLocaleString("en-US") + " ج.س";
}

export default async function Image({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [{ regular, bold, logo }, events] = await Promise.all([loadAssets(), listEvents()]);
  const event = events.find((item) => item.id === id);
  const image = await picture(event?.image && /^https?:\/\//.test(event.image) && !/\/(icons|logo)\//.test(event.image) ? event.image : undefined);

  const title = event?.title ?? "فعاليات السودان";
  const city = event?.city ?? "";
  const when = [event?.date, event?.time].filter(Boolean).join(" · ");
  const venue = event?.venue ?? "";
  const price = event ? fromPrice(event) : "";

  const rendered = new ImageResponse(
    (
      <div
        style={{
          display: "flex",
          width: "100%",
          height: "100%",
          background: BG,
          fontFamily: "Plex Arabic",
        }}
      >
        {image ? (
          <div style={{ display: "flex", width: 468, height: 630, overflow: "hidden", background: "#E6E8F2" }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={image} alt="" width={468} height={630} style={{ objectFit: "cover" }} />
          </div>
        ) : null}

        <div
          style={{
            display: "flex",
            flexDirection: "column",
            justifyContent: "space-between",
            flex: 1,
            padding: "54px 56px 46px",
          }}
        >
          <div style={{ display: "flex", flexDirection: "column", flex: 1, justifyContent: "center" }}>
            <div style={{ display: "flex", width: 84, height: 10, background: BLUE, borderRadius: 99, marginBottom: 26 }} />
            <Line text={title} style={{ fontSize: title.length > 40 ? 40 : title.length > 28 ? 46 : 54, fontWeight: 700, lineHeight: 1.35, color: INK }} />
            <Line text={city} style={{ fontSize: 30, color: MUTED, marginTop: 24 }} />
            <Line text={when} style={{ fontSize: 30, color: MUTED, marginTop: 10 }} />
            {venue ? <Line text={venue} style={{ fontSize: 28, color: MUTED, marginTop: 10 }} /> : null}
            {price ? <Line text={price} style={{ fontSize: 36, fontWeight: 700, color: BLUE, marginTop: 24 }} /> : null}
          </div>

          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={logo} alt="Haddir" width={200} height={45} />
            <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
              <div style={{ display: "flex", width: 14, height: 14, borderRadius: 99, background: LIME }} />
              <div style={{ display: "flex", fontSize: 26, color: MUTED }}>haddir.net</div>
            </div>
          </div>
        </div>
      </div>
    ),
    {
      ...size,
      fonts: [
        { name: "Plex Arabic", data: regular, weight: 400, style: "normal" },
        { name: "Plex Arabic", data: bold, weight: 700, style: "normal" },
      ],
    },
  );

  // A full-colour PNG of a photograph lands around 400 KB. The palette pass
  // takes it under the size chat apps preview happily, with no visible loss on
  // a card that is text and one picture.
  const raw = Buffer.from(await rendered.arrayBuffer());
  const small = await sharp(raw).png({ compressionLevel: 9, palette: true, quality: 82, effort: 7 }).toBuffer();
  return new Response(new Uint8Array(small), {
    headers: {
      "content-type": "image/png",
      "cache-control": "public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800",
    },
  });
}
