/**
 * Teletext page model.
 *
 * A page is 24 rows × 40 cells. Row 0 is the header (service name, page
 * number, clock). Row 23 is the footer (fastext labels). Rows 1–22 are body.
 *
 * Cell attributes follow real teletext: colour, double-height, flash, mosaic.
 * A colour-control code occupies one cell, so a coloured row has 39 usable
 * printable columns.
 */

export type Colour = "white" | "yellow" | "cyan" | "green" | "magenta" | "red" | "blue" | "black";

export interface CellAttributes {
  fg: Colour;
  bg: Colour;
  doubleHeight: boolean;
  flash: boolean;
  mosaic: boolean;
}

export interface Cell {
  char: string; // single character, or "" for a control-code cell
  attr: CellAttributes;
}

/** Default cell attributes (white on black, normal height). */
export const DEFAULT_ATTR: CellAttributes = {
  fg: "white",
  bg: "black",
  doubleHeight: false,
  flash: false,
  mosaic: false,
};

/** A single 24×40 teletext frame. */
export interface TeletextPage {
  number: number;
  sub: number; // 1-based subpage index
  subTotal: number; // total subpages for this page number
  rows: Cell[][]; // always length 24, each length 40
  source?: string; // guideline / report citation
  fastext: Fastext;
  updatedAt: string; // ISO-8601
}

export interface Fastext {
  red: number;
  green: number;
  yellow: number;
  cyan: number;
}

/** Default fastext: all keys go to index (100). */
export const DEFAULT_FASTEXT: Fastext = { red: 100, green: 100, yellow: 100, cyan: 100 };

/** Create a blank 24×40 grid. */
export function blankGrid(): Cell[][] {
  return Array.from({ length: 24 }, () =>
    Array.from({ length: 40 }, () => ({ char: " ", attr: { ...DEFAULT_ATTR } })),
  );
}

/** Write a string into a row starting at column `col`, using the given attributes. */
export function writeString(
  rows: Cell[][],
  rowIndex: number,
  col: number,
  text: string,
  attr: Partial<CellAttributes> = {},
): void {
  const row = rows[rowIndex];
  if (!row) return;
  const fullAttr: CellAttributes = { ...DEFAULT_ATTR, ...attr };
  for (let i = 0; i < text.length && col + i < 40; i++) {
    const cell = row[col + i];
    if (cell) {
      cell.char = text[i] ?? " ";
      cell.attr = { ...fullAttr };
    }
  }
}

/** Extract the visible characters from a row (strip control/mosaic cells). */
export function rowText(row: Cell[]): string {
  return row.map((c) => (c.char === "" ? "" : c.char)).join("");
}
