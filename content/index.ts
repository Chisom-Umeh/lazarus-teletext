/**
 * Seed pages compiled into the Worker bundle.
 * These are served when no D1 binding is available (e.g., local dev without DB).
 *
 * Clinical content (300-series, 400-series) is populated in task 7.
 * Outbreak pages (200-series) are populated in task 7.
 */

import { type BulletinInput } from "../src/teletext/layout.ts";

export const SEED_BULLETINS: BulletinInput[] = [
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
    source: undefined,
    fastext: { red: 200, green: 300, yellow: 400, cyan: 888 },
  },
];
