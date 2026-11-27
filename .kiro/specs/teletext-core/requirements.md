# Requirements — Lazarus Teletext core

## Introduction
A teletext-style public-health bulletin service for Nigerian primary health centres, delivered on the web, as plain text and over SMS.

## Requirements

### R1 Page model and layout
**User story:** As an editor, I want any bulletin text laid out into valid teletext pages so I never hand-count 40 columns.
1. WHEN text is submitted THEN the system SHALL wrap it to at most 40 visible characters per row, breaking on spaces, and hyphenating only words longer than 38 characters.
2. WHEN a bulletin exceeds 22 body rows THEN the system SHALL split it into subpages (e.g., 301 1/3) and SHALL never drop text.
3. Row 0 SHALL always be the header: service name, page number, date and a live clock.
4. Every serialised page SHALL be under 1,024 bytes as plain text.
5. Property: for any input string, concatenating the plain text of all subpages (whitespace-normalised) SHALL equal the input (whitespace-normalised).

### R2 Navigation
1. WHEN the user types three digits THEN the system SHALL load that page, showing the search counter rolling through page numbers as on a TV.
2. Fastext red/green/yellow/cyan keys SHALL link to the four related pages defined per page.
3. WHEN a page does not exist THEN the system SHALL show page 100 with "PAGE NOT IN SERVICE".
4. Keyboard, on-screen remote and touch SHALL all work.

### R3 Health content
1. Pages 300–399 SHALL contain danger-sign cards with a source line naming the guideline and year.
2. Page 400 SHALL show the Nigeria routine immunisation schedule with its source.
3. Outbreak pages (200–299) SHALL show the source and date of each figure; seed data SHALL be labelled "SAMPLE — NOT REAL DATA".
4. No page SHALL contain a drug dose.

### R4 Low-bandwidth delivery
1. `/txt/:page` SHALL return text/plain under 1 KB.
2. `/sms` SHALL accept an Africa's Talking inbound SMS ("PAGE 301" or "301") and reply with the plain-text page in at most three 160-character segments.
3. First web load SHALL be under 60 KB gzipped; subsequent pages under 2 KB each.

### R5 Editor console
1. An editor authenticated by a shared secret SHALL create, preview and publish bulletins to a page number.
2. Preview SHALL render exactly as the public page.
3. Publishing SHALL record the editor name, time and source citation.

### R6 Accessibility and the costume
1. Page 888 SHALL toggle large-print plain mode for every page.
2. Every frame SHALL have a screen-reader text alternative.
3. CRT effects (scanlines, flicker on page change, ghost "reveal" key for hidden answers) SHALL be switchable off and respect prefers-reduced-motion.
