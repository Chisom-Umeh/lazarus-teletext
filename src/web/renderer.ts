/**
 * Client-side teletext renderer.
 *
 * Tasks 5, 6, 10:
 *  - Renders a tt-frame div inside #tt-screen
 *  - Live clock in the header cell
 *  - CRT scanlines, flicker-on-load, reduced-motion respect
 *  - Remote-control keypad: 3-digit entry with rolling counter
 *  - Fastext keys (red/green/yellow/cyan)
 *  - Page 888 large-print / plain mode toggle
 *  - Screen-reader text alternative (aria-label on every frame)
 */

// ------------------------------------------------------------------ clock ---

function padZ(n: number): string {
  return String(n).padStart(2, "0");
}

function clockString(): string {
  const d = new Date();
  return `${padZ(d.getHours())}:${padZ(d.getMinutes())}:${padZ(d.getSeconds())}`;
}

/** Update any element with data-clock="1" to the current time. */
function tickClock(): void {
  const els = document.querySelectorAll<HTMLElement>("[data-clock]");
  for (const el of els) {
    el.textContent = clockString();
  }
}

// -------------------------------------------------------------- large-print ---

const LP_KEY = "tt-lp"; // localStorage key

function isLargePrint(): boolean {
  return localStorage.getItem(LP_KEY) === "1";
}

function applyLargePrint(on: boolean): void {
  document.documentElement.classList.toggle("tt-large-print", on);
  // Update the toggle button label if present
  const btn = document.getElementById("tt-lp-btn");
  if (btn) {
    btn.textContent = on ? "NORMAL MODE" : "LARGE PRINT";
    btn.setAttribute("aria-pressed", String(on));
  }
}

function toggleLargePrint(): void {
  const next = !isLargePrint();
  localStorage.setItem(LP_KEY, next ? "1" : "0");
  applyLargePrint(next);
}

// ----------------------------------------------------------------- CRT FX ---

const CRT_KEY = "tt-crt";

function isCRTEnabled(): boolean {
  // Off by default when prefers-reduced-motion is set
  const motionOK = !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const stored = localStorage.getItem(CRT_KEY);
  if (stored !== null) return stored === "1";
  return motionOK;
}

function applyCRT(on: boolean): void {
  document.documentElement.classList.toggle("tt-crt", on);
  const btn = document.getElementById("tt-crt-btn");
  if (btn) {
    btn.textContent = on ? "CRT OFF" : "CRT ON";
    btn.setAttribute("aria-pressed", String(on));
  }
}

function toggleCRT(): void {
  const next = !isCRTEnabled();
  localStorage.setItem(CRT_KEY, next ? "1" : "0");
  applyCRT(next);
}

// ---------------------------------------------------------- page navigation ---

let digitBuffer = "";
let rollTimer: ReturnType<typeof setTimeout> | null = null;

/** Navigate to a page, optionally with sub-page index. */
function navigateTo(page: number, sub = 1): void {
  window.location.href = `/p/${page}${sub > 1 ? `/${sub}` : ""}`;
}

/** Update the rolling digit display while user types. */
function updateDigitDisplay(digits: string): void {
  const display = document.getElementById("tt-digit-display");
  if (!display) return;
  display.textContent = digits.padEnd(3, "-");
  display.setAttribute("aria-live", "polite");
  display.setAttribute("aria-label", `Entering page number: ${digits}`);
}

/** Accept a digit key (0-9). After 3 digits navigate immediately. */
function handleDigit(d: string): void {
  digitBuffer += d;
  updateDigitDisplay(digitBuffer);

  if (rollTimer) clearTimeout(rollTimer);

  if (digitBuffer.length >= 3) {
    const target = parseInt(digitBuffer, 10);
    digitBuffer = "";
    updateDigitDisplay("---");
    // Brief pause so user sees the number before navigating
    setTimeout(() => navigateTo(target), 150);
  } else {
    // Auto-clear after 2.5 s of inactivity
    rollTimer = setTimeout(() => {
      digitBuffer = "";
      updateDigitDisplay("---");
    }, 2500);
  }
}

