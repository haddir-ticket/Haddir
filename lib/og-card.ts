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
 * the picture sits on the left, cropped to the full height.
 */
export function cardSvg(content: CardContent): string {
  const right = 1150;
  const textWidth = right - 500;
  const parts: string[] = [];

  if (content.picture) {
    parts.push(`<image x="0" y="0" width="468" height="630" preserveAspectRatio="xMidYMid slice" href="${content.picture}"/>`);
  }

  parts.push(`<rect x="500" y="96" width="84" height="10" rx="5" fill="#3A4EFB"/>`);

  let y = 186;
  const titleSize = content.title.length > 40 ? 40 : content.title.length > 26 ? 48 : 54;
  for (const line of wrap(content.title, titleSize, textWidth, 2)) {
    parts.push(
      `<text x="${right}" y="${y}" text-anchor="end" font-family="${FONT_FAMILY}" font-size="${titleSize}" font-weight="700" fill="#252943">${escapeXml(line)}</text>`,
    );
    y += Math.round(titleSize * 1.25);
  }

  y += 22;
  for (const [text, size] of [
    [content.city, 30],
    [content.when, 30],
    [content.venue, 28],
  ] as [string, number][]) {
    if (!text) continue;
    for (const line of wrap(text, size, textWidth, 1)) {
      parts.push(
        `<text x="${right}" y="${y}" text-anchor="end" font-family="${FONT_FAMILY}" font-size="${size}" fill="#52566B">${escapeXml(line)}</text>`,
      );
      y += Math.round(size * 1.45);
    }
  }

  if (content.about && y < 430) {
    y += 12;
    for (const line of wrap(content.about, 24, textWidth, 2)) {
      parts.push(
        `<text x="${right}" y="${y}" text-anchor="end" font-family="${FONT_FAMILY}" font-size="24" fill="#52566B">${escapeXml(line)}</text>`,
      );
      y += 38;
    }
  }

  parts.push(`<image x="500" y="534" width="200" height="45" href="${content.logo}"/>`);
  parts.push(
    `<circle cx="1002" cy="556" r="7" fill="#D7FF43"/>`,
    `<text x="${right}" y="566" text-anchor="end" font-family="${FONT_FAMILY}" font-size="26" fill="#52566B">haddir.net</text>`,
  );

  return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${CARD.width}" height="${CARD.height}" viewBox="0 0 ${CARD.width} ${CARD.height}">
<rect width="${CARD.width}" height="${CARD.height}" fill="#F5F6FA"/>
${parts.join("\n")}
</svg>`;
}
