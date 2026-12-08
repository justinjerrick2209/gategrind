/* Gate Zone end-of-set report (needs gz-core.js loaded BEFORE it).
   When you press Finish & review, a "Set report" card is added at the top of the Review list:
   - Score in marks (same rule as the app: MCQ wrong loses 1/3 of its marks, MSQ and NAT lose nothing).
   - Time by subject (needs the question clocks of gz-core.js; the clock pauses when the tab is hidden).
   - "Right but too slow": correct answers that took longer than 1.8 minutes per mark (100 marks in 180 minutes).
   - Marks left on the table: marks of wrong and skipped questions, plus marks lost to negative marking.
   - The 3 most costly mistakes, each with a "Review" link that jumps to that question below.
   Load AFTER gz-core.js:  <script src="gz-report.js"></script>     Undo: delete that line. */
(function () {
  if (window.__gzReport) return; window.__gzReport = 1;
  var GZ = window.GZ; if (!GZ || !GZ.on) return;

  var esc = GZ.esc, PACE = 108;               /* seconds allowed per mark: 180 min / 100 marks */
  var r2 = function (x) { return Math.round(x * 100) / 100; };
  var fmt = function (s) { s = Math.round(s); return s >= 3600 ? Math.floor(s / 3600) + 'h ' + Math.floor(s % 3600 / 60) + 'm' : s >= 60 ? Math.floor(s / 60) + 'm ' + (s % 60) + 's' : s + 's'; };

  function analyse(d) {
    var R = d.results, o = { got: 0, total: 0, neg: 0, wrongM: 0, skipM: 0, c: 0, w: 0, s: 0, bySub: {}, slow: [], costly: [], timed: 0 };
    R.forEach(function (r, i) {
      var m = +r.marks || 0, pen = r.result === 'bad' && r.type === 'MCQ' ? m / 3 : 0;
      o.total += m;
      var b = o.bySub[r.subject || 'Other'] = o.bySub[r.subject || 'Other'] || { name: r.subject || 'Other', secs: 0, n: 0 };
      b.secs += r.seconds || 0; b.n++; if (r.seconds) o.timed++;
      if (r.result === 'ok') { o.got += m; o.c++; if (r.seconds > PACE * m) o.slow.push({ i: i, r: r, over: r.seconds - PACE * m }); }
      else if (r.result === 'bad') { o.w++; o.neg += pen; o.wrongM += m; o.got -= pen; o.costly.push({ i: i, r: r, cost: m + pen }); }
      else if (r.result === 'skip') { o.s++; o.skipM += m; o.costly.push({ i: i, r: r, cost: m }); }
    });
    o.slow.sort(function (a, b) { return b.over - a.over; });
    o.costly.sort(function (a, b) { return b.cost - a.cost || (b.r.seconds || 0) - (a.r.seconds || 0); });
    return o;
  }
  function label(r, i) { return 'Q' + (i + 1) + ' · ' + esc(r.topic || r.subject || '') + ' · ' + r.marks + ' mark' + (r.marks > 1 ? 's' : ''); }
  function html(d, o) {
    var subs = Object.keys(o.bySub).map(function (k) { return o.bySub[k]; }).sort(function (a, b) { return b.secs - a.secs; }), max = subs.length ? Math.max(1, subs[0].secs) : 1;
    var h = '<div class="gzr-top"><div><small>Score</small><b>' + r2(o.got) + '<span> / ' + o.total + '</span></b></div><div><small>Correct</small><b>' + o.c + '</b></div><div><small>Wrong</small><b>' + o.w + '</b></div><div><small>Skipped</small><b>' + o.s + '</b></div><div><small>Time</small><b>' + fmt(d.seconds || Object.keys(o.bySub).reduce(function (a, k) { return a + o.bySub[k].secs; }, 0)) + '</b></div></div>';
    h += '<h4>Time by subject</h4>' + (o.timed ? subs.map(function (s) {
      return '<div class="gzr-row"><div class="gzr-l"><span>' + esc(s.name) + '</span><small>' + s.n + ' q · ' + fmt(s.secs) + (s.n ? ' · ' + fmt(s.secs / s.n) + ' each' : '') + '</small></div><div class="gzr-bar"><i style="width:' + Math.max(3, Math.round(100 * s.secs / max)) + '%"></i></div></div>';
    }).join('') : '<p class="gzr-n">No question times were recorded for this set.</p>');
    h += '<h4>Right but too slow</h4>' + (o.slow.length ? '<ul class="gzr-ul">' + o.slow.slice(0, 5).map(function (x) {
      return '<li><span>' + label(x.r, x.i) + '</span><small>' + fmt(x.r.seconds) + ' (pace ' + fmt(PACE * x.r.marks) + ')</small><button type="button" class="gzr-go" data-gzr="' + x.i + '">Review</button></li>';
    }).join('') + '</ul>' : '<p class="gzr-n">' + (o.timed ? 'None. Every correct answer was within the exam pace of 1.8 minutes per mark.' : 'Needs question times.') + '</p>');
    var left = o.wrongM + o.skipM;
    h += '<h4>Marks left on the table</h4><p class="gzr-n"><b>' + r2(left + o.neg) + '</b> marks: ' + r2(o.wrongM) + ' from wrong answers, ' + r2(o.skipM) + ' from skipped questions' + (o.neg ? ', plus ' + r2(o.neg) + ' lost to negative marking' : '') + '.</p>';
    h += '<h4>Most costly mistakes</h4>' + (o.costly.length ? '<ul class="gzr-ul">' + o.costly.slice(0, 3).map(function (x) {
      return '<li><span>' + label(x.r, x.i) + '</span><small>' + (x.r.result === 'skip' ? 'skipped, ' : 'wrong, ') + '−' + r2(x.cost) + ' marks</small><button type="button" class="gzr-go" data-gzr="' + x.i + '">Review</button></li>';
    }).join('') + '</ul>' : '<p class="gzr-n">No mistakes in this set.</p>');
    return h;
  }

  GZ.on('finished', function (d) {
    try {
      var list = document.getElementById('review-list'); if (!list) return;
      var old = list.querySelector('.gzr-card'); if (old) old.remove();
      var c = document.createElement('section'); c.className = 'gzr-card';
      c.innerHTML = '<h3>Set report</h3>' + html(d, analyse(d));
      var first = list.querySelector('article.item'); if (first) list.insertBefore(c, first); else list.appendChild(c);
    } catch (e) { GZ.log('report failed', e); }
  });

  document.addEventListener('click', function (e) {
    try {
      var b = e.target.closest && e.target.closest('[data-gzr]'); if (!b) return;
      var a = document.querySelectorAll('#review-list > article.item')[+b.getAttribute('data-gzr')]; if (!a) return;
      var det = a.querySelector('details'); if (det) det.open = true;
      var reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
      a.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
      a.classList.add('gzr-hit'); setTimeout(function () { a.classList.remove('gzr-hit'); }, 1800);
    } catch (x) {}
  });

  var st = document.createElement('style');
  st.textContent =
    '.gzr-card{margin:0 0 18px;padding:16px 18px;border-radius:18px;border:1px solid rgba(96,165,250,.35);background:rgba(127,127,127,.08);color:var(--ink,#eef4ff);font:400 14px/1.5 "IBM Plex Sans",system-ui,sans-serif}' +
    '.gzr-card h3{margin:0 0 10px;font:700 18px "Bricolage Grotesque","IBM Plex Sans",sans-serif}' +
    '.gzr-card h4{margin:16px 0 6px;font:600 12px "IBM Plex Mono",monospace;letter-spacing:.08em;text-transform:uppercase;color:var(--muted,#9fb4e0)}' +
    '.gzr-top{display:grid;grid-template-columns:repeat(auto-fit,minmax(86px,1fr));gap:10px}.gzr-top small{display:block;color:var(--muted,#9fb4e0);font-size:12px}.gzr-top b{font:700 22px "Bricolage Grotesque",sans-serif}.gzr-top b span{font-size:14px;color:var(--muted,#9fb4e0);font-weight:500}' +
    '.gzr-row{margin:0 0 8px}.gzr-l{display:flex;justify-content:space-between;gap:10px}.gzr-l small,.gzr-ul small{color:var(--muted,#9fb4e0);font-size:12px}' +
    '.gzr-bar{height:6px;margin-top:4px;border-radius:4px;background:rgba(127,127,127,.22);overflow:hidden}.gzr-bar i{display:block;height:100%;background:#60a5fa;border-radius:4px}' +
    '.gzr-ul{list-style:none;margin:0;padding:0}.gzr-ul li{display:grid;grid-template-columns:1fr auto auto;gap:10px;align-items:center;padding:6px 0;border-bottom:1px solid rgba(127,127,127,.2)}' +
    '.gzr-go{padding:5px 11px;border-radius:999px;border:1px solid rgba(96,165,250,.5);background:transparent;color:var(--ink,#eef4ff);cursor:pointer;font:500 12.5px "IBM Plex Sans",sans-serif}.gzr-go:hover{background:rgba(96,165,250,.2)}.gzr-go:focus-visible{outline:2px solid #60a5fa;outline-offset:2px}' +
    '.gzr-n{margin:0;color:var(--muted,#9fb4e0)}.gzr-n b{color:var(--ink,#eef4ff)}' +
    '.gzr-hit{outline:2px solid #60a5fa;outline-offset:4px;border-radius:12px}' +
    '@media (max-width:420px){.gzr-ul li{grid-template-columns:1fr auto}.gzr-ul small{grid-column:1;grid-row:2}.gzr-ul .gzr-go{grid-row:1;grid-column:2}}';
  document.head.appendChild(st);
})();