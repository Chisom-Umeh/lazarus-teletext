/**
 * In-bundle seed page store.
 * When env.DB is absent (or when D1 has no matching row) the Worker
 * serves pages from this map.
 *
 * Task 7: health content added for pages 100, 200-203, 300-303, 400, 500,
 * 600, 888.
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
// Seed bulletins
// ---------------------------------------------------------------------------

const SEED_BULLETINS: BulletinInput[] = [
  // ── 100 INDEX ────────────────────────────────────────────────────────────
  {
    pageNumber: 100,
    title: "LAZARUS TELETEXT",
    body: [
      "PUBLIC HEALTH BULLETINS FOR PHC STAFF",
      "",
      "200  OUTBREAK ALERTS BY STATE",
      "300  DANGER SIGN CARDS",
      "  301 SICK CHILD (2 MO-5 YRS)",
      "  302 PREGNANCY DANGER SIGNS",
      "  303 SICK YOUNG INFANT (0-2 MO)",
      "400  IMMUNISATION SCHEDULE",
      "500  DRUG & VACCINE STOCK",
      "600  HEALTH-WORKER NOTICES",
      "888  LARGE-PRINT / PLAIN MODE",
      "",
      "TYPE PAGE NUMBER TO NAVIGATE",
      "OR USE RED GREEN YELLOW CYAN KEYS",
    ].join("\n"),
    source: undefined,
    fastext: { red: 200, green: 300, yellow: 400, cyan: 888 },
    updatedAt: "2024-01-01T00:00:00Z",
  },

  // ── 200 OUTBREAK INDEX ────────────────────────────────────────────────────
  {
    pageNumber: 200,
    title: "OUTBREAK ALERTS",
    body: [
      "SAMPLE -- NOT REAL DATA",
      "Source: none (demo)",
      "",
      "201  LASSA FEVER -- SAMPLE",
      "202  MPOX -- SAMPLE",
      "203  CHOLERA -- SAMPLE",
      "",
      "Real figures must cite:",
      "NCDC situation report, <date>",
      "",
      "Contact: ncdc.gov.ng",
    ].join("\n"),
    source: "none (demo)",
    fastext: { red: 100, green: 201, yellow: 202, cyan: 203 },
    updatedAt: "2024-01-01T00:00:00Z",
  },

  // ── 201 LASSA FEVER SAMPLE ───────────────────────────────────────────────
  {
    pageNumber: 201,
    title: "LASSA FEVER SAMPLE",
    body: [
      "SAMPLE -- NOT REAL DATA",
      "Source: none (demo)",
      "",
      "STATE       SUSPECTED  CONFIRMED",
      "Edo         XX         XX",
      "Ondo        XX         XX",
      "Bauchi      XX         XX",
      "",
      "XX = figure withheld in demo.",
      "Real data: cite NCDC situation",
      "report with date.",
      "",
      "P200 for all outbreak alerts.",
    ].join("\n"),
    source: "none (demo)",
    fastext: { red: 100, green: 200, yellow: 202, cyan: 203 },
    updatedAt: "2024-01-01T00:00:00Z",
  },

  // ── 202 MPOX SAMPLE ──────────────────────────────────────────────────────
  {
    pageNumber: 202,
    title: "MPOX SAMPLE",
    body: [
      "SAMPLE -- NOT REAL DATA",
      "Source: none (demo)",
      "",
      "STATE       SUSPECTED  CONFIRMED",
      "Lagos       XX         XX",
      "FCT         XX         XX",
      "Rivers      XX         XX",
      "",
      "XX = figure withheld in demo.",
      "Real data: cite NCDC situation",
      "report with date.",
      "",
      "P200 for all outbreak alerts.",
    ].join("\n"),
    source: "none (demo)",
    fastext: { red: 100, green: 200, yellow: 201, cyan: 203 },
    updatedAt: "2024-01-01T00:00:00Z",
  },

  // ── 203 CHOLERA SAMPLE ───────────────────────────────────────────────────
  {
    pageNumber: 203,
    title: "CHOLERA SAMPLE",
    body: [
      "SAMPLE -- NOT REAL DATA",
      "Source: none (demo)",
      "",
      "STATE       SUSPECTED  CONFIRMED",
      "Adamawa     XX         XX",
      "Borno       XX         XX",
      "Yobe        XX         XX",
      "",
      "XX = figure withheld in demo.",
      "Real data: cite NCDC situation",
      "report with date.",
      "",
      "P200 for all outbreak alerts.",
    ].join("\n"),
    source: "none (demo)",
    fastext: { red: 100, green: 200, yellow: 201, cyan: 202 },
    updatedAt: "2024-01-01T00:00:00Z",
  },

  // ── 300 DANGER SIGNS INDEX ───────────────────────────────────────────────
  {
    pageNumber: 300,
    title: "DANGER SIGN CARDS",
    body: [
      "301  SICK CHILD 2 MONTHS-5 YEARS",
      "302  PREGNANCY DANGER SIGNS",
      "303  SICK YOUNG INFANT 0-2 MONTHS",
      "",
      "Source: WHO IMCI Chart Booklet",
      "2014; WHO PCPNC 3rd ed 2015.",
      "No drug doses on these pages.",
    ].join("\n"),
    source: "WHO IMCI Chart Booklet 2014; WHO PCPNC 3rd ed 2015",
    fastext: { red: 100, green: 301, yellow: 302, cyan: 303 },
    updatedAt: "2024-01-01T00:00:00Z",
  },

  // ── 301 SICK CHILD GENERAL DANGER SIGNS ──────────────────────────────────
  {
    pageNumber: 301,
    title: "SICK CHILD: DANGER SIGNS",
    body: [
      "Child age 2 months up to 5 years",
      "",
      "A GENERAL DANGER SIGN is present if",
      "the child:",
      "- Is not able to drink or breastfeed",
      "- Vomits everything",
      "- Has had convulsions this illness",
      "- Is lethargic or unconscious",
      "- Is convulsing now",
      "",
      "Any danger sign: URGENT attention.",
      "Complete assessment and any",
      "pre-referral treatment immediately",
      "so referral is not delayed.",
      "",
      "Source: WHO IMCI Chart Booklet,",
      "2014.",
    ].join("\n"),
    source: "WHO IMCI Chart Booklet, 2014",
    fastext: { red: 100, green: 300, yellow: 302, cyan: 303 },
    updatedAt: "2024-01-01T00:00:00Z",
  },

  // ── 302 PREGNANCY DANGER SIGNS ───────────────────────────────────────────
  {
    pageNumber: 302,
    title: "PREGNANCY DANGER SIGNS",
    body: [
      "Go to hospital IMMEDIATELY if any of:",
      "- Vaginal bleeding",
      "- Convulsions or fits",
      "- Severe headaches with blurred vision",
      "- Fever and too weak to get out of bed",
      "- Severe abdominal pain",
      "- Fast or difficult breathing",
      "",
      "Go to health centre AS SOON AS",
      "POSSIBLE if:",
      "- Fever",
      "- Abdominal pain",
      "- Feels ill",
      "- Swelling of fingers, face, or legs",
      "",
      "Source: WHO PCPNC 3rd ed 2015.",
    ].join("\n"),
    source: "WHO PCPNC 3rd ed 2015",
    fastext: { red: 100, green: 300, yellow: 301, cyan: 303 },
    updatedAt: "2024-01-01T00:00:00Z",
  },

  // ── 303 SICK YOUNG INFANT ─────────────────────────────────────────────────
  {
    pageNumber: 303,
    title: "SICK YOUNG INFANT",
    body: [
      "Birth up to 2 months",
      "",
      "VERY SEVERE DISEASE if any one of:",
      "- Not feeding well",
      "- Convulsions",
      "- Fast breathing (60+ breaths/min)",
      "- Severe chest indrawing",
      "- Fever (37.5 C or above)",
      "- Low body temp (below 35.5 C)",
      "- Movement only when stimulated",
      "- No movement at all",
      "",
      "Action: refer URGENTLY to hospital.",
      "",
      "Source: WHO IMCI Chart Booklet,",
      "2014.",
    ].join("\n"),
    source: "WHO IMCI Chart Booklet, 2014",
    fastext: { red: 100, green: 300, yellow: 301, cyan: 302 },
    updatedAt: "2024-01-01T00:00:00Z",
  },

  // ── 400 IMMUNISATION SCHEDULE ─────────────────────────────────────────────
  {
    pageNumber: 400,
    title: "NIGERIA IMMUNISATION",
    body: [
      "ROUTINE SCHEDULE (NPI) -- CHILDREN",
      "",
      "BIRTH:  BCG, OPV0, HepB birth",
      "6 WKS:  OPV1, Penta1, PCV1,",
      "        Rota1, IPV1",
      "10 WKS: OPV2, Penta2, PCV2, Rota2",
      "14 WKS: OPV3, Penta3, PCV3,",
      "        Rota3, IPV2",
      "9 MO:   Measles/MR 1, Yellow fever,",
      "        MenA conjugate",
      "15 MO:  Measles/MR 2",
      "Malaria vaccine: 5,6,7,15 months",
      "(selected states only)",
      "HPV: girls at 9 years",
      "Vit A: 6 and 12 months (6-23 mo)",
      "",
      "PREGNANT WOMEN: Td, 5 doses.",
      "Check local schedule with your",
      "LGA immunisation officer.",
      "",
      "Source: WHO immunization schedule",
      "listing for Nigeria, accessed",
      "27 Nov 2026.",
    ].join("\n"),
    source: "WHO immunization schedule listing for Nigeria, accessed 27 Nov 2026",
    fastext: { red: 100, green: 300, yellow: 500, cyan: 888 },
    updatedAt: "2024-01-01T00:00:00Z",
  },

  // ── 500 STOCK BOARD (SAMPLE) ──────────────────────────────────────────────
  {
    pageNumber: 500,
    title: "DRUG & VACCINE STOCK",
    body: [
      "SAMPLE -- NOT REAL DATA",
      "Source: none (demo)",
      "",
      "LGA         OPV   PENTA  PCV",
      "------      ---   -----  ---",
      "Sample A    OK    LOW    OK",
      "Sample B    OK    OK     LOW",
      "Sample C    LOW   OK     OK",
      "",
      "Real stock data must come from",
      "your LMIS officer with date.",
      "",
      "P400 for immunisation schedule.",
    ].join("\n"),
    source: "none (demo)",
    fastext: { red: 100, green: 400, yellow: 600, cyan: 888 },
    updatedAt: "2024-01-01T00:00:00Z",
  },

  // ── 600 HEALTH-WORKER NOTICES ─────────────────────────────────────────────
  {
    pageNumber: 600,
    title: "HEALTH-WORKER NOTICES",
    body: [
      "NOTICES FOR PHC STAFF",
      "",
      "This channel carries official",
      "bulletins from your LGA health",
      "officer.",
      "",
      "To submit a notice, contact your",
      "LGA health information officer.",
      "",
      "P100 INDEX  P300 DANGER SIGNS",
      "P400 VACCINES  P500 STOCK",
      "",
      "LAZARUS TELETEXT",
      "Public health for every PHC.",
    ].join("\n"),
    source: undefined,
    fastext: { red: 100, green: 300, yellow: 400, cyan: 500 },
    updatedAt: "2024-01-01T00:00:00Z",
  },

  // ── 888 LARGE-PRINT TOGGLE PAGE ───────────────────────────────────────────
  {
    pageNumber: 888,
    title: "LARGE-PRINT MODE",
    body: [
      "PRESS 888 TO TOGGLE LARGE-PRINT.",
      "",
      "This page toggles plain-text",
      "high-contrast mode and returns",
      "you to your previous page.",
      "",
      "SUITABLE FOR LOW-VISION USERS",
      "AND OLDER FEATURE PHONES.",
      "",
      "KEYBOARD SHORTCUT: press L",
      "",
      "RETURN TO INDEX: TYPE 100",
    ].join("\n"),
    source: undefined,
    fastext: { red: 100, green: 100, yellow: 100, cyan: 100 },
    updatedAt: "2024-01-01T00:00:00Z",
  },
];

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
