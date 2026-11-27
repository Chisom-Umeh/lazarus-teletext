/**
 * Layout engine: takes a bulletin and produces one or more TeletextPage
 * objects, each a 24×40 frame.
 *
 * Layout structure per frame:
 *   Row 0:  Header  — service name (left), page/sub (centre), clock (right)
 *   Row 1:  Title line 1 (double-height, cyan)   — counts as 2 visual rows
 *   Row 2:  Title line 2 (double-height shadow)  — visual lower half
 *   Rows 3–22: Body text (20 usable rows, white on black)
 *   Row 23: Footer — fastext labels (red/green/yellow/cyan)
 *
 * When body exceeds 20 rows the engine creates additional subpages.
 *
 * Colour control codes occupy one cell; usable printable width on a coloured
 * row is therefore 39. The header and footer use this scheme.
 */

import {
  type Cell,
  type CellAttributes,
  DEFAULT_ATTR,
  type Fastext,
  DEFAULT_FASTEXT,
  type TeletextPage,
  blankGrid,
  writeString,
} from "./model.ts";

export interface BulletinInput {
  pageNumber: number;
  title: string;
  body: string;
  source?: string;
  fastext?: Fastext;
  updatedAt?: string; // ISO-8601; defaults to now
}

/** Maximum printable columns on a plain (white) body row. */
const BODY_COLS = 40;
/** Maximum printable columns on a coloured row (1 cell used by control code). */
const COLOURED_COLS = 39;
/** Number of usable body rows per subpage. */
const BODY_ROWS = 20;
/** Total rows in a frame. */
const FRAME_ROWS = 24;

/**
 * Wrap `text` to at most `maxWidth` visible characters per line.
 *
 * Explicit newlines in the input are honoured:
 *   - A "\n" ends the current line and starts a new row.
 *   - A blank line (empty string between two "\n"s) produces an empty row.
 *
 * Within each logical line words are wrapped to `maxWidth`, breaking on
 * spaces.  Words longer than `maxWidth - 2` are hyphenated (a hyphen counts
 * toward the width).
 *
 * Returns an array of lines with no trailing spaces.
 */
export function wrapText(text: string, maxWidth: number): string[] {
  if (maxWidth < 1) return [];

  // Split on explicit newlines first; each segment is wrapped independently.
  const segments = text.split("\n");
  const lines: string[] = [];

  for (const segment of segments) {
    // Blank segment → preserve as an empty row.
    const words = segment.split(/[ \t]+/).filter((w) => w.length > 0);
    if (words.length === 0) {
      lines.push("");
      continue;
    }

    // Word-wrap this segment.
    let current = "";
    for (const word of words) {
      // A word that is too long must be hyphenated.
      const chunks: string[] = [];
      let remaining = word;
      while (remaining.length > maxWidth) {
        chunks.push(remaining.slice(0, maxWidth - 1) + "-");
        remaining = remaining.slice(maxWidth - 1);
      }
      chunks.push(remaining);

      for (const chunk of chunks) {
        if (current.length === 0) {
          current = chunk;
        } else if (current.length + 1 + chunk.length <= maxWidth) {
          current += " " + chunk;
        } else {
          lines.push(current);
          current = chunk;
        }
      }
    }
    if (current.length > 0) lines.push(current);
  }

  // Strip trailing empty rows that come only from a trailing newline in the
  // input (e.g. the final "\n" in a joined array).  Interior blank rows are
  // preserved.
  while (lines.length > 0 && lines[lines.length - 1] === "") {
    lines.pop();
  }

  return lines;
}

/** Pad or truncate a string to exactly `width` characters. */
function padTo(s: string, width: number, fill = " "): string {
  if (s.length >= width) return s.slice(0, width);
  return s + fill.repeat(width - s.length);
}

/**
 * Format a Date in Africa/Lagos time as "DDD DD MMM HH:MM:SS" (17 chars).
 * Falls back to UTC if the runtime has no Intl.DateTimeFormat with timeZone.
 */
export function formatHeaderDateTime(now: Date): { date: string; time: string } {
  try {
    const fmt = new Intl.DateTimeFormat("en-GB", {
      timeZone: "Africa/Lagos",
      weekday: "short",
      day: "2-digit",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: false,
    });
    const parts = fmt.formatToParts(now);
    const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
    const weekday = get("weekday").toUpperCase().slice(0, 3);
    const day = get("day");
    const month = get("month").toUpperCase().slice(0, 3);
    const hour = get("hour");
    const minute = get("minute");
    const second = get("second");
    return {
      date: `${weekday} ${day} ${month}`,         // e.g. "FRI 27 NOV"  — 10 chars
      time: `${hour}:${minute}:${second}`,          // e.g. "17:05:12"   — 8 chars
    };
  } catch {
    // Fallback: UTC
    const p2 = (n: number) => String(n).padStart(2, "0");
    const days = ["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"];
    const months = ["JAN","FEB","MAR","APR","MAY","JUN","JUL","AUG","SEP","OCT","NOV","DEC"];
    return {
      date: `${days[now.getUTCDay()]} ${p2(now.getUTCDate())} ${months[now.getUTCMonth()]}`,
      time: `${p2(now.getUTCHours())}:${p2(now.getUTCMinutes())}:${p2(now.getUTCSeconds())}`,
    };
  }
}

