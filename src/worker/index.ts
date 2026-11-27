/**
 * Lazarus Teletext — Cloudflare Worker entry point.
 *
 * Routes:
 *   GET  /health                → 200 JSON  { ok, version, storage }
 *   GET  /p/:page[/:sub]        → HTML teletext frame (SPA shell)
 *   GET  /txt/:page[/:sub]      → plain text ≤1 KB
 *   POST /sms                   → Africa's Talking inbound webhook
 *   GET  /api/page/:page[/:sub] → compact JSON for SPA navigation
 *   GET  /editor                → editor console (no auth required for GET)
 *   POST /editor/preview        → preview (requires Authorization: Bearer)
 *   POST /editor/publish        → publish to D1 (requires Bearer + name + source for 300–499)
 *   *                           → redirect to /p/100
 *
 * R2.3: unknown page → show page 100 with a PAGE NOT IN SERVICE banner (200 OK).
 * R4.3: /api/page returns compact JSON (<2 KB gzip); client does history.pushState.
 * R5.1–R5.3: editor GET is open; API calls need Bearer; publishing 300–499 requires source.
 */

import { layout, stampHeader } from "../teletext/layout.ts";
import { type TeletextPage } from "../teletext/model.ts";
import { toHTML, toPlain, toSMS } from "../teletext/serialisers.ts";
import { getSeedPage, getSeedAllSubpages } from "../teletext/seed.ts";
import { TELETEXT_CSS } from "../web/styles.ts";

export interface Env {
  DB?: D1Database;
  EDITOR_SECRET?: string;
  JUDGE_EDITOR_SECRET?: string;
}

const VERSION = "0.3.0";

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

/** Fetch a page from D1 (D1 published pages override seed) or fall back to seed. */
async function getPage(
  env: Env,
  number: number,
  sub = 1,
): Promise<TeletextPage | null> {
  if (env.DB) {
    const dbPage = await getPageFromDB(env.DB, number, sub);
    if (dbPage) return dbPage;
  }
  return getSeedPage(number, sub) ?? null;
}

// ---------------------------------------------------------------------------
// Compact JSON for /api/page — R4.3
// ---------------------------------------------------------------------------

/** Minimal serialisable representation sent to the SPA client. */
interface PageApiResponse {
  number: number;
  sub: number;
  subTotal: number;
  html: string;
  plain: string;
  fastext: TeletextPage["fastext"];
  source?: string;
  updatedAt: string;
}

function toApiResponse(page: TeletextPage): PageApiResponse {
  return {
    number: page.number,
    sub: page.sub,
    subTotal: page.subTotal,
    html: toHTML(page),
    plain: toPlain(page),
    fastext: page.fastext,
    source: page.source,
    updatedAt: page.updatedAt,
  };
}

// ---------------------------------------------------------------------------
// Inline client-side script
// ---------------------------------------------------------------------------
// Uses fetch + history.pushState for all page changes after first load (R4.3).
// Falls back to window.location if the JSON API is unavailable.

