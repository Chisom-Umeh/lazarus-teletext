/**
 * Integration-style tests for the Worker routes and seed content.
 *
 * Tasks 5–10:
 *  - /txt/:page returns plain text ≤1 KB            (R4.1, Task 8)
 *  - /sms accepts AT webhook format                 (R4.2, Task 8)
 *  - seed pages exist and are under 1 KB            (Task 7)
 *  - seed clinical pages have source lines          (R3.1–R3.3)
 *  - seed pages have no drug doses                  (R3.4)
 *  - 888 page exists                                (R6.1, Task 10)
 *  - toHTML includes aria-label                     (R6.2, Task 10)
 *  - Editor returns 401 without Bearer              (R5.1, Task 9)
 */

import { describe, it, expect } from "vitest";
import { getSeedPage, seedPageNumbers, getSeedAllSubpages } from "../src/teletext/seed.ts";
import { toPlain, toHTML, toSMS } from "../src/teletext/serialisers.ts";

// ---------------------------------------------------------------------------
// Seed content — Task 7
// ---------------------------------------------------------------------------

describe("Seed pages exist", () => {
  const required = [100, 200, 201, 202, 203, 300, 301, 302, 303, 400, 500, 600, 888];
  for (const n of required) {
    it(`page ${n} is in the seed set`, () => {
      expect(getSeedPage(n)).toBeDefined();
    });
  }
});

describe("Seed pages — plain text ≤1 KB each subpage", () => {
  it("all seed subpages are under 1024 bytes", () => {
    for (const n of seedPageNumbers()) {
      const subpages = getSeedAllSubpages(n);
      for (const p of subpages) {
        const bytes = new TextEncoder().encode(toPlain(p)).length;
        expect(bytes, `page ${n}/${p.sub} is ${bytes} bytes`).toBeLessThanOrEqual(1024);
      }
    }
  });
});

describe("Clinical pages have source lines (R3.1–R3.3)", () => {
  for (const n of [301, 302, 303, 400]) {
    it(`page ${n} has a source`, () => {
      const page = getSeedPage(n);
      expect(page).toBeDefined();
      expect(page!.source).toBeTruthy();
      expect(page!.source!.length).toBeGreaterThan(5);
    });
  }
});

describe("Outbreak / stock pages are labelled SAMPLE (R3.3)", () => {
  for (const n of [200, 201, 202, 203, 500]) {
    it(`page ${n} contains SAMPLE — NOT REAL DATA`, () => {
      const page = getSeedPage(n);
      expect(page).toBeDefined();
      const plain = toPlain(page!);
      expect(plain.toUpperCase()).toContain("SAMPLE");
    });
  }
});

describe("No drug doses in seed pages (R3.4)", () => {
  // Dose patterns: "mg", "ml", "mcg", "microgram", "tablet", "dose of"
  const dosePattern = /\b(\d+\s*(mg|ml|mcg|micrograms?|tablets?|capsules?)|dose\s+of\s+\d)\b/i;
  it("no seed page contains a drug dose", () => {
    for (const n of seedPageNumbers()) {
      for (const p of getSeedAllSubpages(n)) {
        const plain = toPlain(p);
        expect(dosePattern.test(plain), `page ${n}/${p.sub} contains a dose`).toBe(false);
      }
    }
  });
});

// ---------------------------------------------------------------------------
// HTML accessibility — Task 10 / R6.2
// ---------------------------------------------------------------------------

describe("toHTML accessibility", () => {
  it("every frame has an aria-label (screen-reader alt)", () => {
    for (const n of seedPageNumbers()) {
      const page = getSeedPage(n);
      if (!page) continue;
      const html = toHTML(page);
      expect(html).toContain("aria-label");
    }
  });

  it("aria-label contains the page title text", () => {
    const page = getSeedPage(301);
    expect(page).toBeDefined();
    const html = toHTML(page!);
    // The aria-label is the full plain text; it must contain some page content
    expect(html).toContain("DANGER");
  });

  it("frame has role=img", () => {
    const page = getSeedPage(100);
    expect(page).toBeDefined();
    expect(toHTML(page!)).toContain('role="img"');
  });
});

// ---------------------------------------------------------------------------
// SMS serialiser — Task 8
// ---------------------------------------------------------------------------

describe("toSMS (R4.2)", () => {
  it("produces ≤3 segments of ≤160 chars each for page 301", () => {
    const page = getSeedPage(301);
    expect(page).toBeDefined();
    const segs = toSMS(page!);
    expect(segs.length).toBeLessThanOrEqual(3);
    for (const s of segs) {
      expect(s.length).toBeLessThanOrEqual(160);
    }
  });

  it("SMS text for page 301 contains danger sign keywords", () => {
    const page = getSeedPage(301);
    const text = toSMS(page!).join("");
    expect(text.toUpperCase()).toContain("DANGER");
  });

  it("SMS text for page 400 contains BCG", () => {
    const page = getSeedPage(400);
    expect(page).toBeDefined();
    const text = toSMS(page!).join("");
    expect(text.toUpperCase()).toContain("BCG");
  });
});

// ---------------------------------------------------------------------------
// 888 large-print toggle page exists — Task 10 / R6.1
// ---------------------------------------------------------------------------

describe("Page 888 (large-print toggle)", () => {
  it("seed page 888 exists", () => {
    expect(getSeedPage(888)).toBeDefined();
  });

  it("page 888 plain text mentions toggling or large-print", () => {
    const page = getSeedPage(888);
    const plain = toPlain(page!).toUpperCase();
    expect(plain).toContain("LARGE");
  });
});