/** Build the header row (row 0) for a given page/sub/total and timestamp. */
export function buildHeader(grid: Cell[][], pageNumber: number, sub: number, total: number, now: Date): void {
  const { date, time } = formatHeaderDateTime(now);
  // e.g. "LAZARUS P301 FRI 27 NOV 17:05:12"
  // Service prefix: "LAZARUS " (8) + "P" + page (up to 3) + sub suffix
  const pageStr = sub > 1 || total > 1 ? `P${pageNumber} ${sub}/${total}` : `P${pageNumber}`;
  // Left: "LAZARUS " (8) + pageStr
  const left = "LAZARUS " + pageStr;
  // Right: date (10) + " " (1) + time (8) = 19 chars; time cell gets data-clock
  // Total target 40: left + spaces + date + " " + clock(8)
  const clockLen = 8;
  const dateStr = date; // 10 chars
  const spacer = padTo("", 40 - left.length - dateStr.length - 1 - clockLen, " ");
  const headerText = left + spacer + dateStr + " " + time;
  writeString(grid, 0, 0, headerText.slice(0, 40), { fg: "white", bg: "blue" });
}

/**
 * Return a shallow copy of `page` with row 0 re-stamped to `now` (Africa/Lagos).
 * Use this in request handlers so every served page shows the request time,
 * not the time the seed was laid out.
 */
export function stampHeader(page: TeletextPage, now: Date): TeletextPage {
  // Deep-copy only row 0 to avoid mutating the shared seed grid.
  const newRows = page.rows.map((row, r) =>
    r === 0 ? row.map((cell) => ({ ...cell })) : row,
  ) as Cell[][];
  buildHeader(newRows, page.number, page.sub, page.subTotal, now);
  return { ...page, rows: newRows };
}

/** Build the title rows (rows 1–2) in double-height cyan. */
function buildTitle(grid: Cell[][], title: string): void {
  // Double-height: row 1 is the visible top half, row 2 is the shadow bottom.
  const titleLine = padTo(title.toUpperCase(), BODY_COLS).slice(0, BODY_COLS);
  const titleAttr: Partial<CellAttributes> = { fg: "cyan", bg: "black", doubleHeight: true };
  writeString(grid, 1, 0, titleLine, titleAttr);
  // Row 2 is the lower half of the double-height character (blank for plain renderers)
  writeString(grid, 2, 0, " ".repeat(40), { fg: "cyan", bg: "black", doubleHeight: true });
}

/** Build the footer row (row 23) with fastext labels. */
function buildFooter(grid: Cell[][], fastext: Fastext): void {
  const { red, green, yellow, cyan } = fastext;
  // 4 labels × 10 chars = 40 cols. Each label: colour code (1) + 9 chars text
  const labels: Array<{ colour: CellAttributes["fg"]; page: number }> = [
    { colour: "red", page: red },
    { colour: "green", page: green },
    { colour: "yellow", page: yellow },
    { colour: "cyan", page: cyan },
  ];
  for (let i = 0; i < labels.length; i++) {
    const label = labels[i];
    if (!label) continue;
    const start = i * 10;
    // Control cell (colour)
    const controlCell = grid[23]?.[start];
    if (controlCell) {
      controlCell.char = "";
      controlCell.attr = { ...DEFAULT_ATTR, fg: label.colour, bg: "black", mosaic: false };
    }
    const pageLabel = padTo(`P${label.page}`, 9);
    writeString(grid, 23, start + 1, pageLabel, { fg: label.colour, bg: "black" });
  }
}

/**
 * Layout a bulletin into one or more TeletextPage frames.
 * R1.1: wrap to ≤40 chars
 * R1.2: split into subpages at 20 body rows
 * R1.3: row 0 is always the header
 *
 * @param now  The timestamp to display in the header clock.  Defaults to
 *             `new Date()` (call time).  Pass an explicit value in request
 *             handlers so the header shows the request time, not updatedAt.
 */
export function layout(input: BulletinInput, now: Date = new Date()): TeletextPage[] {
  const fastext = input.fastext ?? DEFAULT_FASTEXT;
  const updatedAt = input.updatedAt ?? now.toISOString();

  // Wrap title for the double-height row (40 cols)
  const titleLines = wrapText(input.title, BODY_COLS);
  const titleDisplay = titleLines[0] ?? "";

  // Wrap body text to 40 cols, honouring explicit newlines.
  const bodyLines = wrapText(input.body, BODY_COLS);

  // Chunk body lines into subpages of BODY_ROWS each.
  // We must always produce at least one subpage (even for empty body).
  const chunks: string[][] = [];
  for (let i = 0; i < bodyLines.length || chunks.length === 0; i += BODY_ROWS) {
    chunks.push(bodyLines.slice(i, i + BODY_ROWS));
  }

  const total = chunks.length;
  const pages: TeletextPage[] = [];

  for (let si = 0; si < total; si++) {
    const sub = si + 1;
    const grid = blankGrid();

    buildHeader(grid, input.pageNumber, sub, total, now);
    buildTitle(grid, titleDisplay);

    // Write body rows starting at row 3
    const chunk = chunks[si] ?? [];
    for (let ri = 0; ri < chunk.length && ri < BODY_ROWS; ri++) {
      const line = chunk[ri] ?? "";
      writeString(grid, 3 + ri, 0, padTo(line, BODY_COLS), { fg: "white", bg: "black" });
    }

    buildFooter(grid, fastext);

    pages.push({
      number: input.pageNumber,
      sub,
      subTotal: total,
      rows: grid,
      source: input.source,
      fastext,
      updatedAt,
    });
  }

  return pages;
}

/** Verify the frame is exactly FRAME_ROWS × 40 cells. */
export function assertFrameDimensions(page: TeletextPage): boolean {
  return (
    page.rows.length === FRAME_ROWS &&
    page.rows.every((row) => row.length === 40)
  );
}
