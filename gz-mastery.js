/* Gate Zone topic mastery grid (needs gz-core.js loaded BEFORE it).
   Profile gets a card "Topic mastery": every subject, and inside it every topic in your question bank as a tile.
   - Tile colour = your accuracy in that topic (red = low, green = high), from finished sets on this device.
   - The colour fades the longer it is since you last practised the topic (full strength today, faint after 60 days).
   - Grey = not practised yet.
   - Hover or focus a tile for attempts, accuracy, average time per question and the last practised date.
   - Click a tile to start a 20-question Practice set of that topic (the app's own picker, so gz-fresh weighting still applies).
   Load AFTER gz-core.js:  <script src="gz-mastery.js"></script>     Undo: delete that line. */
(function () {
  if (window.__gzMastery) return; window.__gzMastery = 1;
  var GZ = window.GZ; if (!GZ || !GZ.attempts || !GZ.startSet) return;

  var esc = GZ.esc, DAY = 864e5, FADE_DAYS = 60, SET = 20;
  var cells = [];

  function data() {
    var bank = window.QUESTION_BANK || [], subs = [], sm = {}, st = {};
    bank.forEach(function (q) {
      if (!q || !q.topic) return;
      var s = sm[q.subject]; if (!s) { s = sm[q.subject] = { name: q.subject, topics: {}, order: [] }; subs.push(s); }
      if (!s.topics[q.topic]) { s.topics[q.topic] = { subject: q.subject, topic: q.topic, total: 0, n: 0, ok: 0, bad: 0, skip: 0, secs: 0, timed: 0, last: 0 }; s.order.push(q.topic); }
      s.topics[q.topic].total++;
    });
    GZ.attempts().forEach(function (a) {
      var s = sm[a.subject], t = s && s.topics[a.topic]; if (!t || a.result === 'na') return;
      t.n++; if (a.result === 'ok') t.ok++; else if (a.result === 'bad') t.bad++; else if (a.result === 'skip') t.skip++;
      if (a.seconds > 0) { t.secs += a.seconds; t.timed++; }
      if (a.ts > t.last) t.last = a.ts;
    });
    return subs;
  }
  function fmtTime(s) { s = Math.round(s); return s >= 60 ? Math.floor(s / 60) + 'm ' + (s % 60) + 's' : s + 's'; }
  function tip(t) {
    if (!t.n) return t.topic + ': not practised yet (' + t.total + ' questions in the bank)';
    var days = Math.floor((Date.now() - t.last) / DAY);
    return t.topic + ': ' + t.n + ' attempts, ' + Math.round(100 * t.ok / t.n) + '% correct, ' + (t.timed ? 'avg ' + fmtTime(t.secs / t.timed) + ' per question, ' : '') +
      'last practised ' + (days <= 0 ? 'today' : days === 1 ? 'yesterday' : days + ' days ago');
  }
  function style(t) {
    if (!t.n) return '';
    var acc = t.ok / t.n, days = (Date.now() - t.last) / DAY, a = 0.9 - 0.6 * Math.min(1, Math.max(0, days) / FADE_DAYS);
    return 'background:hsla(' + Math.round(acc * 125) + ',65%,45%,' + a.toFixed(2) + ');border-color:hsla(' + Math.round(acc * 125) + ',70%,55%,' + Math.min(1, a + 0.1).toFixed(2) + ')';
  }
  function card() {
    var subs = data(); if (!subs.length) return null;
    cells = [];
    var body = subs.map(function (s) {
      var n = 0, ok = 0;
      s.order.forEach(function (k) { n += s.topics[k].n; ok += s.topics[k].ok; });
      return '<div class="gzms-sub"><h4>' + esc(s.name) + '<small>' + (n ? Math.round(100 * ok / n) + '% · ' + n + ' attempts' : 'not started') + '</small></h4><div class="gzms-grid">' +
        s.order.map(function (k) {
          var t = s.topics[k], i = cells.push(t) - 1;
          return '<button type="button" class="gzms-cell' + (t.n ? '' : ' none') + '" data-gzms="' + i + '" style="' + style(t) + '" title="' + esc(tip(t)) + '" aria-label="' + esc(tip(t) + '. Start a practice set') + '"><span>' + esc(t.topic) + '</span><small>' + (t.n ? Math.round(100 * t.ok / t.n) + '% · ' + t.n : t.total + ' questions') + '</small></button>';
        }).join('') + '</div></div>';
    }).join('');
    var c = document.createElement('div'); c.className = 'pg-card gzms-card';
    c.innerHTML = '<h3>Topic mastery</h3><p>Colour shows accuracy, fading shows how long since you practised, a plain tile means not practised yet. Tap a topic to start a set.</p>' + body;
    return c;
  }
  function ensure() {
    try {
      var host = document.getElementById('progress-body');
      if (!host || !host.children.length || host.querySelector('.gzms-card') || host.querySelector('.gem-load')) return;
      var c = card(); if (!c) return;
      var rst = host.querySelector('.gz-reset'); if (rst) host.insertBefore(c, rst); else host.appendChild(c);
    } catch (e) { GZ.log('mastery failed', e); }
  }

  document.addEventListener('click', function (e) {
    try {
      var b = e.target.closest && e.target.closest('[data-gzms]'); if (!b) return;
      var t = cells[+b.getAttribute('data-gzms')]; if (!t) return;
      var pool = (window.QUESTION_BANK || []).filter(function (q) { return q.subject === t.subject && q.topic === t.topic; });
      if (!pool.length) return;
      var sh = pool.slice().sort(function () { return Math.random() - 0.5; }), list = null;
      try { if (typeof rrPick === 'function') list = rrPick([sh], Math.min(SET, pool.length)); } catch (x) {}
      GZ.startSet(list && list.length ? list : sh.slice(0, SET), 'Mastery · ' + t.topic, 'Practice');
    } catch (x) { GZ.log('mastery click failed', x); }
  });

  var st = document.createElement('style');
  st.textContent =
    '.gzms-card h3{margin:0 0 4px}.gzms-card>p{margin:0 0 12px;color:var(--muted,#a19e96);font-size:13px}' +
    '.gzms-sub{margin:0 0 14px}.gzms-sub h4{margin:0 0 8px;font:600 12px "DM Mono",monospace;letter-spacing:.08em;text-transform:uppercase;color:var(--muted,#a19e96);display:flex;justify-content:space-between;gap:10px}.gzms-sub h4 small{font-weight:500;text-transform:none;letter-spacing:0}' +
    '.gzms-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(118px,1fr));gap:8px}' +
    '.gzms-cell{display:flex;flex-direction:column;gap:2px;text-align:left;padding:9px 10px;border-radius:10px;border:1px solid rgba(127,127,127,.35);color:var(--ink,#fff);cursor:pointer;font:500 12.5px/1.25 "Poppins",system-ui,sans-serif;min-height:52px}' +
    '.gzms-cell.none{background:rgba(127,127,127,.15)}.gzms-cell small{font:500 11px "DM Mono",monospace;color:var(--ink,#fff);opacity:.8}' +
    '.gzms-cell:hover{outline:2px solid #fde047}.gzms-cell:focus-visible{outline:2px solid #fde047;outline-offset:2px}' +
    '@media (max-width:420px){.gzms-grid{grid-template-columns:repeat(2,1fr)}}';
  document.head.appendChild(st);

  var pb = document.getElementById('progress-body');
  if (pb) { new MutationObserver(ensure).observe(pb, { childList: true }); ensure(); }
})();