const CLIENT_SCRIPT = `
(function(){
"use strict";
var LP_KEY="tt-lp",CRT_KEY="tt-crt";

function padZ(n){return String(n).padStart(2,"0")}
function lagosClockStr(){
  try{
    var d=new Date();
    var fmt=new Intl.DateTimeFormat("en-GB",{timeZone:"Africa/Lagos",hour:"2-digit",minute:"2-digit",second:"2-digit",hour12:false});
    var parts=fmt.formatToParts(d);
    var get=function(t){var p=parts.find(function(x){return x.type===t;});return p?p.value:"00";};
    return get("hour")+":"+get("minute")+":"+get("second");
  }catch(e){
    var d2=new Date();
    return padZ(d2.getHours())+":"+padZ(d2.getMinutes())+":"+padZ(d2.getSeconds());
  }
}
function tickClock(){
  var t=lagosClockStr();
  var cells=document.querySelectorAll("[data-clock]");
  // cells 32-39 each hold one char of "HH:MM:SS"
  for(var i=0;i<cells.length&&i<t.length;i++){
    cells[i].textContent=t[i];
  }
}

function isLP(){return localStorage.getItem(LP_KEY)==="1"}
function applyLP(on){
  document.documentElement.classList.toggle("tt-large-print",on);
  var btn=document.getElementById("tt-lp-btn");
  if(btn){btn.textContent=on?"NORMAL MODE":"LARGE PRINT";btn.setAttribute("aria-pressed",String(on));}
}
function toggleLP(){var n=!isLP();localStorage.setItem(LP_KEY,n?"1":"0");applyLP(n);}

function motionOK(){return !window.matchMedia("(prefers-reduced-motion:reduce)").matches}
function isCRT(){var s=localStorage.getItem(CRT_KEY);return s!==null?s==="1":motionOK()}
function applyCRT(on){
  document.documentElement.classList.toggle("tt-crt",on);
  var btn=document.getElementById("tt-crt-btn");
  if(btn){btn.textContent=on?"CRT OFF":"CRT ON";btn.setAttribute("aria-pressed",String(on));}
}
function toggleCRT(){var n=!isCRT();localStorage.setItem(CRT_KEY,n?"1":"0");applyCRT(n);}

// ── SPA navigation (R4.3) ─────────────────────────────────────────────────
function triggerReveal(){
  var s=document.getElementById("tt-screen");
  if(!s)return;s.classList.remove("tt-reveal");void s.offsetWidth;s.classList.add("tt-reveal");
}

function updateFastext(ft){
  if(!ft)return;
  var cols=["red","green","yellow","cyan"];
  cols.forEach(function(col){
    var btn=document.querySelector("[data-fastext=\\""+col+"\\"]");
    if(!btn)return;
    btn.setAttribute("data-href","/p/"+ft[col]);
    btn.textContent="P"+ft[col];
    btn.setAttribute("aria-label",col.toUpperCase()+" key — page "+ft[col]);
  });
}

function updateSubNav(sub,subTotal){
  var prev=document.getElementById("tt-prev-sub");
  var next=document.getElementById("tt-next-sub");
  var label=document.querySelector(".tt-subpages span");
  if(label){label.textContent="Page "+(sub===1&&subTotal===1?"":""+sub+"/"+subTotal);}
  if(prev){prev.disabled=sub<=1;prev.setAttribute("aria-disabled",String(sub<=1));}
  if(next){next.disabled=sub>=subTotal;next.setAttribute("aria-disabled",String(sub>=subTotal));}
}

function spaLoad(page,sub,push){
  var url="/api/page/"+page+(sub>1?"/"+sub:"");
  fetch(url).then(function(r){
    if(!r.ok)throw new Error("api "+r.status);
    return r.json();
  }).then(function(data){
    var screen=document.getElementById("tt-screen");
    if(!screen)return;
    screen.innerHTML=data.html;
    // Update title
    document.title="Lazarus Teletext — Page "+data.number+(data.subTotal>1?" ("+data.sub+"/"+data.subTotal+")":"");
    // Update sr-only pre
    var srPre=document.querySelector("[role=region] pre");
    if(srPre)srPre.textContent=data.plain;
    // Update sr-only aria-label
    var srDiv=document.querySelector("[role=region]");
    if(srDiv)srDiv.setAttribute("aria-label","Page "+data.number+" plain text alternative");
    // Update fastext
    updateFastext(data.fastext);
    updateSubNav(data.sub,data.subTotal);
    if(push)history.pushState({page:data.number,sub:data.sub},document.title,"/p/"+data.number+(data.sub>1?"/"+data.sub:""));
    triggerReveal();
    tickClock();
    // Handle page 888 toggle
    if(data.number===888){
      toggleLP();
      var ref=document.referrer;
      var back=(ref&&new URL(ref).pathname.startsWith("/p/"))?new URL(ref).pathname:"/p/100";
      window.location.replace(back);
    }
  }).catch(function(){
    // Fallback: full navigation
    window.location.href="/p/"+page+(sub>1?"/"+sub:"");
  });
}

var digitBuf="",rollTimer=null,rollDisplay=null;
function updateDigits(d){
  var el=document.getElementById("tt-digit-display");
  if(el){el.textContent=d.padEnd(3,"-");el.setAttribute("aria-label","Entering page: "+d);}
}
function handleDigit(d){
  digitBuf+=d;updateDigits(digitBuf);
  if(rollTimer)clearTimeout(rollTimer);
  if(digitBuf.length>=3){
    var t=parseInt(digitBuf,10);digitBuf="";updateDigits("---");
    setTimeout(function(){spaLoad(t,1,true);},150);
  } else {
    rollTimer=setTimeout(function(){digitBuf="";updateDigits("---");},2500);
  }
}
function fasTextKey(col){
  var btn=document.querySelector("[data-fastext=\\""+col+"\\"]");
  if(!btn)return;
  var h=btn.getAttribute("data-href");
  if(!h)return;
  var m=h.match(/\\/p\\/(\\d+)(?:\\/(\\d+))?/);
  if(m)spaLoad(parseInt(m[1],10),parseInt(m[2]||"1",10),true);
}
function subNav(delta){
  var f=document.querySelector(".tt-frame");
  if(!f)return;
  var pg=parseInt(f.dataset.page||"100",10);
  var sub=parseInt(f.dataset.sub||"1",10);
  var tot=parseInt(f.dataset.subTotal||"1",10);
  var t=sub+delta;if(t<1||t>tot)return;
  spaLoad(pg,t,true);
}

document.addEventListener("keydown",function(e){
  if(e.target instanceof HTMLInputElement||e.target instanceof HTMLTextAreaElement)return;
  if(e.key>="0"&&e.key<="9"){e.preventDefault();handleDigit(e.key);return;}
  switch(e.key){
    case"r":case"F1":fasTextKey("red");break;
    case"g":case"F2":fasTextKey("green");break;
    case"y":case"F3":fasTextKey("yellow");break;
    case"c":case"F4":fasTextKey("cyan");break;
    case"ArrowRight":case"PageDown":subNav(1);break;
    case"ArrowLeft":case"PageUp":subNav(-1);break;
    case"Home":spaLoad(100,1,true);break;
    case"l":toggleLP();break;
    case"x":toggleCRT();break;
  }
});

window.addEventListener("popstate",function(e){
  if(e.state&&e.state.page){spaLoad(e.state.page,e.state.sub||1,false);}
});

document.addEventListener("DOMContentLoaded",function(){
  applyLP(isLP());applyCRT(isCRT());
  tickClock();setInterval(tickClock,1000);
  updateDigits("---");
  triggerReveal();

  // Push initial state so popstate works
  var f=document.querySelector(".tt-frame");
  if(f){
    var pg=parseInt(f.dataset.page||"100",10);
    var sub=parseInt(f.dataset.sub||"1",10);
    var tot=parseInt(f.dataset.subTotal||"1",10);
    history.replaceState({page:pg,sub:sub},"",location.pathname);
    if(pg===888){
      toggleLP();
      var ref=document.referrer;
      var back=(ref&&new URL(ref).pathname.startsWith("/p/"))?new URL(ref).pathname:"/p/100";
      window.location.replace(back);
      return;
    }
    updateSubNav(sub,tot);
  }

  var lpBtn=document.getElementById("tt-lp-btn");
  if(lpBtn)lpBtn.addEventListener("click",toggleLP);
  var crtBtn=document.getElementById("tt-crt-btn");
  if(crtBtn)crtBtn.addEventListener("click",toggleCRT);

  document.querySelectorAll("[data-digit]").forEach(function(btn){
    btn.addEventListener("click",function(){handleDigit(btn.dataset.digit||"");});
  });
  document.querySelectorAll("[data-fastext]").forEach(function(btn){
    btn.addEventListener("click",function(){fasTextKey(btn.dataset.fastext);});
  });
  var prev=document.getElementById("tt-prev-sub");
  if(prev)prev.addEventListener("click",function(){subNav(-1);});
  var next=document.getElementById("tt-next-sub");
  if(next)next.addEventListener("click",function(){subNav(1);});
});
})();
`;

