/**
 * Lazarus Teletext — Cloudflare Worker entry point.
 *
 * Routes:
 *   GET  /health          → 200 JSON  { ok: true, version }
 *   GET  /p/:page         → HTML teletext frame
 *   GET  /txt/:page       → plain text ≤1 KB
 *   POST /sms             → Africa's Talking webhook
 *   GET  /api/page/:page  → JSON page data
 *   *                     → redirect to /p/100
 */

import { layout } from "../teletext/layout.ts";
import { type TeletextPage } from "../teletext/model.ts";
import { toHTML, toPlain, toSMS } from "../teletext/serialisers.ts";
import { getSeedPage } from "../teletext/seed.ts";

export interface Env {
  DB?: D1Database;
  EDITOR_SECRET?: string;
}

const VERSION = "0.1.0";

// ---------------------------------------------------------------------------
// D1 helpers
// ---------------------------------------------------------------------------

async function getPageFromDB(
  db: D1Database,
  number: number,
  sub: number,
): Promise<TeletextPage | null> {
  const row = await db
    .prepare("SELECT * FROM pages WHERE number = ? AND sub = ?")
    .bind(number, sub)
    .first<{
      number: number;
      sub: number;
      rows: string;
      plain: string;
      source: string | null;
      fastext: string | null;
      updated_at: string;
    }>();

  if (!row) return null;

  // Count total subpages
  const countRow = await db
    .prepare("SELECT COUNT(*) as n FROM pages WHERE number = ?")
    .bind(number)
    .first<{ n: number }>();
  const subTotal = countRow?.n ?? 1;

  const parsedRows: TeletextPage["rows"] = JSON.parse(row.rows);
  const fastext = row.fastext
    ? JSON.parse(row.fastext)
    : { red: 100, green: 100, yellow: 100, cyan: 100 };

  return {
    number: row.number,
    sub: row.sub,
    subTotal,
    rows: parsedRows,
    source: row.source ?? undefined,
    fastext,
    updatedAt: row.updated_at,
  };
}

/** Fetch a page from D1 or fall back to seed data. */
async function getPage(
  env: Env,
  number: number,
  sub = 1,
): Promise<TeletextPage | null> {
  if (env.DB) {
    return getPageFromDB(env.DB, number, sub);
  }
  return getSeedPage(number, sub) ?? null;
}

// ---------------------------------------------------------------------------
// HTML shell
// ---------------------------------------------------------------------------

function pageShell(pageHTML: string, pageNumber: number, sub: number, subTotal: number): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Lazarus Teletext — Page ${pageNumber}</title>
<meta name="description" content="Lazarus Teletext public-health bulletin service, page ${pageNumber}.">
<link rel="stylesheet" href="/static/teletext.css">
</head>
<body class="tt-bg">
<main>
${pageHTML}
<nav class="tt-nav" aria-label="Page navigation">
  <span class="tt-sub">Page ${pageNumber}${subTotal > 1 ? ` (${sub}/${subTotal})` : ""}</span>
</nav>
</main>
<script src="/static/teletext.js" defer></script>
</body>
</html>`;
}

function notInServicePage(number: number): string {
  const { toHTML: _toHTML, toPlain: _toPlain } = { toHTML, toPlain };
  const fake = layout({
    pageNumber: number,
    title: "PAGE NOT IN SERVICE",
    body: `Page ${number} is not available.\nReturn to index: press 100.`,
    fastext: { red: 100, green: 100, yellow: 100, cyan: 100 },
    updatedAt: new Date().toISOString(),
  });
  const page = fake[0];
  if (!page) return "<p>Page not found.</p>";
  return pageShell(toHTML(page), number, 1, 1);
}

// ---------------------------------------------------------------------------
// Request handler
// ---------------------------------------------------------------------------

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    const { pathname } = url;

    // GET /health
    if (pathname === "/health" && request.method === "GET") {
      return Response.json({ ok: true, version: VERSION, storage: env.DB ? "d1" : "seed" });
    }

    // GET /p/:page[/:sub]
    const pageMatch = pathname.match(/^\/p\/(\d+)(?:\/(\d+))?$/);
    if (pageMatch && request.method === "GET") {
      const number = parseInt(pageMatch[1] ?? "100", 10);
      const sub = parseInt(pageMatch[2] ?? "1", 10);
      const page = await getPage(env, number, sub);
      if (!page) {
        return new Response(notInServicePage(number), {
          status: 404,
          headers: { "Content-Type": "text/html;charset=UTF-8" },
        });
      }
      return new Response(pageShell(toHTML(page), page.number, page.sub, page.subTotal), {
        headers: { "Content-Type": "text/html;charset=UTF-8", "Cache-Control": "public,max-age=60" },
      });
    }

    // GET /txt/:page[/:sub]
    const txtMatch = pathname.match(/^\/txt\/(\d+)(?:\/(\d+))?$/);
    if (txtMatch && request.method === "GET") {
      const number = parseInt(txtMatch[1] ?? "100", 10);
      const sub = parseInt(txtMatch[2] ?? "1", 10);
      const page = await getPage(env, number, sub);
      if (!page) {
        return new Response("PAGE NOT IN SERVICE", {
          status: 404,
          headers: { "Content-Type": "text/plain;charset=UTF-8" },
        });
      }
      const plain = toPlain(page);
      return new Response(plain, {
        headers: {
          "Content-Type": "text/plain;charset=UTF-8",
          "Cache-Control": "public,max-age=60",
          "Content-Length": String(new TextEncoder().encode(plain).length),
        },
      });
    }

    // POST /sms  — Africa's Talking inbound webhook
    if (pathname === "/sms" && request.method === "POST") {
      const formData = await request.formData().catch(() => null);
      const rawText = formData?.get("text")?.toString() ?? "";
      // Accept "PAGE 301", "301", "page 301 2"
      const match = rawText.trim().match(/(?:page\s+)?(\d{3})(?:\s+(\d+))?/i);
      let number = 100;
      let sub = 1;
      if (match) {
        number = parseInt(match[1] ?? "100", 10);
        sub = parseInt(match[2] ?? "1", 10);
      }
      const page = await getPage(env, number, sub);
      if (!page) {
        return new Response("PAGE NOT IN SERVICE. Send 100 for the index.", {
          headers: { "Content-Type": "text/plain;charset=UTF-8" },
        });
      }
      const segments = toSMS(page);
      return new Response(segments.join(""), {
        headers: { "Content-Type": "text/plain;charset=UTF-8" },
      });
    }

    // GET /api/page/:page[/:sub]
    const apiMatch = pathname.match(/^\/api\/page\/(\d+)(?:\/(\d+))?$/);
    if (apiMatch && request.method === "GET") {
      const number = parseInt(apiMatch[1] ?? "100", 10);
      const sub = parseInt(apiMatch[2] ?? "1", 10);
      const page = await getPage(env, number, sub);
      if (!page) {
        return Response.json({ error: "PAGE NOT IN SERVICE" }, { status: 404 });
      }
      return Response.json(page, {
        headers: { "Cache-Control": "public,max-age=60" },
      });
    }

    // Root → redirect to index page
    if (pathname === "/" || pathname === "") {
      return Response.redirect(new URL("/p/100", request.url).toString(), 302);
    }

    // 404 fallback
    return new Response("Not found", { status: 404 });
  },
} satisfies ExportedHandler<Env>;
