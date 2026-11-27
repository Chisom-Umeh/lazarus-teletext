/**
 * Unit and property-based tests for the layout engine.
 *
 * Property tests cover R1.1–R1.5:
 *   R1.1  Every row ≤ 40 visible characters
 *   R1.2  Text is never dropped across subpages
 *   R1.3  Row 0 is always the header
 *   R1.4  Every serialised page is under 1024 bytes as plain text
 *   R1.5  Concatenating subpage plain texts (whitespace-normalised) = input
 *         (also holds when input contains explicit newlines)
 */

import { describe, it, expect } from "vitest";
import * as fc from "fast-check";
import { layout, wrapText, formatHeaderDateTime, stampHeader } from "../src/teletext/layout.ts";
import { toPlain } from "../src/teletext/serialisers.ts";

// ---------------------------------------------------------------------------
// wrapText unit tests
// ---------------------------------------------------------------------------

describe("wrapText", () => {
  it("returns empty array for empty input", () => {
    expect(wrapText("", 40)).toEqual([]);
  });

  it("returns empty array for whitespace-only input", () => {
    expect(wrapText("   ", 40)).toEqual([]);
  });

  it("wraps a simple sentence", () => {
    expect(wrapText("hello world", 7)).toEqual(["hello", "world"]);
  });

  it("keeps words that fit on one line together", () => {
    expect(wrapText("hello world", 11)).toEqual(["hello world"]);
  });

  it("hyphenates a word longer than maxWidth", () => {
    const lines = wrapText("abcdefghij", 5);
    for (const l of lines) expect(l.length).toBeLessThanOrEqual(5);
    const reconstructed = lines
      .map((l, i) => (i < lines.length - 1 && l.endsWith("-") ? l.slice(0, -1) : l))
      .join("");
    expect(reconstructed).toBe("abcdefghij");
  });

  it("never produces a line longer than maxWidth", () => {
    const lines = wrapText("the quick brown fox jumps over the lazy dog", 15);
    for (const l of lines) expect(l.length).toBeLessThanOrEqual(15);
  });

  // ── Newline-awareness (item 1) ───────────────────────────────────────

  it("honours explicit newlines: each \\n starts a new row", () => {
    expect(wrapText("Line one\nLine two\nLine three", 40))
      .toEqual(["Line one", "Line two", "Line three"]);
  });

  it("preserves interior blank lines", () => {
    expect(wrapText("A\n\nB", 40)).toEqual(["A", "", "B"]);
  });

  it("strips a single trailing blank row produced by a trailing \\n", () => {
    expect(wrapText(["A", "B", ""].join("\n"), 40)).toEqual(["A", "B"]);
  });

  it("wraps a long segment within an explicit-newline section", () => {
    const lines = wrapText("AAAA BBBB CCCC DDDD\nEEEE", 10);
    for (const l of lines) expect(l.length).toBeLessThanOrEqual(10);
    expect(lines).toContain("EEEE");
  });

  it("bullet-list body produces one row per bullet (not one paragraph)", () => {
    const body = [
      "- First bullet",
      "- Second bullet",
      "- Third bullet",
    ].join("\n");
    const lines = wrapText(body, 40);
    expect(lines[0]).toBe("- First bullet");
    expect(lines[1]).toBe("- Second bullet");
    expect(lines[2]).toBe("- Third bullet");
  });
});

// ---------------------------------------------------------------------------
// layout unit tests
// ---------------------------------------------------------------------------

describe("layout", () => {
  const simpleBulletin = {
    pageNumber: 300,
    title: "Test Page",
    body: "Line one\nLine two\nLine three",
    updatedAt: "2024-01-01T00:00:00Z",
  };

  it("produces at least one page", () => {
    expect(layout(simpleBulletin).length).toBeGreaterThanOrEqual(1);
  });

  it("every frame is exactly 24 rows × 40 cells", () => {
    for (const page of layout(simpleBulletin)) {
      expect(page.rows.length).toBe(24);
      for (const row of page.rows) expect(row.length).toBe(40);
    }
  });

  it("row 0 is always the header (contains page number)", () => {
    for (const page of layout(simpleBulletin)) {
      const header = page.rows[0]!.map((c) => c.char).join("");
      expect(header).toContain("300");
    }
  });

  it("subpage numbering is 1-based and consistent", () => {
    // 21 distinct lines of ~35 chars each forces at least 2 subpages
    const longBody = Array.from({ length: 21 }, (_, i) =>
      `Body line number ${i + 1} with extra text`,
    ).join("\n");
    const pages = layout({ ...simpleBulletin, body: longBody });
    expect(pages.length).toBeGreaterThanOrEqual(2);
    for (let i = 0; i < pages.length; i++) {
      expect(pages[i]!.sub).toBe(i + 1);
      expect(pages[i]!.subTotal).toBe(pages.length);
    }
  });

  it("sets page number correctly", () => {
    for (const page of layout(simpleBulletin)) {
      expect(page.number).toBe(300);
    }
  });

  it("body rows with explicit newlines stay on separate rows in the grid", () => {
    // Each bullet must appear on its own grid row (rows 3–22).
    const body = "- Bullet one\n- Bullet two\n- Bullet three";
    const page = layout({ pageNumber: 301, title: "T", body, updatedAt: "2024-01-01T00:00:00Z" })[0]!;
    const row3 = page.rows[3]!.map((c) => c.char).join("").trimEnd();
    const row4 = page.rows[4]!.map((c) => c.char).join("").trimEnd();
    const row5 = page.rows[5]!.map((c) => c.char).join("").trimEnd();
    expect(row3).toBe("- Bullet one");
    expect(row4).toContain("Bullet two");
    expect(row5).toContain("Bullet three");
  });
});

