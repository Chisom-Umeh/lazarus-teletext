# Lazarus Teletext

A teletext-style public-health bulletin service for Nigerian primary health centres (PHCs). Every page is a 40×24 character frame — under 1 KB — readable on 2G connections, Opera Mini, and feature phones.

> **Data notice:** outbreak and stock pages in this repository are labelled **SAMPLE — NOT REAL DATA**. Clinical cards and immunisation schedules cite their source guidelines (see [docs/SOURCES.md](docs/SOURCES.md)). No drug doses appear anywhere.

---

## Page map

| Page | Content |
|------|---------|
| 100  | Index |
| 200–203 | Outbreak alerts by state (SAMPLE) |
| 300  | Danger sign cards index |
| 301  | Sick child (2 months–5 years) — WHO IMCI 2014 |
| 302  | Pregnancy danger signs — WHO PCPNC 3rd ed 2015 |
| 303  | Sick young infant (0–2 months) — WHO IMCI 2014 |
| 400  | Nigeria routine immunisation schedule (NPI) |
| 500  | Drug & vaccine stock board by LGA (SAMPLE) |
| 600  | Health-worker notices |
| 700  | Judge sandbox index (hackathon judging — no health data) |
| 701–799 | Judge sandbox publishing range |
| 888  | Large-print / plain mode toggle |

---

## Routes

| Method | Path | Description |
|--------|------|-------------|
| `GET` | `/` | Redirect to `/p/100` |
| `GET` | `/p/:page[/:sub]` | Full HTML teletext frame (SPA shell). Unknown pages show page 100 with "PAGE NOT IN SERVICE". |
| `GET` | `/txt/:page[/:sub]` | Plain text ≤1 KB (`text/plain`). Returns 404 for unknown pages. |
| `POST` | `/sms` | Africa's Talking inbound webhook. Accepts `PAGE 301` or `301`. Replies with up to 3 × 160-char segments (title + body only, no header clock or fastext footer). |
| `GET` | `/api/page/:page[/:sub]` | Compact JSON for SPA navigation. Contains `html`, `plain`, `fastext`, `source`, and metadata. Each response is under 2 KB gzipped. Returns 404 JSON for unknown pages. |
| `GET` | `/editor` | Editor console (open — no auth required to load the page). |
| `POST` | `/editor/preview` | Preview a bulletin as teletext HTML. Requires `Authorization: Bearer <EDITOR_SECRET>` or `Bearer <JUDGE_EDITOR_SECRET>`. |
| `POST` | `/editor/publish` | Publish a bulletin to D1. Requires Bearer token, editor name, and source citation (required for pages 300–499). `EDITOR_SECRET` grants full access. `JUDGE_EDITOR_SECRET` restricts publishing to pages 700–799 (judge sandbox); attempts outside that range return 403. Audit rows for judge publishes record the editor as `<name> (judge)`. |
| `GET` | `/health` | `{ ok: true, version, storage }` |

---

## Local development

### Prerequisites

- Node.js 20+
- [Wrangler](https://developers.cloudflare.com/workers/wrangler/) v3

```bash
npm install
npm run dev        # wrangler dev — serves on http://localhost:8787
```

### Run tests

```bash
npm test           # vitest run (unit + property-based)
npm run test:watch # vitest watch mode
```

### Lint and format

```bash
npm run lint       # Biome check
npm run format     # Biome format --write
```

### Build

```bash
npm run build      # esbuild → dist/worker.js (~40 KB)
```

---

## Deploy

### 1. Create the D1 database

```bash
wrangler d1 create lazarus-teletext
```

Copy the `database_id` from the output and replace the placeholder in `wrangler.toml`:

```toml
[[ d1_databases ]]
binding = "DB"
database_name = "lazarus-teletext"
database_id = "<your-database-id>"
```

### 2. Run the migration

```bash
wrangler d1 execute lazarus-teletext --file=migrations/0001_init.sql
```

### 3. Set the editor secret

```bash
wrangler secret put EDITOR_SECRET
# Enter a strong random string when prompted
```

For hackathon judging, also set the judge-only editor secret:

```bash
wrangler secret put JUDGE_EDITOR_SECRET
# Enter a separate strong random string — do not reuse EDITOR_SECRET
```

The judge secret permits preview of any page and publishing only to pages 700–799 (the judge sandbox). `EDITOR_SECRET` retains full access.

### 4. Deploy

```bash
npm run build
wrangler deploy
```

---

## Content sources

All clinical and immunisation content is derived exclusively from the sources listed in [docs/SOURCES.md](docs/SOURCES.md):

- WHO IMCI Chart Booklet, 2014 (pages 301, 303)
- WHO PCPNC 3rd edition, 2015 (page 302)
- WHO immunization schedule listing for Nigeria, accessed 27 Nov 2026 (page 400)

Outbreak pages (200–203) and stock pages (500) are **SAMPLE — NOT REAL DATA**. Real figures must cite a named NCDC situation report with date.

---

## Content files

Seed page content lives in `content/<pageNumber>.json` (one file per page). Each is a `BulletinInput` object imported by `src/teletext/seed.ts` and bundled at build time. The `.kiro/hooks/quality.json` "Page budget check" and "No doses, cite sources" hooks apply to these files directly.

A clinical-content reviewer agent is defined at `.kiro/agents/clinical-reviewer.json`. It audits every `content/*.json` file against `docs/SOURCES.md` and the product non-negotiables.

---

## Architecture notes

- **Runtime:** Cloudflare Workers (free plan) with D1 for published pages and bulletins.
- **Front end:** dependency-free TypeScript + CSS; no framework. SPA navigation uses `fetch` + `history.pushState` after first load (R4.3).
- **Font:** Bedstead (public domain teletext font), self-hosted; falls back to monospace.
- **Page format:** 24 rows × 40 cells with colour attributes. Serialises to HTML, plain text, SMS segments, and edit.tf URL hash.
- **First load:** under 60 KB gzipped. Subsequent page loads via `/api/page`: under 2 KB gzipped.
- **SMS:** Africa's Talking sandbox webhook. No secrets in code — AT API keys live in Worker secrets.
