/**
 * Serialisers for TeletextPage:
 *   toPlain(page)   → plain text ≤1024 bytes  (R4.1)
 *   toHTML(page)    → CSS-grid HTML frame      (R4)
 *   toSMS(pages)    → ≤3×160 char segments    (R4.2)
 *   toEditTf(page)  → edit.tf URL-hash string  (design.md)
 */

import { type Cell, type TeletextPage, rowText } from "./model.ts";

// ---------------------------------------------------------------------------
// Plain text
// ---------------------------------------------------------------------------

/**
 * Strip attributes and return a plain-text representation.
 * Each row becomes one line; trailing spaces are trimmed.
 * Total length is kept under 1024 bytes by truncating excess rows.
 */
export function toPlain(page: TeletextPage): string {
  const lines: string[] = [];
  for (const row of page.rows) {
    lines.push(rowText(row).trimEnd());
  }
  let result = lines.join("\n");
  // Enforce 1024-byte budget (UTF-8; for ASCII teletext content this is 1-to-1)
  if (new TextEncoder().encode(result).length > 1024) {
    // Trim from the bottom up until we fit
    while (lines.length > 0 && new TextEncoder().encode(lines.join("\n")).length > 1024) {
      lines.pop();
    }
    result = lines.join("\n");
  }
  return result;
}

// ---------------------------------------------------------------------------
// HTML
// ---------------------------------------------------------------------------

const COLOUR_CSS: Record<string, string> = {
  white: "#ffffff",
  yellow: "#ffff00",
  cyan: "#00ffff",
  green: "#00ff00",
  magenta: "#ff00ff",
  red: "#ff4040",
  blue: "#0000cc",
  black: "#000000",
};

function colourVar(c: string): string {
  return COLOUR_CSS[c] ?? "#ffffff";
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/ /g, "&nbsp;");
}

/**
 * Render a TeletextPage as an HTML fragment containing a CSS-grid div.
 * Each cell becomes a <span> with inline style (colour, bg, double-height).
 * A hidden <div aria-label> carries the plain-text alternative (R6).
 */
export function toHTML(page: TeletextPage): string {
  const plainAlt = toPlain(page)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

  let cells = "";
  for (let r = 0; r < page.rows.length; r++) {
    const row = page.rows[r];
    if (!row) continue;
    for (let c = 0; c < row.length; c++) {
      const cell: Cell = row[c] ?? { char: " ", attr: { fg: "white", bg: "black", doubleHeight: false, flash: false, mosaic: false } };
      const fg = colourVar(cell.attr.fg);
      const bg = colourVar(cell.attr.bg);
      const dh = cell.attr.doubleHeight ? " tt-dh" : "";
      const fl = cell.attr.flash ? " tt-flash" : "";
      const ch = cell.char === "" ? " " : cell.char;
      const escaped = escapeHtml(ch);
      cells += `<span class="tt-cell${dh}${fl}" style="color:${fg};background:${bg}">${escaped}</span>`;
    }
  }

  return `<div class="tt-frame" role="img" aria-label="${plainAlt}" data-page="${page.number}" data-sub="${page.sub}">\n${cells}\n</div>`;
}

// ---------------------------------------------------------------------------
// SMS (Africa's Talking)
// ---------------------------------------------------------------------------

const SMS_SEGMENT = 160;
const SMS_MAX_SEGMENTS = 3;

/**
 * Produce up to 3 × 160-char segments from the plain text of a page.
 * When the text is cut, appends "…more: PAGE {number} {sub+1}" on the last
 * segment so the user knows to request the next subpage.
 */
export function toSMS(page: TeletextPage): string[] {
  const plain = toPlain(page);
  // Collapse whitespace: join lines with single space
  const collapsed = plain
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l.length > 0)
    .join(" ");

  const maxChars = SMS_SEGMENT * SMS_MAX_SEGMENTS;
  let text = collapsed;
  let truncated = false;

  if (text.length > maxChars) {
    const hasMore = page.sub < page.subTotal;
    const suffix = hasMore ? ` ...more: PAGE ${page.number} ${page.sub + 1}` : "";
    text = text.slice(0, maxChars - suffix.length) + suffix;
    truncated = true;
  }

  // Split into 160-char segments
  const segments: string[] = [];
  for (let i = 0; i < text.length; i += SMS_SEGMENT) {
    segments.push(text.slice(i, i + SMS_SEGMENT));
  }
  if (segments.length === 0) segments.push("");
  return segments;
}

// ---------------------------------------------------------------------------
// edit.tf format
// ---------------------------------------------------------------------------

/**
 * Encode a TeletextPage as an edit.tf URL hash string.
 *
 * edit.tf uses a base64url-encoded run of 7-bit teletext bytes: 40 bytes per
 * row × 24 rows = 960 bytes, then base64url-encoded.
 *
 * We map our cell model to the SAA5050/Level-1 character set:
 *   - Printable ASCII 0x20–0x7e → keep as-is
 *   - Colour control codes → alphanumeric colour codes (0x81–0x87 set)
 *     (we emit a space instead, as a minimal safe mapping)
 *   - Non-ASCII → space
 */
export function toEditTf(page: TeletextPage): string {
  const bytes = new Uint8Array(960); // 24 × 40

  for (let r = 0; r < 24; r++) {
    const row = page.rows[r];
    for (let c = 0; c < 40; c++) {
      const cell = row?.[c];
      let byte = 0x20; // space
      if (cell) {
        const code = cell.char.charCodeAt(0);
        if (code >= 0x20 && code <= 0x7e) {
          byte = code;
        }
      }
      bytes[r * 40 + c] = byte;
    }
  }

  // Base64url encode
  let binary = "";
  for (const b of bytes) {
    binary += String.fromCharCode(b);
  }
  const b64 = btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  return b64;
}
