# Design — Lazarus Teletext core

## Architecture
Browser (renderer + keypad) ⇄ Cloudflare Worker ⇄ D1 (pages, bulletins, audit).
SMS: Africa's Talking → `POST /sms` → Worker → reply.

## Data model (D1)
- `pages(number INTEGER, sub INTEGER, rows TEXT /* JSON 24x40 cells */, plain TEXT, source TEXT, fastext TEXT, updated_at TEXT, PRIMARY KEY(number, sub))`
- `bulletins(id TEXT PRIMARY KEY, page INTEGER, title TEXT, body TEXT, source TEXT, editor TEXT, published_at TEXT)`

## Layout engine (`src/teletext/layout.ts`)
`layout(bulletin) -> Page[]`: header row, title in double height (2 rows), body wrapped to 40 columns, footer row 23 with fastext labels. Subpage split at 20 body rows. Colour control codes occupy a cell (as in real teletext), so usable width per coloured row is 39.

## Serialisers
- `toHTML(page)`: CSS grid 40×25, Bedstead font, attribute classes.
- `toPlain(page)`: strips attributes, keeps line breaks, ≤1 KB.
- `toSMS(page)`: plain text, collapsed whitespace, ≤3 × 160 chars, "…more: PAGE 301 2" when cut.
- `toEditTf(page)`: base64url-packed 7-bit frame for the edit.tf hash format.

## Testing
- Unit tests for each route and serialiser.
- Property-based tests (fast-check) for R1.1, R1.2, R1.4 and R1.5.
