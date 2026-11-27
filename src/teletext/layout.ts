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
 * Wrap `text` to at most `maxWidth` visible characters per line, breaking on
 * spaces. Words longer than `maxWidth - 2` are hyphenated (a hyphen counts).
 * Returns an array of lines with no trailing spaces.
 */
export function wrapText(text: string, maxWidth: number): string[] {
  if (maxWidth < 1) return [];
  const words = text.split(/\s+/).filter((w) => w.length > 0);
  const lines: string[] = [];
  let current = "";

  for (const word of words) {
    // A word that is too long must be hyphenated
    const chunks: string[] = [];
    let remaining = word;
    while (remaining.length > maxWidth) {
      // Break at maxWidth-1, insert hyphen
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
  return lines;
}

/** Pad or truncate a string to exactly `width` characters. */
function padTo(s: string, width: number, fill = " "): string {
  if (s.length >= width) return s.slice(0, width);
  return s + fill.repeat(width - s.length);
}

/** Build the header row (row 0) for a given page/sub/total. */
function buildHeader(grid: Cell[][], pageNumber: number, sub: number, total: number): void {
  const SERVICE = "LAZARUS TELETEXT";
  const pageStr = sub > 1 || total > 1 ? `P${pageNumber} ${sub}/${total}` : `P${pageNumber}`;
  const clockPlaceholder = "00:00:00"; // replaced by client-side JS
  // Layout: SERVICE (16) | spaces | pageStr centred | spaces | clock (8)
  // Total = 40
  const middle = padTo(pageStr, 40 - SERVICE.length - clockPlaceholder.length, " ");
  const headerText = SERVICE + middle + clockPlaceholder;
  writeString(grid, 0, 0, headerText.slice(0, 40), { fg: "white", bg: "blue" });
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
 */
export function layout(input: BulletinInput): TeletextPage[] {
  const fastext = input.fastext ?? DEFAULT_FASTEXT;
  const updatedAt = input.updatedAt ?? new Date().toISOString();

  // Wrap title for the double-height row (40 cols)
  const titleLines = wrapText(input.title, BODY_COLS);
  const titleDisplay = titleLines[0] ?? "";

  // Wrap body text to 40 cols
  const bodyLines = wrapText(input.body, BODY_COLS);

  // Chunk body lines into subpages of BODY_ROWS each
  const chunks: string[][] = [];
  for (let i = 0; i < bodyLines.length || chunks.length === 0; i += BODY_ROWS) {
    chunks.push(bodyLines.slice(i, i + BODY_ROWS));
  }

  const total = chunks.length;
  const pages: TeletextPage[] = [];

  for (let si = 0; si < total; si++) {
    const sub = si + 1;
    const grid = blankGrid();

    buildHeader(grid, input.pageNumber, sub, total);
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
