/* Gate Zone core (foundation for every later gz-*.js file). Additive: edits none of your existing code.
   What it gives other files
     GZ.who()                account id used in per-user localStorage keys (same rule as gz-fresh.js)
     GZ.store(name)          .get(default) .set(value) .remove()  -> localStorage key  'gz-<name>:<account>'
     GZ.on(event, fn)        events: 'shown', 'checked', 'finished'  (GZ.off(event, fn) removes)
     GZ.attempts()           local attempt log (array, oldest first): {qid, subject, topic, marks, type, result, seconds, ts, sessionId}
     GZ.q(id)                question object from the bank (or undefined)
     GZ.session()            {id, times:{qid:seconds}} for the set on screen
     GZ.log(...)             console.debug, only when localStorage 'gz-debug' is '1'
     Helpers for later files: GZ.esc, GZ.today() (local day number), GZ.startSet(list, description, 'Practice'|'Timed'),
                             GZ.slot(id, html|null) (a card on Home), GZ.modal(title, html) -> {body, close}
   Events (all handlers are wrapped in try/catch)
     'shown'    {q, index, sessionId, prev:{qid, seconds}|null}   a question appeared (not fired again when the same question re-renders after Check)
     'checked'  {q, result, seconds, sessionId}                   Check pressed and accepted ('ok' | 'bad' | 'skip' | 'na')
     'page'     {page}                                           the app moved to another page (home, session, review, library, saved, progress)
     'finished' {sessionId, mode, mock, seconds, results:[{qid, subject, topic, marks, type, result, seconds, answer}]}
   Timing: a question's clock runs only while the Session page is open AND the browser tab is visible.
   Only COMPLETED sets (Finish & review) are logged, the same rule the app uses for Supabase.
   Load AFTER gz-revision.js and BEFORE any other new gz-*.js file:  <script src="gz-core.js"></script>
   Undo: delete that line (the stored log stays on this device; files that need GZ then do nothing). */
