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
export const runtime = "nodejs";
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

/** An inline picture this big is not a card image; it is a mistake in the row. */
const MAX_INLINE_PICTURE = 6 * 1024 * 1024;

/**
 * The event's picture, cropped to the card's left column and returned as a data
 * URI, or null when the event has nothing worth showing.
 *
 * Most events store a Storage URL. An event created before the uploader existed
 * can still carry its picture inline as a `data:image/...;base64` value, and
 * that is a real picture, so it is decoded here instead of dropped: dropping it
 * is what left a live event's share card with no photograph on it.
 */
async function picture(url: string | undefined): Promise<string | null> {
  if (!url || /\/(icons|logo)\//.test(url)) return null;
  try {
    let source: Buffer;
    if (url.startsWith("data:image/")) {
      const comma = url.indexOf(",");
      if (comma < 0 || !url.slice(0, comma).includes(";base64")) return null;
      const encoded = url.slice(comma + 1);
      if (encoded.length > MAX_INLINE_PICTURE) return null;
      source = Buffer.from(encoded, "base64");
    } else if (/^https?:\/\//.test(url)) {
      const response = await fetch(url, { signal: AbortSignal.timeout(5000) });
      if (!response.ok) return null;
      source = Buffer.from(await response.arrayBuffer());
    } else {
      return null;
    }
    if (!source.length) return null;
    const png = await sharp(source).resize(468, CARD.height, { fit: "cover", position: "attention" }).png().toBuffer();
    return "data:image/png;base64," + png.toString("base64");
  } catch {
    return null;
  }
}

let logoData: Promise<string> | null = null;
function logo(): Promise<string> {
  if (!logoData) {
    // assets/ is traced into the function bundle; public/ is served by the CDN and
    // is not reliably on disk inside the serverless function.
    logoData = readFile(path.join(process.cwd(), "assets/haddir-logo-light.png")).then(
      (bytes) => "data:image/png;base64," + bytes.toString("base64"),
    );
  }
  return logoData;
}

/**
 * The site card, served when a card cannot be drawn. A share link must never
 * point at a broken image: a generic card is a worse card, not a failure.
 */
async function staticCard(): Promise<Response> {
  const base = process.env.NEXT_PUBLIC_SITE_URL || "https://haddir.net";
  try {
    const response = await fetch(new URL("/og/haddir-og.png", base), { signal: AbortSignal.timeout(5000) });
    if (response.ok) {
      const bytes = new Uint8Array(await response.arrayBuffer());
      return new Response(bytes, {
        status: 200,
        headers: {
          "content-type": "image/png",
          "cache-control": "public, max-age=60, s-maxage=300, stale-while-revalidate=600",
          "x-card-fallback": "1",
        },
      });
    }
  } catch {
    // fall through to the redirect
  }
  return Response.redirect(new URL("/og/haddir-og.png", base), 307);
}

export default async function Image({ params }: { params: Promise<{ id: string }> }) {
  try {
    return await card(params);
  } catch (error) {
    // Never answer a share-card request with a 500: crawlers cache the broken
    // result. Log the real reason for the runtime logs and serve the site card.
    console.error("[opengraph-image] card drawing failed, serving the site card:", error);
    return staticCard();
  }
}

async function card(params: Promise<{ id: string }>): Promise<Response> {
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