// ---------------------------------------------------------------------------
// Header clock tests (R1.3 — header uses request time, not updatedAt)
// ---------------------------------------------------------------------------

describe("formatHeaderDateTime", () => {
  it("converts 2026-11-27T16:05:12Z to FRI 27 NOV 17:05:12 (UTC+1 Lagos)", () => {
    const now = new Date("2026-11-27T16:05:12Z");
    const { date, time } = formatHeaderDateTime(now);
    expect(date).toBe("FRI 27 NOV");
    expect(time).toBe("17:05:12");
  });

  it("converts a midnight UTC boundary correctly into Lagos time (UTC+1)", () => {
    // 2025-03-15T23:30:00Z → 2025-03-16T00:30:00+01:00 (Lagos)
    const now = new Date("2025-03-15T23:30:00Z");
    const { date, time } = formatHeaderDateTime(now);
    expect(date).toBe("SUN 16 MAR");
    expect(time).toBe("00:30:00");
  });
});

describe("layout header clock", () => {
  it("header row contains the injected 'now' time, not updatedAt", () => {
    const updatedAt = "2000-01-01T00:00:00Z"; // seed/stored timestamp
    const now = new Date("2026-11-27T16:05:12Z"); // request time (UTC+1 → 17:05:12)
    const page = layout({ pageNumber: 301, title: "T", body: "body", updatedAt }, now)[0]!;
    const header = page.rows[0]!.map((c) => c.char).join("");
    expect(header).toContain("17:05:12");
    expect(header).not.toContain("01:00:00");
  });

  it("header row does NOT contain the updatedAt time when now differs", () => {
    const updatedAt = "2024-06-01T10:00:00Z"; // stored: 11:00:00 Lagos
    const now = new Date("2026-11-27T16:05:12Z"); // request: 17:05:12 Lagos
    const page = layout({ pageNumber: 100, title: "INDEX", body: "text", updatedAt }, now)[0]!;
    const header = page.rows[0]!.map((c) => c.char).join("");
    expect(header).toContain("17:05:12");
    expect(header).not.toContain("11:00:00");
  });
});

describe("stampHeader", () => {
  it("re-stamps row 0 with the given time without mutating the original", () => {
    const now1 = new Date("2026-11-27T16:05:12Z");
    const page = layout({ pageNumber: 301, title: "T", body: "body", updatedAt: "2000-01-01T00:00:00Z" }, now1)[0]!;

    const now2 = new Date("2030-07-04T12:00:00Z"); // 13:00:00 Lagos
    const stamped = stampHeader(page, now2);

    // stamped shows new time
    const stampedHeader = stamped.rows[0]!.map((c) => c.char).join("");
    expect(stampedHeader).toContain("13:00:00");
    expect(stampedHeader).not.toContain("17:05:12");

    // original is unchanged
    const origHeader = page.rows[0]!.map((c) => c.char).join("");
    expect(origHeader).toContain("17:05:12");
  });

  it("preserves page metadata (number, sub, updatedAt) while updating the header", () => {
    const updatedAt = "2024-01-15T08:00:00Z";
    const page = layout({ pageNumber: 500, title: "STOCK", body: "data", updatedAt })[0]!;
    const stamped = stampHeader(page, new Date("2026-11-27T16:05:12Z"));
    expect(stamped.number).toBe(500);
    expect(stamped.sub).toBe(1);
    expect(stamped.updatedAt).toBe(updatedAt);
  });
});

// ---------------------------------------------------------------------------
// Property-based tests  R1.1 – R1.5
// ---------------------------------------------------------------------------

/** Normalise whitespace: collapse all runs → single space, trim. */
function normaliseWS(s: string): string {
  return s.replace(/\s+/g, " ").trim();
}

/** Collect all visible body text from a page (rows 3–22). */
function extractBodyText(page: ReturnType<typeof layout>[number]): string {
  return page.rows
    .slice(3, 23)
    .map((row) => row.map((c) => c.char).join("").trimEnd())
    .filter((l) => l.length > 0)
    .join(" ");
}

