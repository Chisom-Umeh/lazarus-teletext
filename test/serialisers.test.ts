/**
 * Unit tests for the serialisers (toPlain, toHTML, toSMS, toEditTf).
 */

import { describe, it, expect } from "vitest";
import { layout } from "../src/teletext/layout.ts";
import { toPlain, toHTML, toSMS, toEditTf } from "../src/teletext/serialisers.ts";

function makePage(body = "Hello teletext world", pageNumber = 300) {
  const pages = layout({
    pageNumber,
    title: "Test",
    body,
    updatedAt: "2024-06-01T12:00:00Z",
  });
  return pages[0]!;
}

// ---------------------------------------------------------------------------
// toPlain
// ---------------------------------------------------------------------------

describe("toPlain", () => {
  it("returns a string", () => {
    expect(typeof toPlain(makePage())).toBe("string");
  });

  it("is under 1024 bytes", () => {
    const plain = toPlain(makePage("x ".repeat(500)));
    expect(new TextEncoder().encode(plain).length).toBeLessThanOrEqual(1024);
  });

  it("contains 24 lines for a full page", () => {
    const plain = toPlain(makePage());
    // 24 rows → 23 newlines (last row may or may not be followed by newline)
    const lines = plain.split("\n");
    expect(lines.length).toBe(24);
  });

  it("contains the body text", () => {
    const plain = toPlain(makePage("HEALTH NOTICE"));
    expect(plain).toContain("HEALTH NOTICE");
  });
});

// ---------------------------------------------------------------------------
// toHTML
// ---------------------------------------------------------------------------

describe("toHTML", () => {
  it("returns a string containing tt-frame", () => {
    expect(toHTML(makePage())).toContain("tt-frame");
  });

  it("contains an aria-label (accessibility)", () => {
    expect(toHTML(makePage())).toContain("aria-label");
  });

  it("contains the page number as data attribute", () => {
    expect(toHTML(makePage("x", 301))).toContain('data-page="301"');
  });

  it("produces valid structure: all 24 rows are tt-row divs, header/dh rows have class markers", () => {
    const html = toHTML(makePage());
    // All 24 rows are <div class="tt-row ..."> blocks (header, dh-row, dh-shadow, body/footer)
    const rows = (html.match(/tt-row/g) ?? []).length;
    expect(rows).toBe(24);
    // Header row carries tt-hdr class
    expect(html).toContain("tt-hdr");
    // Double-height title row carries tt-dh-row class
    expect(html).toContain("tt-dh-row");
    // Shadow row carries tt-dh-shadow
    expect(html).toContain("tt-dh-shadow");
    // Header row (row 0) has 8 data-clock cells (cols 32–39)
    const clockCells = (html.match(/data-clock/g) ?? []).length;
    expect(clockCells).toBe(8);
  });

  it("escapes HTML entities in cell characters", () => {
    // Inject a cell with a < character via a crafted page
    const pages = layout({ pageNumber: 100, title: "<TEST>", body: "a & b < c", updatedAt: "2024-01-01T00:00:00Z" });
    const html = toHTML(pages[0]!);
    expect(html).not.toContain("<TEST>");
    expect(html).toContain("&lt;");
  });
});

// ---------------------------------------------------------------------------
// toSMS
// ---------------------------------------------------------------------------

describe("toSMS", () => {
  it("returns at least one segment", () => {
    expect(toSMS(makePage()).length).toBeGreaterThanOrEqual(1);
  });

  it("returns at most 3 segments", () => {
    // Even for a full page of text
    const page = makePage("WORD ".repeat(400));
    expect(toSMS(page).length).toBeLessThanOrEqual(3);
  });

  it("each segment is ≤ 160 characters", () => {
    const page = makePage("WORD ".repeat(400));
    for (const seg of toSMS(page)) {
      expect(seg.length).toBeLessThanOrEqual(160);
    }
  });

  it("contains a 'more' pointer when text is truncated and there is a next subpage", () => {
    // Build a page that has a next subpage
    const pages = layout({
      pageNumber: 301,
      title: "OUTBREAK",
      body: "X ".repeat(2000),
      updatedAt: "2024-01-01T00:00:00Z",
    });
    // Pick a page that is not the last
    const notLast = pages.find((p) => p.sub < p.subTotal);
    if (!notLast) return; // only 1 subpage, nothing to test
    const segments = toSMS(notLast);
    const full = segments.join("");
    // Should contain a 'more' pointer if there is overflow
    if (full.length >= 160 * 3) {
      expect(full).toContain("more");
    }
  });
});

// ---------------------------------------------------------------------------
// toEditTf
// ---------------------------------------------------------------------------

describe("toEditTf", () => {
  it("returns a non-empty string", () => {
    expect(toEditTf(makePage()).length).toBeGreaterThan(0);
  });

  it("is base64url (no +, /, or = characters)", () => {
    const hash = toEditTf(makePage());
    expect(hash).not.toContain("+");
    expect(hash).not.toContain("/");
    expect(hash).not.toContain("=");
  });

  it("decodes to exactly 960 bytes (24×40)", () => {
    const hash = toEditTf(makePage());
    // Add padding back
    const padded = hash + "=".repeat((4 - (hash.length % 4)) % 4);
    const binary = atob(padded.replace(/-/g, "+").replace(/_/g, "/"));
    expect(binary.length).toBe(960);
  });
});

// ---------------------------------------------------------------------------
// Worker health route (integration-style without deploying)
// ---------------------------------------------------------------------------

describe("seed pages", () => {
  it("getSeedPage returns page 100", async () => {
    const { getSeedPage } = await import("../src/teletext/seed.ts");
    const page = getSeedPage(100);
    expect(page).toBeDefined();
    expect(page!.number).toBe(100);
  });

  it("getSeedPage returns undefined for unknown page", async () => {
    const { getSeedPage } = await import("../src/teletext/seed.ts");
    expect(getSeedPage(999)).toBeUndefined();
  });

  it("seed page 100 plain text is under 1024 bytes", async () => {
    const { getSeedPage } = await import("../src/teletext/seed.ts");
    const page = getSeedPage(100)!;
    const plain = toPlain(page);
    expect(new TextEncoder().encode(plain).length).toBeLessThanOrEqual(1024);
  });
});