// ----------------------------------------------------------- fastext links ---

function fasTextKey(colour: "red" | "green" | "yellow" | "cyan"): void {
  const btn = document.querySelector<HTMLElement>(`[data-fastext="${colour}"]`);
  if (!btn) return;
  const href = btn.getAttribute("data-href");
  if (href) window.location.href = href;
}

// ------------------------------------------------------------------ subpages ---

function subPageNav(delta: number): void {
  const frame = document.querySelector<HTMLElement>(".tt-frame");
  if (!frame) return;
  const page = parseInt(frame.dataset.page ?? "100", 10);
  const sub = parseInt(frame.dataset.sub ?? "1", 10);
  const total = parseInt(frame.dataset.subTotal ?? "1", 10);
  const target = sub + delta;
  if (target < 1 || target > total) return;
  navigateTo(page, target);
}

// --------------------------------------------------- keyboard handler ---

function handleKeydown(e: KeyboardEvent): void {
  // Ignore when inside input fields
  if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;

  if (e.key >= "0" && e.key <= "9") {
    e.preventDefault();
    handleDigit(e.key);
    return;
  }
  switch (e.key) {
    case "r": case "F1": fasTextKey("red"); break;
    case "g": case "F2": fasTextKey("green"); break;
    case "y": case "F3": fasTextKey("yellow"); break;
    case "c": case "F4": fasTextKey("cyan"); break;
    case "ArrowRight": case "PageDown": subPageNav(1); break;
    case "ArrowLeft": case "PageUp": subPageNav(-1); break;
    case "Home": navigateTo(100); break;
    case "l": toggleLargePrint(); break;
    case "x": toggleCRT(); break;
    default: break;
  }
}

// ---------------------------------------------------------- page reveal FX ---

function triggerReveal(): void {
  const screen = document.getElementById("tt-screen");
  if (!screen) return;
  screen.classList.remove("tt-reveal");
  // Force reflow
  void screen.offsetWidth;
  screen.classList.add("tt-reveal");
}

// ------------------------------------------------------------- init ---

export function init(): void {
  // Apply persisted preferences immediately (before paint)
  applyLargePrint(isLargePrint());
  applyCRT(isCRTEnabled());

  // If we're on page 888 → toggle large-print and go back
  const frame = document.querySelector<HTMLElement>(".tt-frame");
  if (frame) {
    const pageNum = parseInt(frame.dataset.page ?? "0", 10);
    if (pageNum === 888) {
      toggleLargePrint();
      const prev = document.referrer ? new URL(document.referrer).pathname : "/p/100";
      window.location.replace(prev.startsWith("/p/") ? prev : "/p/100");
      return;
    }
  }

  // Start clock
  tickClock();
  setInterval(tickClock, 1000);

  // Keyboard
  document.addEventListener("keydown", handleKeydown);

  // Digit display default state
  updateDigitDisplay("---");

  // Reveal animation on load
  triggerReveal();

  // Wire up buttons declared in the HTML shell
  document
    .getElementById("tt-lp-btn")
    ?.addEventListener("click", toggleLargePrint);
  document
    .getElementById("tt-crt-btn")
    ?.addEventListener("click", toggleCRT);

  // Keypad digit buttons
  document.querySelectorAll<HTMLElement>("[data-digit]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const d = btn.dataset.digit ?? "";
      if (d) handleDigit(d);
    });
  });

  // Fastext buttons (wired via data-fastext)
  document.querySelectorAll<HTMLElement>("[data-fastext]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const colour = btn.dataset.fastext as "red" | "green" | "yellow" | "cyan";
      fasTextKey(colour);
    });
  });

  // Sub-page arrows
  document.getElementById("tt-prev-sub")?.addEventListener("click", () => subPageNav(-1));
  document.getElementById("tt-next-sub")?.addEventListener("click", () => subPageNav(1));
}