(function () {
  if (window.__gzCore) return; window.__gzCore = 1;

  var GZ = window.GZ = window.GZ || {};
  GZ.version = 1;
  var LOG_CAP = 6000;                        /* newest attempts kept (about 1 MB) */

  var dbg = function () { try { if (localStorage.getItem('gz-debug') === '1') console.debug.apply(console, ['[gz]'].concat([].slice.call(arguments))); } catch (e) {} };
  GZ.log = dbg;

  /* ---------- account + storage ---------- */
  GZ.who = function () {
    try { if (typeof user !== 'undefined' && user && (user.id || user.email)) return String(user.id || user.email); } catch (e) {}
    try {
      for (var i = 0; i < localStorage.length; i++) {
        var k = localStorage.key(i);
        if (/^sb-.*-auth-token$/.test(k)) { var s = JSON.parse(localStorage.getItem(k)), u = s && (s.user || (s.currentSession && s.currentSession.user)); if (u && (u.id || u.email)) return String(u.id || u.email); }
      }
    } catch (e) {}
    return 'guest';
  };
  GZ.store = function (name) {
    var key = function () { return 'gz-' + name + ':' + GZ.who(); };
    return {
      key: key,
      get: function (def) { try { var v = localStorage.getItem(key()); return v == null ? def : JSON.parse(v); } catch (e) { return def; } },
      set: function (v) { try { localStorage.setItem(key(), JSON.stringify(v)); return true; } catch (e) { return false; } },
      remove: function () { try { localStorage.removeItem(key()); } catch (e) {} }
    };
  };

  /* ---------- events ---------- */
  var H = {};
  GZ.on = function (ev, fn) { if (typeof fn === 'function') (H[ev] = H[ev] || []).push(fn); };
  GZ.off = function (ev, fn) { H[ev] = (H[ev] || []).filter(function (f) { return f !== fn; }); };
  GZ.emit = function (ev, data) {
    (H[ev] || []).slice().forEach(function (fn) { try { fn(data); } catch (e) { dbg('handler failed', ev, e); } });
  };

  /* ---------- question lookup ---------- */
  var qmap = null, qlen = -1;
  GZ.q = function (id) {
    try {
      var b = window.QUESTION_BANK || [];
      if (!qmap || qlen !== b.length) { qmap = {}; b.forEach(function (q) { qmap[q.id] = q; }); qlen = b.length; }
      return qmap[id];
    } catch (e) { return undefined; }
  };

  /* ---------- attempt log ---------- */
  var logStore = GZ.store('attempts'), cacheKey = null, cache = [];
  GZ.attempts = function () {
    var k = logStore.key();
    if (k !== cacheKey) { cacheKey = k; var v = logStore.get([]); cache = Array.isArray(v) ? v : []; }
    return cache;
  };
  function addAttempts(rows) {
    var a = GZ.attempts().concat(rows);
    if (a.length > LOG_CAP) a = a.slice(a.length - LOG_CAP);
    cache = a;
    if (!logStore.set(a)) { cache = a.slice(Math.floor(a.length / 2)); logStore.set(cache); }   /* storage full: drop the older half */
  }

  /* ---------- session identity + per-question timing ---------- */
  var S = { sid: null, ref: null, sig: '', times: {}, cur: null, since: 0, finishedSid: null };
  var tStore = GZ.store('active-times');
  var rid = function () { return Math.random().toString(36).slice(2, 8); };

  function qsNow() { try { return typeof questions !== 'undefined' && questions && questions.length ? questions : null; } catch (e) { return null; } }
  function curIndex() { try { return typeof index !== 'undefined' ? index : 0; } catch (e) { return 0; } }
  function onSessionPage() { try { return typeof currentPage !== 'undefined' && currentPage === 'session'; } catch (e) { return false; } }
  function running() { return onSessionPage() && !document.hidden; }

  function flush() {                         /* add the running interval to the current question */
    if (S.cur && S.since) { S.times[S.cur] = (S.times[S.cur] || 0) + (Date.now() - S.since) / 1000; }
    S.since = 0;
  }
  function resume() { if (S.cur && !S.since && running()) S.since = Date.now(); }
  function saveTimes() { try { tStore.set({ sid: S.sid, times: S.times }); } catch (e) {} }

  function syncSession() {                   /* a new set (or a resumed one) replaces the previous */
    var qs = qsNow(); if (!qs) return;
    if (qs === S.ref) return;
    S.ref = qs;
    var sig = qs.map(function (q) { return q.id; }).join(',');
    var sa; try { sa = typeof startedAt !== 'undefined' && startedAt ? String(startedAt) : ''; } catch (e) { sa = ''; }
    S.sid = sa ? sa + '-' + qs.length : 'n' + Date.now().toString(36) + rid();
    S.times = {}; S.cur = null; S.since = 0; S.sig = sig;
    var old = tStore.get(null);              /* resumed after a reload: keep the earlier times */
    if (old && old.sid === S.sid && old.times) S.times = old.times;
  }

  function wrap(name, make) {
    try {
      var f = window[name];
      if (typeof f !== 'function' || f.gzx) return;
      var w = make(f); w.gzx = 1; window[name] = w;
    } catch (e) { dbg('wrap failed', name, e); }
  }

  /* renderQuestion: start timing the question that is on screen */
  wrap('renderQuestion', function (orig) {
    return function () {
      var r = orig.apply(this, arguments);
      try {
        syncSession();
        var qs = qsNow(), q = qs && qs[curIndex()];
        if (q && q.id !== S.cur) {
          flush();
          var prev = S.cur ? { qid: S.cur, seconds: Math.round(S.times[S.cur] || 0) } : null;
          S.cur = q.id; resume(); saveTimes();
          GZ.emit('shown', { q: q, index: curIndex(), sessionId: S.sid, prev: prev });
        } else if (q) resume();
      } catch (e) { dbg('shown failed', e); }
      return r;
    };
  });

  /* checkAnswer: announce only a real new check */
  wrap('checkAnswer', function (orig) {
    return function () {
      var q, was;
      try { var qs = qsNow(); q = qs && qs[curIndex()]; was = q && typeof checked !== 'undefined' && checked[q.id]; } catch (e) {}
      var r = orig.apply(this, arguments);
      try {
        if (q && !was && typeof checked !== 'undefined' && checked[q.id]) {
          flush(); resume();
          GZ.emit('checked', { q: q, result: grade(q), seconds: Math.round(S.times[q.id] || 0), sessionId: S.sid });
        }
      } catch (e) { dbg('checked failed', e); }
      return r;
    };
  });

  /* finish: capture results before the app clears anything, log them, announce afterwards */
  wrap('finish', function (orig) {
    return function () {
      var snap = null;
      try {
        var qs = qsNow();
        if (qs) {
          syncSession(); flush();
          snap = {
            sessionId: S.sid, mode: typeof mode !== 'undefined' ? mode : '', mock: typeof mock !== 'undefined' ? !!mock : false,
            seconds: typeof seconds !== 'undefined' ? seconds : 0, hasAnswers: typeof answers !== 'undefined' && Object.keys(answers).length > 0,
            results: qs.map(function (q) {
              return { qid: q.id, subject: q.subject || '', topic: q.topic || '', marks: +q.marks || 0, type: norm(q), result: grade(q), seconds: Math.round(S.times[q.id] || 0), answer: String(answers[q.id] == null ? '' : answers[q.id]) };
            })
          };
        }
      } catch (e) { snap = null; dbg('finish capture failed', e); }
      var r = orig.apply(this, arguments);
      try {
        if (snap && snap.hasAnswers && snap.sessionId !== S.finishedSid) {   /* same rule as recordSession; a second click is ignored */
          S.finishedSid = snap.sessionId;
          var ts = Date.now();
          addAttempts(snap.results.map(function (x) { return { qid: x.qid, subject: x.subject, topic: x.topic, marks: x.marks, type: x.type, result: x.result, seconds: x.seconds, ts: ts, sessionId: snap.sessionId }; }));
          GZ.emit('finished', snap);
          tStore.remove(); S.ref = null; S.cur = null; S.times = {};
        }
      } catch (e) { dbg('finished failed', e); }
      return r;
    };
  });

  /* show(): pause the clock when the Session page is left, continue when it is opened again */
  wrap('show', function (orig) {
    return function () {
      var r = orig.apply(this, arguments);
      try { if (onSessionPage()) resume(); else { flush(); if (S.cur) saveTimes(); } } catch (e) {}
      try { GZ.emit('page', { page: typeof currentPage !== 'undefined' ? currentPage : '' }); } catch (e) {}
      return r;
    };
  });

  document.addEventListener('visibilitychange', function () {
    try { if (document.hidden) { flush(); if (S.cur) saveTimes(); } else resume(); } catch (e) {}
  });
  addEventListener('pagehide', function () { try { flush(); if (S.cur) saveTimes(); } catch (e) {} });

  GZ.session = function () {
    var t = {}; Object.keys(S.times).forEach(function (k) { t[k] = Math.round(S.times[k]); });
    if (S.cur && S.since) t[S.cur] = Math.round((S.times[S.cur] || 0) + (Date.now() - S.since) / 1000);
    return { id: S.sid, times: t };
  };

  /* ---------- shared helpers for the other gz-*.js files ---------- */
  GZ.esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  GZ.today = function () { var d = new Date(); return Math.floor((d.getTime() - d.getTimezoneOffset() * 6e4) / 864e5); };   /* local day number */
  GZ.dayToDate = function (n) { return new Date(n * 864e5 + new Date().getTimezoneOffset() * 6e4); };

  /* GZ.startSet(list, description, mode): start any custom set exactly like pyq.js does. Returns true when started. */
  GZ.startSet = function (list, desc, md) {
    try {
      if (!list || !list.length) return false;
      mock = false; startedAt = Date.now(); mode = md === 'Timed' ? 'Timed' : 'Practice';
      document.querySelectorAll('[data-mode]').forEach(function (b) { b.classList.toggle('active', b.dataset.mode === mode); });
      questions = list.slice(); limitedMessage = ''; answers = {}; checked = {}; index = 0; seconds = 0;
      sessionDescription = questions.length + ' questions · ' + (desc || 'Custom set');
      activeSession = true;
      var sm = document.getElementById('session-mode'); if (sm) sm.textContent = mode === 'Timed' ? '◷ Timed mode · 00:00' : 'Practice mode';
      clearInterval(timer); show('session'); renderQuestion();
      persistSession(); if (mode === 'Timed') timer = setInterval(tick, 1000);
      return true;
    } catch (e) { dbg('startSet failed', e); return false; }
  };

  /* shared look for cards and windows */
  var css = document.createElement('style');
  css.textContent =
    '#gz-home-slot{display:grid;gap:14px;margin:0 0 18px}#gz-home-slot:empty{display:none}' +
    '.gz-card{padding:16px 18px;border-radius:18px;border:1px solid rgba(96,165,250,.35);background:rgba(127,127,127,.08);color:var(--ink,#eef4ff);font:400 14.5px/1.5 "IBM Plex Sans",system-ui,sans-serif}' +
    '.gz-card h3{margin:0 0 4px;font:700 18px "Bricolage Grotesque","IBM Plex Sans",sans-serif;color:inherit}' +
    '.gz-card p{margin:0 0 10px;color:var(--muted,#9fb4e0)}' +
    '.gz-row{display:flex;flex-wrap:wrap;gap:10px;align-items:center}.gz-sp{flex:1}' +
    '.gz-btn{padding:10px 16px;border-radius:12px;border:1px solid #60a5fa;background:#2563eb;color:#fff;font:600 14px "IBM Plex Sans",system-ui,sans-serif;cursor:pointer}' +
    '.gz-btn:hover{background:#1d4ed8}.gz-btn.alt{background:transparent;color:var(--ink,#eef4ff)}.gz-btn.alt:hover{background:rgba(96,165,250,.15)}.gz-btn:disabled{opacity:.5;cursor:default}' +
    '.gz-btn:focus-visible,.gz-chip:focus-visible{outline:2px solid #60a5fa;outline-offset:2px}' +
    '.gz-chip{padding:7px 12px;border-radius:999px;border:1px solid rgba(96,165,250,.4);background:rgba(127,127,127,.08);color:var(--ink,#eef4ff);font:500 13px "IBM Plex Sans",system-ui,sans-serif;cursor:pointer}' +
    '.gz-chip.on{background:rgba(37,99,235,.35);border-color:#60a5fa;font-weight:600}' +
    '.gz-wrap{position:fixed;inset:0;z-index:2147483000;display:flex;align-items:center;justify-content:center;padding:14px;background:rgba(0,0,0,.6)}' +
    '.gz-modal{width:min(560px,100%);max-height:88vh;overflow:auto;padding:20px;border-radius:18px;border:1px solid rgba(96,165,250,.4);background:var(--panel,#0b1220);color:var(--ink,#eef4ff);font:400 14.5px/1.5 "IBM Plex Sans",system-ui,sans-serif}' +
    '.gz-modal h3{margin:0 0 10px;font:700 19px "Bricolage Grotesque","IBM Plex Sans",sans-serif}' +
    '.gz-note{font-size:12.5px;color:var(--muted,#9fb4e0)}' +
    '@media (prefers-reduced-motion:reduce){.gz-btn,.gz-chip{transition:none}}' +
    '@media (max-width:420px){.gz-card{padding:14px}.gz-btn{padding:10px 12px}}';
  document.head.appendChild(css);

  /* GZ.slot(id, html|null, onBuild): one card on the Home page (inside #gz-home-slot). null removes it. Returns the element. */
  GZ.slot = function (id, html) {
    try {
      var home = document.getElementById('home'); if (!home) return null;
      var host = document.getElementById('gz-home-slot');
      if (!host) {
        host = document.createElement('div'); host.id = 'gz-home-slot';
        var ref = document.getElementById('active-session-banner');
        if (ref && ref.parentNode === home) ref.insertAdjacentElement('afterend', host); else home.insertBefore(host, home.children[3] || null);
      }
      var el = host.querySelector('[data-gz-slot="' + id + '"]');
      if (html == null) { if (el) el.remove(); return null; }
      if (!el) { el = document.createElement('section'); el.className = 'gz-card'; el.setAttribute('data-gz-slot', id); host.appendChild(el); }
      if (el.__h !== html) { el.innerHTML = html; el.__h = html; }
      return el;
    } catch (e) { dbg('slot failed', e); return null; }
  };

  /* GZ.modal(title, bodyHTML): returns {el, body, close}. Esc, the backdrop and Close all dismiss it. */
  GZ.modal = function (title, bodyHTML) {
    var w = document.createElement('div'); w.className = 'gz-wrap';
    w.innerHTML = '<div class="gz-modal" role="dialog" aria-modal="true" aria-label="' + GZ.esc(title) + '"><h3>' + GZ.esc(title) + '</h3><div class="gz-body">' + bodyHTML + '</div><div class="gz-row" style="margin-top:14px"><span class="gz-sp"></span><button type="button" class="gz-btn alt" data-gz-close>Close</button></div></div>';
    var prevFocus = document.activeElement;
    var close = function () { document.removeEventListener('keydown', onKey, true); w.remove(); try { prevFocus && prevFocus.focus && prevFocus.focus(); } catch (e) {} };
    var onKey = function (e) { if (e.key === 'Escape') { e.stopPropagation(); close(); } };
    w.addEventListener('click', function (e) { if (e.target === w || (e.target.closest && e.target.closest('[data-gz-close]'))) close(); });
    document.addEventListener('keydown', onKey, true);
    document.body.appendChild(w);
    var b = w.querySelector('[data-gz-close]'); if (b) b.focus();
    return { el: w, body: w.querySelector('.gz-body'), close: close };
  };

  /* a set already on screen when this file loads (e.g. resumed from a reload) */
  try { if (onSessionPage() && qsNow()) window.renderQuestion(); } catch (e) {}
})();