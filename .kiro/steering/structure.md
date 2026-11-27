---
inclusion: always
---
# Structure

```
src/worker/        Worker entry, routes (/, /p/:page, /txt/:page, /sms, /api/*)
src/teletext/      page model, layout engine (wrap to 40 cols, paginate subpages), serialisers
src/web/           browser renderer, remote-control keypad, fastext, CRT effects
src/editor/        editor console (protected by a Worker secret)
content/           seed pages: index, clinical cards, immunisation schedule (with source lines)
migrations/        D1 schema
test/              unit + property-based tests
```
