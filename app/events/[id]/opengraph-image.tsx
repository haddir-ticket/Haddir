import { readFile } from "node:fs/promises";
import path from "node:path";

import sharp from "sharp";

import { listEvents } from "@/lib/events";
import { CARD, cardSvg, ensureFonts } from "@/lib/og-card";

/**
 * The share card for one event: the event's own picture on the left and, on the
 * right, the name, city, date, venue and two lines of the description, with the
 * wordmark and the domain at the foot.
 *
 * The picture is cropped and the card is drawn as SVG, then rasterised here,
 * because that renderer shapes Arabic correctly. The fonts ship with the repo.
 */
export const alt = "كارت فعالية على حاضر";
export const size = { width: CARD.width, height: CARD.height };
export const contentType = "image/png";

/** About two lines at the card's type size, cut on a word boundary. */
function excerpt(text: string | undefined, limit = 120): string {
  const clean = (text || "").replace(/\s+/g, " ").trim();
  if (!clean) return "";
  if (clean.length <= limit) return clean;
  const cut = clean.slice(0, limit);
  const lastSpace = cut.lastIndexOf(" ");
  return (lastSpace > 40 ? cut.slice(0, lastSpace) : cut).trim() + "…";
}

async function picture(url: string | undefined): Promise<string | null> {
  if (!url || !/^https?:\/\//.test(url) || /\/(icons|logo)\//.test(url)) return null;
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(5000) });
    if (!response.ok) return null;
    const source = Buffer.from(await response.arrayBuffer());
    const png = await sharp(source).resize(468, CARD.height, { fit: "cover", position: "attention" }).png().toBuffer();
    return "data:image/png;base64," + png.toString("base64");
  } catch {
    return null;
  }
}

let logoData: Promise<string> | null = null;
function logo(): Promise<string> {
  if (!logoData) {
    logoData = readFile(path.join(process.cwd(), "public/logo/haddir-logo-light.png")).then(
      (bytes) => "data:image/png;base64," + bytes.toString("base64"),
    );
  }
  return logoData;
}

export default async function Image({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  await ensureFonts();
  const [events, logoUri] = await Promise.all([listEvents(), logo()]);
  const event = events.find((item) => item.id === id);

  const about = excerpt(event?.about, 130);
  const svg = cardSvg({
    title: event?.title ?? "فعاليات السودان",
    city: event?.city ?? "",
    when: [event?.date, event?.time].filter(Boolean).join(" · "),
    venue: event?.venue ?? "",
    about: about.replace(/[.\s…]/g, "").length >= 40 ? about : "",
    picture: await picture(event?.image),
    logo: logoUri,
  });

  const png = await sharp(Buffer.from(svg))
    .png({ compressionLevel: 9, palette: true, quality: 82, effort: 7 })
    .toBuffer();

  return new Response(new Uint8Array(png), {
    headers: {
      "content-type": "image/png",
      "cache-control": "public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800",
    },
  });
}