// ---------------------------------------------------------------------------
// HTML shell builder
// ---------------------------------------------------------------------------

function buildFastextNav(page: TeletextPage): string {
  const { red, green, yellow, cyan } = page.fastext;
  const btn = (col: string, num: number) =>
    `<button class="tt-ft tt-ft-${col}" data-fastext="${col}" data-href="/p/${num}" aria-label="${col.toUpperCase()} key — page ${num}">P${num}</button>`;
  return `<div id="tt-fastext" role="navigation" aria-label="Fastext navigation">
  ${btn("red", red)}${btn("green", green)}${btn("yellow", yellow)}${btn("cyan", cyan)}
</div>`;
}

function buildKeypad(): string {
  const digits = ["1","2","3","4","5","6","7","8","9","","0",""];
  const keys = digits.map((d) =>
    d
      ? `<button class="tt-key" data-digit="${d}" aria-label="digit ${d}">${d}</button>`
      : `<span class="tt-key" aria-hidden="true">&nbsp;</span>`,
  ).join("");
  return `<div id="tt-keypad" role="group" aria-label="Page number keypad">${keys}</div>`;
}

function pageShell(
  pageHTML: string,
  page: TeletextPage,
  plainText: string,
  noticeMsg = "",
): string {
  const { number, sub, subTotal } = page;
  const subLabel = subTotal > 1 ? ` (${sub}/${subTotal})` : "";
  const prevBtn = sub > 1
    ? `<button id="tt-prev-sub" aria-label="Previous sub-page">◀</button>`
    : `<button id="tt-prev-sub" disabled aria-label="No previous sub-page" aria-disabled="true">◀</button>`;
  const nextBtn = sub < subTotal
    ? `<button id="tt-next-sub" aria-label="Next sub-page">▶</button>`
    : `<button id="tt-next-sub" disabled aria-label="No next sub-page" aria-disabled="true">▶</button>`;

  const escapedPlain = plainText
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");

  const noticeBanner = noticeMsg
    ? `<div id="tt-notice" role="alert" style="background:#220;color:#ff0;border:2px solid #ff0;padding:0.3em 0.6em;font-family:monospace;font-size:0.9em;margin-bottom:0.3em">${noticeMsg}</div>`
    : "";

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Lazarus Teletext — Page ${number}${subLabel}</title>
<meta name="description" content="Lazarus Teletext public-health bulletin service, page ${number}.">
<style>${TELETEXT_CSS}</style>
</head>
<body class="tt-bg">
<a href="#tt-main" class="sr-only" style="position:absolute;top:0;left:0;z-index:999;padding:0.5em;background:#ff0;color:#000">Skip to content</a>
<main id="tt-main">
  ${noticeBanner}
  <div id="tt-screen">
    ${pageHTML}
  </div>
  <!-- Screen-reader alternative (hidden visually) -->
  <div class="sr-only" role="region" aria-label="Page ${number} plain text alternative">
    <pre>${escapedPlain}</pre>
  </div>
  <nav id="tt-nav" aria-label="Teletext controls">
    <div class="tt-subpages" aria-label="Sub-page navigation">
      ${prevBtn}
      <span>Page ${number}${subLabel}</span>
      ${nextBtn}
    </div>
    <div>
      <span id="tt-digit-display" role="status" aria-live="polite" aria-label="Page number entry">---</span>
      ${buildKeypad()}
    </div>
    ${buildFastextNav(page)}
    <div style="display:flex;gap:4px;margin-top:0.25rem">
      <button id="tt-lp-btn" class="tt-mode-btn" aria-pressed="false" title="Toggle large-print mode (key: l)">LARGE PRINT</button>
      <button id="tt-crt-btn" class="tt-mode-btn" aria-pressed="false" title="Toggle CRT effect (key: x)">CRT ON</button>
    </div>
  </nav>
</main>
<script>${CLIENT_SCRIPT}</script>
</body>
</html>`;
}

/**
 * R2.3: when a page does not exist, show page 100 with a PAGE NOT IN SERVICE
 * notice.  Returns 200 (not 404) so the shell and SPA navigation keep working.
 */
async function notInServiceResponse(env: Env, requestedNumber: number, now: Date): Promise<Response> {
  const indexPage = await getPage(env, 100, 1);
  if (!indexPage) {
    // Fallback: build a bare index layout on the fly
    const fallback = layout({
      pageNumber: 100,
      title: "LAZARUS TELETEXT",
      body: "Index unavailable.",
      updatedAt: new Date().toISOString(),
    }, now)[0]!;
    return new Response(pageShell(toHTML(fallback), fallback, toPlain(fallback), `PAGE NOT IN SERVICE — page ${requestedNumber} does not exist`), {
      headers: { "Content-Type": "text/html;charset=UTF-8" },
    });
  }
  const notice = `PAGE NOT IN SERVICE — page ${requestedNumber} does not exist`;
  const stamped = stampHeader(indexPage, now);
  return new Response(pageShell(toHTML(stamped), stamped, toPlain(stamped), notice), {
    headers: { "Content-Type": "text/html;charset=UTF-8" },
  });
}

// ---------------------------------------------------------------------------
// Editor console  (Item 7 / R5.1–R5.3)
// ---------------------------------------------------------------------------

/**
 * Constant-time string comparison to prevent timing attacks when checking
 * secrets.  Returns true only when both strings are equal.
 */
function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) {
    // Still compare to avoid early-exit timing leak; result is always false.
    let diff = 0;
    const minLen = Math.min(a.length, b.length);
    for (let i = 0; i < minLen; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
    return false;
  }
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

type EditorRole = "editor" | "judge" | null;

/**
 * Returns the caller's role or null if the secret does not match.
 * - "editor"  → matched EDITOR_SECRET  → full access
 * - "judge"   → matched JUDGE_EDITOR_SECRET → preview any page; publish 700–799 only
 * - null      → no match
 */
function checkEditorAuth(request: Request, env: Env): EditorRole {
  const auth = request.headers.get("Authorization") ?? "";
  const prefix = "Bearer ";
  if (!auth.startsWith(prefix)) return null;
  const token = auth.slice(prefix.length);
  if (env.EDITOR_SECRET && safeEqual(token, env.EDITOR_SECRET)) return "editor";
  if (env.JUDGE_EDITOR_SECRET && safeEqual(token, env.JUDGE_EDITOR_SECRET)) return "judge";
  return null;
}

/**
 * GET /editor — served without auth.  The form uses a password field that
 * stores the secret in sessionStorage.  JS attaches it as a Bearer header on
 * every fetch to /editor/preview and /editor/publish.
 */
function editorShell(msg = "", preview = "", formValues: Record<string, string> = {}): string {
  const esc = (s: string) =>
    s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

  // Inline script: reads secret from sessionStorage, sends it as Bearer on API calls.
  const editorScript = `
(function(){
var SKEY="tt-editor-secret";
function getSecret(){return sessionStorage.getItem(SKEY)||"";}
function setSecret(s){if(s)sessionStorage.setItem(SKEY,s);}
function showMsg(text,isErr){
  var el=document.getElementById("ed-msg");
  if(!el)return;
  el.textContent=text;el.style.display=text?"block":"none";
  el.className="msg"+(isErr?" err":"");
}
function apiPost(action,formEl,cb){
  var secret=getSecret();
  if(!secret){showMsg("Enter your editor secret first.",true);return;}
  var data=new FormData(formEl);
  fetch(action,{method:"POST",headers:{Authorization:"Bearer "+secret},body:data})
    .then(function(r){return r.text().then(function(t){return{ok:r.ok,status:r.status,text:t};});})
    .then(function(res){cb(res);})
    .catch(function(e){showMsg("Network error: "+e.message,true);});
}
document.addEventListener("DOMContentLoaded",function(){
  var secretInput=document.getElementById("ed-secret");
  if(secretInput)secretInput.value=getSecret();
  var form=document.getElementById("ed-form");
  var previewBtn=document.getElementById("ed-preview");
  var publishBtn=document.getElementById("ed-publish");
  if(secretInput){secretInput.addEventListener("input",function(){setSecret(secretInput.value);});}
  if(previewBtn&&form){
    previewBtn.addEventListener("click",function(e){
      e.preventDefault();
      setSecret((document.getElementById("ed-secret")||{}).value||"");
      apiPost("/editor/preview",form,function(res){
        if(res.status===401){showMsg("Wrong secret — check your editor secret.",true);return;}
        if(!res.ok){showMsg("Preview error ("+res.status+").",true);return;}
        var wrap=document.getElementById("ed-preview-wrap");
        if(wrap){wrap.innerHTML=res.text;wrap.style.display="block";}
        showMsg("","");
      });
    });
  }
  if(publishBtn&&form){
    publishBtn.addEventListener("click",function(e){
      e.preventDefault();
      setSecret((document.getElementById("ed-secret")||{}).value||"");
      apiPost("/editor/publish",form,function(res){
        if(res.status===401){showMsg("Wrong secret — check your editor secret.",true);return;}
        if(!res.ok){
          // Extract message from response HTML
          var tmp=document.createElement("div");tmp.innerHTML=res.text;
          var msgEl=tmp.querySelector(".msg");
          showMsg(msgEl?msgEl.textContent:("Publish error ("+res.status+")."),true);
          return;
        }
        showMsg("Published successfully.","");
        var wrap=document.getElementById("ed-preview-wrap");
        if(wrap){wrap.innerHTML="";wrap.style.display="none";}
      });
    });
  }
});
})();
`;

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Lazarus Teletext Editor</title>
<style>
*{box-sizing:border-box;margin:0;padding:0}
body{background:#111;color:#0f0;font-family:monospace;padding:1rem;max-width:60rem}
h1{color:#0ff;margin-bottom:1rem}
label{display:block;margin-top:0.75rem;color:#8f8}
input,textarea{background:#000;color:#0f0;border:1px solid #0f0;padding:0.3rem;width:100%;font-family:monospace;font-size:0.9em}
input[type=password]{letter-spacing:0.1em}
textarea{resize:vertical;min-height:8rem}
button{margin-top:0.75rem;background:#0f0;color:#000;border:none;padding:0.4rem 1rem;cursor:pointer;font-family:monospace;font-weight:bold;margin-right:0.5rem}
button:hover{background:#0a0}
.msg{display:none;margin-top:0.5rem;padding:0.4rem;background:#220;color:#ff0;border:1px solid #ff0}
.err{background:#200;color:#f00;border-color:#f00}
#ed-preview-wrap{display:none;margin-top:1.5rem;border:1px solid #0f0;padding:0.5rem}
#ed-preview-wrap h2{color:#0ff;margin-bottom:0.5rem}
small{color:#888;display:block;margin-top:0.25rem}
</style>
</head>
<body>
<h1>LAZARUS TELETEXT — EDITOR</h1>
<div id="ed-msg" class="msg"></div>
<form id="ed-form" autocomplete="off">
  <label for="ed-secret">Editor secret
    <small>Stored in sessionStorage only — never sent on page load</small>
  </label>
  <input type="password" id="ed-secret" name="_secret" autocomplete="current-password">
  <label for="ed-page">Page number (100–899)</label>
  <input type="number" id="ed-page" name="page" min="100" max="899" required value="${esc(formValues.page ?? "601")}">
  <label for="ed-title">Title (≤40 chars)</label>
  <input type="text" id="ed-title" name="title" maxlength="40" required value="${esc(formValues.title ?? "")}">
  <label for="ed-body">Body text (use blank lines to separate sections)</label>
  <textarea id="ed-body" name="body" required>${esc(formValues.body ?? "")}</textarea>
  <label for="ed-source">Source citation
    <small>Required for pages 300–499 (clinical / immunisation)</small>
  </label>
  <input type="text" id="ed-source" name="source" value="${esc(formValues.source ?? "")}">
  <label for="ed-editor">Your name (R5.3 — recorded with every publish)</label>
  <input type="text" id="ed-editor" name="editor" required value="${esc(formValues.editor ?? "")}">
  <button type="button" id="ed-preview">PREVIEW</button>
  <button type="button" id="ed-publish">PUBLISH</button>
</form>
<div id="ed-preview-wrap"><h2>PREVIEW</h2></div>
<script>${editorScript}</script>
</body>
</html>`;
}

