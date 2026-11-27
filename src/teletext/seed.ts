/**
 * In-bundle seed page store.
 * When env.DB is absent the Worker serves pages from this map.
 */

import { layout } from "./layout.ts";
import { type TeletextPage } from "./model.ts";

// Inline seed data to avoid a circular import at build time.
// (content/index.ts imports from src/ which would create a cycle through
//  the Worker bundle; we keep the seed data here directly.)

const SEED_DATA = [
  {
    pageNumber: 100,
    title: "LAZARUS TELETEXT",
    body: [
      "PUBLIC HEALTH BULLETINS FOR PHC STAFF",
      "",
      "200  OUTBREAK ALERTS BY STATE",
      "300  DANGER SIGN CARDS",
      "400  IMMUNISATION SCHEDULE",
      "500  DRUG & VACCINE STOCK",
      "600  HEALTH-WORKER NOTICES",
      "888  LARGE-PRINT / PLAIN MODE",
      "",
      "TYPE PAGE NUMBER TO NAVIGATE",
      "OR USE RED GREEN YELLOW CYAN KEYS",
    ].join("\n"),
    source: undefined as string | undefined,
    fastext: { red: 200, green: 300, yellow: 400, cyan: 888 },
    updatedAt: "2024-01-01T00:00:00Z",
  },
  {
    pageNumber: 888,
    title: "LARGE-PRINT MODE",
    body: [
      "PRESS 888 TO TOGGLE LARGE-PRINT MODE",
      "",
      "THIS MODE SHOWS PLAIN TEXT WITH",
      "HIGH CONTRAST AND LARGER TYPE.",
      "",
      "SUITABLE FOR LOW-VISION USERS AND",
      "OLDER FEATURE PHONES.",
      "",
      "RETURN TO NORMAL: TYPE PAGE 100",
    ].join("\n"),
    source: undefined as string | undefined,
    fastext: { red: 100, green: 100, yellow: 100, cyan: 100 },
    updatedAt: "2024-01-01T00:00:00Z",
  },
] as const;

/** Map of page number → subpage array, pre-laid-out. */
const SEED_MAP = new Map<number, TeletextPage[]>();

for (const seed of SEED_DATA) {
  const pages = layout(seed);
  SEED_MAP.set(seed.pageNumber, pages);
}

/**
 * Look up a seed page by number and 1-based sub index.
 * Returns undefined if the page is not in the seed set.
 */
export function getSeedPage(number: number, sub = 1): TeletextPage | undefined {
  const subpages = SEED_MAP.get(number);
  if (!subpages) return undefined;
  return subpages[sub - 1];
}

/** All page numbers available in the seed set. */
export function seedPageNumbers(): number[] {
  return Array.from(SEED_MAP.keys()).sort((a, b) => a - b);
}
