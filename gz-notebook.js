/* Gate Zone NOTEBOOK (additive: changes none of your existing code).
   A floating notebook for your own notes:
     - icon in the Practice Studio top bar (left of "questions ready") and in the practice header (left of the timer)
     - shown ONLY on the Practice Studio page and during practice sets; never in timed tests or mocks
     - unlimited canvas: click anywhere and type, drag to pan, Ctrl + wheel to zoom, wheel to scroll
     - ruled / grid / dot / plain notebook paper
     - LaTeX: "∑ Math" turns the block you are typing in into a maths environment (live preview); $x^2$ works in text
     - screenshots: paste (Ctrl+V), drop, or use the Image button
     - notebooks with sub-notebooks, as deep as you like
     - saved in this browser (IndexedDB); (no download or restore buttons)
   Needs KaTeX (already on the page). Load LAST in practice.html:  <script src="gz-notebook.js"></script>
   Undo: delete that line. */
(function () {
  'use strict';
  if (window.__gzNotebook) return; window.__gzNotebook = 1;
  var $ = function (id) { return document.getElementById(id); };
  var GRID = 28, LS_KEY = 'gz-notebook-v1', DBN = 'gatezone-notebook';

  /* ------------------------------------------------------------ icons */
  function svg(p, w) { return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="' + (w || 1.8) + '" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + p + '</svg>'; }
  var I = {
    book: svg('<path d="M7 3h11a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H7z"/><path d="M7 3v18"/><path d="M4 7.5h3M4 12h3M4 16.5h3"/><path d="M11 8h5M11 12h5"/>'),
    stack: svg('<path d="M7 3h11a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H7z"/><path d="M7 3v16"/><path d="M10 22h9"/><path d="M11 8h5"/>'),
    plus: svg('<path d="M12 5v14M5 12h14"/>'),
    pen: svg('<path d="M4 20l4-1 11-11a2.1 2.1 0 0 0-3-3L5 16z"/>'),
    trash: svg('<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>'),
    chev: svg('<path d="M9 6l6 6-6 6"/>', 2.2),
    menu: svg('<path d="M4 7h16M4 12h16M4 17h16"/>'),
    x: svg('<path d="M6 6l12 12M18 6L6 18"/>', 2),
    max: svg('<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>'),
    min: svg('<path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5"/>'),
    img: svg('<rect x="3" y="4" width="18" height="16" rx="2.5"/><circle cx="9" cy="10" r="1.6"/><path d="M4 18l5-5 4 4 3-3 4 4"/>'),
    dl: svg('<path d="M12 4v11M7 11l5 5 5-5M5 20h14"/>'),
    ul: svg('<path d="M12 16V5M7 9l5-5 5 5M5 20h14"/>'),
    fit: svg('<path d="M4 9V5a1 1 0 0 1 1-1h4M20 9V5a1 1 0 0 0-1-1h-4M4 15v4a1 1 0 0 0 1 1h4M20 15v4a1 1 0 0 1-1 1h-4"/><circle cx="12" cy="12" r="2.2"/>'),
    grip: svg('<circle cx="9" cy="6" r="1.2"/><circle cx="15" cy="6" r="1.2"/><circle cx="9" cy="12" r="1.2"/><circle cx="15" cy="12" r="1.2"/><circle cx="9" cy="18" r="1.2"/><circle cx="15" cy="18" r="1.2"/>', 1),
    dup: svg('<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>'),
    paper: svg('<path d="M4 7h16M4 12h16M4 17h16"/>')
  };

  /* ------------------------------------------------------------ state */
  var S = null, isOpen = false, selId = null, editing = null, tool = 'text', lastPtr = null, saveT = 0, dirty = false, dbp = null;
  var undoS = [], redoS = [], els = new Map();
  var BGS = ['ruled', 'grid', 'dots', 'plain'], BGNAME = { ruled: 'Ruled', grid: 'Grid', dots: 'Dots', plain: 'Plain' };
  var MACROS = { '\\R': '\\mathbb{R}', '\\N': '\\mathbb{N}', '\\Z': '\\mathbb{Z}', '\\E': '\\mathbb{E}', '\\argmax': '\\operatorname*{arg\\,max}', '\\argmin': '\\operatorname*{arg\\,min}' };

  function newId() { return 'n' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }
  function node(id) { return S.nodes[id]; }
  function cur() { return S.nodes[S.current]; }
  function blk(id) { var b = cur().blocks; for (var i = 0; i < b.length; i++) if (b[i].id === id) return b[i]; return null; }

  function mkNode(parent, title) { return { id: newId(), parent: parent, title: title || 'Untitled', kids: [], blocks: [], view: { x: 40, y: 30, z: 1 }, open: true }; }
  function fresh() {
    var n = mkNode('root', 'My notes');
    var d = { v: 1, current: n.id, ui: {}, nodes: { root: { id: 'root', kids: [n.id] } } };
    d.nodes[n.id] = n; return d;
  }
  function sane(d) {
    if (!d || !d.nodes || !d.nodes.root || !Array.isArray(d.nodes.root.kids)) d = fresh();
    d.ui = Object.assign({ x: null, y: null, w: null, h: null, max: false, side: null, bg: 'ruled' }, d.ui || {});
    if (!d.nodes.root.kids.length) { var n = mkNode('root', 'My notes'); d.nodes[n.id] = n; d.nodes.root.kids.push(n.id); }
    if (!d.nodes[d.current] || d.current === 'root') d.current = d.nodes.root.kids[0];
    return d;
  }

  /* ------------------------------------------------------------ storage */
  function dbOpen() {
    if (dbp) return dbp;
    dbp = new Promise(function (res, rej) {
      if (!window.indexedDB) return rej(new Error('no idb'));
      var r = indexedDB.open(DBN, 1);
      r.onupgradeneeded = function () { r.result.createObjectStore('kv'); };
      r.onsuccess = function () { res(r.result); };
      r.onerror = function () { rej(r.error); };
    });
    dbp.catch(function () { dbp = null; });
    return dbp;
  }
  function dbGet() { return dbOpen().then(function (db) { return new Promise(function (res, rej) { var q = db.transaction('kv').objectStore('kv').get('state'); q.onsuccess = function () { res(q.result); }; q.onerror = function () { rej(q.error); }; }); }); }
  function dbPut(v) { return dbOpen().then(function (db) { return new Promise(function (res, rej) { var t = db.transaction('kv', 'readwrite'); t.objectStore('kv').put(v, 'state'); t.oncomplete = function () { res(); }; t.onerror = t.onabort = function () { rej(t.error); }; }); }); }
  var ready = (function () {
    return dbGet().catch(function () { return null; }).then(function (d) {
      if (!d) { try { var raw = localStorage.getItem(LS_KEY); if (raw) d = JSON.parse(raw); } catch (e) {} }
      S = sane(d);
    });
  })();
  function setStatus(t, bad) { var el = $('gznb-status'); if (!el) return; el.textContent = t; el.className = 'nbp-st' + (bad ? ' bad' : ''); }
  function touch(quiet) {
    dirty = true; if (!quiet) setStatus('Saving…');
    clearTimeout(saveT); saveT = setTimeout(flush, 500);
  }
  function flush() {
    if (!dirty || !S) return; dirty = false; clearTimeout(saveT);
    dbPut(S).then(function () { setStatus('Saved'); }).catch(function () {
      try { localStorage.setItem(LS_KEY, JSON.stringify(S)); setStatus('Saved'); }
      catch (e) { setStatus('Not saved: storage blocked or full', true); }
    });
  }
  addEventListener('pagehide', flush);
  document.addEventListener('visibilitychange', function () { if (document.hidden) flush(); });
  try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist(); } catch (e) {}

  /* ------------------------------------------------------------ LaTeX rendering */
  function tex(src, disp) {
    if (!window.katex) return '<span class="nbk-raw">' + esc(src) + '</span>';
    try { return katex.renderToString(src, { displayMode: !!disp, throwOnError: false, strict: 'ignore', macros: Object.assign({}, MACROS) }); }
    catch (e) { return '<span class="nbk-raw">' + esc(src) + '</span>'; }
  }
  function renderText(src) {
    var parts = String(src).split(/(\$\$[\s\S]+?\$\$|\$[^$\n]+?\$)/g), h = '';
    for (var i = 0; i < parts.length; i++) {
      var p = parts[i];
      if (i % 2) { var d = p.indexOf('$$') === 0; h += tex(p.slice(d ? 2 : 1, d ? -2 : -1).trim(), d); }
      else h += esc(p).replace(/^(#{1,2}) (.*)$/gm, function (m, a, t) { return '<span class="h' + a.length + '">' + t + '</span>'; }).replace(/\*\*([^*\n]+)\*\*/g, '<b>$1</b>');
    }
    return h;
  }
  function mathGroups(src) {
    var lines = String(src).split('\n'), groups = [], c = [], depth = 0;
    lines.forEach(function (l) {
      if (!c.length && !l.trim()) return;
      c.push(l);
      depth += (l.match(/\\begin\{/g) || []).length - (l.match(/\\end\{/g) || []).length;
      if (depth <= 0) { groups.push(c.join('\n')); c = []; depth = 0; }
    });
    if (c.length) groups.push(c.join('\n'));
    return groups.filter(function (g) { return g.trim(); });
  }
  function renderMath(src) { return mathGroups(src).map(function (g) { return tex(g, true); }).join(''); }

  /* ------------------------------------------------------------ DOM */
  var panel, head, bar, side, stage, world, hint, pal, lb, fileImg, fileJson, ctxNow = '';
  var css = [
    '#gznb{--nb-bg:var(--card,#0d1424);--nb-ink:var(--ink,#eef4ff);--nb-mut:var(--muted,#9fb0d0);--nb-line:var(--line,#26324a);--nb-acc:var(--pen,#60a5fa);--nb-acc-ink:var(--pen-ink,#0a1530);',
    '--nb-rule:rgba(128,150,200,.16);--nb-rule:color-mix(in srgb,var(--nb-ink) 11%,transparent);--nb-soft:rgba(96,165,250,.1);--nb-soft:color-mix(in srgb,var(--nb-acc) 12%,transparent)}',
    '#gznb{position:fixed;z-index:99980;display:none;flex-direction:column;min-width:0;border:1px solid var(--nb-line);border-radius:18px;background:var(--nb-bg);color:var(--nb-ink);font:14px/1.45 "IBM Plex Sans",system-ui,sans-serif;box-shadow:0 30px 80px rgba(0,0,0,.55),0 0 0 1px rgba(96,165,250,.14);overflow:hidden}',
    'body.gznb-on #gznb{display:flex}',
    '#gznb.max{left:12px !important;top:12px !important;width:auto !important;height:auto !important;right:12px;bottom:12px;border-radius:16px}',
    '#gznb button{font:inherit;color:inherit;cursor:pointer}',
    '#gznb svg{width:16px;height:16px;flex:0 0 auto}',
    '.nbp-head,.nbp-bar{display:flex;align-items:center;gap:6px;padding:8px 10px;flex:0 0 auto}',
    '.nbp-head{cursor:grab;border-bottom:1px solid var(--nb-line);user-select:none}',
    '#gznb.max .nbp-head{cursor:default}',
    '.nbp-bar{flex-wrap:wrap;border-bottom:1px solid var(--nb-line);row-gap:6px;position:relative}',
    '.nbp-sp{flex:1}',
    '#gznb .nb-b{display:inline-flex;align-items:center;gap:6px;height:32px;padding:0 10px;border-radius:9px;border:1px solid var(--nb-line);background:transparent;white-space:nowrap;font-size:13px;font-weight:600}',
    '#gznb .nb-b:hover{background:var(--nb-soft)}',
    '#gznb .nb-b.on{background:var(--nb-acc);border-color:var(--nb-acc);color:var(--nb-acc-ink)}',
    '#gznb .nb-b.sq{width:32px;padding:0;justify-content:center}',
    '#gznb .nb-b.ghost{border-color:transparent}',
    '.nbp-bc{max-width:60%;overflow:hidden}.nbp-bc span{overflow:hidden;text-overflow:ellipsis;font-weight:700}',
    '.nbp-st{font-size:12px;color:var(--nb-mut);padding:0 6px;white-space:nowrap}.nbp-st.bad{color:#ff8a8a}',
    '.nbp-seg{display:inline-flex;border:1px solid var(--nb-line);border-radius:10px;overflow:hidden}',
    '.nbp-seg .nb-b{border:0;border-radius:0}',
    '.nbp-div{width:1px;height:20px;background:var(--nb-line);margin:0 2px}',
    '.nb-body{position:relative;flex:1;display:flex;min-height:0}',
    '.nb-side{flex:0 0 218px;display:none;flex-direction:column;border-right:1px solid var(--nb-line);background:var(--nb-bg);min-height:0}',
    '.nb-side.show{display:flex}',
    '.nb-body.compact .nb-side{position:absolute;left:0;top:0;bottom:0;z-index:6;box-shadow:12px 0 30px rgba(0,0,0,.4)}',
    '.nbs-top{display:flex;align-items:center;justify-content:space-between;padding:10px 12px 6px;font:700 11px "IBM Plex Mono",monospace;letter-spacing:.12em;color:var(--nb-mut)}',
    '.nbs-list{flex:1;overflow:auto;padding:4px 6px 12px}',
    '.nbt,.nbt ul{list-style:none;margin:0;padding:0}',
    '.nbt-row{display:flex;align-items:center;gap:4px;min-height:32px;padding-right:4px;border-radius:9px;cursor:pointer}',
    '.nbt-row:hover{background:var(--nb-soft)}.nbt-row.cur{background:var(--nb-soft);box-shadow:inset 2px 0 0 var(--nb-acc)}',
    '.nbt-car{width:18px;height:18px;border:0;background:none;display:grid;place-items:center;padding:0;color:var(--nb-mut);transition:transform .15s}',
    '.nbt-car.open{transform:rotate(90deg)}.nbt-car svg{width:12px;height:12px}.nbt-car.sp{visibility:hidden}',
    '.nbt-ic{color:var(--nb-acc);display:grid}',
    '.nbt-name{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:13.5px}',
    '.nbt-in{flex:1;min-width:0;height:26px;border-radius:7px;border:1px solid var(--nb-acc);background:transparent;color:inherit;font:inherit;padding:0 6px;outline:0}',
    '.nbt-acts{display:none;gap:2px}.nbt-row:hover .nbt-acts,.nbt-row.cur .nbt-acts{display:flex}',
    '.nbt-acts button{width:24px;height:24px;border:0;border-radius:6px;background:none;display:grid;place-items:center;padding:0;color:var(--nb-mut)}',
    '.nbt-acts button:hover{background:var(--nb-soft);color:var(--nb-ink)}.nbt-acts svg{width:14px;height:14px}',
    '.nb-stage{position:relative;flex:1;min-width:0;overflow:hidden;touch-action:none;outline:0;cursor:text;background-color:var(--nb-bg);background-color:color-mix(in srgb,var(--nb-bg) 94%,#000)}',
    '.nb-stage.panning{cursor:grabbing}',
    '.nb-world{position:absolute;left:0;top:0;transform-origin:0 0;will-change:transform}',
    '.nb-hint{position:absolute;inset:0;display:none;place-items:center;pointer-events:none;text-align:center;color:var(--nb-mut);padding:24px}',
    '.nb-hint.show{display:grid}.nb-hint b{display:block;font:600 20px "IBM Plex Sans",system-ui,sans-serif;color:var(--nb-ink);margin-bottom:6px}',
    '.nb-hint span{display:block;font-size:13px;line-height:1.7}',
    '.nb-hint kbd{padding:1px 6px;border-radius:5px;border:1px solid var(--nb-line);font:12px "IBM Plex Mono",monospace}',
    /* blocks */
    '.nbk{position:absolute;box-sizing:border-box;color:var(--nb-ink);font-size:16px;line-height:' + GRID + 'px;border-radius:8px}',
    '.nbk-view{position:relative;white-space:pre-wrap;word-break:break-word;padding:0 8px;user-select:none;-webkit-user-select:none;cursor:text;border-radius:8px}',
    '.nbk:hover .nbk-view,.nbk.sel .nbk-view{box-shadow:0 0 0 1px var(--nb-line)}',
    '.nbk.sel .nbk-view,.nbk.editing{box-shadow:0 0 0 1.5px var(--nb-acc)}',
    '.nbk .h1{font-size:23px;font-weight:700}.nbk .h2{font-size:19px;font-weight:700}',
    '.nbk-raw{font-family:"IBM Plex Mono",monospace;font-size:13px;color:#ff9a9a}',
    '.nbk .katex{font-size:1.08em}',
    '.nbk .katex-display{margin:3px 0;text-align:left}.nbk .katex-display>.katex{text-align:left}',
    '.b-math .nbk-view{padding:4px 10px;border-left:3px solid var(--nb-acc);background:var(--nb-soft);overflow-x:auto;overflow-y:hidden}',
    '.b-math .nbk-view::-webkit-scrollbar{height:6px}',
    '.nbk-ed{display:none;width:100%;box-sizing:border-box;resize:none;overflow:hidden;background:transparent;border:0;outline:0;margin:0;color:inherit;font:inherit;line-height:' + GRID + 'px;padding:0 8px;white-space:pre-wrap}',
    '.b-math .nbk-ed{font:14px/22px "IBM Plex Mono",monospace;padding:6px 10px;border-left:3px solid var(--nb-acc);background:var(--nb-soft)}',
    '.nbk.editing .nbk-ed{display:block}.nbk.editing .nbk-view{display:none}',
    '.nbk-prev{display:none;padding:2px 10px;border-left:3px solid var(--nb-acc);border-top:1px dashed var(--nb-line);overflow-x:auto;min-height:30px;line-height:1.3}',
    '.nbk.editing.b-math .nbk-prev{display:block}',
    '.nbk-bar{position:absolute;left:0;top:-38px;display:none;gap:2px;padding:3px;border-radius:10px;border:1px solid var(--nb-line);background:var(--nb-bg);box-shadow:0 8px 24px rgba(0,0,0,.4);z-index:3;line-height:1}',
    '.nbk[data-flip] .nbk-bar{top:auto;bottom:-38px}',
    '.nbk.sel .nbk-bar,.nbk.editing .nbk-bar{display:flex}',
    '.nbk-bar button{width:28px;height:28px;border:0;border-radius:7px;background:none;display:grid;place-items:center;padding:0;font:700 15px/1 "IBM Plex Sans",sans-serif}',
    '.nbk-bar button:hover{background:var(--nb-soft)}.nbk-bar button.on{background:var(--nb-acc);color:var(--nb-acc-ink)}',
    '.nbk-grip{cursor:grab}',
    '.nbk-rs{position:absolute;right:-5px;top:50%;width:10px;height:34px;margin-top:-17px;border-radius:6px;background:var(--nb-acc);opacity:0;cursor:ew-resize;display:none}',
    '.nbk.sel .nbk-rs,.nbk.editing .nbk-rs{display:block;opacity:.85}',
    '.b-img .nbk-rs{top:auto;bottom:-5px;right:-5px;width:14px;height:14px;margin:0;border-radius:50%;cursor:nwse-resize}',
    '.b-img .nbk-view{padding:0;height:100%;cursor:grab}.b-img .nbk-view img{width:100%;height:100%;display:block;border-radius:8px;object-fit:fill;pointer-events:none}',
    /* palette */
    '.nbp-pal{position:absolute;left:10px;right:10px;top:100%;margin-top:6px;z-index:8;display:none;grid-template-columns:repeat(auto-fill,minmax(54px,1fr));gap:4px;max-height:260px;overflow:auto;padding:8px;border-radius:12px;border:1px solid var(--nb-line);background:var(--nb-bg);box-shadow:0 18px 50px rgba(0,0,0,.5)}',
    '.nbp-pal.show{display:grid}',
    '.nbp-pal button{white-space:nowrap;height:40px;border-radius:8px;border:1px solid var(--nb-line);background:transparent;overflow:hidden;padding:0 4px}',
    '.nbp-pal button:hover{background:var(--nb-soft);border-color:var(--nb-acc)}',
    '.nbp-lb{position:absolute;inset:0;z-index:9;display:none;overflow:auto;background:rgba(0,0,0,.82);padding:18px;cursor:zoom-out}',
    '.nbp-lb.show{display:block}.nbp-lb img{display:block;margin:auto;max-width:none;border-radius:8px}',
    /* panel resize edges */
    '.nbp-r{position:absolute;z-index:7}',
    '.nbp-r[data-d=e]{right:0;top:14px;bottom:14px;width:7px;cursor:ew-resize}.nbp-r[data-d=w]{left:0;top:14px;bottom:14px;width:7px;cursor:ew-resize}',
    '.nbp-r[data-d=s]{bottom:0;left:14px;right:14px;height:7px;cursor:ns-resize}.nbp-r[data-d=n]{top:0;left:14px;right:14px;height:5px;cursor:ns-resize}',
    '.nbp-r[data-d=se]{right:0;bottom:0;width:16px;height:16px;cursor:nwse-resize}.nbp-r[data-d=sw]{left:0;bottom:0;width:16px;height:16px;cursor:nesw-resize}',
    '.nbp-r[data-d=ne]{right:0;top:0;width:14px;height:14px;cursor:nesw-resize}.nbp-r[data-d=nw]{left:0;top:0;width:14px;height:14px;cursor:nwse-resize}',
    '#gznb.max .nbp-r{display:none}',
    '#gznb.dragging{will-change:transform;user-select:none;-webkit-user-select:none;box-shadow:0 12px 32px rgba(0,0,0,.45) !important;transition:none !important}#gznb.dragging *{pointer-events:none}',
    /* launch buttons */
    '.gznb-launch{display:inline-grid;place-items:center;width:40px;height:40px;padding:0;flex:0 0 auto;border-radius:12px;border:1px solid var(--line,#26324a);background:rgba(96,165,250,.1);color:var(--pen,#60a5fa);cursor:pointer;transition:background .15s,box-shadow .15s}',
    '.gznb-launch svg{width:20px;height:20px}.gznb-launch:hover{background:rgba(96,165,250,.22)}',
    '.gznb-launch.on{background:var(--pen,#60a5fa);color:var(--pen-ink,#0a1530);box-shadow:0 0 18px rgba(96,165,250,.45)}',
    '.gznb-hide{display:none !important}.gznb-tb{display:inline-flex;align-items:center;gap:10px}',
    '@media (max-width:720px){#gznb{left:0 !important;top:0 !important;right:0;bottom:0;width:auto !important;height:auto !important;border-radius:0}.nbp-r{display:none}}',
    '@media (prefers-reduced-motion:reduce){.nbt-car,.gznb-launch{transition:none}}'
  ].join('');
  var st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);

  function build() {
    if (panel) return;
    panel = document.createElement('section'); panel.id = 'gznb'; panel.setAttribute('role', 'dialog'); panel.setAttribute('aria-label', 'Notebook');
    panel.innerHTML =
      '<div class="nbp-head" id="gznb-head">' +
        '<button type="button" class="nb-b ghost nbp-bc" data-a="side" title="Show or hide your notebooks">' + I.menu + '<span id="gznb-crumb"></span></button><span class="nbp-sp"></span>' +
        '<span id="gznb-status" class="nbp-st"></span>' +
        '<button type="button" class="nb-b sq ghost" data-a="max" id="gznb-max" title="Maximize / restore">' + I.max + '</button>' +
        '<button type="button" class="nb-b sq ghost" data-a="close" title="Hide notebook (your notes stay saved)">' + I.x + '</button>' +
      '</div>' +
      '<div class="nbp-bar" id="gznb-bar">' +
        '<div class="nbp-seg"><button type="button" class="nb-b on" data-t="text" title="Plain notes. $x^2$ still renders as maths">Aa Text</button><button type="button" class="nb-b" data-t="math" title="Maths environment: LaTeX with live preview (Ctrl+M)">∑ Math</button></div>' +
        '<button type="button" class="nb-b" data-a="img" title="Add a screenshot or picture (or just press Ctrl+V)">' + I.img + 'Image</button>' +
        '<button type="button" class="nb-b" data-a="sym" title="Insert a symbol or template">fx Symbols</button>' +
        '<span class="nbp-sp"></span>' +
        '<button type="button" class="nb-b" data-a="bg" title="Change the paper">' + I.paper + '<span id="gznb-bg">Ruled</span></button>' +
        '<div class="nbp-seg"><button type="button" class="nb-b sq" data-a="zo" title="Zoom out">−</button><button type="button" class="nb-b" data-a="z1" id="gznb-zl" title="Reset zoom" style="min-width:56px;justify-content:center">100%</button><button type="button" class="nb-b sq" data-a="zi" title="Zoom in">+</button></div>' +
        '<button type="button" class="nb-b sq" data-a="fit" title="Show everything in this notebook">' + I.fit + '</button>' +
        '<div class="nbp-pal" id="gznb-pal"></div>' +
      '</div>' +
      '<div class="nb-body" id="gznb-body">' +
        '<div class="nb-side" id="gznb-side"><div class="nbs-top"><span>NOTEBOOKS</span><button type="button" class="nb-b sq ghost" data-a="newroot" title="New notebook">' + I.plus + '</button></div><div class="nbs-list" id="gznb-tree"></div></div>' +
        '<div class="nb-stage" id="gznb-stage" tabindex="0"><div class="nb-world" id="gznb-world"></div>' +
          '<div class="nb-hint" id="gznb-hint"><div><b>A blank page, as big as you need</b><span>Click anywhere and type<br>Press <kbd>∑ Math</kbd> for equations, or write <kbd>$x^2$</kbd> inside text<br><kbd>Ctrl</kbd>+<kbd>V</kbd> pastes a screenshot<br>Drag to move around, <kbd>Ctrl</kbd> + wheel to zoom</span></div></div>' +
        '</div>' +
        '<div class="nbp-lb" id="gznb-lb"></div>' +
      '</div>' +
      '<input type="file" accept="image/*" multiple hidden id="gznb-fimg">' +
      ['n', 's', 'e', 'w', 'ne', 'nw', 'se', 'sw'].map(function (d) { return '<i class="nbp-r" data-d="' + d + '"></i>'; }).join('');
    document.body.appendChild(panel);
    head = $('gznb-head'); bar = $('gznb-bar'); side = $('gznb-tree'); stage = $('gznb-stage'); world = $('gznb-world');
    hint = $('gznb-hint'); pal = $('gznb-pal'); lb = $('gznb-lb'); fileImg = $('gznb-fimg'); fileJson = $('gznb-fjson');
    wire();
    if (window.ResizeObserver) new ResizeObserver(function () { $('gznb-body').classList.toggle('compact', panel.offsetWidth < 640); }).observe(panel);
  }

  /* ------------------------------------------------------------ panel geometry */
  var MINW = 380, MINH = 340;
  function defaultGeom() {
    var w = Math.min(620, innerWidth - 32), h = Math.min(innerHeight - 100, 780);
    S.ui.w = w; S.ui.h = h; S.ui.x = Math.max(8, innerWidth - w - 16); S.ui.y = 76;
  }
  function place() {
    var u = S.ui;
    if (u.w == null) defaultGeom();
    u.w = clamp(u.w, MINW, Math.max(MINW, innerWidth - 8)); u.h = clamp(u.h, MINH, Math.max(MINH, innerHeight - 8));
    u.x = clamp(u.x, 8 - u.w + 120, innerWidth - 120); u.y = clamp(u.y, 0, innerHeight - 56);
    panel.classList.toggle('max', !!u.max);
    panel.style.left = u.x + 'px'; panel.style.top = u.y + 'px'; panel.style.width = u.w + 'px'; panel.style.height = u.h + 'px';
    var mb = $('gznb-max'), want = u.max ? 'min' : 'max'; if (mb.dataset.i !== want) { mb.dataset.i = want; mb.innerHTML = u.max ? I.min : I.max; }
  }
  addEventListener('resize', function () { if (panel && S) place(); });

  /* ------------------------------------------------------------ view (pan / zoom / paper) */
  function applyView() {
    var v = cur().view; world.style.transform = 'translate(' + v.x + 'px,' + v.y + 'px) scale(' + v.z + ')';
    var s = GRID * v.z; while (s < 10) s *= 2;
    var bg = S.ui.bg, col = 'var(--nb-rule)', px = v.x, py = v.y, img = 'none', size = 'auto', pos = '0 0';
    if (bg === 'ruled') { img = 'linear-gradient(to bottom,transparent calc(100% - 1px),' + col + ' 0)'; size = '100% ' + s + 'px'; pos = '0 ' + py + 'px'; }
    else if (bg === 'grid') { img = 'linear-gradient(to bottom,transparent calc(100% - 1px),' + col + ' 0),linear-gradient(to right,transparent calc(100% - 1px),' + col + ' 0)'; size = s + 'px ' + s + 'px'; pos = px + 'px ' + py + 'px'; }
    else if (bg === 'dots') { img = 'radial-gradient(circle,color-mix(in srgb,var(--nb-ink) 28%,transparent) 1.2px,transparent 1.7px)'; size = s + 'px ' + s + 'px'; pos = (px - s / 2) + 'px ' + (py - s / 2) + 'px'; }
    stage.style.backgroundImage = img; stage.style.backgroundSize = size; stage.style.backgroundPosition = pos;
    $('gznb-zl').textContent = Math.round(v.z * 100) + '%';
    $('gznb-bg').textContent = BGNAME[bg];
  }
  function zoomAt(nz, cx, cy) {
    var v = cur().view; nz = clamp(nz, 0.25, 3);
    var wx = (cx - v.x) / v.z, wy = (cy - v.y) / v.z; v.z = nz; v.x = cx - wx * nz; v.y = cy - wy * nz; applyView(); touch(true);
  }
  function stageCenter() { return { x: stage.clientWidth / 2, y: stage.clientHeight / 2 }; }
  function fit() {
    var n = cur(), v = n.view;
    if (!n.blocks.length) { v.x = 40; v.y = 30; v.z = 1; applyView(); touch(true); return; }
    var x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    n.blocks.forEach(function (b) { var el = els.get(b.id), h = b.type === 'img' ? b.h : (el ? el.offsetHeight : GRID); x0 = Math.min(x0, b.x); y0 = Math.min(y0, b.y); x1 = Math.max(x1, b.x + b.w); y1 = Math.max(y1, b.y + h); });
    var pad = 48, w = stage.clientWidth - pad * 2, h = stage.clientHeight - pad * 2;
    var z = clamp(Math.min(w / Math.max(1, x1 - x0), h / Math.max(1, y1 - y0)), 0.25, 1.25);
    v.z = z; v.x = pad + (w - (x1 - x0) * z) / 2 - x0 * z; v.y = pad + (h - (y1 - y0) * z) / 2 - y0 * z; applyView(); touch(true);
  }
  function toWorld(cx, cy) { var r = stage.getBoundingClientRect(), v = cur().view; return { x: (cx - r.left - v.x) / v.z, y: (cy - r.top - v.y) / v.z }; }
  function snapOn() { return S.ui.bg !== 'plain'; }

  /* ------------------------------------------------------------ blocks */
  function mkEl(b) {
    var el = document.createElement('div'); el.dataset.id = b.id;
    var isImg = b.type === 'img';
    el.innerHTML = '<div class="nbk-bar"><button type="button" class="nbk-grip" title="Drag to move">' + I.grip + '</button>' +
      (isImg ? '' : '<button type="button" data-act="mode" title="Text ⇄ Math (Ctrl+M)">∑</button>') +
      '<button type="button" data-act="dup" title="Duplicate">' + I.dup + '</button><button type="button" data-act="del" title="Delete">' + I.trash + '</button></div>' +
      '<div class="nbk-view"></div>' + (isImg ? '' : '<textarea class="nbk-ed" spellcheck="false" rows="1" aria-label="Note"></textarea><div class="nbk-prev"></div>') + '<i class="nbk-rs" title="Drag to resize"></i>';
    paintFrame(b, el); paintContent(b, el); return el;
  }
  function paintFrame(b, el) {
    el.className = 'nbk b-' + b.type + (selId === b.id ? ' sel' : '') + (editing && editing.id === b.id ? ' editing' : '');
    el.style.left = b.x + 'px'; el.style.top = b.y + 'px'; el.style.width = b.w + 'px'; el.style.height = b.type === 'img' ? b.h + 'px' : '';
    var m = el.querySelector('[data-act=mode]'); if (m) m.classList.toggle('on', b.type === 'math');
  }
  function paintContent(b, el) {
    var v = el.querySelector('.nbk-view');
    if (b.type === 'img') { if (!v.firstChild) { var im = new Image(); im.alt = 'Screenshot'; im.draggable = false; im.src = b.src; v.appendChild(im); } return; }
    v.innerHTML = b.type === 'math' ? renderMath(b.text) : renderText(b.text);
  }
  function mount(b) { var el = mkEl(b); world.appendChild(el); els.set(b.id, el); return el; }
  function renderAll() {
    els.clear(); world.textContent = ''; selId = null; editing = null;
    cur().blocks.forEach(mount); hint.classList.toggle('show', !cur().blocks.length); updateTools();
  }
  function autosize(ta) { ta.style.height = 'auto'; ta.style.height = ta.scrollHeight + 'px'; }
  function updatePreview(b, el) {
    var p = el.querySelector('.nbk-prev'); if (!p) return;
    var ta = el.querySelector('.nbk-ed'); p.innerHTML = renderMath(ta.value) || '<span style="opacity:.5;font-size:13px">Preview appears here as you type LaTeX</span>';
  }
  function flipBar(el) { var r = el.getBoundingClientRect(), s = stage.getBoundingClientRect(); if (r.top - s.top < 46) el.setAttribute('data-flip', '1'); else el.removeAttribute('data-flip'); }
  function snap() { undoS.push(cur().blocks.map(function (b) { return Object.assign({}, b); })); if (undoS.length > 60) undoS.shift(); redoS.length = 0; }
  function restore(arr) { cur().blocks = arr; renderAll(); touch(); }
  function doUndo() { if (!undoS.length) return; endEdit(); redoS.push(cur().blocks.map(function (b) { return Object.assign({}, b); })); restore(undoS.pop()); }
  function doRedo() { if (!redoS.length) return; endEdit(); undoS.push(cur().blocks.map(function (b) { return Object.assign({}, b); })); restore(redoS.pop()); }

  function select(id) {
    if (editing && editing.id !== id) endEdit();
    if (selId && selId !== id) { var o = els.get(selId); if (o) { o.classList.remove('sel'); } }
    selId = id;
    if (id) { var el = els.get(id); if (el) { el.classList.add('sel'); flipBar(el); } }
    updateTools();
  }
  function startEdit(id, isNew) {
    if (editing && editing.id === id) return;
    endEdit();
    var b = blk(id), el = els.get(id); if (!b || !el || b.type === 'img') return;
    if (!isNew) snap();
    editing = { id: id, text0: b.text, type0: b.type, isNew: !!isNew, sn: undoS.length };
    select(id); el.classList.add('editing'); flipBar(el);
    var ta = el.querySelector('.nbk-ed'); ta.value = b.text; autosize(ta); updatePreview(b, el);
    ta.focus(); ta.setSelectionRange(ta.value.length, ta.value.length); updateTools();
  }
  function endEdit() {
    if (!editing) return;
    var e = editing; editing = null;
    var b = blk(e.id), el = els.get(e.id); if (!b) { updateTools(); return; }
    if (el) el.classList.remove('editing');
    if (!b.text.trim()) {
      cur().blocks = cur().blocks.filter(function (x) { return x.id !== e.id; });
      if (el) el.remove(); els.delete(e.id); if (selId === e.id) selId = null;
      if (e.isNew && undoS.length === e.sn) undoS.pop();
      hint.classList.toggle('show', !cur().blocks.length); touch(); updateTools(); return;
    }
    if (b.text === e.text0 && b.type === e.type0 && undoS.length === e.sn) undoS.pop();
    if (el) { paintFrame(b, el); paintContent(b, el); }
    touch(); updateTools();
  }
  function createBlockAt(cx, cy, type) {
    var p = toWorld(cx, cy), y = p.y;
    if (type === 'text' && snapOn()) y = Math.floor(y / GRID) * GRID;
    var b = { id: newId(), type: type, x: Math.round(p.x), y: Math.round(y), w: type === 'math' ? 380 : 320, text: '' };
    snap(); cur().blocks.push(b); mount(b); hint.classList.remove('show'); startEdit(b.id, true);
  }
  function deleteBlock(id) {
    var n = cur(), i = n.blocks.findIndex(function (b) { return b.id === id; }); if (i < 0) return;
    if (editing && editing.id === id) editing = null;
    snap(); n.blocks.splice(i, 1); var el = els.get(id); if (el) el.remove(); els.delete(id);
    if (selId === id) selId = null; hint.classList.toggle('show', !n.blocks.length); touch(); updateTools();
  }
  function dupBlock(id) {
    var b = blk(id); if (!b) return; endEdit(); snap();
    var c = Object.assign({}, b, { id: newId(), x: b.x + GRID, y: b.y + GRID }); cur().blocks.push(c); mount(c); select(c.id); touch();
  }
  function setType(id, t) {
    var b = blk(id), el = els.get(id); if (!b || b.type === 'img' || b.type === t) return;
    if (!(editing && editing.id === id)) snap();
    b.type = t; paintFrame(b, el); paintContent(b, el);
    if (editing && editing.id === id) { var ta = el.querySelector('.nbk-ed'); autosize(ta); updatePreview(b, el); ta.focus(); }
    touch(); updateTools();
  }
  function setTool(t) {
    if (editing) { setType(editing.id, t); return; }
    tool = t; updateTools();
  }
  function updateTools() {
    if (!bar) return;
    var t = tool, b = editing ? blk(editing.id) : null;
    if (b) t = b.type;
    bar.querySelectorAll('[data-t]').forEach(function (x) { x.classList.toggle('on', x.dataset.t === t); });
  }
  function toggleMath() {
    var tid = editing ? editing.id : selId, b = tid ? blk(tid) : null;
    if (b && b.type !== 'img') setType(tid, b.type === 'math' ? 'text' : 'math'); else { tool = tool === 'math' ? 'text' : 'math'; updateTools(); }
  }

  /* ------------------------------------------------------------ symbols */
  var SYM = String.raw`\frac{a}{b} ¦ \frac{|}{}
\sqrt{x} ¦ \sqrt{|}
x^{n} ¦ ^{|}
x_{i} ¦ _{|}
\sum ¦ \sum_{i=1}^{n} |
\prod ¦ \prod_{i=1}^{n} |
\int ¦ \int_{a}^{b} | \,dx
\lim ¦ \lim_{x \to |}
\frac{\partial f}{\partial x} ¦ \frac{\partial |}{\partial x}
\nabla ¦ \nabla |
\vec{v} ¦ \vec{|}
\hat{x} ¦ \hat{|}
\bar{x} ¦ \bar{|}
\binom{n}{k} ¦ \binom{|}{}
\begin{bmatrix}a&b\\c&d\end{bmatrix} ¦ \begin{bmatrix} | & \\ & \end{bmatrix}
a=b ¦ \begin{aligned}⏎| &= \\⏎&= \end{aligned}
\left(\right) ¦ \left( | \right)
\mathbb{E}[X] ¦ \mathbb{E}[|]
\scriptstyle P(A\mid B) ¦ P(A \mid |)
\lVert x\rVert ¦ \lVert | \rVert
\scriptstyle\arg\max ¦ \arg\max_{|}
\alpha ¦ \alpha
\beta ¦ \beta
\gamma ¦ \gamma
\theta ¦ \theta
\lambda ¦ \lambda
\mu ¦ \mu
\sigma ¦ \sigma
\pi ¦ \pi
\Sigma ¦ \Sigma
\infty ¦ \infty
\leq ¦ \leq
\geq ¦ \geq
\neq ¦ \neq
\approx ¦ \approx
\rightarrow ¦ \rightarrow
\Rightarrow ¦ \Rightarrow
\in ¦ \in
\forall ¦ \forall
\exists ¦ \exists
\cup ¦ \cup
\cap ¦ \cap
\subset ¦ \subset
\cdot ¦ \cdot
\times ¦ \times
\pm ¦ \pm
\therefore ¦ \therefore `.split('\n').map(function (l) { var p = l.split(' ¦ '); return [p[0], p[1].replace(/⏎/g, '\n')]; });
  function fillPalette() {
    if (pal.dataset.done && window.katex) return; pal.textContent = '';
    SYM.forEach(function (s, i) {
      var b = document.createElement('button'); b.type = 'button'; b.dataset.i = i; b.title = s[1].replace('|', '');
      b.innerHTML = window.katex ? tex(s[0], false) : esc(s[0]); pal.appendChild(b);
    });
    if (window.katex) pal.dataset.done = 1;
  }
  function insertSym(snip) {
    if (snip.indexOf('|') < 0) snip += '|';
    var ta = editing ? els.get(editing.id).querySelector('.nbk-ed') : null;
    if (!ta) {
      var r = stage.getBoundingClientRect(), c = stageCenter();
      createBlockAt(r.left + Math.max(20, c.x - 150), r.top + c.y - 30, 'math'); ta = els.get(editing.id).querySelector('.nbk-ed');
    }
    var b = blk(editing.id), s = ta.selectionStart, e = ta.selectionEnd, sel = ta.value.slice(s, e), pre = '', post = '';
    if (b.type === 'text') { pre = '$'; post = '$'; }
    var body = sel ? snip.replace('|', sel) : snip, ci = body.indexOf('|'), out;
    if (sel) { out = pre + body.replace('|', '') + post; ta.setRangeText(out, s, e, 'end'); }
    else { out = pre + body.replace('|', '') + post; ta.setRangeText(out, s, e, 'end'); var pos = s + pre.length + ci; ta.setSelectionRange(pos, pos); }
    ta.dispatchEvent(new Event('input', { bubbles: true })); ta.focus();
  }

  /* ------------------------------------------------------------ images */
  function readImage(file) {
    return new Promise(function (res, rej) {
      var fr = new FileReader(); fr.onerror = rej;
      fr.onload = function () {
        var im = new Image(); im.onerror = rej;
        im.onload = function () {
          var w = im.naturalWidth, h = im.naturalHeight, src = fr.result, MAX = 1800;
          if (w > MAX) {
            var c = document.createElement('canvas'); c.width = MAX; c.height = Math.round(h * MAX / w);
            c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
            src = c.toDataURL('image/webp', 0.92); if (src.indexOf('data:image/webp') !== 0) src = c.toDataURL('image/png');
            w = c.width; h = c.height;
          }
          res({ src: src, w: w, h: h });
        };
        im.src = fr.result;
      };
      fr.readAsDataURL(file);
    });
  }
  function addImages(files, cx, cy) {
    var list = Array.prototype.filter.call(files, function (f) { return /^image\//.test(f.type); });
    if (!list.length) return;
    endEdit();
    var chain = Promise.resolve(), k = 0;
    list.forEach(function (f) {
      chain = chain.then(function () { return readImage(f); }).then(function (r) {
        var r0 = stage.getBoundingClientRect(), c = stageCenter();
        var p = toWorld(cx == null ? r0.left + c.x : cx, cy == null ? r0.top + c.y : cy);
        var dw = Math.min(r.w, 460), dh = Math.round(dw * r.h / r.w);
        var b = { id: newId(), type: 'img', x: Math.round(p.x - dw / 2 + k * 24), y: Math.round(p.y - dh / 2 + k * 24), w: dw, h: dh, src: r.src };
        k++; snap(); cur().blocks.push(b); mount(b); hint.classList.remove('show'); select(b.id); touch();
      }).catch(function () { setStatus('Could not read that image', true); });
    });
  }

  /* ------------------------------------------------------------ tree */
  function pathOf(id) { var a = []; while (id && id !== 'root') { a.unshift(node(id).title); id = node(id).parent; } return a; }
  function crumb() { var p = pathOf(S.current); $('gznb-crumb').textContent = p.join('  › '); }
  function countAll(id) { var n = node(id), c = n.blocks ? n.blocks.length : 0, k = 0; n.kids.forEach(function (x) { k++; var r = countAll(x); c += r[0]; k += r[1]; }); return [c, k]; }
  function renderTree() {
    side.textContent = '';
    var ul = document.createElement('ul'); ul.className = 'nbt';
    (function walk(pid, depth, into) {
      node(pid).kids.forEach(function (id) {
        var n = node(id), li = document.createElement('li'), row = document.createElement('div');
        row.className = 'nbt-row' + (id === S.current ? ' cur' : ''); row.dataset.id = id; row.style.paddingLeft = (6 + depth * 16) + 'px';
        row.innerHTML = (n.kids.length ? '<button type="button" class="nbt-car' + (n.open === false ? '' : ' open') + '" data-a="tog" title="Expand / collapse">' + I.chev + '</button>' : '<span class="nbt-car sp"></span>') +
          '<span class="nbt-ic">' + (n.kids.length ? I.stack : I.book) + '</span><span class="nbt-name"></span>' +
          '<span class="nbt-acts"><button type="button" data-a="sub" title="New sub-notebook inside this one">' + I.plus + '</button><button type="button" data-a="ren" title="Rename">' + I.pen + '</button><button type="button" data-a="del" title="Delete">' + I.trash + '</button></span>';
        row.querySelector('.nbt-name').textContent = n.title; li.appendChild(row); into.appendChild(li);
        if (n.kids.length && n.open !== false) { var sub = document.createElement('ul'); li.appendChild(sub); walk(id, depth + 1, sub); }
      });
    })('root', 0, ul);
    side.appendChild(ul);
  }
  function openNode(id) {
    if (!node(id)) return; endEdit(); select(null); undoS = []; redoS = [];
    S.current = id; renderAll(); applyView(); renderTree(); crumb(); touch(true);
  }
  function addNode(parent) {
    var n = mkNode(parent, 'Untitled'); S.nodes[n.id] = n; node(parent).kids.push(n.id); node(parent).open = true;
    openNode(n.id); rename(n.id); if (!$('gznb-side').classList.contains('show')) { /* tree hidden: still renamed on next open */ }
  }
  function rename(id) {
    var row = side.querySelector('.nbt-row[data-id="' + id + '"]'); if (!row) return;
    var nm = row.querySelector('.nbt-name'), inp = document.createElement('input'), done = false;
    inp.className = 'nbt-in'; inp.value = node(id).title; nm.replaceWith(inp); inp.focus(); inp.select();
    function fin(ok) { if (done) return; done = true; if (ok) { node(id).title = inp.value.trim() || 'Untitled'; touch(); } renderTree(); crumb(); }
    inp.onkeydown = function (e) { e.stopPropagation(); if (e.key === 'Enter') fin(true); else if (e.key === 'Escape') fin(false); };
    inp.onblur = function () { fin(true); }; inp.onclick = function (e) { e.stopPropagation(); };
  }
  function delNode(id) {
    var c = countAll(id), n = node(id), msg = 'Delete "' + n.title + '"' + (c[1] ? ' and its ' + c[1] + ' sub-notebook' + (c[1] > 1 ? 's' : '') : '') + (c[0] ? ' (' + c[0] + ' item' + (c[0] > 1 ? 's' : '') + ')' : '') + '? This can’t be undone.';
    if ((c[0] || c[1]) && !confirm(msg)) return;
    (function kill(i) { node(i).kids.slice().forEach(kill); delete S.nodes[i]; })(id);
    var par = node(n.parent), j = par.kids.indexOf(id); par.kids.splice(j, 1);
    if (!par.kids.length && par.id === 'root') { var f = mkNode('root', 'My notes'); S.nodes[f.id] = f; par.kids.push(f.id); }
    if (!node(S.current)) S.current = par.kids[Math.max(0, j - 1)] || (par.id !== 'root' ? par.id : S.nodes.root.kids[0]);
    renderAll(); applyView(); renderTree(); crumb(); touch();
  }

  /* ------------------------------------------------------------ backup */

  /* ------------------------------------------------------------ events */
  function dragWindow(fn, up) {
    function mv(e) { fn(e); }
    function end(e) { removeEventListener('pointermove', mv); removeEventListener('pointerup', end); removeEventListener('pointercancel', end); if (up) up(e); }
    addEventListener('pointermove', mv); addEventListener('pointerup', end); addEventListener('pointercancel', end);
  }
  function wire() {
    /* keep the text cursor where it is when a toolbar button is pressed */
    panel.addEventListener('mousedown', function (e) { if (e.target.closest && e.target.closest('button') && !e.target.closest('.nbt-row')) e.preventDefault(); });
    panel.addEventListener('keydown', function (e) {
      e.stopPropagation();
      var tg = e.target, inField = tg.tagName === 'TEXTAREA' || tg.tagName === 'INPUT', mod = e.ctrlKey || e.metaKey, k = e.key.toLowerCase();
      if (e.key === 'Escape') {
        if (lb.classList.contains('show')) lb.classList.remove('show');
        else if (pal.classList.contains('show')) pal.classList.remove('show');
        else if (editing) { endEdit(); stage.focus({ preventScroll: true }); }
        else if (selId) select(null);
        return;
      }
      if (mod && k === 'm') { e.preventDefault(); toggleMath(); return; }
      if (mod && e.key === 'Enter' && editing) { e.preventDefault(); endEdit(); stage.focus({ preventScroll: true }); return; }
      if (inField) return;
      if (mod && k === 'z') { e.preventDefault(); e.shiftKey ? doRedo() : doUndo(); }
      else if (mod && k === 'y') { e.preventDefault(); doRedo(); }
      else if (mod && k === 'd' && selId) { e.preventDefault(); dupBlock(selId); }
      else if ((e.key === 'Delete' || e.key === 'Backspace') && selId) { e.preventDefault(); deleteBlock(selId); }
      else if (selId && /^Arrow/.test(e.key)) {
        var b = blk(selId), d = e.shiftKey ? GRID : 4; e.preventDefault(); snap();
        if (e.key === 'ArrowLeft') b.x -= d; else if (e.key === 'ArrowRight') b.x += d; else if (e.key === 'ArrowUp') b.y -= d; else b.y += d;
        paintFrame(b, els.get(selId)); touch();
      }
    });

    /* header: drag the window */
    head.addEventListener('pointerdown', function (e) {
      if (e.target.closest('button') || S.ui.max || innerWidth <= 720) return;
      e.preventDefault();
      var sx = e.clientX, sy = e.clientY, ox = S.ui.x, oy = S.ui.y, dx = 0, dy = 0, raf = 0;
      var minX = 8 - S.ui.w + 120 - ox, maxX = innerWidth - 120 - ox, minY = -oy, maxY = innerHeight - 56 - oy;
      panel.classList.add('dragging');
      function frame() { raf = 0; panel.style.transform = 'translate3d(' + dx + 'px,' + dy + 'px,0)'; }
      dragWindow(function (ev) {
        dx = clamp(ev.clientX - sx, minX, maxX); dy = clamp(ev.clientY - sy, minY, maxY);
        if (!raf) raf = requestAnimationFrame(frame);
      }, function () {
        if (raf) cancelAnimationFrame(raf);
        S.ui.x = ox + dx; S.ui.y = oy + dy;
        panel.style.transform = ''; panel.classList.remove('dragging'); place(); touch(true);
      });
    });
    head.addEventListener('dblclick', function (e) { if (!e.target.closest('button')) { S.ui.max = !S.ui.max; place(); touch(true); } });
    panel.querySelectorAll('.nbp-r').forEach(function (h) {
      h.addEventListener('pointerdown', function (e) {
        if (S.ui.max) return; e.preventDefault(); e.stopPropagation();
        var d = h.dataset.d, u = S.ui, sx = e.clientX, sy = e.clientY, ox = u.x, oy = u.y, ow = u.w, oh = u.h, raf = 0, last = null;
        panel.classList.add('dragging');
        dragWindow(function (ev) { last = ev; if (!raf) raf = requestAnimationFrame(step); }, function () { if (raf) cancelAnimationFrame(raf); if (last) step(); panel.classList.remove('dragging'); touch(true); });
        function step() {
          raf = 0; var ev = last, dx = ev.clientX - sx, dy = ev.clientY - sy;
          if (d.indexOf('e') > -1) u.w = Math.max(MINW, ow + dx);
          if (d.indexOf('s') > -1) u.h = Math.max(MINH, oh + dy);
          if (d.indexOf('w') > -1) { var nw = Math.max(MINW, ow - dx); u.x = ox + (ow - nw); u.w = nw; }
          if (d.indexOf('n') > -1) { var nh = Math.max(MINH, oh - dy); u.y = oy + (oh - nh); u.h = nh; }
          place();
        }
      });
    });

    /* toolbar + header buttons */
    panel.addEventListener('click', function (e) {
      var t = e.target.closest && e.target.closest('[data-t]'); if (t) { setTool(t.dataset.t); return; }
      var a = e.target.closest && e.target.closest('[data-a]'); if (!a || a.closest('.nbt-row')) return;
      var c = stageCenter();
      switch (a.dataset.a) {
        case 'close': close(); break;
        case 'max': S.ui.max = !S.ui.max; place(); touch(true); break;
        case 'side': $('gznb-side').classList.toggle('show'); S.ui.side = $('gznb-side').classList.contains('show'); touch(true); break;
        case 'img': fileImg.value = ''; fileImg.click(); break;
        case 'sym': fillPalette(); pal.classList.toggle('show'); break;
        case 'bg': S.ui.bg = BGS[(BGS.indexOf(S.ui.bg) + 1) % BGS.length]; applyView(); touch(true); break;
        case 'zi': zoomAt(cur().view.z * 1.2, c.x, c.y); break;
        case 'zo': zoomAt(cur().view.z / 1.2, c.x, c.y); break;
        case 'z1': zoomAt(1, c.x, c.y); break;
        case 'fit': fit(); break;
        case 'newroot': addNode('root'); break;
      }
    });
    pal.addEventListener('click', function (e) { var b = e.target.closest('button'); if (!b) return; insertSym(SYM[+b.dataset.i][1]); });
    fileImg.addEventListener('change', function () { addImages(fileImg.files); });

    /* tree */
    $('gznb-side').addEventListener('click', function (e) {
      var row = e.target.closest('.nbt-row'); if (!row || e.target.closest('input')) return;
      var id = row.dataset.id, a = e.target.closest('[data-a]'), act = a && a.dataset.a;
      if (act === 'tog') { node(id).open = node(id).open === false; renderTree(); touch(true); return; }
      if (act === 'sub') { addNode(id); return; }
      if (act === 'ren') { rename(id); return; }
      if (act === 'del') { delNode(id); return; }
      if (id !== S.current) openNode(id);
      if ($('gznb-body').classList.contains('compact')) $('gznb-side').classList.remove('show');
    });
    $('gznb-side').addEventListener('dblclick', function (e) { var row = e.target.closest('.nbt-row'); if (row && !e.target.closest('button,input')) rename(row.dataset.id); });

    /* canvas: pan + click to type */
    stage.addEventListener('pointerdown', function (e) {
      lastPtr = { x: e.clientX, y: e.clientY };
      pal.classList.remove('show');
      if (e.target.closest('.nbk') || (e.button !== 0 && e.button !== 1)) return;
      var v = cur().view, sx = e.clientX, sy = e.clientY, ox = v.x, oy = v.y, moved = false, was = !!(editing || selId), btn = e.button;
      was = !!editing;
      stage.setPointerCapture(e.pointerId);
      function mv(ev) {
        var dx = ev.clientX - sx, dy = ev.clientY - sy;
        if (!moved && Math.hypot(dx, dy) > 4) { moved = true; stage.classList.add('panning'); }
        if (moved) { v.x = ox + dx; v.y = oy + dy; applyView(); }
      }
      function up(ev) {
        stage.removeEventListener('pointermove', mv); stage.removeEventListener('pointerup', up); stage.removeEventListener('pointercancel', up);
        stage.classList.remove('panning'); try { stage.releasePointerCapture(ev.pointerId); } catch (x) {}
        if (moved) { touch(true); return; }
        if (btn !== 0) return;
        if (was) { endEdit(); select(null); return; }
        if (selId) select(null);
        createBlockAt(ev.clientX, ev.clientY, tool);
      }
      stage.addEventListener('pointermove', mv); stage.addEventListener('pointerup', up); stage.addEventListener('pointercancel', up);
    });
    stage.addEventListener('pointermove', function (e) { lastPtr = { x: e.clientX, y: e.clientY }; });
    stage.addEventListener('wheel', function (e) {
      e.preventDefault();
      var v = cur().view, dx = e.deltaX, dy = e.deltaY; if (e.deltaMode === 1) { dx *= 16; dy *= 16; }
      if (e.ctrlKey || e.metaKey) { var r = stage.getBoundingClientRect(); zoomAt(v.z * Math.exp(-dy * 0.0022), e.clientX - r.left, e.clientY - r.top); return; }
      if (e.shiftKey && !dx) { dx = dy; dy = 0; }
      v.x -= dx; v.y -= dy; applyView(); touch(true);
    }, { passive: false });
    stage.addEventListener('dragover', function (e) { e.preventDefault(); });
    stage.addEventListener('drop', function (e) { e.preventDefault(); if (e.dataTransfer && e.dataTransfer.files.length) addImages(e.dataTransfer.files, e.clientX, e.clientY); });

    /* blocks */
    world.addEventListener('pointerdown', function (e) {
      var el = e.target.closest('.nbk'); if (!el || e.button !== 0) return;
      lastPtr = { x: e.clientX, y: e.clientY };
      var id = el.dataset.id, b = blk(id); if (!b) return;
      if (e.target.closest('.nbk-rs')) { startResize(e, el, b); return; }
      var grip = !!e.target.closest('.nbk-grip');
      if (e.target.closest('.nbk-bar') && !grip) return;
      if (e.target.closest('.nbk-ed') || e.target.closest('.nbk-prev')) return;
      if (editing && editing.id === id && !grip) return;
      e.preventDefault(); select(id); stage.focus({ preventScroll: true });
      var z = cur().view.z, sx = e.clientX, sy = e.clientY, ox = b.x, oy = b.y, moved = false;
      dragWindow(function (ev) {
        if (!moved && Math.hypot(ev.clientX - sx, ev.clientY - sy) < 4) return;
        if (!moved) { moved = true; snap(); }
        b.x = Math.round(ox + (ev.clientX - sx) / z); var ny = oy + (ev.clientY - sy) / z;
        if (b.type === 'text' && snapOn()) ny = Math.round(ny / GRID) * GRID;
        b.y = Math.round(ny); el.style.left = b.x + 'px'; el.style.top = b.y + 'px';
      }, function () { if (moved) touch(); else if (!grip && b.type !== 'img') startEdit(id); });
    });
    function startResize(e, el, b) {
      e.preventDefault(); e.stopPropagation();
      var z = cur().view.z, sx = e.clientX, ow = b.w, asp = b.type === 'img' ? b.h / b.w : 0, moved = false;
      dragWindow(function (ev) {
        if (!moved) { moved = true; snap(); }
        b.w = Math.max(asp ? 48 : 140, Math.round(ow + (ev.clientX - sx) / z)); if (asp) b.h = Math.round(b.w * asp);
        paintFrame(b, el); if (editing && editing.id === b.id) autosize(el.querySelector('.nbk-ed'));
      }, function () { if (moved) touch(); });
    }
    world.addEventListener('click', function (e) {
      var a = e.target.closest('[data-act]'); if (!a) return;
      var id = a.closest('.nbk').dataset.id, act = a.dataset.act;
      if (act === 'del') deleteBlock(id); else if (act === 'dup') dupBlock(id);
      else if (act === 'mode') { var b = blk(id); setType(id, b.type === 'math' ? 'text' : 'math'); }
    });
    world.addEventListener('dblclick', function (e) { var el = e.target.closest('.nbk.b-img'); if (el) { var b = blk(el.dataset.id), im = new Image(); im.src = b.src; lb.textContent = ''; lb.appendChild(im); lb.classList.add('show'); } });
    lb.addEventListener('click', function () { lb.classList.remove('show'); });
    world.addEventListener('input', function (e) {
      var ta = e.target; if (!ta.classList || !ta.classList.contains('nbk-ed')) return;
      var el = ta.closest('.nbk'), b = blk(el.dataset.id); if (!b) return;
      b.text = ta.value; autosize(ta); if (b.type === 'math') updatePreview(b, el); touch();
    });
    world.addEventListener('focusout', function (e) {
      var ta = e.target; if (!ta.classList || !ta.classList.contains('nbk-ed')) return;
      var id = ta.closest('.nbk').dataset.id;
      setTimeout(function () { if (editing && editing.id === id && document.activeElement !== ta) endEdit(); }, 0);
    });
  }

  /* screenshots: Ctrl+V anywhere while the notebook is open */
  document.addEventListener('paste', function (e) {
    if (!isOpen || !panel || !document.body.classList.contains('gznb-on')) return;
    var t = e.target; if (t && t.closest && !t.closest('#gznb') && /^(INPUT|TEXTAREA)$/.test(t.tagName || '')) return;
    var files = e.clipboardData && e.clipboardData.files ? Array.prototype.filter.call(e.clipboardData.files, function (f) { return /^image\//.test(f.type); }) : [];
    if (!files.length) return;
    e.preventDefault();
    var r = stage.getBoundingClientRect(), p = lastPtr && lastPtr.x >= r.left && lastPtr.x <= r.right && lastPtr.y >= r.top && lastPtr.y <= r.bottom ? lastPtr : null;
    addImages(files, p ? p.x : null, p ? p.y : null);
  }, true);

  /* ------------------------------------------------------------ open / close / where it is allowed */
  function context() {
    var b = document.body;
    if (b.classList.contains('in-session')) {
      var timed = false, mk = false;
      try { timed = typeof mode !== 'undefined' && mode === 'Timed'; mk = typeof mock !== 'undefined' && !!mock; } catch (e) {}
      return timed || mk ? '' : 'session';
    }
    var h = $('home'); return h && !h.classList.contains('hide') ? 'studio' : '';
  }
  function showPanel() {
    build();
    place(); $('gznb-body').classList.toggle('compact', S.ui.w < 640);
    var sd = $('gznb-side'); if (S.ui.side == null) S.ui.side = S.ui.w >= 640; sd.classList.toggle('show', !!S.ui.side);
    renderAll(); applyView(); renderTree(); crumb(); setStatus(dirty ? 'Saving…' : 'Saved'); updateTools();
    stage.focus({ preventScroll: true });
    if (!window.katex) addEventListener('load', function () { if (isOpen) renderAll(); }, { once: true });
  }
  var shown = false;
  function sync() {
    var c = context(); ctxNow = c;
    if (btnStudio) btnStudio.classList.toggle('gznb-hide', c !== 'studio');
    if (btnSession) btnSession.classList.toggle('gznb-hide', c !== 'session');
    var want = isOpen && !!c && !!S;
    [btnStudio, btnSession].forEach(function (b) { if (b) b.classList.toggle('on', isOpen); });
    if (want && !shown) {
      if (!panel) showPanel();
      document.body.classList.add('gznb-on'); shown = true; panel && place();
    } else if (!want && shown) { endEdit(); document.body.classList.remove('gznb-on'); shown = false; flush(); }
  }
  function open() { ready.then(function () { isOpen = true; if (!panel) { if (context()) showPanel(); } sync(); if (panel && shown) { stage.focus({ preventScroll: true }); } }); }
  function close() { isOpen = false; sync(); }
  function toggle() { if (isOpen && shown) close(); else open(); }
  document.addEventListener('keydown', function (e) {
    if (e.altKey && !e.ctrlKey && !e.metaKey && e.key.toLowerCase() === 'n' && context()) { e.preventDefault(); toggle(); }
  }, true);

  /* ------------------------------------------------------------ launch buttons */
  var btnStudio = null, btnSession = null;
  function mkBtn() {
    var b = document.createElement('button'); b.type = 'button'; b.className = 'gznb-launch gznb-hide';
    b.setAttribute('aria-label', 'Open notebook'); b.title = 'Notebook (Alt+N)'; b.innerHTML = I.book; b.addEventListener('click', toggle); return b;
  }
  function attach() {
    if (!btnStudio) btnStudio = mkBtn();
    if (!btnSession) btnSession = mkBtn();
    if (!btnStudio.isConnected) {
      var status = document.querySelector('header.topbar .status');
      if (status && status.parentNode) {
        var wrap = status.parentNode.classList && status.parentNode.classList.contains('gznb-tb') ? status.parentNode : null;
        if (!wrap) { wrap = document.createElement('span'); wrap.className = 'gznb-tb'; status.parentNode.insertBefore(wrap, status); wrap.appendChild(status); }
        wrap.insertBefore(btnStudio, status);
      }
    }
    if (!btnSession.isConnected) {
      var tm = $('gxe-timer'); if (tm && tm.parentNode) tm.parentNode.insertBefore(btnSession, tm);
    }
  }
  attach(); sync();
  var obsT = 0;
  function later() { clearTimeout(obsT); obsT = setTimeout(function () { attach(); sync(); }, 30); }
  new MutationObserver(later).observe(document.body, { attributes: true, attributeFilter: ['class'] });
  ['home', 'session'].forEach(function (id) { var el = $(id); if (el) new MutationObserver(later).observe(el, { attributes: true, attributeFilter: ['class'] }); });
  setInterval(function () { attach(); sync(); }, 700);

  window.GZNotebook = { open: open, close: close, toggle: toggle };
})();