// ---------------------------------------------------------------------------
// Worker request handler — basic smoke tests
// ---------------------------------------------------------------------------

describe("Worker fetch handler", () => {
  async function getWorker() {
    const mod = await import("../src/worker/index.ts");
    return mod.default;
  }

  it("GET /health returns ok:true", async () => {
    const worker = await getWorker();
    const resp = await worker.fetch(new Request("https://example.com/health"), {});
    expect(resp.status).toBe(200);
    const body = await resp.json() as { ok: boolean };
    expect(body.ok).toBe(true);
  });

  it("GET / redirects to /p/100", async () => {
    const worker = await getWorker();
    const resp = await worker.fetch(new Request("https://example.com/"), {});
    expect(resp.status).toBe(302);
    expect(resp.headers.get("location")).toContain("/p/100");
  });

  it("GET /p/100 returns HTML with tt-frame", async () => {
    const worker = await getWorker();
    const resp = await worker.fetch(new Request("https://example.com/p/100"), {});
    expect(resp.status).toBe(200);
    const text = await resp.text();
    expect(text).toContain("tt-frame");
  });

  it("GET /p/999 returns 404 with PAGE NOT IN SERVICE", async () => {
    const worker = await getWorker();
    const resp = await worker.fetch(new Request("https://example.com/p/999"), {});
    expect(resp.status).toBe(404);
    const text = await resp.text();
    expect(text.toUpperCase()).toContain("NOT IN SERVICE");
  });

  it("GET /txt/301 returns plain text ≤1024 bytes", async () => {
    const worker = await getWorker();
    const resp = await worker.fetch(new Request("https://example.com/txt/301"), {});
    expect(resp.status).toBe(200);
    expect(resp.headers.get("content-type")).toContain("text/plain");
    const text = await resp.text();
    expect(new TextEncoder().encode(text).length).toBeLessThanOrEqual(1024);
  });

  it("GET /txt/999 returns 404", async () => {
    const worker = await getWorker();
    const resp = await worker.fetch(new Request("https://example.com/txt/999"), {});
    expect(resp.status).toBe(404);
  });

  it("POST /sms with 'PAGE 301' returns danger sign text", async () => {
    const worker = await getWorker();
    const body = new URLSearchParams({ from: "+2348000000000", to: "20880", text: "PAGE 301" });
    const resp = await worker.fetch(
      new Request("https://example.com/sms", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: body.toString(),
      }),
      {},
    );
    expect(resp.status).toBe(200);
    const text = await resp.text();
    expect(text.toUpperCase()).toContain("DANGER");
  });

  it("POST /sms with '301' (no PAGE prefix) returns text", async () => {
    const worker = await getWorker();
    const body = new URLSearchParams({ from: "+2348000000000", to: "20880", text: "301" });
    const resp = await worker.fetch(
      new Request("https://example.com/sms", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: body.toString(),
      }),
      {},
    );
    expect(resp.status).toBe(200);
  });

  it("POST /sms with unknown page returns NOT IN SERVICE", async () => {
    const worker = await getWorker();
    const body = new URLSearchParams({ from: "+2348000000000", to: "20880", text: "PAGE 999" });
    const resp = await worker.fetch(
      new Request("https://example.com/sms", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: body.toString(),
      }),
      {},
    );
    expect(resp.status).toBe(200); // AT webhook always gets 200
    const text = await resp.text();
    expect(text.toUpperCase()).toContain("NOT IN SERVICE");
  });

  it("GET /editor without auth returns 401", async () => {
    const worker = await getWorker();
    const resp = await worker.fetch(
      new Request("https://example.com/editor"),
      { EDITOR_SECRET: "secret123" },
    );
    expect(resp.status).toBe(401);
  });

  it("GET /editor with correct Bearer returns 200", async () => {
    const worker = await getWorker();
    const resp = await worker.fetch(
      new Request("https://example.com/editor", {
        headers: { Authorization: "Bearer secret123" },
      }),
      { EDITOR_SECRET: "secret123" },
    );
    expect(resp.status).toBe(200);
    const text = await resp.text();
    expect(text.toUpperCase()).toContain("EDITOR");
  });

  it("POST /editor/preview with correct auth returns HTML preview", async () => {
    const worker = await getWorker();
    const form = new URLSearchParams({
      page: "601",
      title: "TEST BULLETIN",
      body: "This is a test bulletin body.",
      source: "Test source",
      editor: "Test Editor",
    });
    const resp = await worker.fetch(
      new Request("https://example.com/editor/preview", {
        method: "POST",
        headers: {
          Authorization: "Bearer secret123",
          "Content-Type": "application/x-www-form-urlencoded",
        },
        body: form.toString(),
      }),
      { EDITOR_SECRET: "secret123" },
    );
    expect(resp.status).toBe(200);
    const text = await resp.text();
    expect(text).toContain("tt-frame");
  });

  it("POST /editor/publish without DB returns 503", async () => {
    const worker = await getWorker();
    const form = new URLSearchParams({
      page: "601",
      title: "TEST",
      body: "Test body.",
      source: "Test",
      editor: "Editor",
    });
    const resp = await worker.fetch(
      new Request("https://example.com/editor/publish", {
        method: "POST",
        headers: {
          Authorization: "Bearer secret123",
          "Content-Type": "application/x-www-form-urlencoded",
        },
        body: form.toString(),
      }),
      { EDITOR_SECRET: "secret123" }, // no DB
    );
    expect(resp.status).toBe(503);
  });
});
