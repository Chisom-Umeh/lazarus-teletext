---
inclusion: always
---
# Tech

- Runtime: Cloudflare Workers (free plan) with D1 for pages and bulletins. One Worker serves the web app, the plain-text endpoint and the SMS webhook.
- Front end: dependency-free TypeScript + HTML canvas/CSS grid renderer. No framework. Total first load under 60 KB gzipped.
- Font: "Bedstead" (public-domain teletext font) self-hosted; fall back to monospace.
- Page format: an internal model of 24 rows × 40 cells with attributes (foreground, background, double height, flash, mosaic). Serialise to (a) HTML/CSS, (b) plain text, (c) the open "edit.tf" URL hash format so pages open in existing teletext editors.
- SMS: Africa's Talking sandbox webhook (`/sms`), responding with up to 3 × 160-character segments of the plain-text page.
- Tests: Vitest unit tests and fast-check property-based tests for the layout engine.
- Lint/format: Biome.
- Never commit secrets; Africa's Talking keys live in Worker secrets.
