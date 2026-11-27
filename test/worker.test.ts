/**
 * Integration-style tests for the Worker routes and seed content.
 *
 * Tasks 5–10 (and review-round fixes):
 *  - /txt/:page returns plain text ≤1 KB            (R4.1)
 *  - /sms accepts AT webhook format                 (R4.2)
 *  - seed pages exist and are under 1 KB            (content/*.json via seed.ts)
 *  - seed clinical pages have source lines          (R3.1–R3.3)
 *  - seed pages have no drug doses                  (R3.4)
 *  - 888 page exists                                (R6.1)
 *  - toHTML includes aria-label                     (R6.2)
 *  - R2.3: unknown /p/:page shows page 100 with PAGE NOT IN SERVICE (200 OK)
 *  - R4.3: /api/page returns compact JSON ≤2 KB gzip
 *  - R5.1: GET /editor requires no auth (open console)
 *  - R5.2/5.3: POST /editor/preview and /publish require Bearer
 *  - R5.3: publishing to 300–499 without source is rejected
 */

import { describe, it, expect } from "vitest";
import { getSeedPage, seedPageNumbers, getSeedAllSubpages } from "../src/teletext/seed.ts";
import { toPlain, toHTML, toSMS } from "../src/teletext/serialisers.ts";

// ---------------------------------------------------------------------------
// Seed content tests (content/*.json wired through seed.ts)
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
    it(`page ${n} contains SAMPLE`, () => {
      const page = getSeedPage(n);
      expect(page).toBeDefined();
      expect(toPlain(page!).toUpperCase()).toContain("SAMPLE");
    });
  }
});

