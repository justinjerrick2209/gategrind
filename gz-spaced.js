/* Gate Zone spaced revision (needs gz-core.js loaded BEFORE it).
   - When you finish a set, every WRONG or SKIPPED question joins a schedule and comes back after 1 day.
   - Revising it right moves it up an interval: 1 -> 3 -> 7 -> 21 days, then it leaves the schedule (learned).
     Revising it wrong (or skipping it) puts it back to 1 day.
   - Home gets a card "Revise mistakes: N due today" that starts a Practice set of the due questions (max 30, oldest first),
     and a list with the next due date of every scheduled question, each with a Remove button.
   - Stored on this device, per account (localStorage 'gz-spaced:<account>'). Other files can read GZ.spaced.due() / GZ.spaced.all().
   Load AFTER gz-core.js:  <script src="gz-spaced.js"></script>     Undo: delete that line (the schedule stays stored). */
(function () {
  if (window.__gzSpaced) return; window.__gzSpaced = 1;
  var GZ = window.GZ; if (!GZ || !GZ.store || !GZ.on || !GZ.slot) return;

  var STEPS = [1, 3, 7, 21], MAXSET = 30;
  var store = GZ.store('spaced'), esc = GZ.esc;
  var all = function () { var m = store.get({}); return m && typeof m === 'object' ? m : {}; };
  function dueList(day) {
    var m = all(), d = day == null ? GZ.today() : day;
    return Object.keys(m).filter(function (id) { return m[id].due <= d && GZ.q(id); }).sort(function (a, b) { return m[a].due - m[b].due; });
  }
  GZ.spaced = { all: all, due: function () { return dueList(); }, steps: STEPS };

  function label(day) {
    var t = GZ.today(); if (day <= t) return 'Due today'; if (day === t + 1) return 'Tomorrow';
    return GZ.dayToDate(day).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
  }

  /* ---------- schedule updates ---------- */
  GZ.on('finished', function (d) {
    var m = all(), t = GZ.today(), changed = false;
    d.results.forEach(function (r) {
      var e = m[r.qid];
      if (r.result === 'bad' || r.result === 'skip') { m[r.qid] = { step: 0, due: t + STEPS[0] }; changed = true; }
      else if (r.result === 'ok' && e) {
        var s = (e.step || 0) + 1;
        if (s >= STEPS.length) delete m[r.qid]; else m[r.qid] = { step: s, due: t + STEPS[s] };
        changed = true;
      }
    });
    if (changed) store.set(m);
    refresh();
  });

  /* ---------- Home card ---------- */
  function refresh() {
    try {
      var m = all(), ids = Object.keys(m).filter(function (id) { return GZ.q(id); });
      if (!ids.length) { GZ.slot('spaced', null); return; }
      var due = dueList().length, next = ids.reduce(function (a, id) { return Math.min(a, m[id].due); }, 1e9);
      var h;
      if (due) {
        h = '<h3>Revise mistakes: ' + due + ' due today</h3><p>Questions you got wrong or skipped, coming back on a 1, 3, 7 and 21 day schedule. ' + ids.length + ' in the schedule.</p>' +
          '<div class="gz-row"><button type="button" class="gz-btn" data-gzsp="start">Revise ' + Math.min(due, MAXSET) + ' now</button><button type="button" class="gz-btn alt" data-gzsp="list">View schedule</button></div>';
      } else {
        h = '<h3>Revise mistakes: nothing due today</h3><p>Next review ' + esc(label(next).toLowerCase()) + '. ' + ids.length + ' question' + (ids.length > 1 ? 's' : '') + ' in the schedule.</p>' +
          '<div class="gz-row"><button type="button" class="gz-btn alt" data-gzsp="list">View schedule</button></div>';
      }
      GZ.slot('spaced', h);
    } catch (e) { GZ.log('spaced refresh failed', e); }
  }

  function startRevision() {
    var list = dueList().slice(0, MAXSET).map(GZ.q).filter(Boolean);
    for (var i = list.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)), t = list[i]; list[i] = list[j]; list[j] = t; }
    GZ.startSet(list, 'Revise mistakes · due today', 'Practice');
  }

  /* ---------- schedule list ---------- */
  var modal = null;
  function listHTML() {
    var m = all(), ids = Object.keys(m).filter(function (id) { return GZ.q(id); }).sort(function (a, b) { return m[a].due - m[b].due || (a < b ? -1 : 1); });
    if (!ids.length) return '<p class="gz-note">Nothing scheduled. Wrong or skipped questions from finished sets appear here.</p>';
    return '<ul class="gzsp-list">' + ids.map(function (id) {
      var q = GZ.q(id), e = m[id];
      return '<li><div><b>' + esc(q.topic || 'Topic') + '</b><small>' + esc(q.subject || '') + ' · ' + (+q.marks || 0) + ' mark' + (q.marks > 1 ? 's' : '') + ' · ' + esc(id) + '</small></div>' +
        '<span class="gzsp-due' + (e.due <= GZ.today() ? ' now' : '') + '">' + esc(label(e.due)) + '</span>' +
        '<button type="button" class="gz-chip" data-gzsp="rm" data-id="' + esc(id) + '" aria-label="Remove ' + esc(id) + ' from the schedule">Remove</button></li>';
    }).join('') + '</ul>';
  }
  function openList() {
    if (modal && modal.el.isConnected) modal.close();
    modal = GZ.modal('Mistake schedule', listHTML());
  }

  document.addEventListener('click', function (e) {
    try {
      var b = e.target.closest && e.target.closest('[data-gzsp]'); if (!b) return;
      var a = b.getAttribute('data-gzsp');
      if (a === 'start') startRevision();
      else if (a === 'list') openList();
      else if (a === 'rm') {
        var m = all(); delete m[b.getAttribute('data-id')]; store.set(m);
        if (modal && modal.el.isConnected) modal.body.innerHTML = listHTML();
        refresh();
      }
    } catch (x) { GZ.log('spaced click failed', x); }
  });

  GZ.on('page', function (d) { if (d.page === 'home') refresh(); });

  var st = document.createElement('style');
  st.textContent =
    '.gzsp-list{list-style:none;margin:0;padding:0;display:grid;gap:8px}' +
    '.gzsp-list li{display:grid;grid-template-columns:1fr auto auto;gap:10px;align-items:center;padding:8px 0;border-bottom:1px solid rgba(127,127,127,.2)}' +
    '.gzsp-list small{display:block;color:var(--muted,#9fb4e0);font-size:12px;word-break:break-all}' +
    '.gzsp-due{font:600 12px "IBM Plex Mono",monospace;color:var(--muted,#9fb4e0);white-space:nowrap}.gzsp-due.now{color:#60a5fa}' +
    '@media (max-width:420px){.gzsp-list li{grid-template-columns:1fr auto}.gzsp-due{grid-column:1;grid-row:2}}';
  document.head.appendChild(st);

  refresh();
})();