async function handleEditorPreview(request: Request, env: Env): Promise<Response> {
  if (!checkEditorAuth(request, env)) {
    return new Response("Unauthorized", { status: 401, headers: { "WWW-Authenticate": "Bearer" } });
  }
  const form = await request.formData().catch(() => null);
  if (!form) return new Response("Bad request", { status: 400 });

  const pageNum = parseInt(form.get("page")?.toString() ?? "601", 10);
  const title = form.get("title")?.toString() ?? "";
  const body = form.get("body")?.toString() ?? "";
  const source = form.get("source")?.toString() || undefined;
  const editor = form.get("editor")?.toString() ?? "unknown";

  const teletextPages = layout({ pageNumber: pageNum, title, body, source, updatedAt: new Date().toISOString() }, new Date());
  const previewHTML = teletextPages.map((p) => `<div style="margin-bottom:0.5rem">${toHTML(p)}</div>`).join("");

  return new Response(previewHTML, {
    headers: { "Content-Type": "text/html;charset=UTF-8" },
  });
}

async function handleEditorPublish(request: Request, env: Env): Promise<Response> {
  const role = checkEditorAuth(request, env);
  if (!role) {
    return new Response("Unauthorized", { status: 401, headers: { "WWW-Authenticate": "Bearer" } });
  }
  if (!env.DB) {
    return new Response(JSON.stringify({ error: "Database not available. Cannot publish without D1." }), {
      status: 503,
      headers: { "Content-Type": "application/json" },
    });
  }

  const form = await request.formData().catch(() => null);
  if (!form) return new Response("Bad request", { status: 400 });

  const pageNum = parseInt(form.get("page")?.toString() ?? "601", 10);
  const title = form.get("title")?.toString() ?? "";
  const body = form.get("body")?.toString() ?? "";
  const source = form.get("source")?.toString() || undefined;
  const editorName = form.get("editor")?.toString() ?? "";

  if (!title || !body) {
    return new Response(JSON.stringify({ error: "Title and body are required." }), {
      status: 400, headers: { "Content-Type": "application/json" },
    });
  }
  if (!editorName) {
    return new Response(JSON.stringify({ error: "Editor name is required (R5.3)." }), {
      status: 400, headers: { "Content-Type": "application/json" },
    });
  }

  // Judges may only publish to the sandbox range 700–799.
  if (role === "judge" && (pageNum < 700 || pageNum > 799)) {
    return new Response(
      JSON.stringify({ error: "Judge accounts may only publish to pages 700–799 (judge sandbox). Use a full editor secret to publish elsewhere." }),
      { status: 403, headers: { "Content-Type": "application/json" } },
    );
  }

  // R5.3: clinical pages (300–499) must have a source citation.
  if (pageNum >= 300 && pageNum <= 499 && !source) {
    return new Response(JSON.stringify({ error: "Source citation is required for clinical pages (300–499) — R5.3." }), {
      status: 400, headers: { "Content-Type": "application/json" },
    });
  }

  // Audit row records editor with "(judge)" suffix for judge-role publishes.
  const auditEditor = role === "judge" ? `${editorName} (judge)` : editorName;

  const now = new Date().toISOString();
  const bulletinId = crypto.randomUUID();
  const teletextPages = layout({ pageNumber: pageNum, title, body, source, updatedAt: now });

  await env.DB.prepare(
    "INSERT INTO bulletins (id, page, title, body, source, editor, published_at) VALUES (?,?,?,?,?,?,?)",
  ).bind(bulletinId, pageNum, title, body, source ?? null, auditEditor, now).run();

  for (const p of teletextPages) {
    const plain = toPlain(p);
    await env.DB.prepare(
      "INSERT OR REPLACE INTO pages (number, sub, rows, plain, source, fastext, updated_at) VALUES (?,?,?,?,?,?,?)",
    ).bind(
      p.number, p.sub, JSON.stringify(p.rows), plain,
      p.source ?? null, JSON.stringify(p.fastext), now,
    ).run();
  }

  await env.DB.prepare(
    "INSERT INTO audit (id, bulletin_id, page, editor, source, published_at) VALUES (?,?,?,?,?,?)",
  ).bind(crypto.randomUUID(), bulletinId, pageNum, auditEditor, source ?? null, now).run();

  return new Response(JSON.stringify({ ok: true, page: pageNum, subpages: teletextPages.length, publishedAt: now }), {
    headers: { "Content-Type": "application/json" },
  });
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

    // GET /editor — served without auth (password prompt in the page)
    if (pathname === "/editor" && request.method === "GET") {
      return new Response(editorShell(), {
        headers: { "Content-Type": "text/html;charset=UTF-8" },
      });
    }

    // POST /editor/preview — requires Bearer
    if (pathname === "/editor/preview" && request.method === "POST") {
      return handleEditorPreview(request, env);
    }

    // POST /editor/publish — requires Bearer
    if (pathname === "/editor/publish" && request.method === "POST") {
      return handleEditorPublish(request, env);
    }

    // GET /api/page/:page[/:sub]  — compact JSON for SPA navigation (R4.3)
    const apiMatch = pathname.match(/^\/api\/page\/(\d+)(?:\/(\d+))?$/);
    if (apiMatch && request.method === "GET") {
      const number = parseInt(apiMatch[1] ?? "100", 10);
      const sub = parseInt(apiMatch[2] ?? "1", 10);
      const page = await getPage(env, number, sub);
      if (!page) {
        return Response.json({ error: "PAGE NOT IN SERVICE" }, { status: 404 });
      }
      const stamped = stampHeader(page, new Date());
      const body = JSON.stringify(toApiResponse(stamped));
      return new Response(body, {
        headers: {
          "Content-Type": "application/json;charset=UTF-8",
          "Cache-Control": "public,max-age=60",
        },
      });
    }

    // GET /p/:page[/:sub]
    const pageMatch = pathname.match(/^\/p\/(\d+)(?:\/(\d+))?$/);
    if (pageMatch && request.method === "GET") {
      const number = parseInt(pageMatch[1] ?? "100", 10);
      const sub = parseInt(pageMatch[2] ?? "1", 10);
      const page = await getPage(env, number, sub);
      // R2.3: unknown page → show page 100 with PAGE NOT IN SERVICE notice
      if (!page) {
        return notInServiceResponse(env, number, new Date());
      }
      const stamped = stampHeader(page, new Date());
      const plain = toPlain(stamped);
      return new Response(pageShell(toHTML(stamped), stamped, plain), {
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
        // R4.1 txt: 404 with plain message is acceptable (instruction item 3 only
        // requires the web UI to show page 100)
        return new Response("PAGE NOT IN SERVICE", {
          status: 404,
          headers: { "Content-Type": "text/plain;charset=UTF-8" },
        });
      }
      const plain = toPlain(stampHeader(page, new Date()));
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
      let rawText = "";
      const ct = request.headers.get("Content-Type") ?? "";
      if (ct.includes("application/x-www-form-urlencoded") || ct.includes("multipart/form-data")) {
        const formData = await request.formData().catch(() => null);
        rawText = formData?.get("text")?.toString() ?? "";
      } else {
        const bodyText = await request.text().catch(() => "");
        rawText = new URLSearchParams(bodyText).get("text") ?? "";
      }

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
      return new Response(toSMS(page).join(""), {
        headers: { "Content-Type": "text/plain;charset=UTF-8" },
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
