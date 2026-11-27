/**
 * In-bundle seed page store.
 *
 * Content lives in content/<pageNumber>.json (one file per page, as required
 * by structure.md).  This module imports those files at build time so esbuild
 * bundles them into the Worker.  The .kiro/hooks/quality.json "Page budget
 * check" and "No doses, cite sources" hooks therefore apply to those files
 * directly.
 *
 * Rules enforced:
 *  - Clinical content (3xx, 4xx) uses ONLY facts from docs/SOURCES.md.
 *  - No drug doses anywhere.
 *  - Outbreak (2xx) and stock (5xx) pages are SAMPLE — NOT REAL DATA.
 *  - Every health page carries a source line.
 */

import { layout } from "./layout.ts";
import { type TeletextPage } from "./model.ts";
import type { BulletinInput } from "./layout.ts";

// ---------------------------------------------------------------------------
// Import seed content from content/*.json
// ---------------------------------------------------------------------------
// Each file is a BulletinInput object.  TypeScript resolves JSON imports when
// resolveJsonModule is true; esbuild bundles them inline.

import p100  from "../../content/100.json" with { type: "json" };
import p200  from "../../content/200.json" with { type: "json" };
import p201  from "../../content/201.json" with { type: "json" };
import p202  from "../../content/202.json" with { type: "json" };
import p203  from "../../content/203.json" with { type: "json" };
import p300  from "../../content/300.json" with { type: "json" };
import p301  from "../../content/301.json" with { type: "json" };
import p302  from "../../content/302.json" with { type: "json" };
import p303  from "../../content/303.json" with { type: "json" };
import p400  from "../../content/400.json" with { type: "json" };
import p500  from "../../content/500.json" with { type: "json" };
import p600  from "../../content/600.json" with { type: "json" };
import p700  from "../../content/700.json" with { type: "json" };
import p888  from "../../content/888.json" with { type: "json" };

const SEED_BULLETINS: BulletinInput[] = [
  p100, p200, p201, p202, p203,
  p300, p301, p302, p303,
  p400, p500, p600, p700, p888,
] as BulletinInput[];

// ---------------------------------------------------------------------------
// Build seed map
// ---------------------------------------------------------------------------

/** Map of page number → subpage array, pre-laid-out. */
const SEED_MAP = new Map<number, TeletextPage[]>();

for (const bulletin of SEED_BULLETINS) {
  const pages = layout(bulletin);
  SEED_MAP.set(bulletin.pageNumber, pages);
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

/** All subpages for a given page number (or empty array). */
export function getSeedAllSubpages(number: number): TeletextPage[] {
  return SEED_MAP.get(number) ?? [];
}

/** All page numbers available in the seed set. */
export function seedPageNumbers(): number[] {
  return Array.from(SEED_MAP.keys()).sort((a, b) => a - b);
}
