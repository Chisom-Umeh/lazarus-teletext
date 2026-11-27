---
inclusion: always
---
# Product: Lazarus Teletext

Teletext (Ceefax, Oracle, Teletext Ltd) was switched off over a decade ago. It delivered news on numbered pages of 40×24 characters in eight colours over a few hundred bytes. Nigerian primary health centres (PHCs) today face the same constraint teletext solved: 2G networks, prepaid data, feature phones, and old laptops.

Lazarus Teletext resurrects teletext as a **public-health bulletin service for PHC staff and community health workers**:

- Every page is a numbered 40×24 teletext frame, under 1 KB, readable on 2G and in Opera Mini.
- Page map: 100 index · 200 outbreak alerts by state · 300 clinical "danger sign" cards (child, pregnancy, newborn) · 400 routine immunisation schedule (Nigeria NPI) · 500 drug and vaccine stock board by LGA · 600 health-worker notices · 888 plain-text/large-print mode.
- The same pages are reachable by SMS ("PAGE 301") and as plain text for feature-phone browsers.
- An editor console lets a health officer write a bulletin; it is laid out automatically into teletext pages with the 40-column rule, colour codes and mosaic headline graphics.
- Fastext: the four coloured keys (red, green, yellow, cyan) jump to related pages; keyboard digits type a page number like a TV remote.

## Non-negotiables
- Never invent health data. Demo bulletins are clearly labelled "SAMPLE — NOT REAL DATA". Real outbreak figures must cite their source (e.g., NCDC situation report, with date).
- Clinical cards must be traceable to a named guideline (WHO IMCI Chart Booklet 2014, WHO PCPNC 3rd ed. 2015, WHO immunization schedule listing for Nigeria); use only facts recorded in docs/SOURCES.md and give no drug doses.
- Accessibility: 888 large-print mode, high-contrast, screen-reader text alternative for every frame.
- Haunting but functional: CRT scanlines, the ghostly flicker of a page "rolling" in, the clock in the header — never at the cost of readability.
