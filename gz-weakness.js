/* Gate Zone weak-topic finder + assessment (additive: changes none of your existing code).
   Load LAST in the page that has the Practice studio (#home) and the pyq.js library:
       <script src="gz-weakness.js"></script>

   What it does
   1. Reads your saved answers (public.attempts in Supabase, written when a set is COMPLETED).
   2. Scores every topic: recent mistakes count more than old ones, skipped counts as half a mistake,
      and a topic needs at least 2 attempts before it can be called weak.
   3. Shows the weak topics in a panel at the top of the Practice studio and of the Review page.
   4. "Take weak-topic assessment" opens a small window: tick the topics, pick the number of questions and the mode,
      then it builds a set from those topics (questions you got wrong before first, then ones you never saw)
      and starts it like any other session. Finish it and the scores update.

   Needs: Config.js loaded on the page (window.GATEGRIND_CONFIG) and the user signed in.
   "Clear all" (two taps) empties the list: answers saved before that moment stop counting, new ones count again. "Undo clear" brings it back until you reload.
   Console helpers:  gzWeakStatus()  prints the current weak list.   gzWeakRefresh()  reloads it now. */
(function () {
  if (window.__gzWeak) return; window.__gzWeak = 1;

  var CFG = window.GATEGRIND_CONFIG || {};
  var MIN_ATTEMPTS = 2;     /* attempts needed before a topic can be called weak */
  var WEAK_AT = 0.4;        /* smoothed error score at or above this = weak */
  var SHOW_TOP = 6;         /* weak topics shown in the panel */
  var HALF_LIFE = 30;       /* days: a mistake this old counts half as much */
  var PRIOR = 0.3, PRIOR_N = 2;   /* gentle pull toward 30% so 1 unlucky answer does not flag a topic */
  var COUNTS = [10, 15, 20, 30];

  var $ = function (id) { return document.getElementById(id); };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var S = { rows: null, weak: [], qlast: {}, loading: false, error: '', at: 0, loaded: false };
  var P = { sel: null, count: 15, mode: 'Practice' };

  /* ---------- styles (same blue glass look as pyq.js) ---------- */
  var css = document.createElement('style');
  css.textContent =
    '.gzw{margin:0 0 18px;padding:18px 20px;border-radius:18px;border:1px solid rgba(59,130,246,.35);background:rgba(5,7,15,.6);-webkit-backdrop-filter:blur(10px);backdrop-filter:blur(10px);color:var(--ink,#eef4ff);font:400 14.5px/1.5 "IBM Plex Sans",system-ui,sans-serif}' +
    '.gzw-h{display:flex;flex-wrap:wrap;align-items:center;gap:10px;margin-bottom:12px}' +
    '.gzw-h h3{margin:0;font:700 18px "Bricolage Grotesque","IBM Plex Sans",sans-serif;color:inherit}' +
    '.gzw-tag{font:600 11px "IBM Plex Mono",monospace;letter-spacing:.1em;text-transform:uppercase;color:#fca5a5;border:1px solid rgba(248,113,113,.45);border-radius:999px;padding:3px 9px}' +
    '.gzw-sp{flex:1}' +
    '.gzw-sub{color:var(--muted,#9fb0d0);margin:0 0 12px;font-size:13.5px}' +
    '.gzw-list{display:grid;gap:10px;margin:0 0 14px}' +
    '.gzw-row{display:grid;grid-template-columns:1fr auto;gap:4px 14px;align-items:center;padding:10px 12px;border-radius:12px;background:rgba(255,255,255,.04);border:1px solid rgba(59,130,246,.18)}' +
    '.gzw-t{font-weight:600}.gzw-s{color:var(--muted,#9fb0d0);font-size:12.5px}' +
    '.gzw-acc{font:600 15px "IBM Plex Mono",monospace;color:#fca5a5;text-align:right}' +
    '.gzw-bar{grid-column:1/-1;height:6px;border-radius:6px;background:rgba(255,255,255,.08);overflow:hidden}' +
    '.gzw-bar i{display:block;height:100%;border-radius:6px;background:linear-gradient(90deg,#f87171,#fbbf24)}' +
    '.gzw-meta{grid-column:1/-1;color:var(--muted,#9fb0d0);font-size:12.5px}' +
    '.gzw-btn{padding:11px 18px;border-radius:12px;border:1px solid rgba(147,197,253,.45);background:linear-gradient(135deg,#2563eb,#1d4ed8);color:#fff;font:600 14.5px "IBM Plex Sans",sans-serif;cursor:pointer;box-shadow:0 10px 26px -12px rgba(37,99,235,.8)}' +
    '.gzw-btn:disabled{opacity:.4;cursor:not-allowed}' +
    '.gzw-ghost{padding:9px 14px;border-radius:10px;border:1px solid rgba(59,130,246,.35);background:rgba(255,255,255,.04);color:inherit;font:500 13px "IBM Plex Sans",sans-serif;cursor:pointer}' +
    '.gzw-good{color:#6be0a0}' +
    '.gzw-wrap{position:fixed;inset:0;z-index:99990;display:grid;place-items:center;background:rgba(3,6,14,.72);-webkit-backdrop-filter:blur(8px);backdrop-filter:blur(8px);padding:16px}' +
    '.gzw-card{width:min(520px,100%);max-height:90vh;overflow:auto;padding:24px;border-radius:20px;background:rgba(5,7,15,.96);border:1px solid rgba(59,130,246,.35);box-shadow:0 30px 90px rgba(0,0,0,.6);color:#eef4ff;font:400 14.5px/1.5 "IBM Plex Sans",system-ui,sans-serif}' +
    '.gzw-card h3{margin:0 0 4px;font:800 21px "Bricolage Grotesque","IBM Plex Sans",sans-serif}' +
    '.gzw-lbl{font:600 11px "IBM Plex Mono",monospace;letter-spacing:.1em;text-transform:uppercase;color:#9fb0d0;margin:16px 0 8px}' +
    '.gzw-opt{display:flex;align-items:center;gap:10px;padding:9px 8px;border-radius:9px;cursor:pointer}' +
    '.gzw-opt:hover{background:rgba(147,197,253,.12)}.gzw-opt input{accent-color:#60a5fa;width:16px;height:16px}' +
    '.gzw-opt span{flex:1}.gzw-opt small{color:#9fb0d0;font:500 12px "IBM Plex Mono",monospace}' +
    '.gzw-chips{display:flex;flex-wrap:wrap;gap:6px}' +
    '.gzw-chip{padding:8px 14px;border-radius:10px;border:1px solid rgba(59,130,246,.3);background:rgba(255,255,255,.05);color:#eef4ff;cursor:pointer;font:500 13px "IBM Plex Sans",sans-serif}' +
    '.gzw-chip.on{border-color:#60a5fa;background:rgba(59,130,246,.3)}' +
    '.gzw-foot{display:flex;gap:10px;margin-top:18px}.gzw-foot .gzw-btn{flex:1}' +
    '.gzw-note{color:#fca5a5;font-size:13px;margin-top:10px}';
  document.head.appendChild(css);

  /* ---------- 1. load saved answers ---------- */
  function token() {
    try {
      for (var i = 0; i < localStorage.length; i++) {
        var k = localStorage.key(i);
        if (/^sb-.*-auth-token$/.test(k)) {
          var s = JSON.parse(localStorage.getItem(k));
          var t = s && (s.access_token || (s.currentSession && s.currentSession.access_token));
          if (t) return t;
        }
      }
    } catch (e) {}
    return null;
  }
  function cls(r) {      /* 'incorrect' contains 'correct', so test it first */
    r = String(r || '').toLowerCase();
    if (/skip|unattempt|not.?attempt/.test(r)) return 'skip';
    if (/incorrect|wrong|fail/.test(r)) return 'wrong';
    if (/correct|right|pass/.test(r)) return 'right';
    return null;
  }
  function load(force) {
    if (S.loading || (!force && S.loaded && Date.now() - S.at < 5000)) return;
    var t = token();
    if (!CFG.SUPABASE_URL || !t) { S.error = 'Sign in to see your weak topics.'; S.loaded = true; render(); return; }
    S.loading = true; render();
    fetch(CFG.SUPABASE_URL + '/rest/v1/attempts?select=question_id,subject,topic,result,created_at&order=created_at.desc&limit=3000',
      { headers: { apikey: CFG.SUPABASE_ANON_KEY, Authorization: 'Bearer ' + t } })
      .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
      .then(function (rows) { S.rows = rows; S.error = ''; analyse(); })
      .catch(function (e) { S.error = 'Could not load your results (' + e.message + '). Try signing in again.'; })
      .then(function () { S.loading = false; S.loaded = true; S.at = Date.now(); render(); });
  }

  /* ---------- 2. find the weak topics ---------- */
  function analyse() {
    var now = Date.now(), T = {}, Q = {}, cut = cutoff();
    (S.rows || []).forEach(function (r) {       /* rows come newest first */
      var c = cls(r.result); if (!c || !r.topic) return;
      if (cut && new Date(r.created_at).getTime() <= cut) return;   /* cleared by the user: older answers no longer count */
      if (r.question_id && !Q[r.question_id]) Q[r.question_id] = c;
      var k = (r.subject || '') + '|' + r.topic;
      var t = T[k] || (T[k] = { subject: r.subject || '', topic: r.topic, n: 0, w: 0, e: 0, right: 0, wrong: 0, skip: 0 });
      var age = Math.max(0, (now - new Date(r.created_at).getTime()) / 864e5), w = Math.pow(0.5, age / HALF_LIFE);
      t.n++; t.w += w; t[c]++;
      if (c === 'wrong') t.e += w; else if (c === 'skip') t.e += 0.5 * w;
    });
    var out = [];
    Object.keys(T).forEach(function (k) {
      var t = T[k]; if (t.n < MIN_ATTEMPTS) return;
      t.score = (t.e + PRIOR * PRIOR_N) / (t.w + PRIOR_N);
      t.acc = Math.round(100 * t.right / t.n);
      if (t.score >= WEAK_AT && bankFor(t).length) out.push(t);
    });
    out.sort(function (a, b) { return b.score - a.score; });
    S.weak = out.slice(0, SHOW_TOP); S.qlast = Q;
  }
  function bankFor(t) {
    return (window.QUESTION_BANK || []).filter(function (q) {
      if (q.topic !== t.topic) return false;
      if (q.subject === t.subject) return true;
      try { return typeof subjectOf === 'function' && subjectOf(q) === t.subject; } catch (e) { return false; }
    });
  }

  /* ---------- clear the weak list (hides it on this device only; your saved results are not touched) ---------- */
  function cutStore() { try { if (window.GZ && GZ.store) return GZ.store('weak-cleared'); } catch (e) {} return null; }
  function cutoff() { try { var st = cutStore(); return st ? (+st.get(0) || 0) : (+localStorage.getItem('gz-weak-cleared') || 0); } catch (e) { return 0; } }
  function setCut(v) { try { var st = cutStore(); if (st) st.set(v); else localStorage.setItem('gz-weak-cleared', String(v)); } catch (e) {} try { document.dispatchEvent(new Event('gz-weak-cleared')); } catch (e) {} }
  var armT = 0;
  function clearWeak() {
    if (!S.armed) { S.armed = true; clearTimeout(armT); armT = setTimeout(function () { S.armed = false; render(); }, 4000); render(); return; }
    clearTimeout(armT); S.armed = false; S.undo = cutoff(); setCut(Date.now()); analyse(); render();
  }
  function undoClear() { if (S.undo === undefined) return; setCut(S.undo); S.undo = undefined; analyse(); render(); }
  document.addEventListener('gz-weak-cleared', function () { try { analyse(); render(); } catch (e) {} });

  /* ---------- 3. the panel ---------- */
  function panelHTML() {
    var h = '<div class="gzw-h"><h3>Your weak topics</h3>' + (S.weak.length ? '<span class="gzw-tag">needs work</span>' : '') +
      '<span class="gzw-sp"></span>' + (S.weak.length ? '<button type="button" class="gzw-ghost" data-gzw="clear">' + (S.armed ? 'Tap again to clear all' : 'Clear all') + '</button>' : (S.undo !== undefined ? '<button type="button" class="gzw-ghost" data-gzw="undo">Undo clear</button>' : '')) + '<button type="button" class="gzw-ghost" data-gzw="refresh">Refresh</button></div>';
    if (S.loading && !S.rows) return h + '<p class="gzw-sub">Checking your answers…</p>';
    if (S.error) return h + '<p class="gzw-sub">' + esc(S.error) + '</p>';
    if (!S.rows || !S.rows.length) return h + '<p class="gzw-sub">Finish a practice set and the topics you struggle with will show up here, with a short test to fix them.</p>';
    if (!S.weak.length) return h + '<p class="gzw-sub gzw-good">' + (cutoff() ? 'Weak list cleared. New mistakes from now on will build it again.' : 'No weak topics right now. Keep practising and this list will update after every completed set.') + '</p>';
    return h + '<p class="gzw-sub">Based on your mistakes, recent ones counting most. Fix these first:</p><div class="gzw-list">' +
      S.weak.map(function (t) {
        return '<div class="gzw-row"><div><div class="gzw-t">' + esc(t.topic) + '</div><div class="gzw-s">' + esc(t.subject) + '</div></div>' +
          '<div class="gzw-acc">' + t.acc + '%</div><div class="gzw-bar"><i style="width:' + Math.max(4, t.acc) + '%"></i></div>' +
          '<div class="gzw-meta">' + t.right + ' of ' + t.n + ' correct · ' + t.wrong + ' wrong' + (t.skip ? ' · ' + t.skip + ' skipped' : '') + '</div></div>';
      }).join('') + '</div><button type="button" class="gzw-btn" data-gzw="open">Take weak-topic assessment →</button>';
  }
  function render() {
    ['home', 'review'].forEach(function (id) {
      var host = $(id); if (!host) return;
      var p = host.querySelector(':scope > .gzw');
      if (!p) { p = document.createElement('section'); p.className = 'gzw'; host.insertBefore(p, host.firstChild); }
      var html = panelHTML();
      if (p.__h !== html) { p.innerHTML = html; p.__h = html; }
    });
  }

  /* ---------- 4. the assessment window ---------- */
  function openModal() {
    if (!S.weak.length) return;
    if (!P.sel) P.sel = S.weak.map(function (t) { return t.subject + '|' + t.topic; });
    closeModal();
    var w = document.createElement('div'); w.className = 'gzw-wrap'; w.id = 'gzw-modal';
    w.innerHTML = modalHTML(); document.body.appendChild(w);
    w.addEventListener('click', function (e) { if (e.target === w) closeModal(); });
  }
  function closeModal() { var m = $('gzw-modal'); if (m) m.remove(); }
  function modalHTML() {
    var avail = P.sel.length, pool = selected().reduce(function (s, t) { return s + bankFor(t).length; }, 0), n = Math.min(P.count, pool);
    return '<div class="gzw-card"><h3>Weak-topic assessment</h3><p class="gzw-sub" style="margin:0">Untick any topic you want to skip.</p>' +
      '<div class="gzw-lbl">Topics</div>' +
      S.weak.map(function (t) {
        var k = t.subject + '|' + t.topic;
        return '<label class="gzw-opt"><input type="checkbox" data-gzk="' + esc(k) + '"' + (P.sel.indexOf(k) > -1 ? ' checked' : '') + '><span>' + esc(t.topic) + '</span><small>' + t.acc + '% correct</small></label>';
      }).join('') +
      '<div class="gzw-lbl">Number of questions</div><div class="gzw-chips">' +
      COUNTS.map(function (c) { return '<button type="button" class="gzw-chip' + (P.count === c ? ' on' : '') + '" data-gzc="' + c + '">' + c + '</button>'; }).join('') + '</div>' +
      '<div class="gzw-lbl">Mode</div><div class="gzw-chips">' +
      ['Practice', 'Timed'].map(function (m) { return '<button type="button" class="gzw-chip' + (P.mode === m ? ' on' : '') + '" data-gzm="' + m + '">' + m + '</button>'; }).join('') + '</div>' +
      '<div class="gzw-foot"><button type="button" class="gzw-ghost" data-gzw="close">Cancel</button>' +
      '<button type="button" class="gzw-btn" data-gzw="start"' + (avail && pool ? '' : ' disabled') + '>Start ' + n + '-question assessment</button></div></div>';
  }
  function selected() { return S.weak.filter(function (t) { return P.sel.indexOf(t.subject + '|' + t.topic) > -1; }); }

  /* ---------- 5. build the set and start it ---------- */
  function rank(q) { var c = S.qlast[q.id]; return c === 'wrong' || c === 'skip' ? 0 : c ? 2 : 1; }   /* old mistakes, then unseen, then already-correct */
  function build(topics, n) {
    var groups = topics.map(function (t) {
      return bankFor(t).map(function (q) { return { q: q, k: rank(q) + Math.random() * 0.9 }; })
        .sort(function (a, b) { return a.k - b.k; }).map(function (x) { return x.q; });
    }), out = [], used = {};
    while (out.length < n && groups.some(function (g) { return g.length; })) {
      groups.forEach(function (g) {
        if (out.length >= n) return;
        var q; while (g.length && (!q || used[q.id])) q = g.shift();
        if (q && !used[q.id]) { used[q.id] = 1; out.push(q); }
      });
    }
    for (var i = out.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)), t = out[i]; out[i] = out[j]; out[j] = t; }
    return out;
  }
  function start() {
    var tp = selected(); if (!tp.length) return;
    var picked = build(tp, P.count); if (!picked.length) return;
    try {
      mock = false; startedAt = Date.now(); mode = P.mode;
      document.querySelectorAll('[data-mode]').forEach(function (b) { b.classList.toggle('active', b.dataset.mode === mode); });
      questions = picked; limitedMessage = ''; answers = {}; checked = {}; index = 0; seconds = 0;
      sessionDescription = picked.length + ' questions · Weak-topic assessment · ' + tp.map(function (t) { return t.topic; }).slice(0, 3).join(', ') + (tp.length > 3 ? ' +' + (tp.length - 3) : '');
      activeSession = true;
      var sm = $('session-mode'); if (sm) sm.textContent = mode === 'Timed' ? '◷ Timed mode · 00:00' : 'Practice mode';
      clearInterval(timer); closeModal(); show('session'); renderQuestion();
      persistSession(); if (mode === 'Timed') timer = setInterval(tick, 1000);
    } catch (e) {
      console.error('[gz-weakness] could not start the session', e);
      var c = document.querySelector('#gzw-modal .gzw-card');
      if (c && !c.querySelector('.gzw-note')) c.insertAdjacentHTML('beforeend', '<p class="gzw-note">Could not start the assessment on this page. Open the console (F12) and send me the red message.</p>');
    }
  }

  /* ---------- events ---------- */
  document.addEventListener('click', function (e) {
    var t = e.target; if (!t.closest) return;
    var a = t.closest('[data-gzw]'), c;
    if (a) {
      var v = a.dataset.gzw;
      if (v === 'open') openModal(); else if (v === 'close') closeModal(); else if (v === 'start') start(); else if (v === 'refresh') load(true); else if (v === 'clear') clearWeak(); else if (v === 'undo') undoClear();
      return;
    }
    var m = $('gzw-modal'); if (!m || !m.contains(t)) return;
    if ((c = t.closest('[data-gzc]'))) { P.count = +c.dataset.gzc; m.innerHTML = modalHTML(); }
    else if ((c = t.closest('[data-gzm]'))) { P.mode = c.dataset.gzm; m.innerHTML = modalHTML(); }
  });
  document.addEventListener('change', function (e) {
    var c = e.target; if (!c.dataset || !c.dataset.gzk) return;
    var k = c.dataset.gzk; P.sel = P.sel.indexOf(k) > -1 ? P.sel.filter(function (x) { return x !== k; }) : P.sel.concat([k]);
    var m = $('gzw-modal'); if (m) m.innerHTML = modalHTML();
  });

  /* ---------- refresh when pages change; a finished set is saved a moment later, so look again after it ---------- */
  function hook() {
    if (typeof window.show === 'function' && !window.show.gzw) {
      var o = window.show, n = function () {
        var r = o.apply(this, arguments), id = arguments[0];
        setTimeout(render, 0);
        if (id === 'home' || id === 'review') { load(false); setTimeout(function () { load(true); }, 2500); }
        return r;
      };
      Object.keys(o).forEach(function (k) { n[k] = o[k]; });
      n.gzw = 1; window.show = n;
    }
  }
  hook(); addEventListener('load', hook);
  setInterval(function () { if (S.loaded) render(); }, 2000);   /* puts the panel back if the page redraws itself */

  window.gzWeakRefresh = function () { load(true); };
  window.gzWeakStatus = function () { console.table(S.weak.map(function (t) { return { subject: t.subject, topic: t.topic, attempts: t.n, correct: t.right, wrong: t.wrong, skipped: t.skip, score: +t.score.toFixed(2) }; })); return S.weak; };

  render(); load(true);
})();