const printableAscii = fc.string({
  minLength: 0,
  maxLength: 2000,
  unit: fc.mapToConstant(
    // printable ASCII, no control characters
    { num: 94, build: (n) => String.fromCharCode(n + 32) },
  ),
});

describe("R1.1 — no row exceeds 40 visible characters", () => {
  it("holds for arbitrary body text (no newlines)", () => {
    fc.assert(
      fc.property(
        printableAscii,
        fc.string({ minLength: 1, maxLength: 40 }),
        (body, title) => {
          const pages = layout({ pageNumber: 100, title, body, updatedAt: "2024-01-01T00:00:00Z" });
          for (const page of pages) {
            for (const row of page.rows) {
              expect(row.filter((c) => c.char !== "").length).toBeLessThanOrEqual(40);
              expect(row.length).toBe(40);
            }
          }
        },
      ),
      { numRuns: 200 },
    );
  });

  it("holds when input contains explicit newlines", () => {
    fc.assert(
      fc.property(
        // words separated by spaces or newlines
        fc.array(
          fc.string({ minLength: 0, maxLength: 20, unit: fc.mapToConstant({ num: 26, build: (n) => String.fromCharCode(n + 65) }) }),
          { minLength: 0, maxLength: 50 },
        ).map((words) => words.join(Math.random() > 0.5 ? "\n" : " ")),
        fc.string({ minLength: 1, maxLength: 40 }),
        (body, title) => {
          const pages = layout({ pageNumber: 100, title, body, updatedAt: "2024-01-01T00:00:00Z" });
          for (const page of pages) {
            for (const row of page.rows) {
              expect(row.length).toBe(40);
            }
          }
        },
      ),
      { numRuns: 200 },
    );
  });
});

describe("R1.2 — text is never dropped across subpages", () => {
  it("body word count is preserved", () => {
    fc.assert(
      fc.property(
        printableAscii,
        (body) => {
          const pages = layout({ pageNumber: 101, title: "TITLE", body, updatedAt: "2024-01-01T00:00:00Z" });
          const inputWords = body.split(/\s+/).filter((w) => w.length > 0);
          if (inputWords.length === 0) return;
          const allText = pages.map(extractBodyText).join(" ");
          const outputWords = allText.split(/\s+/).filter((w) => w.length > 0);
          const outputStripped = outputWords.join("").replace(/-/g, "");
          const inputStripped = inputWords.join("").replace(/-/g, "");
          expect(outputStripped).toBe(inputStripped);
        },
      ),
      { numRuns: 200 },
    );
  });
});

describe("R1.4 — plain text ≤ 1024 bytes", () => {
  it("holds for arbitrary inputs", () => {
    fc.assert(
      fc.property(
        printableAscii,
        fc.string({ minLength: 1, maxLength: 40 }),
        (body, title) => {
          const pages = layout({ pageNumber: 102, title, body, updatedAt: "2024-01-01T00:00:00Z" });
          for (const page of pages) {
            const bytes = new TextEncoder().encode(toPlain(page)).length;
            expect(bytes).toBeLessThanOrEqual(1024);
          }
        },
      ),
      { numRuns: 200 },
    );
  });
});

describe("R1.5 — subpage concatenation equals input (whitespace-normalised)", () => {
  it("holds for inputs without newlines", () => {
    fc.assert(
      fc.property(
        fc.string({
          minLength: 0,
          maxLength: 1000,
          unit: fc.mapToConstant(
            { num: 26, build: (n) => String.fromCharCode(n + 65) }, // A-Z
            { num: 10, build: (n) => String.fromCharCode(n + 48) }, // 0-9
            { num: 1, build: () => " " },
          ),
        }),
        (body) => {
          const inputNorm = normaliseWS(body);
          if (inputNorm.length === 0) return;
          const pages = layout({ pageNumber: 103, title: "T", body, updatedAt: "2024-01-01T00:00:00Z" });
          const outputNorm = normaliseWS(pages.map(extractBodyText).join(" "));
          expect(outputNorm).toBe(inputNorm);
        },
      ),
      { numRuns: 300 },
    );
  });

  it("holds when input contains explicit newlines (blank lines preserved as spaces)", () => {
    fc.assert(
      fc.property(
        // words + newlines; no other whitespace
        fc.array(
          fc.string({
            minLength: 0,
            maxLength: 15,
            unit: fc.mapToConstant(
              { num: 26, build: (n) => String.fromCharCode(n + 65) },
              { num: 10, build: (n) => String.fromCharCode(n + 48) },
            ),
          }),
          { minLength: 1, maxLength: 40 },
        ).map((words) => words.join("\n")),
        (body) => {
          const inputNorm = normaliseWS(body);
          if (inputNorm.length === 0) return;
          const pages = layout({ pageNumber: 104, title: "T", body, updatedAt: "2024-01-01T00:00:00Z" });
          const outputNorm = normaliseWS(pages.map(extractBodyText).join(" "));
          expect(outputNorm).toBe(inputNorm);
        },
      ),
      { numRuns: 200 },
    );
  });
});
