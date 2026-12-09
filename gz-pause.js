/* Gate Zone: PAUSE PRACTICE (load AFTER gz-exam.js, gz-practice-fixes.js, gz-practice-only.js and gz-tests.js).
   In a PRACTICE set (Practice studio, Question library, Grind) the "Exit" button becomes "Pause":
     - one click saves the set exactly as it is: the questions, which one you were on, your typed / picked answers,
       the "Show answer" state and your "Flag for review" marks
     - you go straight back to where you came from, nothing is marked, nothing reaches your analysis
     - the paused set appears in the sidebar under "PAUSED". Click it to continue from the same question.
     - you can keep several paused sets. The little x on a paused set deletes it (asks you to tap twice).
   Timed tests and the full mock are untouched: they keep their "Exit" button and are never paused.
   Undo: delete the <script src="gz-pause.js"> line (and the small window.__gxeFlags block in gz-exam.js, which is harmless). */
(function () {
  if (window.__gzPause) return; window.__gzPause = 1;
  var $ = function (id) { return document.getElementById(id); };
  var KEY = 'gz-paused-practice-v1', MAX = 20;
  var isPractice = function () { try { return mode !== 'Timed' && !mock; } catch (e) { return false; } };
  var inSession = function () { return document.body.classList.contains('in-session'); };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };

  /* ---------------- storage ---------------- */
  function load() { try { var a = JSON.parse(localStorage.getItem(KEY) || '[]'); return Array.isArray(a) ? a : []; } catch (e) { return []; } }
  function store(a) { try { localStorage.setItem(KEY, JSON.stringify(a.slice(0, MAX))); return true; } catch (e) { return false; } }
  function filled(v) { return String(v == null ? '' : v).trim() !== ''; }

  function toast(msg) {
    var old = $('gzpz-toast'); if (old) old.remove();
    var d = document.createElement('div'); d.id = 'gzpz-toast'; d.textContent = msg; d.setAttribute('role', 'status');
    document.body.appendChild(d); setTimeout(function () { d.classList.add('out'); setTimeout(function () { d.remove(); }, 400); }, 3600);
  }
  function ago(t) {
    var s = Math.max(0, Math.floor((Date.now() - t) / 1000));
    if (s < 60) return 'just now'; if (s < 3600) return Math.floor(s / 60) + ' min ago';
    if (s < 86400) return Math.floor(s / 3600) + ' h ago'; var d = Math.floor(s / 86400); return d + (d === 1 ? ' day ago' : ' days ago');
  }

  /* ---------------- take a snapshot of the open practice set ---------------- */
  function snapshot() {
    try { remember(); } catch (e) {}
    var fl = {}; try { if (window.__gxeFlags) fl = JSON.parse(JSON.stringify(window.__gxeFlags.get() || {})); } catch (e) {}
    return {
      id: 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
      ids: questions.map(function (q) { return q.id; }),
      index: index,
      answers: JSON.parse(JSON.stringify(answers || {})),
      checked: JSON.parse(JSON.stringify(checked || {})),
      flags: fl,
      desc: (typeof sessionDescription === 'string' && sessionDescription) ? sessionDescription : (questions.length + ' questions'),
      origin: questions.__origin || '',
      savedAt: Date.now()
    };
  }
  function endLiveSession() {
    try { clearInterval(timer); } catch (e) {}
    try { clearSession(); } catch (e) {}
    questions = []; answers = {}; checked = {}; index = 0; seconds = 0; mock = false; limitedMessage = ''; sessionDescription = ''; activeSession = false;
    try { updateResumeUI(); } catch (e) {}
  }

  /* ---------------- PAUSE ---------------- */
  function pause(auto) {
    if (!isPractice() || !questions || !questions.length) return;
    var item = snapshot();
    var list = load(); list.unshift(item);
    if (!store(list)) { toast('Could not pause: this browser has no free storage left.'); return; }
    var o = questions.__origin;
    endLiveSession();
    if (o && window.gzGo) window.gzGo(o); else show('home');
    render();
    toast((auto === true ? 'Practice paused because you left the tab. ' : 'Practice paused. ') + 'Continue it any time from \u201CPaused\u201D in the sidebar.');
    flash(item.id);
  }

  /* ---------------- RESUME ---------------- */
  function resume(id) {
    var list = load(), item = list.filter(function (x) { return x.id === id; })[0]; if (!item) return;
    if (activeSession && questions.length) {
      if (!isPractice()) { toast('Finish or exit your running test first, then continue your paused practice.'); return; }
      /* a practice set is already open: park it in the list instead of losing it */
      var cur = snapshot(); list.unshift(cur); endLiveSession();
    }
    var byId = new Map(bank.map(function (q) { return [q.id, q]; }));
    var qs = (item.ids || []).map(function (i) { return byId.get(i); }).filter(Boolean);
    if (!qs.length) { store(load().filter(function (x) { return x.id !== id; })); render(); toast('Those questions are no longer in the bank, so the paused set was removed.'); return; }
    /* keep answer positions: the saved index points into the original id list */
    var at = item.ids[Math.min(Math.max(0, +item.index || 0), item.ids.length - 1)];
    var ix = qs.findIndex(function (q) { return q.id === at; }); if (ix < 0) ix = Math.min(Math.max(0, +item.index || 0), qs.length - 1);

    list = list.filter(function (x) { return x.id !== id; }); store(list);
    try { clearInterval(timer); } catch (e) {}
    questions = qs; questions.__origin = item.origin || '';
    answers = item.answers && typeof item.answers === 'object' ? item.answers : {};
    checked = item.checked && typeof item.checked === 'object' ? item.checked : {};
    index = ix; mode = 'Practice'; mock = false; seconds = 0; limitedMessage = '';
    sessionDescription = item.desc || (qs.length + ' questions'); startedAt = Date.now(); activeSession = true;
    try { if (window.__gxeFlags) window.__gxeFlags.set(item.flags || {}); } catch (e) {}
    try { $('session-mode').textContent = 'Practice mode'; document.querySelectorAll('.mode button').forEach(function (b) { b.classList.toggle('active', b.dataset.mode === 'Practice'); }); } catch (e) {}
    show('session'); try { updateSessionClock(); } catch (e) {}
    renderQuestion(); persistSession(); render(); sync();
  }

  /* ---------------- DELETE (two taps) ---------------- */
  function remove(id) { store(load().filter(function (x) { return x.id !== id; })); render(); }

  /* ---------------- the sidebar section ---------------- */
  var nav = document.querySelector('.sidebar .nav');
  var title = document.createElement('div'); title.className = 'side-title'; title.id = 'gzpz-title'; title.textContent = 'PAUSED'; title.hidden = true;
  var box = document.createElement('div'); box.id = 'gzpz-list'; box.hidden = true;
  if (nav && nav.parentNode) { nav.parentNode.insertBefore(box, nav.nextSibling); nav.parentNode.insertBefore(title, box); }

  function render() {
    var list = load(); title.hidden = box.hidden = !list.length;
    box.innerHTML = list.map(function (p) {
      var n = (p.ids || []).length, done = Object.keys(p.answers || {}).filter(function (k) { return filled(p.answers[k]); }).length;
      var at = Math.min((+p.index || 0) + 1, n);
      return '<div class="gzpz-item" data-id="' + esc(p.id) + '">' +
        '<button type="button" class="gzpz-go" data-act="go" title="Continue from question ' + at + '">' +
        '<span class="gzpz-ic" aria-hidden="true"><svg viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/></svg></span>' +
        '<span class="gzpz-tx"><b>' + esc(p.desc) + '</b><small>Q ' + at + '/' + n + ' \u00b7 ' + done + ' answered \u00b7 ' + ago(+p.savedAt || Date.now()) + '</small></span>' +
        '<span class="gzpz-cont" aria-hidden="true"><svg viewBox="0 0 24 24" fill="currentColor"><path d="M8 5l12 7-12 7z"/></svg></span></button>' +
        '<button type="button" class="gzpz-x" data-act="del" aria-label="Delete this paused practice" title="Delete">\u2715</button></div>';
    }).join('');
  }
  function flash(id) { var el = box.querySelector('[data-id="' + id + '"]'); if (el) { el.classList.add('new'); setTimeout(function () { el.classList.remove('new'); }, 2200); } }

  box.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-act]'); if (!b) return;
    var id = b.closest('.gzpz-item').dataset.id;
    if (b.dataset.act === 'go') { resume(id); return; }
    if (b.dataset.armed) { remove(id); return; }
    b.dataset.armed = '1'; b.classList.add('armed'); b.textContent = 'Delete?';
    setTimeout(function () { if (b.isConnected) { delete b.dataset.armed; b.classList.remove('armed'); b.textContent = '\u2715'; } }, 3000);
  });
  window.addEventListener('storage', function (e) { if (e.key === KEY) render(); });
  setInterval(function () { if (!document.hidden && load().length) render(); }, 60000);

  /* ---------------- the Pause button in the exam header ---------------- */
  function mountBtn() {
    var ex = $('gxe-exit'); if (!ex || $('gxe-pause')) return !!$('gxe-pause');
    var b = document.createElement('button'); b.type = 'button'; b.id = 'gxe-pause'; b.className = 'gxe-btn';
    b.title = 'Pause this practice set. Continue it later from the sidebar.';
    b.innerHTML = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/></svg>Pause';
    b.addEventListener('click', function () { pause(); });
    ex.parentNode.insertBefore(b, ex); return true;
  }
  /* "End practice" moves from the question-number strip into the header (where Exit was); Exit is hidden in practice sets.
     The original button stays in place (hidden) and the header copy simply clicks it, so its behaviour is unchanged. */
  function findEnd() {
    var all = document.querySelectorAll('#session button, .session button, button');
    for (var i = 0; i < all.length; i++) { if (all[i].id !== 'gxe-endproxy' && /^\s*end practice\s*$/i.test(all[i].textContent)) return all[i]; }
    return null;
  }
  function mountEnd() {
    var ex = $('gxe-exit'); if (!ex || !inSession() || !isPractice()) return;
    var end = findEnd(); if (end) end.classList.add('gz-endhide');
    if ($('gxe-endproxy')) return;
    var b = document.createElement('button'); b.type = 'button'; b.id = 'gxe-endproxy'; b.className = 'gxe-btn';
    b.textContent = 'End practice'; b.title = 'End this practice set';
    b.addEventListener('click', function () { var e = findEnd(); if (e) e.click(); });
    ex.parentNode.insertBefore(b, ex);
  }
  function sync() {
    mountBtn(); mountEnd();
    document.body.classList.toggle('gz-practicing', inSession() && isPractice());
  }
  var origRender = window.renderQuestion;
  window.renderQuestion = function () { var r = origRender.apply(this, arguments); try { sync(); } catch (e) {} return r; };
  setInterval(sync, 400);
  /* leaving this browser tab (or minimising the window) pauses a running practice set automatically */
  document.addEventListener('visibilitychange', function () {
    if (document.hidden && inSession() && isPractice() && questions && questions.length) pause(true);
  });

  /* ---------------- styles ---------------- */
  var css = document.createElement('style');
  css.textContent =
    '#active-session-banner,#nav-resume,.resume-nav{display:none !important}' +
    '#gxe-pause,#gxe-endproxy{display:none}' +
    'body.gz-practicing #gxe-exit,body.gz-practicing .gz-endhide{display:none !important}' +
    'body.gz-practicing #gxe-endproxy{display:inline-flex;align-items:center;border-color:rgba(96,165,250,.7);color:#fff;background:linear-gradient(135deg,#60a5fa,#3b82f6);font-weight:600}' +
    'body.gz-practicing #gxe-endproxy:hover{filter:brightness(1.1)}' +
    'body.gz-practicing #gxe-pause{display:inline-flex;border-color:rgba(96,165,250,.55);color:#cfe3ff;background:rgba(59,130,246,.12)}' +
    'body.gz-practicing #gxe-pause:hover{background:rgba(59,130,246,.24)}' +
    'body.gz-practicing #gxe-pause svg{width:14px;height:14px;margin-right:6px}' +
    '#gzpz-list{display:flex;flex-direction:column;gap:6px;margin:0 0 6px}' +
    '#gzpz-list[hidden],#gzpz-title[hidden]{display:none !important}' +
    '.gzpz-item{position:relative;display:flex;align-items:stretch;border:1px solid rgba(96,165,250,.32);background:rgba(59,130,246,.07);border-radius:12px;transition:border-color .2s,background .2s,box-shadow .4s}' +
    '.gzpz-item:hover{border-color:rgba(96,165,250,.7);background:rgba(59,130,246,.14)}' +
    '.gzpz-item.new{box-shadow:0 0 0 2px rgba(96,165,250,.65),0 0 22px rgba(96,165,250,.35)}' +
    '#gzpz-list button{font-family:inherit;color:inherit;cursor:pointer;background:none;border:0}' +
    '.gzpz-go{flex:1;min-width:0;display:flex;align-items:center;gap:10px;padding:9px 6px 9px 10px;text-align:left}' +
    '.gzpz-ic{flex:none;width:26px;height:26px;border-radius:8px;display:grid;place-items:center;background:rgba(96,165,250,.18);color:#7db4ff}' +
    '.gzpz-ic svg{width:13px;height:13px}' +
    '.gzpz-tx{flex:1;min-width:0;display:flex;flex-direction:column;gap:1px}' +
    '.gzpz-tx b{font:600 12.5px/1.3 "IBM Plex Sans",system-ui,sans-serif;display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden}' +
    '.gzpz-tx small{font:500 11px/1.3 "IBM Plex Sans",system-ui,sans-serif;opacity:.65}' +
    '.gzpz-cont{flex:none;width:24px;height:24px;border-radius:999px;display:grid;place-items:center;color:#7db4ff;border:1px solid rgba(96,165,250,.45)}.gzpz-cont svg{width:10px;height:10px;margin-left:1px}' +
    '.gzpz-item:hover .gzpz-cont{background:rgba(96,165,250,.2)}' +
    '.gzpz-x{flex:none;width:28px;font-size:11px !important;opacity:.45;border-radius:0 12px 12px 0 !important}' +
    '.gzpz-x:hover{opacity:1;color:#ff8a8a}' +
    '.gzpz-x.armed{width:auto;padding:0 8px;opacity:1;color:#ff8a8a;font-weight:600}' +
    '#gzpz-toast{position:fixed;left:50%;bottom:28px;transform:translateX(-50%);z-index:2147483001;max-width:min(520px,92vw);padding:12px 18px;border-radius:14px;border:1px solid rgba(96,165,250,.5);background:rgba(7,12,26,.96);color:#eef4ff;font:500 14px/1.45 "IBM Plex Sans",system-ui,sans-serif;box-shadow:0 18px 50px rgba(0,0,0,.5);transition:opacity .35s,transform .35s}' +
    '#gzpz-toast.out{opacity:0;transform:translate(-50%,10px)}' +
    '@media (prefers-reduced-motion:reduce){#gzpz-toast,.gzpz-item{transition:none}}';
  document.head.appendChild(css);

  render(); sync();
})();