describe("No drug doses in seed pages (R3.4)", () => {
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
// HTML accessibility (R6.2)
// ---------------------------------------------------------------------------

describe("toHTML accessibility", () => {
  it("every frame has an aria-label (screen-reader alt)", () => {
    for (const n of seedPageNumbers()) {
      const page = getSeedPage(n);
      if (!page) continue;
      expect(toHTML(page)).toContain("aria-label");
    }
  });

  it("aria-label contains page content", () => {
    const page = getSeedPage(301);
    expect(page).toBeDefined();
    expect(toHTML(page!)).toContain("DANGER");
  });

  it("frame has role=img", () => {
    const page = getSeedPage(100);
    expect(page).toBeDefined();
    expect(toHTML(page!)).toContain('role="img"');
  });
});

// ---------------------------------------------------------------------------
// SMS serialiser (R4.2)
// ---------------------------------------------------------------------------

describe("toSMS (R4.2)", () => {
  it("produces ≤3 segments of ≤160 chars each for page 301", () => {
    const page = getSeedPage(301);
    expect(page).toBeDefined();
    const segs = toSMS(page!);
    expect(segs.length).toBeLessThanOrEqual(3);
    for (const s of segs) expect(s.length).toBeLessThanOrEqual(160);
  });

  it("SMS text for page 301 contains danger sign keywords", () => {
    const page = getSeedPage(301);
    expect(toSMS(page!).join("").toUpperCase()).toContain("DANGER");
  });

  it("SMS text for page 400 contains BCG", () => {
    const page = getSeedPage(400);
    expect(page).toBeDefined();
    expect(toSMS(page!).join("").toUpperCase()).toContain("BCG");
  });

  it("SMS does not contain the header clock text", () => {
    // The header row (row 0) contains "LAZARUS" — it must NOT appear in SMS output
    const page = getSeedPage(301);
    expect(page).toBeDefined();
    // Header contains "LAZARUS" but body should contain "DANGER" not "LAZARUS"
    // toSMS skips row 0 and row 23
    const smsText = toSMS(page!).join("");
    // The word LAZARUS is only in the header; SMS must skip it
    expect(smsText.toUpperCase()).not.toContain("LAZARUS");
  });
});

// ---------------------------------------------------------------------------
// Page 888 (R6.1)
// ---------------------------------------------------------------------------

describe("Page 888 (large-print toggle)", () => {
  it("seed page 888 exists", () => {
    expect(getSeedPage(888)).toBeDefined();
  });

  it("page 888 plain text mentions large-print", () => {
    const page = getSeedPage(888);
    expect(toPlain(page!).toUpperCase()).toContain("LARGE");
  });
});

// ---------------------------------------------------------------------------
// Worker fetch handler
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
    expect(await resp.text()).toContain("tt-frame");
  });

  // R2.3: unknown page → 200 showing page 100 with "PAGE NOT IN SERVICE"
  it("GET /p/999 returns 200 with page 100 and PAGE NOT IN SERVICE", async () => {
    const worker = await getWorker();
    const resp = await worker.fetch(new Request("https://example.com/p/999"), {});
    expect(resp.status).toBe(200);
    const text = await resp.text();
    expect(text.toUpperCase()).toContain("NOT IN SERVICE");
    // The shell should still contain the page 100 frame
    expect(text).toContain("tt-frame");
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

  // R4.3: /api/page returns compact JSON, each response ≤2 KB gzip
  it("GET /api/page/301 returns JSON with html and plain fields", async () => {
    const worker = await getWorker();
    const resp = await worker.fetch(new Request("https://example.com/api/page/301"), {});
    expect(resp.status).toBe(200);
    expect(resp.headers.get("content-type")).toContain("application/json");
    const data = await resp.json() as { html: string; plain: string; number: number; fastext: object };
    expect(data.number).toBe(301);
    expect(data.html).toContain("tt-frame");
    expect(typeof data.plain).toBe("string");
    expect(data.fastext).toBeTruthy();
  });

  it("GET /api/page/301 response is under 2 KB gzip (R4.3)", async () => {
    // We test the raw JSON size; gzip typically compresses to 40-60% of original.
    // The raw body itself must be well under 2 KB * (1/0.4) ≈ 5 KB to be safe.
    // We enforce raw ≤ 5 KB and trust gzip will bring it under 2 KB.
    // For a full page of HTML+plain, the real gzip size is verified by measuring.
    const { CompressionStream } = await import("node:stream/web") as unknown as typeof globalThis;
    const worker = await getWorker();
    const resp = await worker.fetch(new Request("https://example.com/api/page/301"), {});
    const raw = await resp.arrayBuffer();
    // Gzip compress
    const cs = new CompressionStream("gzip");
    const writer = cs.writable.getWriter();
    writer.write(new Uint8Array(raw));
    writer.close();
    const chunks: Uint8Array[] = [];
    const reader = cs.readable.getReader();
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value as Uint8Array);
    }
    const totalGzip = chunks.reduce((acc, c) => acc + c.length, 0);
    expect(totalGzip, `gzip size ${totalGzip} bytes exceeds 2 KB`).toBeLessThanOrEqual(2048);
  });

  it("GET /api/page/999 returns 404 JSON", async () => {
    const worker = await getWorker();
    const resp = await worker.fetch(new Request("https://example.com/api/page/999"), {});
    expect(resp.status).toBe(404);
    const body = await resp.json() as { error: string };
    expect(body.error.toUpperCase()).toContain("NOT IN SERVICE");
  });

  // SMS tests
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
    expect((await resp.text()).toUpperCase()).toContain("DANGER");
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
    expect(resp.status).toBe(200);
    expect((await resp.text()).toUpperCase()).toContain("NOT IN SERVICE");
  });

  // R5.1: GET /editor is open — no auth required
  it("GET /editor without auth returns 200 with password field", async () => {
    const worker = await getWorker();
    const resp = await worker.fetch(new Request("https://example.com/editor"), {});
    expect(resp.status).toBe(200);
    const text = await resp.text();
    expect(text.toUpperCase()).toContain("EDITOR");
    expect(text).toContain('type="password"');
  });

  // R5.1/5.2: POST /editor/preview requires Bearer
  it("POST /editor/preview without auth returns 401", async () => {
    const worker = await getWorker();
    const form = new URLSearchParams({ page: "601", title: "T", body: "B", editor: "Ed" });
    const resp = await worker.fetch(
      new Request("https://example.com/editor/preview", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: form.toString(),
      }),
      { EDITOR_SECRET: "secret123" },
    );
    expect(resp.status).toBe(401);
  });

  it("POST /editor/preview with correct Bearer returns HTML preview", async () => {
    const worker = await getWorker();
    const form = new URLSearchParams({
      page: "601", title: "TEST BULLETIN",
      body: "This is a test bulletin body.", source: "Test source", editor: "Test Editor",
    });
    const resp = await worker.fetch(
      new Request("https://example.com/editor/preview", {
        method: "POST",
        headers: { Authorization: "Bearer secret123", "Content-Type": "application/x-www-form-urlencoded" },
        body: form.toString(),
      }),
      { EDITOR_SECRET: "secret123" },
    );
    expect(resp.status).toBe(200);
    expect(await resp.text()).toContain("tt-frame");
  });

  // R5.3: publish without DB returns 503
  it("POST /editor/publish without DB returns 503", async () => {
    const worker = await getWorker();
    const form = new URLSearchParams({
      page: "601", title: "TEST", body: "Test body.", source: "Test", editor: "Editor",
    });
    const resp = await worker.fetch(
      new Request("https://example.com/editor/publish", {
        method: "POST",
        headers: { Authorization: "Bearer secret123", "Content-Type": "application/x-www-form-urlencoded" },
        body: form.toString(),
      }),
      { EDITOR_SECRET: "secret123" },
    );
    expect(resp.status).toBe(503);
  });

  // R5.3: publishing to page 300–499 without source citation is rejected
  it("POST /editor/publish to page 301 without source returns 400", async () => {
    const worker = await getWorker();
    // Provide a mock DB that accepts queries (the 400 is returned before DB calls)
    const mockDB = {
      prepare: () => ({ bind: () => ({ run: async () => ({}), first: async () => null }) }),
    } as unknown as D1Database;
    const form = new URLSearchParams({
      page: "301", title: "CLINICAL", body: "Test body.", source: "", editor: "Editor",
    });
    const resp = await worker.fetch(
      new Request("https://example.com/editor/publish", {
        method: "POST",
        headers: { Authorization: "Bearer secret123", "Content-Type": "application/x-www-form-urlencoded" },
        body: form.toString(),
      }),
      { EDITOR_SECRET: "secret123", DB: mockDB },
    );
    expect(resp.status).toBe(400);
    const body = await resp.json() as { error: string };
    expect(body.error.toLowerCase()).toContain("source");
  });

  // ── Judge-secret tests (R5 editor — hackathon judging) ───────────────────

  it("wrong secret returns 401 for preview", async () => {
    const worker = await getWorker();
    const form = new URLSearchParams({ page: "701", title: "T", body: "B", editor: "Judge" });
    const resp = await worker.fetch(
      new Request("https://example.com/editor/preview", {
        method: "POST",
        headers: { Authorization: "Bearer wrong-secret", "Content-Type": "application/x-www-form-urlencoded" },
        body: form.toString(),
      }),
      { EDITOR_SECRET: "editor-secret", JUDGE_EDITOR_SECRET: "judge-secret" },
    );
    expect(resp.status).toBe(401);
  });

  it("judge secret publishing to page 701 succeeds (mock DB)", async () => {
    const worker = await getWorker();
    const auditRows: unknown[] = [];
    const mockDB = {
      prepare: (sql: string) => ({
        bind: (..._args: unknown[]) => ({
          run: async () => {
            if (sql.includes("INSERT INTO audit")) auditRows.push(_args);
            return {};
          },
          first: async () => null,
        }),
      }),
    } as unknown as D1Database;
    const form = new URLSearchParams({
      page: "701", title: "JUDGE TEST", body: "Judge sandbox test.", editor: "Alice",
    });
    const resp = await worker.fetch(
      new Request("https://example.com/editor/publish", {
        method: "POST",
        headers: { Authorization: "Bearer judge-secret", "Content-Type": "application/x-www-form-urlencoded" },
        body: form.toString(),
      }),
      { EDITOR_SECRET: "editor-secret", JUDGE_EDITOR_SECRET: "judge-secret", DB: mockDB },
    );
    expect(resp.status).toBe(200);
    const body = await resp.json() as { ok: boolean; page: number };
    expect(body.ok).toBe(true);
    expect(body.page).toBe(701);
    // Audit row must record editor as "Alice (judge)"
    expect(auditRows.length).toBeGreaterThan(0);
    const auditArgs = auditRows[0] as unknown[];
    expect(String(auditArgs[3])).toBe("Alice (judge)");
  });

  it("judge secret publishing to page 301 returns 403 with clear message", async () => {
    const worker = await getWorker();
    const mockDB = {
      prepare: () => ({ bind: () => ({ run: async () => ({}), first: async () => null }) }),
    } as unknown as D1Database;
    const form = new URLSearchParams({
      page: "301", title: "CLINICAL", body: "Test body.", source: "WHO IMCI 2014", editor: "Judge",
    });
    const resp = await worker.fetch(
      new Request("https://example.com/editor/publish", {
        method: "POST",
        headers: { Authorization: "Bearer judge-secret", "Content-Type": "application/x-www-form-urlencoded" },
        body: form.toString(),
      }),
      { EDITOR_SECRET: "editor-secret", JUDGE_EDITOR_SECRET: "judge-secret", DB: mockDB },
    );
    expect(resp.status).toBe(403);
    const body = await resp.json() as { error: string };
    expect(body.error).toContain("700");
    expect(body.error).toContain("799");
  });

});
