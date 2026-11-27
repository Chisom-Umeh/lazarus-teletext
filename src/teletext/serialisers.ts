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
  // Space is left as a literal space: .tt-cell uses white-space:pre so it
  // renders correctly without &nbsp;, saving ~5 bytes per space cell.
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/** Default cell: white on black, normal. Skip inline style for these. */
const DEFAULT_CELL_STYLE = `color:#ffffff;background:#000000`;

function cellStyle(fg: string, bg: string): string {
  const f = colourVar(fg);
  const b = colourVar(bg);
  if (f === "#ffffff" && b === "#000000") return "";
  return `color:${f};background:${b}`;
}

/**
 * Render a TeletextPage as an HTML fragment.
 *
 * Layout strategy (compact, for <2 KB gzip on the /api endpoint):
 *   - Every row is a <div class="tt-row"> block so rows stack vertically and
 *     stay inside the 40-column frame with no overflow.
 *   - Row 0 (header): one span per cell inside a tt-row; cells 32–39 carry
 *     data-clock.
 *   - Row 1 (double-height title): tt-row tt-dh-row containing one span per
 *     cell; CSS doubles the row height with line-height.
 *   - Row 2 (double-height shadow): tt-row tt-dh-shadow, hidden visually
 *     (height:0, overflow:hidden) — real teletext lower-half shadow.
 *   - Rows 3–23 (body / footer): compact run-length coloured spans.
 *
 * The .tt-frame carries the full plain-text as aria-label for screen readers.
 */
export function toHTML(page: TeletextPage): string {
  const plainAlt = toPlain(page)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

  let rows = "";

  for (let r = 0; r < page.rows.length; r++) {
    const row = page.rows[r];
    if (!row) continue;

    if (r === 0) {
      // Header row: one span per cell; cells 32–39 get data-clock.
      let inner = "";
      for (let c = 0; c < row.length; c++) {
        const cell: Cell = row[c] ?? { char: " ", attr: { fg: "white", bg: "blue", doubleHeight: false, flash: false, mosaic: false } };
        const style = cellStyle(cell.attr.fg, cell.attr.bg);
        const ch = cell.char === "" ? " " : cell.char;
        const clockAttr = c >= 32 ? ` data-clock` : "";
        const styleAttr = style ? ` style="${style}"` : "";
        inner += `<span${clockAttr}${styleAttr}>${escapeHtml(ch)}</span>`;
      }
      rows += `<div class="tt-row tt-hdr">${inner}</div>`;
      continue;
    }

    if (r === 1) {
      // Double-height title row: each cell is a span; row is visually 2× tall.
      let inner = "";
      for (let c = 0; c < row.length; c++) {
        const cell: Cell = row[c] ?? { char: " ", attr: { fg: "cyan", bg: "black", doubleHeight: true, flash: false, mosaic: false } };
        const style = cellStyle(cell.attr.fg, cell.attr.bg);
        const ch = cell.char === "" ? " " : cell.char;
        const styleAttr = style ? ` style="${style}"` : "";
        inner += `<span${styleAttr}>${escapeHtml(ch)}</span>`;
      }
      rows += `<div class="tt-row tt-dh-row">${inner}</div>`;
      continue;
    }

    if (r === 2) {
      // Shadow row for double-height lower half — zero-height, hidden.
      rows += `<div class="tt-row tt-dh-shadow" aria-hidden="true"></div>`;
      continue;
    }

    // Rows 3–23: compact run-length coloured spans inside a tt-row div.
    let rowHtml = "";
    let spanOpen = false;
    let currentStyle = "";

    for (let c = 0; c < row.length; c++) {
      const cell: Cell = row[c] ?? { char: " ", attr: { fg: "white", bg: "black", doubleHeight: false, flash: false, mosaic: false } };
      const st = cellStyle(cell.attr.fg, cell.attr.bg);
      const fl = cell.attr.flash;
      const ch = cell.char === "" ? " " : cell.char;

      if (st !== currentStyle || fl) {
        if (spanOpen) { rowHtml += "</span>"; spanOpen = false; }
        if (st || fl) {
          const styleAttr = st ? ` style="${st}"` : "";
          const flashClass = fl ? " tt-flash" : "";
          rowHtml += `<span class="${"tt-cell" + flashClass}"${styleAttr}>`;
          spanOpen = true;
          currentStyle = fl ? "__flash__" : st;
        } else {
          currentStyle = "";
        }
      }
      rowHtml += escapeHtml(ch);
    }
    if (spanOpen) rowHtml += "</span>";

    rows += `<div class="tt-row">${rowHtml}</div>`;
  }

  return `<div class="tt-frame" role="img" aria-label="${plainAlt}" data-page="${page.number}" data-sub="${page.sub}" data-sub-total="${page.subTotal}">\n${rows}\n</div>`;
}

// ---------------------------------------------------------------------------
// SMS (Africa's Talking)
// ---------------------------------------------------------------------------

const SMS_SEGMENT = 160;
const SMS_MAX_SEGMENTS = 3;

/**
 * Produce up to 3 × 160-char segments from the plain text of a page.
 *
 * Header (row 0) and fastext footer (row 23) are omitted — they are not
 * meaningful over SMS.  The output is: title (row 1 body, uppercased) +
 * blank line + body rows 3–22.
 *
 * When the text is cut, appends "…more: PAGE {number} {sub+1}" on the last
 * segment so the user knows to request the next subpage.
 */
export function toSMS(page: TeletextPage): string[] {
  // Rows 1–22 only (skip row 0 header and row 23 footer).
  const lines: string[] = [];
  for (let r = 1; r <= 22; r++) {
    const row = page.rows[r];
    if (row) lines.push(rowText(row).trimEnd());
  }
  // Collapse: join non-empty lines with a single space
  const collapsed = lines
    .map((l) => l.trim())
    .filter((l) => l.length > 0)
    .join(" ");

  const maxChars = SMS_SEGMENT * SMS_MAX_SEGMENTS;
  let text = collapsed;

  if (text.length > maxChars) {
    const hasMore = page.sub < page.subTotal;
    const suffix = hasMore ? ` ...more: PAGE ${page.number} ${page.sub + 1}` : "";
    text = text.slice(0, maxChars - suffix.length) + suffix;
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
