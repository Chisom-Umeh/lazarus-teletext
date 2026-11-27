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
  background:#000;padding:0.5rem}

/* ── Screen container ─────────────────────────────────────────────────── */
#tt-screen{
  position:relative;
  width:min(100vw, calc(40ch + 2px));
  /* reserve space for 24 rows */
  line-height:1;
}

/* ── Teletext frame: 40 cols × 24 rows ───────────────────────────────── */
/* Row 0 and rows 1-2 use individual .tt-cell spans in a CSS grid.       */
/* Rows 3-23 use .tt-row divs (white-space:pre, monospace, 40 chars).    */
.tt-frame{
  display:block;
  font-family:"Bedstead",monospace;
  font-size:clamp(10px,2.1vw,18px);
  letter-spacing:0;
  background:#000;
  width:max-content;
  /* accessibility: the aria-label carries full page text */
}
/* The header row (row 0) and title rows (1-2) are inline — grid them */
.tt-frame > .tt-cell,
.tt-frame > .tt-dh {
  display:inline-block;
  white-space:pre;
  overflow:hidden;
}
/* Body / footer rows */
.tt-row{
  display:block;
  white-space:pre;
  overflow:hidden;
  line-height:1.2em;
  min-height:1.2em;
  color:#fff;
  background:#000;
}
/* Flash animation */
@keyframes tt-blink{0%,49%{opacity:1}50%,100%{opacity:0}}
.tt-flash{animation:tt-blink 1s step-end infinite}
/* Double-height spans in title rows */
.tt-dh{
  line-height:2.4em;
  font-size:1.5em;
}

/* ── CRT effects (class .tt-crt on <html>) ────────────────────────────── */
.tt-crt #tt-screen::after{
  content:"";
  position:absolute;inset:0;
  background:repeating-linear-gradient(
    to bottom,
    transparent 0px,
    transparent 1px,
    rgba(0,0,0,0.18) 1px,
    rgba(0,0,0,0.18) 2px
  );
  pointer-events:none;
  z-index:10;
}
/* Page-reveal flicker */
@keyframes tt-reveal-flash{
  0%{opacity:0.05}10%{opacity:0.7}20%{opacity:0.3}35%{opacity:0.9}
  50%{opacity:0.6}70%{opacity:1}100%{opacity:1}
}
.tt-crt .tt-reveal{animation:tt-reveal-flash 0.45s ease-out forwards}

/* Respect reduced motion */
@media(prefers-reduced-motion:reduce){
  .tt-flash{animation:none}
  .tt-crt .tt-reveal{animation:none}
  .tt-crt #tt-screen::after{display:none}
}

/* ── Navigation bar ───────────────────────────────────────────────────── */
#tt-nav{
  display:flex;flex-wrap:wrap;gap:0.4rem;align-items:center;
  margin-top:0.5rem;width:max-content;max-width:100%;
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
.tt-large-print .tt-frame{
  display:block;
  font-size:clamp(14px,3.5vw,24px);
  font-family:"Bedstead",monospace;
  white-space:pre;
  line-height:1.5;
  background:#000;color:#fff;
  padding:0.5rem;
}
.tt-large-print .tt-cell{display:inline;font-size:inherit;background:transparent!important}
.tt-large-print .tt-dh{font-size:inherit;line-height:1.5;grid-row:unset}
/* Force high contrast in large-print */
.tt-large-print .tt-cell{color:#fff!important;background:#000!important}
/* Exception: header row keep blue bg */
.tt-large-print .tt-frame > .tt-cell:nth-child(-n+40){
  background:#00c!important;color:#fff!important;
}

/* ── Misc ─────────────────────────────────────────────────────────────── */
.sr-only{
  position:absolute;width:1px;height:1px;padding:0;margin:-1px;
  overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap;border:0;
}

/* Clock cells carry data-clock for JS ticking */
[data-clock]{
  /* no special layout — each is an ordinary 1-ch cell */
}

.tt-bg{background:#000}
a{color:inherit;text-decoration:none}
`;
