import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

/**
 * The share card is drawn as SVG and rasterised with sharp, because the SVG
 * renderer (librsvg, through pango) shapes Arabic correctly: joined letters,
 * right-to-left order and a normal space between words. The JSX renderer that
 * ships with next/og left roughly 0.85em of dead space between every Arabic
 * word and could not be corrected.
 *
 * The fonts travel with the repo and are copied into a temporary font directory
 * at run time, because the renderer only knows the fonts fontconfig can see and
 * a serverless host has none of ours.
 */

export const CARD = { width: 1200, height: 630 };
// The Arabic subset carries no Latin letters, so a Latin subset rides along and
// pango falls back to it for digits and "haddir.net".
const FONT_FAMILY = "IBM Plex Sans Arabic, Plex Latin";
const FONT_DIR = "/tmp/haddir-og-fonts";
const FONT_CACHE = "/tmp/haddir-og-fonts-cache";

let fontsReady: Promise<void> | null = null;

/**
 * Writes the shipped fonts where fontconfig can find them and points fontconfig
 * at that directory. Runs once per process, before the first render.
 */
export function ensureFonts(): Promise<void> {
  if (!fontsReady) {
    fontsReady = (async () => {
      await mkdir(FONT_DIR, { recursive: true });
      await mkdir(FONT_CACHE, { recursive: true });
      for (const file of ["plex-arabic-400.ttf", "plex-arabic-700.ttf", "plex-latin-400.ttf", "plex-latin-700.ttf"]) {
        const bytes = await readFile(path.join(process.cwd(), "assets/fonts", file));
        await writeFile(path.join(FONT_DIR, file), bytes);
      }
      const conf = path.join(FONT_DIR, "fonts.conf");
      await writeFile(
        conf,
        `<?xml version="1.0"?>
<!DOCTYPE fontconfig SYSTEM "fonts.dtd">
<fontconfig>
  <dir>${FONT_DIR}</dir>
  <cachedir>${FONT_CACHE}</cachedir>
</fontconfig>
`,
      );
      process.env.FONTCONFIG_FILE = conf;
      process.env.FONTCONFIG_PATH = FONT_DIR;
    })();
  }
  return fontsReady;
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

/** A rough character count per line: Arabic averages about 0.55em per letter. */
function charsPerLine(size: number, width: number): number {
  return Math.max(6, Math.floor(width / (size * 0.55)));
}

/** Breaks text into at most `maxLines` lines on word boundaries. */
function wrap(text: string, size: number, width: number, maxLines: number): string[] {
  const limit = charsPerLine(size, width);
  // A lone bar or dash between two halves of a title reads as noise once the
  // line is broken, so it is dropped.
  const words = text.split(/\s+/).filter((word) => word && !/^[|\-–—]+$/.test(word));
  const lines: string[] = [];
  let current = "";
  for (const word of words) {
    const candidate = current ? current + " " + word : word;
    if (candidate.length <= limit) {
      current = candidate;
      continue;
    }
    if (current) lines.push(current);
    current = word;
    if (lines.length === maxLines) break;
  }
  if (current && lines.length < maxLines) lines.push(current);
  // Measured against the words that were laid out, not the raw string: a
  // dropped bar would otherwise make every wrapped title look truncated.
  const source = words.join(" ");
  const truncated = lines.join(" ").length < source.length;
  if (truncated) {
    const last = lines[lines.length - 1] ?? "";
    lines[lines.length - 1] = last.replace(/[\s،,.]*$/, "") + "…";
  }
  return lines.slice(0, maxLines);
}

export type CardContent = {
  title: string;
  city: string;
  when: string;
  venue: string;
  about: string;
  picture: string | null;
  logo: string;
};

/**
 * The card itself. Text is anchored to the right edge and flows right to left;
 * the picture, when there is one, sits on the left at full height.
 *
 * With no picture the text gets the whole width and the block is centred in the
 * canvas, which is what keeps a card without a photograph from looking like a
 * layout with a hole in it.
 */
export function cardSvg(content: CardContent): string {
  const hasPicture = Boolean(content.picture);
  const right = 1150;
  const left = hasPicture ? 500 : 90;
  const textWidth = right - left;
  const parts: string[] = [];

  if (content.picture) {
    parts.push(`<image x="0" y="0" width="468" height="630" preserveAspectRatio="xMidYMid slice" href="${content.picture}"/>`);
  }

  const titleSize = hasPicture
    ? content.title.length > 40 ? 40 : content.title.length > 26 ? 48 : 54
    : content.title.length > 40 ? 56 : content.title.length > 26 ? 66 : 78;
  const bodySize = hasPicture ? 30 : 34;
  const venueSize = hasPicture ? 28 : 32;
  const aboutSize = hasPicture ? 24 : 28;

  type Row = { text: string; size: number; weight: number; fill: string; gapBefore: number };
  const rows: Row[] = [];
  wrap(content.title, titleSize, textWidth, 2).forEach((line, index) =>
    rows.push({ text: line, size: titleSize, weight: 700, fill: "#252943", gapBefore: index === 0 ? 0 : 8 }),
  );
  for (const [text, size] of [[content.city, bodySize], [content.when, bodySize], [content.venue, venueSize]] as [string, number][]) {
    if (!text) continue;
    wrap(text, size, textWidth, 1).forEach((line) => rows.push({ text: line, size, weight: 400, fill: "#52566B", gapBefore: 18 }));
  }
  if (content.about) {
    wrap(content.about, aboutSize, textWidth, 2).forEach((line, index) =>
      rows.push({ text: line, size: aboutSize, weight: 400, fill: "#52566B", gapBefore: index === 0 ? 26 : 10 }),
    );
  }

  const barHeight = 10;
  const barGap = 46;
  const heights = rows.map((row) => Math.round(row.size * 1.32));
  const blockHeight = barHeight + barGap + rows.reduce((sum, row, index) => sum + row.gapBefore + heights[index], 0);

  // The footer owns everything below y=500, so the text block centres in the
  // space above it.
  const startY = hasPicture ? 96 : Math.max(64, Math.round((64 + 500) / 2 - blockHeight / 2));

  // The bar sits at the reading edge: above the text column when there is a
  // picture, and at the right edge of the canvas when the text has the width.
  const barX = hasPicture ? left : right - 84;
  parts.push(`<rect x="${barX}" y="${startY}" width="84" height="${barHeight}" rx="5" fill="#3A4EFB"/>`);

  let cursor = startY + barHeight + barGap;
  rows.forEach((row, index) => {
    cursor += row.gapBefore;
    const baseline = cursor + Math.round(row.size * 0.95);
    parts.push(
      `<text x="${right}" y="${baseline}" text-anchor="end" font-family="${FONT_FAMILY}" font-size="${row.size}" font-weight="${row.weight}" fill="${row.fill}">${escapeXml(row.text)}</text>`,
    );
    cursor += heights[index];
  });

  parts.push(`<image x="${left}" y="534" width="200" height="45" href="${content.logo}"/>`);
  parts.push(
    `<circle cx="${right - 148}" cy="556" r="7" fill="#D7FF43"/>`,
    `<text x="${right}" y="566" text-anchor="end" font-family="${FONT_FAMILY}" font-size="26" fill="#52566B">haddir.net</text>`,
  );

  return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${CARD.width}" height="${CARD.height}" viewBox="0 0 ${CARD.width} ${CARD.height}">
<rect width="${CARD.width}" height="${CARD.height}" fill="#F5F6FA"/>
${parts.join("\n")}
</svg>`;
}
