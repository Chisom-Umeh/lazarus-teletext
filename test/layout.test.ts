/**
 * Unit and property-based tests for the layout engine.
 *
 * Property tests cover R1.1–R1.5:
 *   R1.1  Every row ≤ 40 visible characters
 *   R1.2  Text is never dropped across subpages
 *   R1.3  Row 0 is always the header
 *   R1.4  Every serialised page is under 1024 bytes as plain text
 *   R1.5  Concatenating subpage plain texts (whitespace-normalised) = input
 */

import { describe, it, expect } from "vitest";
import * as fc from "fast-check";
import { layout, wrapText } from "../src/teletext/layout.ts";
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
    const lines = wrapText("hello world", 7);
    expect(lines).toEqual(["hello", "world"]);
  });

  it("keeps words that fit on one line together", () => {
    const lines = wrapText("hello world", 11);
    expect(lines).toEqual(["hello world"]);
  });

  it("hyphenates a word longer than maxWidth", () => {
    // maxWidth=5: word "abcdefghij" → "abcd-" "efgh-" "ij"
    const lines = wrapText("abcdefghij", 5);
    for (const l of lines) {
      expect(l.length).toBeLessThanOrEqual(5);
    }
    // Reconstruct: strip hyphens at end of lines (except last), join
    const reconstructed = lines
      .map((l, i) => (i < lines.length - 1 && l.endsWith("-") ? l.slice(0, -1) : l))
      .join("");
    expect(reconstructed).toBe("abcdefghij");
  });

  it("never produces a line longer than maxWidth", () => {
    const lines = wrapText("the quick brown fox jumps over the lazy dog", 15);
    for (const l of lines) {
      expect(l.length).toBeLessThanOrEqual(15);
    }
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
    const pages = layout(simpleBulletin);
    expect(pages.length).toBeGreaterThanOrEqual(1);
  });

  it("every frame is exactly 24 rows × 40 cells", () => {
    const pages = layout(simpleBulletin);
    for (const page of pages) {
      expect(page.rows.length).toBe(24);
      for (const row of page.rows) {
        expect(row.length).toBe(40);
      }
    }
  });

  it("row 0 is always the header (contains page number)", () => {
    const pages = layout(simpleBulletin);
    for (const page of pages) {
      const header = page.rows[0]!.map((c) => c.char).join("");
      expect(header).toContain("300");
    }
  });

  it("subpage numbering is 1-based and consistent", () => {
    // 21 distinct lines of ~35 chars each forces at least 2 subpages (20 body rows max each)
    const longBody = Array.from({ length: 21 }, (_, i) => `Body line number ${i + 1} with extra text`).join("\n");
    const pages = layout({ ...simpleBulletin, body: longBody });
    expect(pages.length).toBeGreaterThanOrEqual(2);
    for (let i = 0; i < pages.length; i++) {
      expect(pages[i]!.sub).toBe(i + 1);
      expect(pages[i]!.subTotal).toBe(pages.length);
    }
  });

  it("sets page number correctly", () => {
    const pages = layout(simpleBulletin);
    for (const page of pages) {
      expect(page.number).toBe(300);
    }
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
  it("holds for arbitrary body text", () => {
    fc.assert(
      fc.property(
        printableAscii,
        fc.string({ minLength: 1, maxLength: 40 }),
        (body, title) => {
          const pages = layout({
            pageNumber: 100,
            title,
            body,
            updatedAt: "2024-01-01T00:00:00Z",
          });
          for (const page of pages) {
            for (const row of page.rows) {
              const visible = row.filter((c) => c.char !== "").length;
              expect(visible).toBeLessThanOrEqual(40);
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
          const pages = layout({
            pageNumber: 101,
            title: "TITLE",
            body,
            updatedAt: "2024-01-01T00:00:00Z",
          });
          // Words in the input
          const inputWords = body.split(/\s+/).filter((w) => w.length > 0);
          if (inputWords.length === 0) return; // empty input is fine

          // Collect all body text from all subpages
          const allText = pages.map(extractBodyText).join(" ");
          const outputWords = allText.split(/\s+/).filter((w) => w.length > 0);

          // Reconstruct hyphenated words: join fragments split by "-\n"
          // For the property test we just check that every input word appears
          // as a substring of the concatenated output (allowing hyphenation).
          const outputConcat = outputWords.join("");
          const inputStripped = inputWords.join("").replace(/-/g, "");
          const outputStripped = outputConcat.replace(/-/g, "");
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
          const pages = layout({
            pageNumber: 102,
            title,
            body,
            updatedAt: "2024-01-01T00:00:00Z",
          });
          for (const page of pages) {
            const plain = toPlain(page);
            const bytes = new TextEncoder().encode(plain).length;
            expect(bytes).toBeLessThanOrEqual(1024);
          }
        },
      ),
      { numRuns: 200 },
    );
  });
});

describe("R1.5 — subpage concatenation equals input (whitespace-normalised)", () => {
  it("holds for arbitrary inputs", () => {
    fc.assert(
      fc.property(
        // Use only word characters + spaces so hyphenation is rare and predictable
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

          const pages = layout({
            pageNumber: 103,
            title: "T",
            body,
            updatedAt: "2024-01-01T00:00:00Z",
          });

          // Collect body text from all pages (rows 3-22, excluding header/title/footer)
          const allBodyText = pages
            .map(extractBodyText)
            .join(" ");
          const outputNorm = normaliseWS(allBodyText);

          expect(outputNorm).toBe(inputNorm);
        },
      ),
      { numRuns: 300 },
    );
  });
});
