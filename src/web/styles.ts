/**
 * Inline CSS for the teletext renderer.
 * Returned as a string so it can be embedded in the Worker's HTML shell.
 *
 * Tasks 5, 10:
 *  - 40×24 CSS grid, Bedstead font stack, 8-colour teletext palette
 *  - CRT scanlines + flicker reveal animation
 *  - prefers-reduced-motion: removes all animation
 *  - Large-print mode (.tt-large-print): larger monospace, high contrast
 *  - Screen-reader text: .sr-only utility class
 */

export const TELETEXT_CSS = `
/* ── Reset / base ─────────────────────────────────────────────────────── */
*,*::before,*::after{box-sizing:border-box;margin:0;padding:0}
html{background:#000;color:#fff;font-family:"Bedstead",monospace;overflow-x:hidden}
body{min-height:100vh;display:flex;flex-direction:column;align-items:center;
  background:#000;padding:0 0.5rem 0.5rem}

/* ── Sizing strategy ──────────────────────────────────────────────────────
   We need exactly 40 monospace columns to fit the frame at every viewport.
   The trick: define --tt-w as the frame pixel width, then set
   font-size = --tt-w / 40.  Because font-size drives ch, 40ch == --tt-w
   exactly, so rows never overflow.

   Cap at 720px (= 18px × 40) so text doesn't become unreadably large on
   wide monitors.  On narrow viewports use full width minus 1rem gutters.
──────────────────────────────────────────────────────────────────────── */
:root{
  --tt-w: min(calc(100vw - 1rem), 720px);
  --tt-fs: calc(var(--tt-w) / 40);
}

/* ── Screen container ─────────────────────────────────────────────────── */
#tt-screen{
  position:relative;
  width:var(--tt-w);
  /* No overflow:hidden — we want the CRT ::after to cover exactly the frame */
}

/* ── Teletext frame: 40 cols × 24 rows ───────────────────────────────── */
.tt-frame{
  display:block;
  font-family:"Bedstead",monospace;
  font-size:var(--tt-fs);
  line-height:1.2em;
  letter-spacing:0;
  background:#000;
  width:var(--tt-w);
  /* Prevent any child from stretching beyond 40 columns */
  overflow:hidden;
}

/* ── Row types ────────────────────────────────────────────────────────── */
.tt-row{
  display:block;
  white-space:pre;
  overflow:hidden;
  line-height:1.2em;
  min-height:1.2em;
  color:#fff;
  background:#000;
  /* Each row is exactly 40ch = --tt-w, so it fills the frame perfectly */
  width:100%;
}
/* Header row (row 0): white on blue */
.tt-hdr{
  background:#00c;
  color:#fff;
}
/* Double-height title row (row 1).
   font-size:2em relative to .tt-frame's font-size → each glyph is 2× tall.
   line-height:1.2em at the 2em size → row is 2.4× a normal row height,
   which matches the visual space of two normal rows (2 × 1.2em). */
.tt-dh-row{
  font-size:2em;
  line-height:1.2em;
  color:#0ff;
  background:#000;
  overflow:hidden;
  white-space:pre;
  width:100%;
}
/* Shadow row (row 2): the lower half of a real teletext double-height
   character. We suppress it — the dh-row already occupies the right height. */
.tt-dh-shadow{
  display:none;
}

/* Flash animation */
@keyframes tt-blink{0%,49%{opacity:1}50%,100%{opacity:0}}
.tt-flash{animation:tt-blink 1s step-end infinite}

/* ── CRT effects (class .tt-crt on <html>) ────────────────────────────── */
/* Scanlines: a hairline dark band every 2px over the whole screen div. */
.tt-crt #tt-screen::after{
  content:"";
  position:absolute;inset:0;
  pointer-events:none;
  z-index:10;
  background:repeating-linear-gradient(
    to bottom,
    transparent 0px,
    transparent 1px,
    rgba(0,0,0,0.18) 1px,
    rgba(0,0,0,0.18) 2px
  );
}
/* Vignette sits on the frame, not the screen, so it scales with the frame */
.tt-crt .tt-frame{position:relative}
.tt-crt .tt-frame::after{
  content:"";
  position:absolute;inset:0;
  pointer-events:none;
  z-index:9;
  background:radial-gradient(ellipse at center,transparent 55%,rgba(0,0,0,0.5) 100%);
}

/* Page-reveal flicker — CRT only, ends at full opacity */
@keyframes tt-reveal-flash{
  0%  {opacity:0.05}
  10% {opacity:0.75}
  20% {opacity:0.25}
  40% {opacity:0.9}
  60% {opacity:0.7}
  80% {opacity:1}
  100%{opacity:1}
}
/* Apply to the screen div so the whole frame flickers as a unit.
   animation-fill-mode:forwards ensures it stays at opacity:1 after ending. */
.tt-crt .tt-reveal{
  animation:tt-reveal-flash 0.5s ease-out forwards;
}

/* Respect reduced motion: kill all animations and CRT chrome */
@media(prefers-reduced-motion:reduce){
  .tt-flash{animation:none}
  .tt-crt .tt-reveal{animation:none;opacity:1}
  .tt-crt #tt-screen::after{display:none}
  .tt-crt .tt-frame::after{display:none}
}

/* ── Navigation bar ───────────────────────────────────────────────────── */
/* Match the frame width so controls sit flush under the frame. */
#tt-nav{
  display:flex;flex-wrap:wrap;gap:0.4rem;align-items:flex-start;
  margin-top:0.4rem;
  width:var(--tt-w);
}
#tt-digit-display{
  font-family:"Bedstead",monospace;font-size:1.4em;
  color:#ff0;background:#000;padding:0 0.3em;
  border:1px solid #444;min-width:3ch;text-align:center;
  letter-spacing:0.1em;
}
/* Keypad grid */
#tt-keypad{
  display:grid;grid-template-columns:repeat(3,2.2em);
  gap:2px;
}
.tt-key{
  font-family:"Bedstead",monospace;font-size:0.9em;
  background:#222;color:#fff;border:1px solid #555;
  cursor:pointer;padding:0.2em 0;text-align:center;
  user-select:none;
}
.tt-key:hover{background:#444}
.tt-key:active{background:#666}
/* Fastext row */
#tt-fastext{display:flex;gap:2px;margin-top:0.25rem}
.tt-ft{
  font-family:"Bedstead",monospace;font-size:0.85em;
  padding:0.2em 0.5em;border:none;cursor:pointer;
  font-weight:bold;user-select:none;min-width:7ch;
}
.tt-ft-red{background:#c00;color:#fff}
.tt-ft-green{background:#0a0;color:#fff}
.tt-ft-yellow{background:#990;color:#000}
.tt-ft-cyan{background:#088;color:#fff}
.tt-ft:hover{filter:brightness(1.3)}
/* Sub-page nav */
.tt-subpages{display:flex;gap:4px;align-items:center;color:#aaa;font-size:0.85em}
.tt-subpages button{
  background:#222;color:#fff;border:1px solid #555;
  padding:0.1em 0.5em;cursor:pointer;font-family:monospace;
}
/* Mode buttons */
.tt-mode-btn{
  background:#111;color:#0f0;border:1px solid #0f0;
  font-family:"Bedstead",monospace;font-size:0.75em;
  padding:0.15em 0.4em;cursor:pointer;
}
.tt-mode-btn:hover{background:#0f0;color:#000}

/* ── Large-print mode ─────────────────────────────────────────────────── */
/* Override --tt-fs to a larger fixed value; frame width stays --tt-w. */
.tt-large-print{
  --tt-fs: clamp(14px, calc(var(--tt-w) / 28), 26px);
}
.tt-large-print .tt-frame{
  /* font-size is already var(--tt-fs); just widen line-height */
  line-height:1.5;
  overflow-x:auto;
}
.tt-large-print .tt-dh-row{line-height:1.5}

/* ── Misc ─────────────────────────────────────────────────────────────── */
.sr-only{
  position:absolute;width:1px;height:1px;padding:0;margin:-1px;
  overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap;border:0;
}
.tt-bg{background:#000}
a{color:inherit;text-decoration:none}
`;
