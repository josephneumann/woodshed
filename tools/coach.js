/* The Instructor — client. Injected on EVERY page by header.js.
   Builds an amber dock chip → right slide-over drawer with streaming chat, and
   mounts the same UI full-width when a page has #coachFullPage (coach.html).
   Classic script, no modules. Talks to the local sidecar at /api/coach.

   Sessions: many conversations, one JSON per session on the server. The current
   id lives in localStorage 'coachSession'. The drawer swaps between a CHAT view
   and a SESSIONS view; the full page adds a persistent sidebar with the same list.

   Public surface:
     window.WoodshedCoach.open(extra)  — open the drawer; extra merges into the
                                          next message context (e.g. {take}).
     CustomEvent('coach:open', {detail})— same as open(detail); if detail.take,
                                          the input is prefilled 'Debrief this take.'
   Tools may also set window.__coachTake before opening. */
(function () {
  if (window.__coachInit) return; window.__coachInit = true;

  var FULL = document.getElementById('coachFullPage');
  var streaming = false;
  var pendingExtra = null;   // context merged into the next send (from open(extra)/coach:open)

  // ---- session state (shared across every mounted UI) ----
  var sessionId = '';
  try { sessionId = localStorage.getItem('coachSession') || ''; } catch (e) {}
  var sessionList = [];          // [{id,title,created,updated,count,preview}]
  var sessionTitle = '';         // title of the active session ('' or 'New session' → show 'The Instructor')
  var sessionsLoaded = false;    // have we fetched the list once?
  var drafts = {};               // in-memory draft text per session id
  var mountedUIs = [];           // every live UI (drawer + full) — kept in sync

  // ---- lucide-style icons (stroke, currentColor) ----
  var IC_MSG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M7.9 20A9 9 0 1 0 4 16.1L2 22Z"/></svg>';
  var IC_X = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 6 6 18M6 6l12 12"/></svg>';
  var IC_SEND = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m22 2-7 20-4-9-9-4Z"/><path d="M22 2 11 13"/></svg>';
  var IC_NEW = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 5v14M5 12h14"/></svg>';
  var IC_POP = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 3h6v6"/><path d="M10 14 21 3"/><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/></svg>';
  var IC_FLOAT = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><rect x="3" y="3" width="12" height="12" rx="2"/><rect x="11" y="11" width="10" height="10" rx="2"/></svg>';
  var IC_TOOL = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14.7 6.3a4 4 0 0 0-5.4 5.4l-6 6 2.7 2.7 6-6a4 4 0 0 0 5.4-5.4l-2.4 2.4-2.7-2.7Z"/></svg>';
  var IC_MIC = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><line x1="12" x2="12" y1="19" y2="22"/></svg>';
  var IC_STOP = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="6" y="6" width="12" height="12" rx="2"/></svg>';
  var IC_HISTORY = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 3v5h5"/><path d="M3.05 13A9 9 0 1 0 6 5.3L3 8"/><path d="M12 7v5l4 2"/></svg>';
  var IC_BACK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m15 18-6-6 6-6"/></svg>';
  var IC_PENCIL = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>';
  var IC_TRASH = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>';
  var IC_COPY = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>';
  var IC_CHECK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg>';
  var IC_DOWN = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 5v14M19 12l-7 7-7-7"/></svg>';
  var IC_MENU = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 6h16M4 12h16M4 18h16"/></svg>';
  var IC_CAMERA = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3Z"/><circle cx="12" cy="13" r="3"/></svg>';
  var IC_CHEV = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 6 6 6-6"/></svg>';

  // ---- styles (theme tokens; scoped under .wsc-*) ----
  function injectStyles() {
    if (document.getElementById('wsc-style')) return;
    var s = document.createElement('style'); s.id = 'wsc-style';
    s.textContent = `
/* pages may size their own svgs globally; icons in the chat opt out */
.wsc-drawer svg,.wsc-full svg{display:block;width:18px;height:18px;min-width:0;max-width:none;min-height:0;max-height:none;flex:none}
.wsc-scrim{position:fixed;inset:0;background:rgb(0 0 0/.5);z-index:9998;opacity:0;pointer-events:none;transition:opacity .2s}
.wsc-scrim.open{opacity:1;pointer-events:auto}
.wsc-drawer{position:fixed;top:0;right:0;height:100%;width:min(480px,100vw);z-index:9999;display:flex;flex-direction:column;background:var(--bg);color:var(--ink);font-family:var(--font-ui);
  transform:translateX(100%);visibility:hidden;transition:transform .24s cubic-bezier(.3,0,.1,1),visibility 0s .24s}
.wsc-drawer.open{transform:none;visibility:visible;transition:transform .24s cubic-bezier(.3,0,.1,1)}

/* head: painted, title over a row of actions */
.wsc-head{flex:none;display:flex;flex-direction:column;gap:12px;padding:16px 20px;background:var(--field);color:var(--field-ink)}
.wsc-head-row,.wsc-strip{display:flex;align-items:center;gap:8px;min-width:0}
.wsc-title{flex:1 1 auto;min-width:0;margin:0;font-family:var(--font-display);font-weight:400;font-stretch:normal;font-size:1.5rem;line-height:1.15;letter-spacing:-.02em;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.wsc-title.editable{cursor:text}
.wsc-title-in{flex:1 1 auto;min-width:0;height:44px;padding:0 10px;border:2px solid currentColor;border-radius:var(--r);background:none;color:inherit;font-family:var(--font-display);font-size:1.25rem}
.wsc-spacer{flex:1 1 auto}
.wsc-ibtn,.wsc-newbtn,.wsc-mpill,.wsc-mic,.wsc-cam,.wsc-thumb-x{display:inline-flex;align-items:center;justify-content:center;gap:8px;min-width:44px;height:44px;padding:0;border:1.5px solid var(--field-line);border-radius:var(--r);background:none;color:inherit;font:inherit;font-size:.9375rem;font-weight:550;text-decoration:none;white-space:nowrap;cursor:pointer}
.wsc-ibtn:hover,.wsc-newbtn:hover,.wsc-mpill:hover,.wsc-mic:hover,.wsc-cam:hover,.wsc-thumb-x:hover{border-color:currentColor}
.wsc-newbtn{padding:0 14px 0 11px}
.wsc-mpill{padding:0 11px 0 14px}
.wsc-mpill svg{width:14px;height:14px}
.wsc-mwrap{position:relative;display:inline-flex}
.wsc-mpop{position:absolute;top:calc(100% + 8px);right:0;z-index:20;width:270px;padding:8px;border-radius:14px;background:var(--panel);color:var(--ink);box-shadow:0 0 0 2px var(--ink);display:none;flex-direction:column}
.wsc-mpop.open{display:flex}
.wsc-mopt{display:block;padding:10px 12px;border:0;border-radius:var(--r);background:none;color:inherit;font:inherit;text-align:left;cursor:pointer}
.wsc-mopt:hover{background:var(--panel2)}
.wsc-mopt.sel{background:var(--ink);color:var(--bg)}
.wsc-mopt-name{display:block;font-weight:650}
.wsc-mopt-desc{display:block;font-size:.875rem}

/* the conversation: the Instructor speaks in plain text, you speak in a block */
.wsc-body{flex:1 1 auto;position:relative;overflow:hidden;display:flex;min-height:0}
.wsc-view{flex:1 1 auto;min-width:0;min-height:0;display:flex;flex-direction:column}
.wsc-view[hidden]{display:none}
.wsc-log{flex:1 1 auto;overflow-y:auto;padding:24px 20px;display:flex;flex-direction:column;gap:20px;position:relative}
@keyframes wsc-enter{from{opacity:0}to{opacity:1}}
.wsc-enter{animation:wsc-enter .2s ease-out both}
.wsc-turn{display:flex;max-width:100%}
.wsc-turn.user{justify-content:flex-end}
.wsc-bwrap{position:relative;max-width:100%;min-width:0}
.wsc-turn.user .wsc-bwrap{max-width:86%}
/* break-word, not anywhere: 'anywhere' shrinks one-word replies to a sliver */
.wsc-msg{font-size:1.0625rem;line-height:1.55;white-space:pre-wrap;overflow-wrap:break-word;min-width:2.5em}
.wsc-turn.user .wsc-msg{padding:11px 16px;border-radius:18px 18px 4px 18px;background:var(--ink);color:var(--bg);line-height:1.45}
.wsc-turn.coach .wsc-msg{white-space:normal}
.wsc-copy{position:absolute;top:-6px;right:-4px;width:36px;height:36px;display:grid;place-items:center;border:0;border-radius:var(--r);background:var(--panel2);color:var(--ink);cursor:pointer;opacity:0}
.wsc-turn.coach:hover .wsc-copy,.wsc-copy:focus-visible,.wsc-copy.ok{opacity:1}
.wsc-day{align-self:center;font-size:.875rem;font-weight:550;color:var(--muted)}
.wsc-msg .wsc-pre{background:var(--panel2);border-radius:var(--r);padding:12px 14px;margin:10px 0;overflow-x:auto;font-family:ui-monospace,Menlo,Consolas,monospace;font-size:.875rem;line-height:1.45;white-space:pre}
.wsc-msg ul,.wsc-msg ol{margin:8px 0;padding-left:22px}
.wsc-msg li{margin:4px 0}
.wsc-msg .wsc-h{display:block;font-weight:650;font-size:1.1875rem;margin:14px 0 4px}
.wsc-msg .wsc-quote{padding-left:16px;margin:8px 0;border-left:3px solid var(--line)}
.wsc-msg .wsc-table{display:block;overflow-x:auto;border-collapse:collapse;margin:10px 0;font-size:.9375rem}
.wsc-msg .wsc-table th,.wsc-msg .wsc-table td{border:0;border-bottom:1px solid var(--line);padding:7px 14px 7px 0;text-align:left;vertical-align:top}
.wsc-msg .wsc-table th{border-bottom:2px solid var(--ink);color:inherit}
.wsc-msg code{background:var(--panel2);border-radius:4px;padding:1px 5px;font-size:.88em}
.wsc-msgimg{max-width:220px;max-height:220px;border-radius:var(--r);display:block;margin:4px 0 8px}
.wsc-tool{align-self:flex-start;display:inline-flex;align-items:center;gap:8px;font-size:.9375rem;color:var(--muted)}
.wsc-tool svg{width:16px;height:16px}
.wsc-stopped{align-self:center;color:var(--muted);font-size:.9375rem}
.wsc-err{padding:12px 16px;border-radius:var(--r);background:var(--bad);color:var(--bg);font-size:.9688rem;line-height:1.4}
.wsc-empty{margin:auto 0;font-size:1.1875rem;line-height:1.45;font-weight:500}
.wsc-chips{display:grid;gap:0;margin-top:24px;border-top:2px solid var(--ink)}
.wsc-qchip{min-height:54px;padding:8px 0;border:0;border-bottom:1px solid var(--line);background:none;color:inherit;font:inherit;font-size:1.0625rem;font-weight:600;text-align:left;cursor:pointer}
.wsc-qchip:hover{text-decoration:underline;text-underline-offset:3px}
.wsc-think{align-self:flex-start;display:inline-flex;gap:6px;padding:8px 0}
.wsc-think span{width:9px;height:9px;border-radius:50%;background:var(--ink);animation:wsc-think 1.2s ease-in-out infinite}
.wsc-think span:nth-child(2){animation-delay:.18s}.wsc-think span:nth-child(3){animation-delay:.36s}
@keyframes wsc-think{0%,80%,100%{opacity:.25}40%{opacity:1}}
.wsc-jump{position:sticky;align-self:center;bottom:0;order:9;z-index:5;display:none;align-items:center;gap:7px;height:40px;padding:0 16px;border:0;border-radius:99px;background:var(--ink);color:var(--bg);font:inherit;font-size:.9375rem;font-weight:600;cursor:pointer}
.wsc-jump.show{display:inline-flex}

/* composer */
.wsc-foot{flex:none;display:flex;gap:8px;align-items:flex-end;padding:12px 16px calc(16px + env(safe-area-inset-bottom))}
.wsc-foot .wsc-mic,.wsc-foot .wsc-cam{border-color:var(--line);height:52px;min-width:48px}
.wsc-mic{font-variant-numeric:tabular-nums}
.wsc-ta{flex:1 1 auto;min-width:0;resize:none;min-height:52px;max-height:160px;padding:13px 15px;border:1.5px solid var(--ink);border-radius:var(--r);background:var(--panel);color:var(--ink);font-family:var(--font-ui);font-size:1.0625rem;line-height:1.4}
.wsc-send{flex:none;width:52px;height:52px;display:grid;place-items:center;padding:0;border:0;border-radius:50%;background:var(--field);color:var(--field-ink);cursor:pointer}
.stage .wsc-send{background:var(--field-ink);color:#000}
.wsc-send:disabled,.wsc-mic:disabled,.wsc-cam:disabled{opacity:.45;cursor:default}
.wsc-send.stop{background:var(--ink);color:var(--bg)}
.wsc-foot .wsc-mic.rec{padding:0 14px;border-color:var(--bad);background:var(--bad);color:var(--bg)}
.wsc-foot .wsc-cam.armed{background:var(--ink);border-color:var(--ink);color:var(--bg)}
.wsc-thumbrow{flex:none;display:flex;padding:8px 16px 0}
.wsc-thumb{display:flex;align-items:center;gap:12px;font-size:.9375rem}
.wsc-thumb img{width:52px;height:52px;object-fit:cover;border-radius:var(--r)}
.wsc-thumb-x{border-color:var(--line)}

/* past conversations */
.wsc-slist{flex:1 1 auto;overflow-y:auto;padding:14px 12px 20px;display:flex;flex-direction:column}
.wsc-newrow{display:flex;align-items:center;gap:10px;min-height:50px;padding:0 14px;margin-bottom:8px;border:1.5px solid currentColor;border-radius:var(--r);background:none;color:inherit;font:inherit;font-weight:650;cursor:pointer}
.wsc-newrow:hover{background:color-mix(in srgb,currentColor 10%,transparent)}
.wsc-group{padding:16px 14px 4px;font-size:.875rem;font-weight:550}
.wsc-srow{position:relative;display:flex;align-items:center;gap:8px;min-height:54px;padding:8px 14px;border:0;border-radius:var(--r);background:none;color:inherit;font:inherit;text-align:left;cursor:pointer}
.wsc-srow:hover{background:color-mix(in srgb,currentColor 9%,transparent)}
.wsc-srow.active{background:var(--ink);color:var(--bg)}
.wsc-side .wsc-srow.active{background:var(--field-ink);color:var(--field)}
.wsc-smeta{flex:1 1 auto;min-width:0}
.wsc-stitle{font-weight:600;line-height:1.3;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.wsc-ssub{display:flex;gap:10px;font-size:.875rem}
.wsc-srename{flex:1 1 auto;min-width:0;height:40px;padding:0 10px;border:2px solid var(--ink);border-radius:var(--r);background:var(--panel);color:var(--ink);font:inherit}
.wsc-srow-acts{display:none;flex:none}
.wsc-srow:hover .wsc-srow-acts,.wsc-srow:focus-within .wsc-srow-acts,.wsc-srow.active .wsc-srow-acts{display:inline-flex}
.wsc-sbtn{min-width:36px;height:36px;display:inline-grid;place-items:center;padding:0;border:0;border-radius:var(--r);background:none;color:inherit;font:inherit;cursor:pointer}
.wsc-sbtn:hover{background:color-mix(in srgb,currentColor 16%,transparent)}
.wsc-sbtn svg{width:16px;height:16px}
.wsc-sbtn.confirm{padding:0 12px;background:var(--bad);color:var(--bg);font-size:.875rem;font-weight:650}
.wsc-sempty{padding:16px 14px;line-height:1.45}

/* full page: list | conversation. The page gives #coachFullPage its height. */
.wsc-full{container-type:inline-size;display:flex;width:100%;height:100%;min-height:0;overflow:hidden;position:relative;background:var(--bg);color:var(--ink)}
.wsc-side{flex:none;width:300px;display:flex;flex-direction:column;min-height:0;overflow:hidden;background:var(--field-2);color:var(--field-ink)}
.wsc-side-head{flex:none;display:flex;align-items:center;justify-content:space-between;padding:16px 16px 0 26px}
.wsc-side-head h2{margin:0;font-size:1.1875rem;white-space:nowrap}
.wsc-main{flex:1 1 auto;display:flex;flex-direction:column;min-width:0;min-height:0}
.wsc-hamb{display:none}
@container(min-width:861px){
  .wsc-full.side-collapsed .wsc-side{display:none}
  .wsc-full.side-collapsed .wsc-hamb{display:inline-flex}
}
@container(max-width:560px){.wsc-newbtn span{display:none}.wsc-newbtn{padding:0}}
@media(max-width:460px){.wsc-newbtn span{display:none}.wsc-newbtn{padding:0}}
@container(max-width:860px){
  .wsc-side{position:absolute;inset:0 auto 0 0;z-index:6;width:min(320px,88%);transform:translateX(-101%);visibility:hidden;transition:transform .2s,visibility 0s .2s}
  .wsc-full.side-open .wsc-side{transform:none;visibility:visible;transition:transform .2s}
  .wsc-hamb{display:inline-flex}
}
`;
    document.head.appendChild(s);
  }

  // ---- context capture ----
  function captureContext() {
    var stats = null;
    if (typeof Stats !== 'undefined') {
      try {
        var days = Stats.recentDays(1);
        stats = {
          today: (days && days[0]) ? days[0] : null,
          streak: Stats.streakDays(),
          weakEar: Stats.weakKeys('ear-trainer'),
          weakFret: Stats.weakKeys('fretboard-trainer'),
          due: (Stats.review ? Stats.review.due() : [])
        };
      } catch (e) { stats = null; }
    }
    var ctx = {
      page: location.pathname,
      title: document.title,
      stats: stats,
      take: (window.__coachTake || null)
    };
    if (pendingExtra) { for (var k in pendingExtra) ctx[k] = pendingExtra[k]; }
    return ctx;
  }

  // ---- small DOM helpers ----
  function el(cls, html) { var d = document.createElement('div'); d.className = cls; if (html != null) d.innerHTML = html; return d; }
  function textNode(cls, text) { var d = document.createElement('div'); d.className = cls; d.textContent = text; return d; }
  function escapeHtml(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function escapeLinkAttr(s) { return String(s == null ? '' : s).replace(/"/g, '&quot;').replace(/'/g, '&#39;'); }

  // =====================================================================
  //  MARKDOWN — escape-first, streaming-safe (tolerates unterminated fences)
  // =====================================================================
  function mdInline(s) {
    s = s.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, function (_, txt, url) {
      return '<a href="' + escapeLinkAttr(url) + '" target="_blank" rel="noopener">' + txt + '</a>';
    });
    s = s.replace(/(^|[^"(>])(https?:\/\/[^\s<]+)/g, function (_, pre, url) {
      var trail = ''; var mTrail = url.match(/[.,;:!?)]+$/); if (mTrail) { trail = mTrail[0]; url = url.slice(0, -trail.length); }
      return pre + '<a href="' + escapeLinkAttr(url) + '" target="_blank" rel="noopener">' + url + '</a>' + trail;
    });
    s = s.replace(/\*\*([^*\n]+)\*\*/g, '<strong>$1</strong>');
    s = s.replace(/(^|[\s(])\*([^*\n]+)\*/g, '$1<em>$2</em>');
    s = s.replace(/`([^`\n]+)`/g, '<code>$1</code>');
    return s;
  }
  function md(text) {
    var src = String(text == null ? '' : text)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    // split on fenced code blocks first, so their contents skip inline parsing.
    // an unterminated opening fence (mid-stream) still renders as a <pre>.
    var out = '';
    var parts = src.split(/```/);
    for (var i = 0; i < parts.length; i++) {
      if (i % 2 === 1) {
        // inside a fence — strip an optional bare language token on the first line
        var firstNl = parts[i].indexOf('\n');
        var head = firstNl >= 0 ? parts[i].slice(0, firstNl) : parts[i];
        var rest = firstNl >= 0 ? parts[i].slice(firstNl + 1) : '';
        var code = (firstNl >= 0 && /^[a-z0-9+#._-]{0,15}$/i.test(head.trim())) ? rest : parts[i];
        out += '<pre class="wsc-pre">' + code.replace(/\n$/, '') + '</pre>';
      } else {
        out += mdBlocks(parts[i]);
      }
    }
    return out;
  }
  // block-level parsing on a fence-free segment: lists, headings, blockquotes, breaks
  function mdBlocks(seg) {
    var lines = seg.split('\n');
    var html = '';
    var listType = null;   // 'ul' | 'ol' | null
    function closeList() { if (listType) { html += '</' + listType + '>'; listType = null; } }
    // a GFM table: a header row containing '|' followed by a |---|:--:| separator row
    function isSep(l) { return l.indexOf('|') >= 0 && /-/.test(l) && /^[\s|:-]+$/.test(l); }
    function cells(l) { return l.trim().replace(/^\||\|$/g, '').split('|').map(function (c) { return c.trim(); }); }
    for (var i = 0; i < lines.length; i++) {
      var line = lines[i];
      if (line.indexOf('|') >= 0 && i + 1 < lines.length && isSep(lines[i + 1])) {
        closeList();
        var head = cells(line), rows = [], j = i + 2;
        while (j < lines.length && lines[j].indexOf('|') >= 0 && lines[j].trim() !== '') { rows.push(cells(lines[j])); j++; }
        html += '<table class="wsc-table"><thead><tr>' +
          head.map(function (c) { return '<th>' + mdInline(c) + '</th>'; }).join('') +
          '</tr></thead><tbody>' +
          rows.map(function (r) { return '<tr>' + r.map(function (c) { return '<td>' + mdInline(c) + '</td>'; }).join('') + '</tr>'; }).join('') +
          '</tbody></table>';
        i = j - 1;
        continue;
      }
      var ul = line.match(/^\s*[-•]\s+(.*)$/);
      var ol = line.match(/^\s*\d+[.)]\s+(.*)$/);
      var h = line.match(/^\s*#{1,4}\s+(.*)$/);
      var q = line.match(/^\s*>\s?(.*)$/);
      if (ul) {
        if (listType !== 'ul') { closeList(); html += '<ul>'; listType = 'ul'; }
        html += '<li>' + mdInline(ul[1]) + '</li>';
      } else if (ol) {
        if (listType !== 'ol') { closeList(); html += '<ol>'; listType = 'ol'; }
        html += '<li>' + mdInline(ol[1]) + '</li>';
      } else if (h) {
        closeList(); html += '<span class="wsc-h">' + mdInline(h[1]) + '</span>';
      } else if (q) {
        closeList(); html += '<span class="wsc-quote">' + mdInline(q[1]) + '</span>';
      } else {
        closeList();
        html += mdInline(line);
        if (i < lines.length - 1) html += '<br>';
      }
    }
    closeList();
    return html;
  }

  // =====================================================================
  //  TIME helpers
  // =====================================================================
  function relTime(ms) {
    if (!ms) return '';
    var d = Date.now() - ms;
    if (d < 60000) return 'just now';
    var m = Math.floor(d / 60000); if (m < 60) return m + 'm ago';
    var h = Math.floor(m / 60); if (h < 24) return h + 'h ago';
    var days = Math.floor(h / 24); if (days < 7) return days + 'd ago';
    var w = Math.floor(days / 7); if (w < 5) return w + 'w ago';
    return new Date(ms).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  }
  function dayKey(ms) { var d = new Date(ms); return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); }
  function dayLabel(ms) {
    var d = new Date(ms), n = new Date();
    var startOf = function (x) { return new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime(); };
    var diff = Math.round((startOf(n) - startOf(d)) / 86400000);
    if (diff === 0) return 'Today';
    if (diff === 1) return 'Yesterday';
    return d.toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' });
  }
  // recency bucket for grouping the session list by `updated`
  function bucketOf(ms) {
    var d = new Date(ms), n = new Date();
    var startOf = function (x) { return new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime(); };
    var diff = Math.round((startOf(n) - startOf(d)) / 86400000);
    if (diff <= 0) return 'Today';
    if (diff === 1) return 'Yesterday';
    if (diff <= 7) return 'This week';
    return 'Older';
  }
  var BUCKET_ORDER = ['Today', 'Yesterday', 'This week', 'Older'];

  // =====================================================================
  //  MESSAGE RENDERING (chat log)
  // =====================================================================
  function scrollToBottom(ui, smooth) {
    ui.log.scrollTo ? ui.log.scrollTo({ top: ui.log.scrollHeight, behavior: smooth ? 'smooth' : 'auto' }) : (ui.log.scrollTop = ui.log.scrollHeight);
  }
  function isNearBottom(ui) { return (ui.log.scrollHeight - ui.log.scrollTop - ui.log.clientHeight) <= 80; }
  function maybeScroll(ui) { if (ui.nearBottom) scrollToBottom(ui, false); else showJump(ui); }
  function showJump(ui) { if (ui.jump) ui.jump.classList.add('show'); }
  function hideJump(ui) { if (ui.jump) ui.jump.classList.remove('show'); }

  function hideEmpty(ui) { if (ui.empty && ui.empty.parentNode) ui.empty.parentNode.removeChild(ui.empty); ui.empty = null; }

  // insert a day separator when a message's day differs from the previous one
  function maybeDaySep(ui, ts) {
    if (!ts) return;
    var k = dayKey(ts);
    if (ui.lastDay === k) return;
    ui.lastDay = k;
    var sep = textNode('wsc-day', dayLabel(ts));
    ui.log.appendChild(sep);
  }

  function addMsg(ui, role, text, ts, animate, imageUrl) {
    hideEmpty(ui);
    maybeDaySep(ui, ts);
    var turn = el('wsc-turn ' + (role === 'user' ? 'user' : 'coach'));
    if (animate) turn.classList.add('wsc-enter');
    var bwrap = el('wsc-bwrap');
    var m = document.createElement('div'); m.className = 'wsc-msg';
    if (role === 'coach') { m.innerHTML = md(text); }
    else {
      // a sent photo renders as a thumbnail above the text
      if (imageUrl) { var im = document.createElement('img'); im.className = 'wsc-msgimg'; im.src = imageUrl; im.alt = 'Attached photo'; m.appendChild(im); }
      if (text) { var tn = document.createElement('span'); tn.textContent = text; m.appendChild(tn); }
    }
    if (ts) turn.title = new Date(ts).toLocaleString();
    bwrap.appendChild(m);
    if (role === 'coach') {
      var cp = document.createElement('button'); cp.type = 'button'; cp.className = 'wsc-copy'; cp.innerHTML = IC_COPY; cp.title = 'Copy'; cp.setAttribute('aria-label', 'Copy message');
      cp.addEventListener('click', function () { copyText(cp, m._plain != null ? m._plain : m.textContent); });
      bwrap.appendChild(cp);
    }
    turn.appendChild(bwrap);
    ui.log.appendChild(turn);
    maybeScroll(ui);
    return m;   // the bubble; streaming updates .innerHTML on it
  }
  function copyText(btn, text) {
    var done = function () { btn.classList.add('ok'); btn.innerHTML = IC_CHECK; setTimeout(function () { btn.classList.remove('ok'); btn.innerHTML = IC_COPY; }, 1200); };
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) { navigator.clipboard.writeText(text).then(done, function () {}); return; }
    } catch (e) {}
    try { var ta = document.createElement('textarea'); ta.value = text; document.body.appendChild(ta); ta.select(); document.execCommand('copy'); document.body.removeChild(ta); done(); } catch (e) {}
  }

  // friendly tool status lines: verb + icon + optional path/name
  var TOOL_VERBS = {
    read_file: function (n) { return n ? 'reading ' + n : 'reading a file'; },
    list_files: function (n) { return n ? 'browsing ' + n : 'browsing files'; },
    write_file: function (n) { return n ? 'writing ' + n : 'writing a file'; },
    web_search: function () { return 'searching the web'; },
    add_resource: function () { return 'saving to your library'; },
    update_memory: function () { return 'making a note'; },
    set_pref: function () { return 'adjusting a tool'; },
    schedule_review: function () { return "updating tomorrow's bench"; },
    complete_review: function () { return "updating tomorrow's bench"; },
    start_practice_session: function () { return 'setting up your session'; },
    upload: function () { return 'saving your take'; }
  };
  function addTool(ui, name, detail) {
    hideEmpty(ui);
    var fn = TOOL_VERBS[name];
    var label = fn ? fn(detail) : (name + (detail ? ' ' + detail : ''));
    var t = el('wsc-tool wsc-enter', IC_TOOL + '<span>' + escapeHtml(label) + '…</span>');
    ui.log.appendChild(t); maybeScroll(ui);
    ui.toolLines.push(t);
    return t;
  }
  // a plain status line (no tool framing) — used by the record → analyze flow
  function addStatus(ui, text) { hideEmpty(ui); var t = el('wsc-tool wsc-enter', IC_MIC + '<span>' + escapeHtml(text) + '</span>'); ui.log.appendChild(t); maybeScroll(ui); return t; }
  function addErr(ui, msg) { var e = textNode('wsc-err wsc-enter', msg); ui.log.appendChild(e); maybeScroll(ui); }

  // thinking indicator (three-dot bubble) shown until the first token
  function showThinking(ui) {
    if (ui.think) return;
    hideEmpty(ui);
    var t = el('wsc-think', '<span></span><span></span><span></span>');
    t.setAttribute('aria-label', 'The Instructor is thinking');
    ui.log.appendChild(t); ui.think = t; maybeScroll(ui);
  }
  function hideThinking(ui) { if (ui.think && ui.think.parentNode) ui.think.parentNode.removeChild(ui.think); ui.think = null; }

  function clearLog(ui) {
    while (ui.log.firstChild) ui.log.removeChild(ui.log.firstChild);
    ui.think = null; ui.toolLines = []; ui.lastDay = null;
  }

  // =====================================================================
  //  QUICK CHIPS (shown on any empty session)
  // =====================================================================
  var QUICK_CHIPS = [
    'Plan today’s session',
    'What’s due today?',
    'Find me a lesson on what’s weakest'
  ];
  function showEmpty(ui, msg) {
    clearLog(ui);
    ui.empty = textNode('wsc-empty', msg || 'Ask about today’s plan, a take you just recorded, or a technique that keeps breaking down. The Instructor sees this page and your recent stats.');
    ui.log.appendChild(ui.empty);
    renderChips(ui);
  }
  function renderChips(ui) {
    if (!ui.empty || !ui.empty.parentNode) return;
    if (ui.chips && ui.chips.parentNode) ui.chips.parentNode.removeChild(ui.chips);
    var box = el('wsc-chips');
    QUICK_CHIPS.forEach(function (label) {
      var b = document.createElement('button'); b.type = 'button'; b.className = 'wsc-qchip'; b.textContent = label;
      b.addEventListener('click', function () {
        if (streaming) return;
        ui.ta.value = label; updateSendState(ui);
        doSend(ui);
      });
      box.appendChild(b);
    });
    ui.empty.appendChild(box);
    ui.chips = box;
  }

  // =====================================================================
  //  HISTORY RENDER (a loaded session)
  // =====================================================================
  function renderHistory(ui, messages) {
    clearLog(ui);
    if (!messages || !messages.length) { showEmpty(ui, ui.freshMsg || undefined); return; }
    ui.empty = null;
    messages.forEach(function (m) { addMsg(ui, m.role === 'user' ? 'user' : 'coach', m.text, m.ts); });
    ui.nearBottom = true; scrollToBottom(ui, false);
  }

  // =====================================================================
  //  CLIENT BRIDGE (unchanged behavior)
  // =====================================================================
  function applyClientAction(evt) {
    try {
      // the guided-session strip owns no Stats dependency for startup — handle it first
      if (evt.action === 'practice_session') { startPracticeSession(evt.steps); return }
      if (typeof Stats === 'undefined') return
      if (evt.action === 'setPref') Stats.setPref(evt.tool, evt.key, evt.value)
      else if (evt.action === 'scheduleReview' && Stats.review) Stats.review.add(evt.tool, evt.key, { note: evt.note })
      else if (evt.action === 'completeReview' && Stats.review) Stats.review.complete(evt.tool, evt.key, !!evt.pass)
    } catch (e) { /* never break the stream over a bridge action */ }
  }

  // =====================================================================
  //  GUIDED SESSION STRIP ("Practice with me")
  //  A small floating strip (fixed bottom-center, above the save bar) that walks
  //  the student through timed steps. State persists in localStorage so the strip
  //  survives navigation between tool pages (coach.js loads on every page). Timer
  //  chimes softly + auto-advances at each step's end; on finish it clears state,
  //  records a coach activity, and shows a one-line summary toast.
  // =====================================================================
  var PS_KEY = 'wscPracticeSession';   // { steps:[{tool,title,minutes,note}], cur, stepStartedAt, running, paused, hidden }
  var psTimer = null, psEl = null;
  var ON_SESSION_PAGE = /\/session(\.html)?$/.test(location.pathname);

  function psLoad() {
    try { var d = JSON.parse(localStorage.getItem(PS_KEY) || 'null'); return (d && Array.isArray(d.steps) && d.steps.length) ? d : null; }
    catch (e) { return null; }
  }
  function psSave(state) { try { localStorage.setItem(PS_KEY, JSON.stringify(state)); } catch (e) {} }
  function psClear() { try { localStorage.removeItem(PS_KEY); } catch (e) {} }

  function psInjectStyles() {
    if (document.getElementById('wsc-ps-style')) return;
    var s = document.createElement('style'); s.id = 'wsc-ps-style';
    s.textContent =
      // two-row card: step identity + big clock on top, a thin progress bar,
      // then transport + step nav. Time-up does NOT auto-advance — the card
      // flips into its amber "due" state and waits for the student.
      '.wsc-ps{position:fixed;left:50%;bottom:14px;transform:translateX(-50%) translateY(8px);z-index:70;'
      + 'display:flex;flex-direction:column;width:min(620px,calc(100vw - 20px));'
      + 'background:hsl(26 30% 10%/.97);color:hsl(38 30% 92%);border:1px solid hsl(38 35% 30%);'
      + 'border-radius:14px;box-shadow:0 10px 30px hsl(26 30% 4%/.55);'
      + 'font-family:var(--font-ui),Inter,system-ui,sans-serif;font-size:.8rem;line-height:1.3;'
      + 'opacity:0;transition:opacity .2s ease,transform .2s ease,border-color .3s ease,box-shadow .3s ease}'
      + '.wsc-ps.show{opacity:1;transform:translateX(-50%) translateY(0)}'
      + '.wsc-ps.due{border-color:hsl(40 90% 55%/.7);box-shadow:0 10px 30px hsl(26 30% 4%/.55),0 0 22px hsl(40 90% 55%/.22)}'
      + '.wsc-ps-head{display:flex;align-items:flex-start;gap:14px;padding:11px 16px 9px}'
      + '.wsc-ps-lead{flex:1 1 auto;min-width:0;display:flex;flex-direction:column;gap:2px}'
      + '.wsc-ps-eyebrow{font-size:.63rem;font-weight:650;letter-spacing:.09em;text-transform:uppercase;color:hsl(38 30% 62%)}'
      + '.wsc-ps.due .wsc-ps-eyebrow{color:hsl(40 90% 62%)}'
      + '.wsc-ps-title{font-weight:650;font-size:.92rem;color:hsl(40 35% 94%);display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}'
      + '.wsc-ps-note{font-size:.73rem;color:hsl(38 22% 66%);line-height:1.35;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}'
      + '.wsc-ps-time{flex:none;font-variant-numeric:tabular-nums;font-weight:650;font-size:1.4rem;line-height:1.15;color:hsl(40 90% 62%);text-align:right}'
      + '.wsc-ps.due .wsc-ps-time{animation:wsc-ps-breathe 1.6s ease-in-out infinite}'
      + '@keyframes wsc-ps-breathe{0%,100%{opacity:1}50%{opacity:.55}}'
      + '.wsc-ps-bar{height:3px;border-radius:2px;background:hsl(38 35% 22%);margin:0 16px;overflow:hidden;flex:none}'
      + '.wsc-ps-fill{height:100%;width:0;border-radius:2px;background:hsl(40 90% 55%);transition:width 1s linear}'
      + '.wsc-ps-ctl{display:flex;align-items:center;gap:6px;padding:9px 12px 11px;flex-wrap:wrap}'
      + '.wsc-ps-spacer{flex:1 1 auto}'
      + '.wsc-ps-tbtn{flex:none;width:30px;height:30px;border-radius:8px;border:1px solid hsl(38 35% 30%);background:hsl(26 30% 14%);'
      + 'color:hsl(38 30% 82%);cursor:pointer;display:inline-flex;align-items:center;justify-content:center;padding:0;'
      + 'transition:.15s;text-decoration:none;line-height:0;font-family:inherit}'
      + '.wsc-ps-tbtn:hover{border-color:hsl(40 90% 55%);color:hsl(40 90% 62%)}'
      + '.wsc-ps-close{border-color:transparent;background:none;margin:-4px -8px 0 -6px}'
      + '.wsc-ps-tbtn:disabled{opacity:.35;cursor:default}'
      + '.wsc-ps-tbtn:disabled:hover{border-color:hsl(38 35% 30%);color:hsl(38 30% 82%)}'
      + '.wsc-ps-tbtn.confirm{width:auto;padding:0 10px;border-color:hsl(6 70% 55%);color:hsl(6 80% 70%);font-size:.72rem;font-weight:650;line-height:1}'
      + '.wsc-ps-open{flex:none;display:inline-flex;align-items:center;gap:5px;height:30px;padding:0 11px;border-radius:8px;'
      + 'border:1px solid hsl(40 90% 55%/.45);color:hsl(40 90% 62%);text-decoration:none;font-size:.74rem;font-weight:600;white-space:nowrap;transition:.15s}'
      + '.wsc-ps-open:hover{background:hsl(40 90% 55%/.12)}'
      + '.wsc-ps-next{flex:none;display:inline-flex;align-items:center;gap:5px;height:30px;padding:0 13px;border-radius:9px;'
      + 'border:1px solid hsl(40 90% 55%/.55);background:hsl(40 90% 55%/.1);color:hsl(40 90% 62%);'
      + 'font-family:inherit;font-size:.76rem;font-weight:650;cursor:pointer;transition:.15s;white-space:nowrap}'
      + '.wsc-ps-next:hover{background:hsl(40 90% 55%/.2)}'
      + '.wsc-ps.due .wsc-ps-next{background:hsl(40 90% 55%);border-color:hsl(40 90% 55%);color:#1a1407;animation:wsc-ps-nudge 1.5s ease-in-out infinite}'
      + '@keyframes wsc-ps-nudge{0%,100%{box-shadow:0 0 0 0 hsl(40 90% 55%/.5)}55%{box-shadow:0 0 0 7px hsl(40 90% 55%/0)}}'
      + '@media(max-width:560px){.wsc-ps-head{padding:10px 13px 8px}.wsc-ps-bar{margin:0 13px}.wsc-ps-ctl{padding:8px 10px 10px}'
      + '.wsc-ps-time{font-size:1.15rem}.wsc-ps-note{display:none}}'
      // legacy button styles — still worn by the ceremony card + toast
      + '.wsc-ps-btn{flex:none;border:1px solid hsl(38 35% 30%);background:hsl(26 30% 14%);color:hsl(38 30% 82%);'
      + 'border-radius:8px;padding:4px 8px;font-size:.72rem;cursor:pointer;transition:.15s;white-space:nowrap}'
      + '.wsc-ps-btn:hover{border-color:hsl(40 90% 55%);color:hsl(40 90% 62%)}'
      + '.wsc-ps-end{color:hsl(38 22% 60%)}'
      + '.wsc-ceremony{padding:14px 16px}'
      + '.wsc-ps-toast{position:fixed;left:50%;bottom:16px;transform:translateX(-50%) translateY(8px);z-index:70;'
      + 'background:hsl(26 30% 10%/.97);color:hsl(40 35% 92%);border:1px solid hsl(40 90% 55%/.5);border-radius:12px;'
      + 'padding:10px 16px;font-family:var(--font-ui),Inter,system-ui,sans-serif;font-size:.82rem;'
      + 'box-shadow:0 8px 24px hsl(26 30% 4%/.5);opacity:0;transition:opacity .25s ease,transform .25s ease}'
      + '.wsc-ps-toast.show{opacity:1;transform:translateX(-50%) translateY(0)}';
    document.head.appendChild(s);
  }

  // soft WebAudio chime at a step boundary
  function psChime() {
    try {
      var AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
      var ac = new AC();
      var o = ac.createOscillator(), g = ac.createGain();
      o.type = 'sine'; o.frequency.value = 880;
      g.gain.setValueAtTime(0.0001, ac.currentTime);
      g.gain.exponentialRampToValueAtTime(0.15, ac.currentTime + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + 0.5);
      o.connect(g); g.connect(ac.destination);
      o.start(); o.stop(ac.currentTime + 0.55);
      setTimeout(function () { try { ac.close(); } catch (e) {} }, 800);
    } catch (e) {}
  }

  function fmtCountdown(sec) {
    if (sec < 0) sec = 0;
    var m = Math.floor(sec / 60), s = sec % 60;
    return m + ':' + String(s).padStart(2, '0');
  }

  // start a fresh session (from the coach client bridge)
  function startPracticeSession(steps) {
    if (!Array.isArray(steps) || !steps.length) return;
    var clean = steps.slice(0, 5).map(function (s) {
      return { tool: String((s && s.tool) || 'chat'), title: String((s && s.title) || 'Practice'),
        minutes: Math.max(1, Math.min(60, Math.round(Number(s && s.minutes) || 5))), note: String((s && s.note) || '') };
    });
    // baseline snapshot: today's per-tool tallies AT START, so this encounter's
    // numbers are deltas — tool pages resume mid-session, and a second session
    // the same day starts clean (Stats.session reads against this).
    var baseline = {};
    try { if (typeof Stats !== 'undefined' && Stats.sessionBaseline) baseline = Stats.sessionBaseline(); } catch (e) {}
    psSave({ steps: clean, cur: 0, stepStartedAt: Date.now(), startedAt: Date.now(), running: true,
      coachSessionId: sessionId || '', baseline: baseline });
    renderPracticeStrip();
  }

  // (re)build + tick the strip from persisted state; called on boot and on start
  function renderPracticeStrip() {
    var state = psLoad();
    if (psTimer) { clearInterval(psTimer); psTimer = null; }
    if (psEl && psEl.parentNode) { psEl.parentNode.removeChild(psEl); psEl = null; }
    // on the coach full page the composer is docked at the panel bottom — clear
    // the class first so the reserved lane collapses when no session is running
    document.body.classList.remove('wsc-ps-live');
    if (!state || !state.running || state.hidden) return;
    if (state.cur >= state.steps.length) { finishPracticeSession(state); return; }
    psInjectStyles();

    var step = state.steps[state.cur];
    var stepCount = state.steps.length;
    var isLast = state.cur >= stepCount - 1;
    var nextTitle = isLast ? '' : String(state.steps[state.cur + 1].title || '');
    var total = step.minutes * 60;
    var here = (location.pathname.split('/').pop() || '');

    psEl = document.createElement('div'); psEl.className = 'wsc-ps'; psEl.setAttribute('role', 'status'); psEl.setAttribute('aria-live', 'polite');

    // inline-pinned icon size: immune to page CSS (tool pages set global
    // svg{width:100%;min-width:560px} for fretboards) AND to a stale cached
    // stylesheet — the dimensions travel with the markup itself.
    var PS_IC_CSS = 'width:14px;height:14px;min-width:14px;max-width:14px;min-height:14px;max-height:14px;display:block';
    function psIcon(paths, filled) {
      return '<svg viewBox="0 0 24 24" aria-hidden="true" style="' + PS_IC_CSS + '"'
        + (filled ? ' fill="currentColor" stroke="none"' : ' fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"')
        + '>' + paths + '</svg>';
    }
    function psTbtn(html, label) {
      var b = document.createElement('button'); b.type = 'button'; b.className = 'wsc-ps-tbtn';
      b.innerHTML = html; b.title = label; b.setAttribute('aria-label', label);
      return b;
    }

    // ---- head: step identity (full title + note, no truncation) + the clock ----
    var head = el('wsc-ps-head');
    var lead = el('wsc-ps-lead');
    var eyebrow = textNode('wsc-ps-eyebrow', 'Step ' + (state.cur + 1) + ' of ' + stepCount);
    var title = textNode('wsc-ps-title', step.title); title.title = step.title;
    lead.appendChild(eyebrow); lead.appendChild(title);
    if (step.note) { var note = textNode('wsc-ps-note', step.note); note.title = step.note; lead.appendChild(note); }
    var time = el('wsc-ps-time');
    head.appendChild(lead); head.appendChild(time);
    var closeBtn = psTbtn(psIcon('<path d="M18 6 6 18M6 6l12 12"/>'), 'Close the player and pause the session');
    closeBtn.classList.add('wsc-ps-close');
    closeBtn.addEventListener('click', hidePracticePlayer);
    head.appendChild(closeBtn);
    psEl.appendChild(head);

    // ---- thin progress bar: how far into this step you are ----
    var bar = el('wsc-ps-bar'); var fill = el('wsc-ps-fill'); bar.appendChild(fill);
    psEl.appendChild(bar);

    // ---- controls: transport on the left, step nav on the right ----
    var ctl = el('wsc-ps-ctl');

    // one click back to the bench: on a tool page, a small home-to-session link
    if (here !== 'session.html') {
      var bench = document.createElement('a'); bench.className = 'wsc-ps-tbtn'; bench.href = 'session.html';
      bench.title = 'Back to your session'; bench.setAttribute('aria-label', 'Back to the session view');
      bench.innerHTML = psIcon('<path d="m11 17-5-5 5-5"/><path d="M18 19V5a1 1 0 0 0-1-1h-4"/><path d="M6 12h12"/>');
      ctl.appendChild(bench);
    }

    var IC_PS_PLAY = psIcon('<polygon points="7 4 19 12 7 20 7 4"/>', true);
    var IC_PS_PAUSE = psIcon('<rect x="6" y="4" width="4" height="16" rx="1"/><rect x="14" y="4" width="4" height="16" rx="1"/>', true);
    var IC_PS_STOP = psIcon('<rect x="6" y="6" width="12" height="12" rx="2"/>', true);

    var restartBtn = psTbtn(psIcon('<path d="M3 12a9 9 0 1 0 3-6.7"/><path d="M3 4v5h5"/>'), 'Restart this step\'s timer');
    restartBtn.addEventListener('click', function () { restartPracticeStep(); });
    ctl.appendChild(restartBtn);

    var pauseBtn = psTbtn(state.paused ? IC_PS_PLAY : IC_PS_PAUSE, state.paused ? 'Resume the timer' : 'Pause the timer');
    pauseBtn.addEventListener('click', function () { togglePausePracticeSession(); });
    ctl.appendChild(pauseBtn);

    // End lives in the transport as a stop button; first tap arms, second confirms
    var stopBtn = psTbtn(IC_PS_STOP, 'End the session');
    stopBtn.addEventListener('click', function () {
      if (stopBtn.classList.contains('confirm')) { endPracticeSession(); return; }
      stopBtn.classList.add('confirm'); stopBtn.textContent = 'End?';
      setTimeout(function () {
        if (!stopBtn.classList.contains('confirm')) return;
        stopBtn.classList.remove('confirm'); stopBtn.innerHTML = IC_PS_STOP;
      }, 4000);
    });
    ctl.appendChild(stopBtn);

    // Open-tool link — plain navigation to the step's page (unless it's a chat-only
    // step), named after the tool so it reads as the step's destination
    if (step.tool && step.tool !== 'chat' && here !== step.tool) {
      var toolName = String(step.tool).replace(/\.html$/, '').split('-').map(function (w) {
        return w.charAt(0).toUpperCase() + w.slice(1);
      }).join(' ');
      var open = document.createElement('a'); open.className = 'wsc-ps-open'; open.href = step.tool;
      open.innerHTML = 'Open ' + escapeHtml(toolName) + ' ' + psIcon('<path d="M7 7h10v10"/><path d="M7 17 17 7"/>');
      open.title = 'Go to ' + toolName + ' for this step';
      ctl.appendChild(open);
    }

    ctl.appendChild(el('wsc-ps-spacer'));

    var prevBtn = psTbtn(psIcon('<path d="m15 18-6-6 6-6"/>'), 'Previous step');
    prevBtn.disabled = state.cur <= 0;
    prevBtn.addEventListener('click', function () { gotoPracticeStep(state.cur - 1); });
    ctl.appendChild(prevBtn);

    var nextBtn = document.createElement('button'); nextBtn.type = 'button'; nextBtn.className = 'wsc-ps-next';
    nextBtn.innerHTML = (isLast ? 'Finish session' : 'Next step')
      + psIcon(isLast ? '<path d="M20 6 9 17l-5-5"/>' : '<path d="m9 18 6-6-6-6"/>');
    nextBtn.title = isLast ? 'Wrap up and log this session' : ('Up next: ' + (nextTitle || 'step ' + (state.cur + 2)));
    nextBtn.setAttribute('aria-label', nextBtn.title);
    nextBtn.addEventListener('click', function () { advancePracticeSession(); });
    ctl.appendChild(nextBtn);

    psEl.appendChild(ctl);
    document.body.appendChild(psEl);
    // full page only: reserve a lane below the chat panel so the fixed strip
    // sits under the docked composer instead of covering it
    if (FULL) document.body.classList.add('wsc-ps-live');
    requestAnimationFrame(function () { if (psEl) psEl.classList.add('show'); });

    // ---- the clock. Time-up no longer auto-advances: chime once, flip the
    // card into its amber "due" state (overtime counts up, Next pulses, the
    // eyebrow names what's next) and wait for the student to move on.
    var wasDue = null;   // null = first tick — a page loaded mid-overtime shows due but doesn't re-chime
    function tick() {
      var st = psLoad(); if (!st || !st.running || st.hidden) { renderPracticeStrip(); return; }
      // while paused the clock reads as of the pause moment — frozen, dimmed
      var asOf = (st.paused && st.pausedAt) ? st.pausedAt : Date.now();
      var elapsed = Math.max(0, Math.floor((asOf - st.stepStartedAt) / 1000));
      var left = total - elapsed;
      var due = left <= 0;
      if (wasDue !== null && due && !wasDue && !st.paused) psChime();
      wasDue = due;
      psEl.classList.toggle('due', due);
      time.textContent = due ? '+' + fmtCountdown(-left) : fmtCountdown(left);
      time.style.opacity = st.paused ? '.55' : '';
      fill.style.width = (Math.min(1, elapsed / total) * 100).toFixed(2) + '%';
      eyebrow.textContent = st.paused
        ? 'Step ' + (st.cur + 1) + ' of ' + stepCount + ' · paused'
        : due
          ? (isLast ? 'Time — last step done. Finish up' : 'Step ' + (st.cur + 1) + ' done — next: ' + nextTitle)
          : 'Step ' + (st.cur + 1) + ' of ' + stepCount;
    }
    tick();
    psTimer = setInterval(tick, 1000);
  }

  // rewind: reset the current step's countdown to the top (also resumes if paused)
  function restartPracticeStep() {
    var state = psLoad(); if (!state || !state.running) return;
    settlePause(state);
    state.stepStartedAt = Date.now();
    psSave(state);
    renderPracticeStrip();
  }

  function togglePausePracticeSession() {
    var state = psLoad(); if (!state || !state.running) return;
    if (state.paused) {
      // resume: shift the step clock forward by the pause span; bank it for the record
      var span = Date.now() - (state.pausedAt || Date.now());
      state.stepStartedAt += span;
      state.pausedMs = (state.pausedMs || 0) + span;
      state.paused = false; delete state.pausedAt;
    } else {
      state.paused = true; state.pausedAt = Date.now();
    }
    psSave(state);
    renderPracticeStrip();
  }

  // closing the player puts the session away, paused; nothing is ended or recorded.
  // Opening the session page, or clicking a step in its plan, brings the player back.
  function hidePracticePlayer() {
    var state = psLoad(); if (!state || !state.running) return;
    if (!state.paused) { state.paused = true; state.pausedAt = Date.now(); }
    state.hidden = true;
    psSave(state);
    renderPracticeStrip();
    psToast(ON_SESSION_PAGE ? 'Session paused. Click a step in the plan, or reload, to bring it back.'
      : 'Session paused. Open the Session page to pick it back up.');
  }
  function showPracticePlayer() {
    var state = psLoad(); if (!state || !state.hidden) return;
    delete state.hidden;
    psSave(state);
    renderPracticeStrip();
  }
  // fold a live pause into the banked total (used before recording/judging duration)
  function settlePause(state) {
    if (state && state.paused && state.pausedAt) {
      state.pausedMs = (state.pausedMs || 0) + (Date.now() - state.pausedAt);
      state.paused = false; delete state.pausedAt;
    }
    return state;
  }

  function advancePracticeSession() {
    var state = psLoad(); if (!state) return;
    settlePause(state);                                // Next while paused banks the pause + resumes
    if (state.steps[state.cur]) state.steps[state.cur].done = true;  // advancing past a step completes it
    state.cur += 1; state.stepStartedAt = Date.now();
    if (state.cur >= state.steps.length) { finishPracticeSession(state); return; }
    psSave(state);
    renderPracticeStrip();
  }

  // jump the strip to any step (back or forward) — drives the tool-preview bar; the
  // session page calls this when the student clicks a plan row.
  function gotoPracticeStep(idx) {
    var state = psLoad(); if (!state || !state.running) return;
    idx = Math.max(0, Math.min(state.steps.length - 1, idx | 0));
    if (idx === state.cur) { showPracticePlayer(); return; }
    delete state.hidden;
    settlePause(state);                                // jumping to a step resumes the clock
    state.cur = idx; state.stepStartedAt = Date.now();
    psSave(state);
    renderPracticeStrip();
    document.dispatchEvent(new CustomEvent('wsc:practicestep', { detail: { cur: idx } }));
  }

  function endPracticeSession() {
    var state = settlePause(psLoad());
    if (psTimer) { clearInterval(psTimer); psTimer = null; }
    if (psEl && psEl.parentNode) { psEl.parentNode.removeChild(psEl); psEl = null; }
    psClear();
    // an early End still writes the partial record — unless it was a false start
    // (<2 min of ACTIVE time; paused minutes don't count toward being a session)
    if (state && state.startedAt && (Date.now() - state.startedAt - (state.pausedMs || 0)) >= 2 * 60 * 1000) {
      var rec = buildSessionRecord(state);
      postSessionRecord(rec);
      showSessionCeremony(rec);
    }
  }

  function finishPracticeSession(state) {
    state = settlePause(state);
    if (psTimer) { clearInterval(psTimer); psTimer = null; }
    if (psEl && psEl.parentNode) { psEl.parentNode.removeChild(psEl); psEl = null; }
    psClear();
    try { if (typeof Stats !== 'undefined' && Stats.activity) Stats.activity('coach'); } catch (e) {}
    psChime();
    var rec = buildSessionRecord(state);
    postSessionRecord(rec);          // record first (upsert by id), grade amends after
    showSessionCeremony(rec);
  }

  // =====================================================================
  //  SESSION RECORDS — every guided sitting becomes a durable record in
  //  student/sessions.json (via /api/sessions; upsert by id, so the grade
  //  ceremony amends the same record it just wrote).
  // =====================================================================
  function buildSessionRecord(state) {
    var now = Date.now(), started = (state && state.startedAt) || now;
    var d = new Date(started);
    var p2 = function (n) { return String(n).padStart(2, '0'); };
    var date = d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate());
    var rec = {
      id: 's-' + date.replace(/-/g, '') + '-' + p2(d.getHours()) + p2(d.getMinutes()),
      date: date, startedAt: started, endedAt: now,
      // paused time doesn't count as practice
      minutes: Math.max(1, Math.min(600, Math.round((now - started - ((state && state.pausedMs) || 0)) / 60000))),
      source: 'guided', phase: '',
      steps: ((state && state.steps) || []).map(function (s) {
        return { tool: s.tool, title: s.title, minutes: s.minutes, completed: !!s.done };
      }),
      toolStats: sessionToolStats(state)
    };
    if (state && state.coachSessionId) rec.coachSessionId = state.coachSessionId;
    return rec;
  }
  // digest THIS ENCOUNTER's numbers for the tools this session touched:
  // today's tallies minus the baseline snapped at session start, so two
  // sessions in one day each carry their own numbers.
  function sessionToolStats(state) {
    var out = {};
    try {
      if (typeof Stats === 'undefined' || !Stats.recentDays) return out;
      var day = (Stats.recentDays(1)[0] || {}).data || {};
      var base = (state && state.baseline) || {};
      var bases = ((state && state.steps) || []).map(function (s) { return String(s.tool).replace(/\.html$/, ''); });
      Object.keys(day).forEach(function (key) {
        var hit = bases.some(function (b) { return b.indexOf(key) === 0 || key.indexOf(b) === 0; });
        if (!hit) return;
        var r = day[key] || {}, b = base[key] || {}, dig = {};
        var count = (r.answered || 0) - (b.answered || 0);
        var correct = (r.correct || 0) - (b.correct || 0);
        var events = (r.events || 0) - (b.events || 0);
        if (count > 0) { dig.count = count; dig.correct = Math.max(0, correct); }
        if (events > 0) dig.events = events;
        if (Object.keys(dig).length) out[key] = dig;
      });
    } catch (e) {}
    return out;
  }
  var SQ_KEY = 'wscSessionQueue';
  var sqChain = Promise.resolve();   // serialize posts so a grade amend can never lose to its own record
  function postSessionRecord(rec) {
    sqChain = sqChain.then(function () { return postSessionRecordNow(rec); });
    return sqChain;
  }
  function postSessionRecordNow(rec) {
    // stamp the plan phase in (best-effort, async), then send
    return fetch('../student/current-plan.json').then(function (r) { return r.ok ? r.json() : null; })
      .catch(function () { return null; })
      .then(function (plan) {
        if (plan && plan.phase) rec.phase = String(plan.phase).slice(0, 200);
        return fetch('/api/sessions', {
          method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(rec)
        });
      })
      .then(function (r) {
        if (!r || !r.ok) throw new Error('post failed');
        try { document.dispatchEvent(new CustomEvent('wsc:sessionrecorded', { detail: rec })); } catch (e) {}
      })
      .catch(function () {
        // offline / file:// — queue it; flushed on next script load
        try {
          var q = JSON.parse(localStorage.getItem(SQ_KEY) || '[]');
          q = q.filter(function (r) { return r.id !== rec.id; }); q.push(rec);
          localStorage.setItem(SQ_KEY, JSON.stringify(q.slice(-30)));
        } catch (e) {}
      });
  }
  function flushSessionQueue() {
    var q; try { q = JSON.parse(localStorage.getItem(SQ_KEY) || '[]'); } catch (e) { q = []; }
    if (!q.length) return;
    fetch('/api/sessions', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ sessions: q })
    }).then(function (r) {
      if (r.ok) { try { localStorage.removeItem(SQ_KEY); } catch (e) {} document.dispatchEvent(new CustomEvent('wsc:sessionrecorded', { detail: null })); }
    }).catch(function () {});
  }

  // the closing ritual: duration + steps, one tap to grade, optional note
  function showSessionCeremony(rec) {
    psInjectStyles();
    var doneN = rec.steps.filter(function (s) { return s.completed; }).length;
    var card = document.createElement('div'); card.className = 'wsc-ps wsc-ceremony show'; card.setAttribute('role', 'dialog'); card.setAttribute('aria-label', 'Session complete');
    card.style.cssText = 'flex-direction:column;align-items:stretch;gap:8px;max-width:min(430px,calc(100vw - 24px))';
    card.innerHTML =
      '<div style="display:flex;align-items:baseline;gap:10px"><b style="font-size:.92rem;color:hsl(40 35% 94%)">Session done — ' + rec.minutes + ' min</b>' +
      '<span style="color:hsl(38 22% 66%)">' + doneN + '/' + rec.steps.length + ' steps</span></div>' +
      '<div style="display:flex;gap:6px" class="wsc-cer-grades">' +
        ['Nailed it', 'Solid', 'Rough'].map(function (g) {
          return '<button type="button" class="wsc-ps-btn" data-grade="' + g + '" style="flex:1">' + g + '</button>';
        }).join('') + '</div>' +
      '<input class="wsc-cer-note" placeholder="one-line note (optional) — e.g. gate stuck at 56" style="background:hsl(26 30% 14%);border:1px solid hsl(38 35% 30%);border-radius:8px;color:inherit;font:inherit;font-size:.78rem;padding:6px 9px">' +
      '<div style="display:flex;gap:6px;justify-content:flex-end"><button type="button" class="wsc-ps-btn wsc-ps-end" data-act="skip">Skip</button>' +
      '<button type="button" class="wsc-ps-btn" data-act="save" style="border-color:hsl(40 90% 55%);color:hsl(40 90% 62%)">Save</button></div>';
    document.body.appendChild(card);
    var grade = '';
    card.querySelectorAll('[data-grade]').forEach(function (b) {
      b.addEventListener('click', function () {
        grade = b.dataset.grade;
        card.querySelectorAll('[data-grade]').forEach(function (x) { x.style.background = ''; x.style.borderColor = ''; });
        b.style.background = 'hsl(40 90% 55%/.16)'; b.style.borderColor = 'hsl(40 90% 55%)';
      });
    });
    function close() { if (card.parentNode) card.parentNode.removeChild(card); }
    card.querySelector('[data-act="skip"]').addEventListener('click', close);
    card.querySelector('[data-act="save"]').addEventListener('click', function () {
      var note = card.querySelector('.wsc-cer-note').value.trim().slice(0, 500);
      if (grade) rec.grade = grade;
      if (note) rec.note = note;
      if (grade || note) postSessionRecord(rec);   // same id → upsert amends
      close();
      psToast('Logged. Nice work.');
    });
    setTimeout(function () {
      var note = card.querySelector('.wsc-cer-note');
      if (!card.parentNode) return;
      if (grade || (note && note.value.trim()) || document.activeElement === note) return;
      close();
    }, 90 * 1000);
  }

  function psToast(text) {
    psInjectStyles();
    var t = document.createElement('div'); t.className = 'wsc-ps-toast'; t.setAttribute('role', 'status'); t.textContent = text;
    document.body.appendChild(t);
    requestAnimationFrame(function () { t.classList.add('show'); });
    setTimeout(function () { t.classList.remove('show'); setTimeout(function () { if (t.parentNode) t.parentNode.removeChild(t); }, 300); }, 4200);
  }

  // =====================================================================
  //  MODEL CHOICE
  // =====================================================================
  var COACH_MODELS = [
    ['claude-sonnet-4-6', 'Sonnet 4.6', 'The everyday coach — quick and sharp'],
    ['claude-opus-4-6', 'Opus 4.6', 'More headroom'],
    ['claude-opus-4-7', 'Opus 4.7', 'Deep listening'],
    ['claude-opus-4-8', 'Opus 4.8', 'The master class'],
  ]
  function getModelIdx() {
    var saved = ''
    try { saved = localStorage.getItem('coachModel') || '' } catch (e) {}
    var i = COACH_MODELS.findIndex(function (m) { return m[0] === saved })
    return i >= 0 ? i : 0
  }
  function currentModel() { return COACH_MODELS[getModelIdx()][0] }

  // model selection as a button + popover in the chat header.
  // Every mounted pill re-renders its label when the choice changes.
  var modelPills = [];   // {label, redraw}
  function setModel(idx) {
    if (idx < 0 || idx >= COACH_MODELS.length) return;
    try { localStorage.setItem('coachModel', COACH_MODELS[idx][0]); } catch (e) {}
    modelPills.forEach(function (p) { p.redraw(); });
  }
  function makeModelPill() {
    var wrap = document.createElement('div'); wrap.className = 'wsc-mwrap';
    var pill = document.createElement('button'); pill.type = 'button'; pill.className = 'wsc-mpill';
    var label = document.createElement('span');
    var pop = document.createElement('div'); pop.className = 'wsc-mpop'; pop.setAttribute('role', 'menu');
    function redraw() {
      var m = COACH_MODELS[getModelIdx()];
      label.textContent = m[1];
      pill.title = m[2];
      pill.setAttribute('aria-label', 'Model: ' + m[1] + '. Change it');
      // repaint option rows' selection state
      Array.prototype.forEach.call(pop.children, function (opt, i) {
        opt.classList.toggle('sel', i === getModelIdx());
        opt.setAttribute('aria-checked', String(i === getModelIdx()));
      });
    }
    pill.innerHTML = ''; pill.appendChild(label);
    var chev = document.createElement('span'); chev.innerHTML = IC_CHEV; pill.appendChild(chev);
    COACH_MODELS.forEach(function (m, i) {
      var opt = document.createElement('button'); opt.type = 'button'; opt.className = 'wsc-mopt'; opt.setAttribute('role', 'menuitemradio');
      opt.innerHTML = '<span class="wsc-mopt-name">' + escapeHtml(m[1]) + '</span>'
        + '<span class="wsc-mopt-desc">' + escapeHtml(m[2]) + '</span>';
      opt.addEventListener('click', function (e) { e.stopPropagation(); setModel(i); closePop(); });
      pop.appendChild(opt);
    });
    function openPop() { pop.classList.add('open'); document.addEventListener('click', onDoc, true); }
    function closePop() { pop.classList.remove('open'); document.removeEventListener('click', onDoc, true); }
    function onDoc(e) { if (!wrap.contains(e.target)) closePop(); }
    pill.addEventListener('click', function (e) { e.stopPropagation(); if (pop.classList.contains('open')) closePop(); else openPop(); });
    wrap.appendChild(pill); wrap.appendChild(pop);
    redraw();
    modelPills.push({ redraw: redraw });
    return wrap;
  }

  // =====================================================================
  //  SESSIONS API
  // =====================================================================
  function apiListSessions() {
    return fetch('/api/coach/sessions').then(function (r) { return r.json(); }).then(function (d) {
      sessionList = (d && d.sessions) || []; return sessionList;
    });
  }
  function apiCreateSession() {
    return fetch('/api/coach/sessions', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' })
      .then(function (r) { return r.json(); });
  }
  function apiLoadSession(id) {
    return fetch('/api/coach/sessions/' + encodeURIComponent(id)).then(function (r) { return r.ok ? r.json() : null; });
  }
  function apiRenameSession(id, title) {
    return fetch('/api/coach/sessions/' + encodeURIComponent(id), {
      method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ title: title })
    }).then(function (r) { return r.ok ? r.json() : null; });
  }
  function apiDeleteSession(id) {
    return fetch('/api/coach/sessions/' + encodeURIComponent(id), { method: 'DELETE' }).then(function (r) { return r.ok; });
  }

  function setActiveSession(id, title) {
    sessionId = id || '';
    sessionTitle = title || '';
    try { if (sessionId) localStorage.setItem('coachSession', sessionId); } catch (e) {}
    mountedUIs.forEach(applyTitle);
    refreshSessionLists();
  }
  // reflect the active session's title in each UI header (drawer title line + full header)
  function applyTitle(ui) {
    var t = (sessionTitle && sessionTitle !== 'New session') ? sessionTitle : 'The Instructor';
    if (ui.titleEl) { ui.titleEl.textContent = t; ui.titleEl.title = t; }
  }

  // update one session summary in the local list (title/updated), keeping sort by updated
  function bumpSession(id, patch) {
    var found = null;
    for (var i = 0; i < sessionList.length; i++) { if (sessionList[i].id === id) { found = sessionList[i]; break; } }
    if (!found) { found = { id: id, title: 'New session', created: Date.now(), updated: Date.now(), count: 0, preview: '' }; sessionList.push(found); }
    if (patch) for (var k in patch) found[k] = patch[k];
    sessionList.sort(function (a, b) { return (b.updated || 0) - (a.updated || 0); });
    refreshSessionLists();
  }

  // =====================================================================
  //  SESSIONS LIST RENDER (built once, mounted twice)
  // =====================================================================
  var sessionListMounts = [];   // {node, ui} — every place the grouped list lives
  function refreshSessionLists() { sessionListMounts.forEach(function (mnt) { renderSessionList(mnt.node, mnt.ui); }); }

  function renderSessionList(node, ui) {
    while (node.firstChild) node.removeChild(node.firstChild);
    // New session primary row
    var nb = document.createElement('button'); nb.type = 'button'; nb.className = 'wsc-newrow';
    nb.innerHTML = IC_NEW + '<span>New chat</span>';
    nb.addEventListener('click', function () { newSession(ui); });
    node.appendChild(nb);

    if (!sessionList.length) {
      node.appendChild(textNode('wsc-sempty', 'No conversations yet.'));
      return;
    }
    var groups = {}; BUCKET_ORDER.forEach(function (b) { groups[b] = []; });
    sessionList.forEach(function (s) { (groups[bucketOf(s.updated)] || groups.Older).push(s); });
    BUCKET_ORDER.forEach(function (bucket) {
      var rows = groups[bucket];
      if (!rows.length) return;
      node.appendChild(textNode('wsc-group', bucket));
      rows.forEach(function (s) { node.appendChild(sessionRow(s, ui)); });
    });
  }

  function sessionRow(s, ui) {
    var row = document.createElement('button'); row.type = 'button';
    row.className = 'wsc-srow' + (s.id === sessionId ? ' active' : '');
    if (s.id === sessionId) row.setAttribute('aria-current', 'true');

    var meta = el('wsc-smeta');
    var title = textNode('wsc-stitle', s.title || 'Untitled');
    title.title = s.title || '';
    var sub = el('wsc-ssub');
    sub.innerHTML = '<span>' + escapeHtml(relTime(s.updated)) + '</span>' + (s.count ? '<span>' + s.count + (s.count === 1 ? ' message' : ' messages') + '</span>' : '');
    meta.appendChild(title); meta.appendChild(sub);

    var acts = el('wsc-srow-acts');
    var pen = document.createElement('button'); pen.type = 'button'; pen.className = 'wsc-sbtn'; pen.innerHTML = IC_PENCIL; pen.title = 'Rename'; pen.setAttribute('aria-label', 'Rename session');
    var del = document.createElement('button'); del.type = 'button'; del.className = 'wsc-sbtn del'; del.innerHTML = IC_TRASH; del.title = 'Delete'; del.setAttribute('aria-label', 'Delete session');
    acts.appendChild(pen); acts.appendChild(del);

    row.appendChild(meta); row.appendChild(acts);

    row.addEventListener('click', function () { openSession(ui, s.id); });

    // inline rename
    pen.addEventListener('click', function (e) {
      e.stopPropagation();
      var input = document.createElement('input'); input.type = 'text'; input.className = 'wsc-srename'; input.value = s.title || '';
      input.setAttribute('aria-label', 'Session title');
      row.replaceChild(input, meta);
      acts.style.display = 'none';
      input.focus(); input.select();
      var commit = function (save) {
        if (save) {
          var v = input.value.trim().slice(0, 80);
          if (v && v !== s.title) {
            apiRenameSession(s.id, v).then(function (r) {
              if (r && r.ok) { s.title = r.title; if (s.id === sessionId) setActiveSession(sessionId, r.title); }
              refreshSessionLists();
            });
            return;
          }
        }
        refreshSessionLists();
      };
      input.addEventListener('click', function (ev) { ev.stopPropagation(); });
      input.addEventListener('keydown', function (ev) {
        if (ev.key === 'Enter') { ev.preventDefault(); commit(true); }
        else if (ev.key === 'Escape') { ev.preventDefault(); commit(false); }
      });
      input.addEventListener('blur', function () { commit(true); });
    });

    // inline two-tap delete confirm (never window.confirm)
    del.addEventListener('click', function (e) {
      e.stopPropagation();
      var confirmBtn = document.createElement('button'); confirmBtn.type = 'button'; confirmBtn.className = 'wsc-sbtn confirm'; confirmBtn.textContent = 'Delete?';
      confirmBtn.setAttribute('aria-label', 'Confirm delete');
      acts.replaceChild(confirmBtn, del);
      var revert = setTimeout(function () { if (confirmBtn.parentNode) acts.replaceChild(del, confirmBtn); }, 3000);
      confirmBtn.addEventListener('click', function (ev) {
        ev.stopPropagation(); clearTimeout(revert);
        apiDeleteSession(s.id).then(function (ok) {
          if (!ok) { refreshSessionLists(); return; }
          sessionList = sessionList.filter(function (x) { return x.id !== s.id; });
          delete drafts[s.id];
          if (s.id === sessionId) {
            // deleted the active one → fall back to most recent, else empty
            if (sessionList.length) { openSession(ui, sessionList[0].id); }
            else { setActiveSession('', ''); mountedUIs.forEach(function (u) { showEmpty(u, 'Fresh start. What are we working on?'); showChatView(u); }); try { localStorage.removeItem('coachSession'); } catch (er) {} }
          }
          refreshSessionLists();
        });
      });
    });

    return row;
  }

  // =====================================================================
  //  SESSION NAVIGATION
  // =====================================================================
  function openSession(ui, id) {
    if (id === sessionId && ui.log && ui.log.childNodes.length) { showChatView(ui); return; }
    saveDraft(ui);
    var summary = null;
    for (var i = 0; i < sessionList.length; i++) { if (sessionList[i].id === id) { summary = sessionList[i]; break; } }
    setActiveSession(id, summary ? summary.title : '');
    // load into every mounted UI so drawer + full page stay consistent
    apiLoadSession(id).then(function (d) {
      var msgs = (d && d.messages) || [];
      mountedUIs.forEach(function (u) { renderHistory(u, msgs); restoreDraft(u); showChatView(u); });
      if (d && d.title) setActiveSession(id, d.title);
    }).catch(function () { mountedUIs.forEach(function (u) { showEmpty(u); showChatView(u); }); });
  }

  function newSession(ui) {
    if (streaming) return;
    saveDraft(ui);
    apiCreateSession().then(function (s) {
      if (!s || !s.id) return;
      sessionList.unshift(s);
      setActiveSession(s.id, s.title || 'New session');
      mountedUIs.forEach(function (u) { u.freshMsg = 'Fresh start. What are we working on?'; showEmpty(u, u.freshMsg); u.freshMsg = null; restoreDraft(u); showChatView(u); });
    }).catch(function () {
      // offline / no server — clear locally; the server will lazily create on first send
      setActiveSession('', '');
      try { localStorage.removeItem('coachSession'); } catch (e) {}
      mountedUIs.forEach(function (u) { showEmpty(u, 'Fresh start. What are we working on?'); showChatView(u); });
    });
  }

  // =====================================================================
  //  DRAFT PERSISTENCE (per session, in-memory)
  // =====================================================================
  function draftKey() { return sessionId || '__new__'; }
  function saveDraft(ui) { if (ui && ui.ta) drafts[draftKey()] = ui.ta.value; }
  function restoreDraft(ui) {
    if (!ui || !ui.ta) return;
    ui.ta.value = drafts[draftKey()] || '';
    autosizeTa(ui.ta); updateSendState(ui);
  }
  function autosizeTa(ta) { ta.style.height = 'auto'; ta.style.height = Math.min(140, ta.scrollHeight) + 'px'; }
  function updateSendState(ui) {
    if (streaming) { ui.send.disabled = false; return; }
    ui.send.disabled = !ui.ta.value.trim() && !pendingImage;
  }

  // =====================================================================
  //  PHOTO ATTACH — client-side downscale, one pending image per message
  // =====================================================================
  // pendingImage: { data (base64, no data: prefix), media_type, dataUrl (for thumbnail) }
  var pendingImage = null;
  var MAX_EDGE = 1568;   // long-edge cap (matches the server-side vision sweet spot)

  function ingestImageFile(file) {
    if (!file || !/^image\//.test(file.type || '')) return;
    var reader = new FileReader();
    reader.onload = function () { downscaleToJpeg(reader.result); };
    reader.onerror = function () { mountedUIs.forEach(function (u) { addErr(u, 'Could not read that image.'); }); };
    reader.readAsDataURL(file);
  }
  function downscaleToJpeg(dataUrl) {
    var img = new Image();
    img.onload = function () {
      var w = img.naturalWidth || img.width, h = img.naturalHeight || img.height;
      var scale = Math.min(1, MAX_EDGE / Math.max(w, h));
      var cw = Math.max(1, Math.round(w * scale)), ch = Math.max(1, Math.round(h * scale));
      var canvas = document.createElement('canvas'); canvas.width = cw; canvas.height = ch;
      try {
        var g = canvas.getContext('2d'); g.drawImage(img, 0, 0, cw, ch);
        var jpeg = canvas.toDataURL('image/jpeg', 0.85);
        var base64 = jpeg.slice(jpeg.indexOf(',') + 1);
        setPendingImage({ data: base64, media_type: 'image/jpeg', dataUrl: jpeg });
      } catch (e) {
        mountedUIs.forEach(function (u) { addErr(u, 'Could not process that image.'); });
      }
    };
    img.onerror = function () { mountedUIs.forEach(function (u) { addErr(u, 'That file did not load as an image.'); }); };
    img.src = dataUrl;
  }
  function setPendingImage(imgObj) {
    pendingImage = imgObj;   // replaces any prior one — ONE image per message
    mountedUIs.forEach(renderThumb);
    mountedUIs.forEach(updateSendState);
  }
  function clearPendingImage() {
    pendingImage = null;
    mountedUIs.forEach(renderThumb);
    mountedUIs.forEach(updateSendState);
  }
  function renderThumb(ui) {
    if (!ui.thumbRow) return;
    while (ui.thumbRow.firstChild) ui.thumbRow.removeChild(ui.thumbRow.firstChild);
    if (!pendingImage) { ui.thumbRow.style.display = 'none'; if (ui.cam) ui.cam.classList.remove('armed'); return; }
    ui.thumbRow.style.display = 'flex';
    if (ui.cam) ui.cam.classList.add('armed');
    var chip = el('wsc-thumb');
    var im = document.createElement('img'); im.src = pendingImage.dataUrl; im.alt = 'Attached photo';
    var meta = textNode('wsc-thumb-meta', 'Sends with your next message');
    var x = document.createElement('button'); x.type = 'button'; x.className = 'wsc-thumb-x'; x.innerHTML = IC_X; x.title = 'Remove photo'; x.setAttribute('aria-label', 'Remove photo');
    x.addEventListener('click', function () { clearPendingImage(); });
    chip.appendChild(im); chip.appendChild(meta); chip.appendChild(x);
    ui.thumbRow.appendChild(chip);
  }

  // =====================================================================
  //  VIEW SWAP (chat ⇄ sessions) — drawer only; full page uses the sidebar
  // =====================================================================
  function showChatView(ui) { if (ui.chatView && ui.sessView) { ui.chatView.hidden = false; ui.sessView.hidden = true; } }
  function showSessionsView(ui) {
    if (!ui.chatView || !ui.sessView) return;
    ui.chatView.hidden = true; ui.sessView.hidden = false;
    refreshSessionLists();
  }

  // =====================================================================
  //  UI CONSTRUCTION
  // =====================================================================
  function makeUI(mount, isFull) {
    var ui = { mount: mount, isFull: isFull, nearBottom: true, toolLines: [], lastDay: null, think: null };

    // --- header ---
    // One row on the full page, two in the drawer. Every action is a real button.
    function action(tag, cls, icon, label, fn) {
      var b = document.createElement(tag); if (tag === 'button') b.type = 'button';
      b.className = cls; b.innerHTML = icon; b.title = label; b.setAttribute('aria-label', label);
      if (fn) b.addEventListener('click', fn);
      return b;
    }
    var head = el('wsc-head'), row1 = el('wsc-head-row');
    var title = document.createElement('h2'); title.className = 'wsc-title'; title.textContent = 'The Instructor';
    ui.titleEl = title;
    var newBtn = action('button', 'wsc-newbtn', IC_NEW + '<span>New chat</span>', 'Start a new conversation', function () { newSession(ui); });
    if (isFull) {
      title.classList.add('editable'); title.addEventListener('click', function () { inlineRenameHeader(ui); });
      row1.appendChild(action('button', 'wsc-ibtn wsc-hamb', IC_MENU, 'Show past conversations', toggleSidebar));
      row1.appendChild(title); row1.appendChild(makeModelPill()); row1.appendChild(newBtn);
      head.appendChild(row1);
    } else {
      row1.appendChild(title); row1.appendChild(action('button', 'wsc-ibtn', IC_X, 'Close', closeDrawer));
      var strip = el('wsc-strip');
      strip.appendChild(newBtn);
      strip.appendChild(action('button', 'wsc-ibtn', IC_HISTORY, 'Show past conversations', function () { showSessionsView(ui); }));
      strip.appendChild(makeModelPill());
      strip.appendChild(el('wsc-spacer'));
      strip.appendChild(action('button', 'wsc-ibtn', IC_FLOAT, 'Float the Instructor over your other windows', floatCoach));
      var popBtn = action('a', 'wsc-ibtn', IC_POP, 'Open as a full page'); popBtn.href = 'coach.html';
      strip.appendChild(popBtn);
      head.appendChild(row1); head.appendChild(strip);
    }

    // --- body: chat view (+ sessions view for the drawer) ---
    var body = el('wsc-body');

    var chatView = el('wsc-view');
    var log = el('wsc-log'); log.setAttribute('role', 'log'); log.setAttribute('aria-live', 'polite'); log.setAttribute('aria-label', 'Conversation');
    var jump = document.createElement('button'); jump.type = 'button'; jump.className = 'wsc-jump'; jump.innerHTML = IC_DOWN + '<span>Latest</span>'; jump.setAttribute('aria-label', 'Jump to latest');
    jump.addEventListener('click', function () { ui.nearBottom = true; scrollToBottom(ui, true); hideJump(ui); });
    log.appendChild(jump);
    chatView.appendChild(log);
    ui.log = log; ui.jump = jump;
    log.addEventListener('scroll', function () {
      ui.nearBottom = isNearBottom(ui);
      if (ui.nearBottom) hideJump(ui);
    });

    var empty = textNode('wsc-empty', 'Ask about today’s plan, a take you just recorded, or a technique that keeps breaking down. The Instructor sees this page and your recent stats.');
    log.appendChild(empty); ui.empty = empty;

    // pending-image thumbnail row (hidden until a photo is attached)
    var thumbRow = el('wsc-thumbrow'); thumbRow.style.display = 'none';
    chatView.appendChild(thumbRow);
    ui.thumbRow = thumbRow;

    var foot = el('wsc-foot');
    var mic = document.createElement('button'); mic.className = 'wsc-mic'; mic.type = 'button'; mic.innerHTML = IC_MIC; mic.title = 'Record a take'; mic.setAttribute('aria-label', 'Record a take');
    var cam = document.createElement('button'); cam.className = 'wsc-cam'; cam.type = 'button'; cam.innerHTML = IC_CAMERA; cam.title = 'Attach a photo'; cam.setAttribute('aria-label', 'Attach a photo');
    var fileIn = document.createElement('input'); fileIn.type = 'file'; fileIn.accept = 'image/*'; fileIn.setAttribute('capture', 'environment'); fileIn.style.display = 'none';
    var ta = document.createElement('textarea'); ta.className = 'wsc-ta'; ta.rows = 1; ta.placeholder = 'Message'; ta.setAttribute('aria-label', 'Message the Instructor');
    var send = document.createElement('button'); send.className = 'wsc-send'; send.type = 'button'; send.innerHTML = IC_SEND; send.title = 'Send'; send.setAttribute('aria-label', 'Send message'); send.disabled = true;
    foot.appendChild(mic); foot.appendChild(cam); foot.appendChild(fileIn); foot.appendChild(ta); foot.appendChild(send);
    chatView.appendChild(foot);
    ui.ta = ta; ui.send = send; ui.mic = mic; ui.cam = cam; ui.fileIn = fileIn;

    body.appendChild(chatView); ui.chatView = chatView;

    // sessions view (drawer only — full page has the sidebar instead)
    if (!isFull) {
      var sessView = el('wsc-view'); sessView.hidden = true;
      var sHead = el('wsc-head'), sRow = el('wsc-head-row');
      var sTitle = document.createElement('h2'); sTitle.className = 'wsc-title'; sTitle.textContent = 'Past conversations';
      sRow.appendChild(action('button', 'wsc-ibtn', IC_BACK, 'Back to the chat', function () { showChatView(ui); })); sRow.appendChild(sTitle);
      sHead.appendChild(sRow);
      var slist = el('wsc-slist');
      sessView.appendChild(sHead); sessView.appendChild(slist);
      body.appendChild(sessView);
      ui.sessView = sessView;
      sessionListMounts.push({ node: slist, ui: ui });
    }

    mount.appendChild(head); mount.appendChild(body);

    // --- wiring ---
    ta.addEventListener('input', function () { autosizeTa(ta); updateSendState(ui); saveDraft(ui); });
    ta.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); doSend(ui); }
    });
    send.addEventListener('click', function () { if (streaming) stopStreaming(); else doSend(ui); });
    mic.addEventListener('click', function () { toggleRecord(ui); });
    // photo attach: file picker + clipboard paste
    cam.addEventListener('click', function () { if (!streaming) fileIn.click(); });
    fileIn.addEventListener('change', function () {
      var f = fileIn.files && fileIn.files[0];
      if (f) ingestImageFile(f);
      fileIn.value = '';
    });
    ta.addEventListener('paste', function (e) {
      var items = e.clipboardData && e.clipboardData.items;
      if (!items) return;
      for (var i = 0; i < items.length; i++) {
        if (items[i].type && items[i].type.indexOf('image/') === 0) {
          var f = items[i].getAsFile();
          if (f) { e.preventDefault(); ingestImageFile(f); return; }
        }
      }
    });

    mountedUIs.push(ui);
    applyTitle(ui);
    renderChips(ui);
    return ui;
  }

  // full-page: rename via the header title (inline input)
  function inlineRenameHeader(ui) {
    if (!sessionId) return;
    var cur = (sessionTitle && sessionTitle !== 'New session') ? sessionTitle : '';
    var input = document.createElement('input'); input.type = 'text'; input.className = 'wsc-title-in'; input.value = cur || sessionTitle || '';
    input.setAttribute('aria-label', 'Session title');
    var parent = ui.titleEl.parentNode;
    parent.replaceChild(input, ui.titleEl);
    input.focus(); input.select();
    var commit = function (save) {
      parent.replaceChild(ui.titleEl, input);
      if (save) {
        var v = input.value.trim().slice(0, 80);
        if (v && v !== sessionTitle) {
          apiRenameSession(sessionId, v).then(function (r) {
            if (r && r.ok) { setActiveSession(sessionId, r.title); bumpSession(sessionId, { title: r.title }); }
          });
        }
      }
    };
    input.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') { e.preventDefault(); commit(true); }
      else if (e.key === 'Escape') { e.preventDefault(); commit(false); }
    });
    input.addEventListener('blur', function () { commit(true); });
  }

  // =====================================================================
  //  SEND / STREAM (with AbortController, thinking indicator, session capture)
  // =====================================================================
  var abortCtrl = null;
  var activeUI = null;   // the UI that owns the in-flight stream

  function doSend(ui) {
    if (streaming) return;
    var text = ui.ta.value.trim();
    // an attached photo can carry the turn on its own (empty text is allowed)
    var img = pendingImage;
    if (!text && !img) return;
    ui.ta.value = ''; autosizeTa(ui.ta); saveDraft(ui);
    if (img) clearPendingImage();
    var sentAt = Date.now();
    var thumbUrl = img ? img.dataUrl : null;
    // reflect the user's turn in every mounted UI
    mountedUIs.forEach(function (u) { addMsg(u, 'user', text, sentAt, true, thumbUrl); });
    ui.nearBottom = true;

    streaming = true; activeUI = ui;
    mountedUIs.forEach(function (u) { u.think = null; updateSendState(u); });
    setSendStop(ui);
    showThinking(ui);

    var ctx = captureContext();
    pendingExtra = null; window.__coachTake = null;   // consumed

    var coachEl = null; var coachText = ''; var coachRenderTimer = 0;
    function ensureCoach() {
      hideThinking(ui);
      if (!coachEl) { coachEl = addMsg(ui, 'coach', '', Date.now(), true); }
    }
    function flushCoachRender() {
      if (coachRenderTimer) { clearTimeout(coachRenderTimer); coachRenderTimer = 0; }
      if (!coachEl) return;
      coachEl._plain = coachText;
      coachEl.innerHTML = md(coachText);
      maybeScroll(ui);
    }
    function scheduleCoachRender() {
      if (coachRenderTimer) return;
      coachRenderTimer = setTimeout(flushCoachRender, 50);
    }
    // auto-title only fires via the server 'session' event; nothing to guess here

    abortCtrl = new AbortController();
    fetch('/api/coach', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message: text, context: ctx, model: currentModel(), sessionId: sessionId || undefined, image: img ? { media_type: img.media_type, data: img.data } : undefined }),
      signal: abortCtrl.signal
    }).then(function (resp) {
      if (!resp.ok || !resp.body) { throw new Error('HTTP ' + resp.status); }
      var reader = resp.body.getReader();
      var dec = new TextDecoder(); var buf = '';
      function pump() {
        return reader.read().then(function (r) {
          if (r.done) { finish(); return; }
          buf += dec.decode(r.value, { stream: true });
          var parts = buf.split('\n\n');
          buf = parts.pop();
          parts.forEach(function (chunk) {
            var line = chunk.split('\n').find(function (l) { return l.indexOf('data: ') === 0; });
            if (!line) return;
            var evt; try { evt = JSON.parse(line.slice(6)); } catch (e) { return; }
            handleEvent(evt);
          });
          return pump();
        });
      }
      function handleEvent(evt) {
        if (evt.type === 'session') {
          // server created/identified the session and/or auto-titled it
          if (evt.id) {
            var wasNew = !sessionId;
            setActiveSession(evt.id, evt.title || sessionTitle);
            bumpSession(evt.id, { title: evt.title || 'New session', updated: Date.now() });
            if (wasNew) refreshSessionLists();
          }
        }
        else if (evt.type === 'text') { ensureCoach(); coachText += evt.delta; scheduleCoachRender(); }
        else if (evt.type === 'client') { applyClientAction(evt); }
        else if (evt.type === 'tool') { flushCoachRender(); hideThinking(ui); addTool(ui, evt.name, evt.path || evt.detail || ''); coachEl = null; coachText = ''; }
        else if (evt.type === 'error') { hideThinking(ui); addErr(ui, evt.message || 'The coach hit an error.'); }
        else if (evt.type === 'done') { /* stream ends when body closes */ }
      }
      return pump();
    }).catch(function (e) {
      if (e && e.name === 'AbortError') { onStopped(ui); return; }
      hideThinking(ui);
      addErr(ui, 'Could not reach the Instructor. Is the dev server running? (' + (e && e.message ? e.message : 'network error') + ')');
      finish();
    });

    function finish() {
      streaming = false; abortCtrl = null; activeUI = null;
      hideThinking(ui);
      flushCoachRender();
      if (coachEl && !coachText) { coachEl.textContent = '(no response)'; }
      spendToolLines(ui);
      mountedUIs.forEach(function (u) { setSendReady(u); updateSendState(u); });
      // bump the active session's updated stamp + preview in the local list
      if (sessionId) bumpSession(sessionId, { updated: Date.now(), preview: (coachText || '').slice(0, 70) });
    }
    function onStopped(ui) {
      streaming = false; abortCtrl = null; activeUI = null;
      hideThinking(ui);
      flushCoachRender();
      var s = textNode('wsc-stopped', 'Stopped'); ui.log.appendChild(s); maybeScroll(ui);
      spendToolLines(ui);
      mountedUIs.forEach(function (u) { setSendReady(u); updateSendState(u); });
    }
  }

  function spendToolLines(ui) { (ui.toolLines || []).forEach(function (t) { t.classList.add('spent'); }); ui.toolLines = []; }

  function setSendStop(ui) {
    // only the owning UI shows the stop affordance; others just disable
    mountedUIs.forEach(function (u) {
      if (u === ui) { u.send.classList.add('stop'); u.send.innerHTML = IC_STOP; u.send.title = 'Stop'; u.send.setAttribute('aria-label', 'Stop generating'); u.send.disabled = false; }
      else { u.send.disabled = true; }
    });
  }
  function setSendReady(ui) {
    ui.send.classList.remove('stop'); ui.send.innerHTML = IC_SEND; ui.send.title = 'Send'; ui.send.setAttribute('aria-label', 'Send message'); ui.send.disabled = false;
  }
  function stopStreaming() { if (abortCtrl) { try { abortCtrl.abort(); } catch (e) {} } }

  // =====================================================================
  //  RECORDING (mic → analyze → upload → prefill) — unchanged flow
  // =====================================================================
  var recording = false, recorder = null, recStream = null, recChunks = [], recTimer = null, recStart = 0;
  function fmtElapsed(ms) { var s = Math.floor(ms / 1000); return String(Math.floor(s / 60)) + ':' + String(s % 60).padStart(2, '0'); }
  function setMicIdle(ui) {
    recording = false; ui.mic.classList.remove('rec'); ui.mic.innerHTML = IC_MIC; ui.mic.title = 'Record a take'; ui.mic.setAttribute('aria-label', 'Record a take'); ui.mic.disabled = false;
  }
  function toggleRecord(ui) {
    if (recording) { stopRecord(); return; }
    if (streaming) return;
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { addErr(ui, 'This browser can’t open the mic here. Recording needs localhost or HTTPS.'); return; }
    (window.WoodshedMic && WoodshedMic.getStream ? WoodshedMic.getStream()
      : navigator.mediaDevices.getUserMedia({ audio: true })).then(function (stream) {
      recStream = stream; recChunks = [];
      try { recorder = new MediaRecorder(stream); }
      catch (e) { try { recorder = new MediaRecorder(stream, { mimeType: 'audio/webm' }); } catch (e2) { addErr(ui, 'Couldn’t start recording on this browser.'); stopStream(); return; } }
      recorder.ondataavailable = function (e) { if (e.data && e.data.size) recChunks.push(e.data); };
      recorder.onstop = function () { onRecordingStopped(ui); };
      recorder.start();
      recording = true; recStart = Date.now();
      ui.mic.classList.add('rec'); ui.mic.innerHTML = IC_STOP + '<span>0:00</span>'; ui.mic.title = 'Stop recording'; ui.mic.setAttribute('aria-label', 'Stop recording');
      recTimer = setInterval(function () {
        var span = ui.mic.querySelector('span'); if (span) span.textContent = fmtElapsed(Date.now() - recStart);
      }, 500);
    }).catch(function (e) {
      var name = (e && e.name) || '';
      if (name === 'NotAllowedError' || name === 'SecurityError') addErr(ui, 'Mic access was blocked. Allow the microphone for this page, then tap record again.');
      else addErr(ui, 'Couldn’t open the mic (' + (name || (e && e.message) || 'error') + '). Recording needs localhost or HTTPS.');
    });
  }
  function stopStream() { if (recStream) { try { recStream.getTracks().forEach(function (t) { t.stop(); }); } catch (e) {} recStream = null; } }
  function stopRecord() { if (recorder && recorder.state !== 'inactive') { try { recorder.stop(); } catch (e) {} } if (recTimer) { clearInterval(recTimer); recTimer = null; } }
  function onRecordingStopped(ui) {
    if (recTimer) { clearInterval(recTimer); recTimer = null; }
    stopStream();
    var type = (recorder && recorder.mimeType) || 'audio/webm';
    var blob = new Blob(recChunks, { type: type });
    recorder = null; recChunks = [];
    setMicIdle(ui); ui.mic.disabled = true;
    if (!blob.size) { addErr(ui, 'That take was empty. Check the microphone in settings and try again.'); ui.mic.disabled = false; return; }
    var statusLine = addStatus(ui, 'Listening back to your take');
    analyzeAndUpload(ui, blob, statusLine);
  }
  function analyzeAndUpload(ui, blob, statusLine) {
    var analysis = null;
    import('./analyze.js').then(function (mod) {
      return mod.analyzeBlob(blob);
    }).then(function (res) {
      analysis = res;
    }).catch(function (e) {
      analysis = null;
      if (statusLine) statusLine.querySelector('span').textContent = 'Could not pick out the notes, saving the audio';
    }).then(function () {
      return uploadTake(blob);
    }).then(function (up) {
      if (statusLine && statusLine.parentNode) statusLine.parentNode.removeChild(statusLine);
      ui.mic.disabled = false;
      var path = (up && up.ok) ? up.path : '';
      if (analysis) {
        window.__coachTake = { report: analysis.report, recording: path, noteCount: analysis.noteCount, durationSec: analysis.durationSec };
        addStatus(ui, 'Take heard: ' + analysis.noteCount + ' notes in ' + analysis.durationSec.toFixed(1) + ' seconds' + (path ? ', saved' : ''));
      } else {
        window.__coachTake = { report: 'RECORDING ANALYSIS — automatic note detection failed on this take. ' + (path ? 'The raw audio was saved at ' + path + '.' : 'The raw audio was not saved.') + ' Ask the student what they played and how it felt.', recording: path, noteCount: 0, durationSec: 0 };
        addErr(ui, path ? 'Couldn’t analyze the notes, but the take was saved. Tell the Instructor what you played.' : 'Couldn’t analyze the notes or save the audio. Try again with a shorter take.');
      }
      if (!ui.ta.value) { ui.ta.value = 'Debrief this take.'; updateSendState(ui); saveDraft(ui); }
      ui.ta.focus();
    }).catch(function (e) {
      if (statusLine && statusLine.parentNode) statusLine.parentNode.removeChild(statusLine);
      ui.mic.disabled = false;
      addErr(ui, 'Recording could not be saved (' + (e && e.message ? e.message : 'network error') + '). Try again with a shorter take.');
    });
  }
  function uploadTake(blob) {
    return fetch('/api/coach/upload', {
      method: 'POST',
      headers: { 'Content-Type': blob.type || 'audio/webm' },
      body: blob
    }).then(function (r) { return r.ok ? r.json() : { ok: false }; }).catch(function () { return { ok: false }; });
  }

  // =====================================================================
  //  SESSION BOOTSTRAP — pick the session to show on first open
  // =====================================================================
  var bootstrapped = false, bootstrapping = null;
  function bootstrapSessions() {
    if (bootstrapping) return bootstrapping;
    bootstrapping = apiListSessions().then(function (list) {
      sessionsLoaded = true;
      var target = null;
      if (sessionId) { for (var i = 0; i < list.length; i++) { if (list[i].id === sessionId) { target = list[i]; break; } } }
      if (!target && list.length) target = list[0];
      if (target) {
        setActiveSession(target.id, target.title);
        return apiLoadSession(target.id).then(function (d) {
          var msgs = (d && d.messages) || [];
          mountedUIs.forEach(function (u) { renderHistory(u, msgs); restoreDraft(u); });
          if (d && d.title) setActiveSession(target.id, d.title);
        });
      } else {
        // no sessions yet — the server creates one lazily on first send
        setActiveSession('', '');
        try { localStorage.removeItem('coachSession'); } catch (e) {}
        mountedUIs.forEach(function (u) { showEmpty(u); });
      }
    }).catch(function () {
      // offline: leave the empty prompt; server lazily creates on first send
      mountedUIs.forEach(function (u) { showEmpty(u); });
    });
    bootstrapped = true;
    return bootstrapping;
  }

  // =====================================================================
  //  DRAWER PLUMBING
  // =====================================================================
  var drawer = null, scrim = null, drawerUI = null;
  function buildDrawer() {
    if (drawer) return;
    scrim = el('wsc-scrim');
    scrim.addEventListener('click', closeDrawer);
    drawer = el('wsc-drawer'); drawer.dataset.area = 'today';   // the Instructor is always Fiesta red
    drawer.setAttribute('role', 'dialog'); drawer.setAttribute('aria-label', 'The Instructor');
    document.body.appendChild(scrim); document.body.appendChild(drawer);
    drawerUI = makeUI(drawer, false);
  }
  // Float the coach in an always-on-top companion window. Document Picture-in-
  // Picture (Chromium) genuinely stays over other windows; elsewhere we fall back
  // to a small popup the OS can pin. The window hosts the full coach page.
  function floatCoach() {
    closeDrawer();
    try {
      if (window.documentPictureInPicture && documentPictureInPicture.requestWindow) {
        documentPictureInPicture.requestWindow({ width: 430, height: 680 }).then(function (pip) {
          pip.document.body.style.margin = '0';
          pip.document.title = 'The Instructor';
          var f = pip.document.createElement('iframe');
          f.src = 'coach.html';
          f.style.cssText = 'border:0;width:100%;height:100%;display:block';
          pip.document.body.appendChild(f);
        }).catch(function () { floatPopup(); });
        return;
      }
    } catch (e) {}
    floatPopup();
  }
  function floatPopup() {
    window.open('coach.html', 'woodshedCoachFloat', 'width=440,height=720,menubar=no,toolbar=no,location=no,resizable=yes');
  }

  function openDrawer() {
    buildDrawer();
    scrim.classList.add('open'); drawer.classList.add('open');
    showChatView(drawerUI);
    if (!bootstrapped) bootstrapSessions();
    if (pendingExtra && pendingExtra.prefill && !drawerUI.ta.value) { drawerUI.ta.value = String(pendingExtra.prefill); updateSendState(drawerUI); }
    else if (pendingExtra && pendingExtra.take && !drawerUI.ta.value) { drawerUI.ta.value = 'Debrief this take.'; updateSendState(drawerUI); }
    // autosend (one-shot): the hub's Start-session CTA jumps straight into the turn.
    // Carry the text explicitly — on a cold drawer, bootstrapSessions()'s draft
    // restore can wipe the textarea between prefill and the deferred send.
    if (pendingExtra && pendingExtra.autosend && drawerUI.ta.value) {
      delete pendingExtra.autosend;
      var autoMsg = drawerUI.ta.value;
      setTimeout(function () {
        if (!drawerUI.ta.value) { drawerUI.ta.value = autoMsg; updateSendState(drawerUI); }
        doSend(drawerUI);
      }, 300);
    }
    setTimeout(function () { drawerUI.ta.focus(); }, 260);
  }
  function closeDrawer() { if (drawer) { drawer.classList.remove('open'); scrim.classList.remove('open'); } }
  function drawerOpen() { return drawer && drawer.classList.contains('open'); }

  // full-page sidebar toggle (narrow viewports)
  // Wide: collapse the inline sessions panel (persisted). Narrow: slide the
  // off-canvas overlay. The hamburger and the sidebar chevron both call this.
  function toggleSidebar() {
    if (!FULL) return;
    if (FULL.clientWidth > 860) {
      var collapsed = FULL.classList.toggle('side-collapsed');
      try { localStorage.setItem('coachSideCollapsed', collapsed ? '1' : '0'); } catch (e) {}
    } else {
      FULL.classList.toggle('side-open');
    }
  }

  // =====================================================================
  //  PUBLIC API + EVENTS
  // =====================================================================
  var fullUI = null;
  window.WoodshedCoach = {
    open: function (extra) {
      if (extra) { pendingExtra = pendingExtra || {}; for (var k in extra) pendingExtra[k] = extra[k]; }
      if (fullUI) {
        if (pendingExtra && pendingExtra.prefill && !fullUI.ta.value) { fullUI.ta.value = String(pendingExtra.prefill); updateSendState(fullUI); }
        else if (pendingExtra && pendingExtra.take && !fullUI.ta.value) { fullUI.ta.value = 'Debrief this take.'; updateSendState(fullUI); }
        if (pendingExtra && pendingExtra.autosend && fullUI.ta.value) {
          delete pendingExtra.autosend;
          var fMsg = fullUI.ta.value;
          setTimeout(function () {
            if (!fullUI.ta.value) { fullUI.ta.value = fMsg; updateSendState(fullUI); }
            doSend(fullUI);
          }, 300);
        }
        fullUI.ta.focus();
        return;
      }
      if (FULL) { window.location.href = 'coach.html'; return; }
      openDrawer();
    },
    // pop the Instructor into a floating always-on-top window (PiP; popup fallback)
    float: function () { floatCoach(); },
    // jump the chat to a specific conversation (e.g. a session record's debrief)
    openSession: function (id) {
      if (!id) return;
      if (mountedUIs.length) { openSession(mountedUIs[mountedUIs.length - 1], id); return; }
      openDrawer();
      var tries = 0;
      (function poll() {
        if (mountedUIs.length) { openSession(mountedUIs[mountedUIs.length - 1], id); return; }
        if (++tries < 20) setTimeout(poll, 150);
      })();
    },
    // is a guided practice session running right now?
    sessionRunning: function () { var st = psLoad(); return !!(st && st.running); },
    // jump the guided strip to a step by index, or by its tool page (returns matched)
    gotoStep: function (i) { gotoPracticeStep(i); },
    gotoStepByTool: function (tool) {
      var st = psLoad(); if (!st || !st.running) return false;
      for (var i = 0; i < st.steps.length; i++) { if (st.steps[i].tool === tool) { gotoPracticeStep(i); return true; } }
      return false;
    },
    currentStep: function () { var st = psLoad(); return (st && st.running) ? st.cur : -1; }
  };
  document.addEventListener('coach:open', function (e) {
    var d = (e && e.detail) || {};
    window.WoodshedCoach.open(d);
  });

  // Esc: stop streaming if mid-stream, else close the drawer
  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape') return;
    if (streaming) { stopStreaming(); e.preventDefault(); return; }
    if (drawerOpen()) { closeDrawer(); }
  });

  // =====================================================================
  //  BOOT
  // =====================================================================
  function buildFullPage() {
    // sidebar (persistent session list) + main chat column
    FULL.classList.add('wsc-full');
    var side = el('wsc-side');
    var sideHead = el('wsc-side-head');
    sideHead.innerHTML = '<h2>Conversations</h2>';
    var collapse = document.createElement('button'); collapse.type = 'button'; collapse.className = 'wsc-ibtn';
    collapse.innerHTML = IC_BACK; collapse.title = 'Hide past conversations'; collapse.setAttribute('aria-label', collapse.title);
    collapse.addEventListener('click', toggleSidebar);
    sideHead.appendChild(collapse);
    var slist = el('wsc-slist');
    side.appendChild(sideHead); side.appendChild(slist);

    var main = el('wsc-main');
    FULL.appendChild(side); FULL.appendChild(main);

    fullUI = makeUI(main, true);
    sessionListMounts.push({ node: slist, ui: fullUI });
    // restore the wide-screen collapsed preference
    try { if (localStorage.getItem('coachSideCollapsed') === '1') FULL.classList.add('side-collapsed'); } catch (e) {}
    refreshSessionLists();
    bootstrapSessions();
  }

  function boot() {
    injectStyles();
    // a guided session persists across pages — re-mount the strip if one is running
    if (ON_SESSION_PAGE) showPracticePlayer();
    renderPracticeStrip();
    flushSessionQueue();   // deliver any session records stranded offline
    if (FULL) { buildFullPage(); return; }
    // elsewhere the drawer opens from the Instructor button in the header (header.js)
  }
  if (document.body) boot(); else document.addEventListener('DOMContentLoaded', boot);
})();
