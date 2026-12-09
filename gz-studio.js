/* Gate Zone studio layout (additive; changes none of your existing code).
   Practice studio
     - two columns on wide screens: the builder takes the wide column, the right column holds the full mock paper, a "Last 7 days"
       chart, your question bank and the marking scheme. On narrow screens everything stacks.
     - a strip under the heading with today's questions, 7-day accuracy, your streak and how much of the bank you have seen
       (from finished sets on this device).
     - "Your practice set" rows are one tidy line each (subject, topics, questions, Edit, Remove) instead of the scattered layout.
     - the subject tiles fill the width they are given.
   Scrolling
     - the page ends where its content ends: the extra 76px padding under every page, the forced 70vh height of Profile, and anything
       that spilled outside the app frame (decorative glyphs, animated cards) no longer add empty scroll length.
   Load AFTER gz-grind.js (last in practice.html):  <script src="gz-studio.js"></script>     Undo: delete that line. */
(function () {
  if (window.__gzStudio) return; window.__gzStudio = 1;
  var $ = function (id) { return document.getElementById(id); };
  var home = $('home'); if (!home) return;

  /* ------------------------------------------------------------------ look */
  var css = document.createElement('style');
  css.textContent = [
    /* ---- scrolling stops where the content stops ---- */
    'html{overscroll-behavior-y:none}',
    'html:root body{padding-bottom:0 !important;min-height:0 !important}',
    'html:root body .content{padding-bottom:26px !important}',
    'html:root body .app{overflow:clip}',
    'html:root body #progress-body{min-height:40vh !important}',
    'html:root body .footer{margin-top:26px !important;padding-right:72px}',

    /* ---- wider canvas for the studio and Grind ---- */
    'body[data-gz-page="home"] .content,body[data-gz-page="grind"] .content{max-width:1480px}',
    'body[data-gz-page="home"].side-hidden .content,body[data-gz-page="grind"].side-hidden .content{max-width:1640px}',
    '#home{max-width:none !important}',

    /* ---- heading ---- */
    'html:root body #home .intro{margin-bottom:14px !important;display:flex;flex-wrap:wrap;gap:6px 24px;align-items:flex-end;justify-content:space-between}',

    /* ---- strip under the heading: one ledger, four cells ---- */
    '#gz-stats{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));margin:0 0 18px;border:1px solid var(--line);border-radius:26px 26px 26px 8px;background:rgba(5,7,15,.62);overflow:hidden}',
    '#gz-stats>div{padding:14px 20px 13px;border-left:1px solid var(--line);min-width:0}#gz-stats>div:first-child{border-left:0}',
    '#gz-stats small{display:block;font-size:12.5px;color:var(--muted)}',
    '#gz-stats b{display:block;margin:2px 0 1px;font:700 30px/1.1 "Fraunces",Georgia,serif;color:var(--ink);letter-spacing:-.01em}',
    '#gz-stats span{display:block;font-size:12.5px;color:var(--muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
    '@media(max-width:820px){#gz-stats{grid-template-columns:repeat(2,minmax(0,1fr))}#gz-stats>div:nth-child(3){border-left:0}#gz-stats>div:nth-child(n+3){border-top:1px solid var(--line)}}',

    /* ---- two columns ---- */
    '#gz-rail{display:grid;gap:18px;align-content:start;min-width:0}',
    '#gz-rail>*{margin:0 !important;width:auto !important;max-width:none !important}',
    '#gz-rail .lower{display:grid !important;grid-template-columns:1fr !important;gap:18px !important}',
    '#gz-rail .quick-mix{display:grid !important;grid-template-columns:1fr !important;gap:14px !important;border-radius:34px 34px 34px 10px !important;padding:22px !important}',
    '#gz-rail .quick-mix h2{font-size:23px !important}',
    '#gz-rail .quick-mix p{font-size:13.5px !important}',
    '#gz-rail .quick-actions{display:block !important}#gz-rail .quick-actions button{width:100%}',
    '@media(min-width:1180px){',
    '  #home{display:grid;grid-template-columns:minmax(0,1fr) clamp(300px,27vw,390px);column-gap:26px;align-items:start}',
    '  #home>*{grid-column:1/-1}',
    '  #home>.builder{grid-column:1}',
    '  #home>#gz-rail{grid-column:2}',
    '}',
    '@media(max-width:1179px){#gz-rail{margin-top:18px}}',
    '#home>.builder{margin-bottom:0 !important}',
    '#home .builder .subjects{grid-template-columns:repeat(auto-fill,minmax(200px,1fr)) !important}',

    /* ---- last 7 days ---- */
    '.gz-wk{padding:18px 20px 16px;border:1px solid var(--line);border-radius:26px 26px 26px 8px;background:rgba(5,7,15,.62)}',
    '.gz-wk h3{margin:0 0 2px;font:700 18px "Fraunces",Georgia,serif;color:var(--ink)}',
    '.gz-wk>p{margin:0 0 14px;font-size:13px;color:var(--muted)}',
    '.gz-wk-bars{display:grid;grid-template-columns:repeat(7,1fr);gap:8px;align-items:end;height:112px}',
    '.gz-wk-bars div{display:grid;grid-template-rows:1fr auto;gap:6px;height:100%;text-align:center;min-width:0}',
    '.gz-wk-bars i{display:block;align-self:end;width:100%;min-height:3px;border-radius:8px 8px 3px 3px;background:rgba(127,147,196,.28);height:var(--h)}',
    '.gz-wk-bars .on i{background:linear-gradient(180deg,#93c5fd,#2563eb)}',
    '.gz-wk-bars .now i{box-shadow:0 0 0 1px #93c5fd,0 0 16px rgba(96,165,250,.55)}',
    '.gz-wk-bars span{font-size:11.5px;color:var(--muted)}',
    '.gz-wk-bars .now span{color:#93c5fd;font-weight:600}',

    /* ---- generate button: never squeezed or clipped, whatever the zoom / window size ---- */
    'html:root body .builder .launch{flex-wrap:wrap !important;align-items:center !important;gap:14px 18px !important}',
    'html:root body .builder .launch>div{flex:1 1 280px;min-width:0}',
    'html:root body .builder #start{flex:0 0 auto !important;width:auto !important;min-width:max-content;max-width:100%;white-space:nowrap !important;overflow:hidden !important;padding:14px 28px !important}',
    'html:root body .builder #start::before{display:none !important;content:none !important}',
    'html:root body .builder #start::after{flex:0 0 auto}',
    '@media(max-width:700px){html:root body .builder .launch{flex-direction:column !important;align-items:stretch !important}html:root body .builder #start{width:100% !important;justify-content:center}}',

    /* ---- "Your practice set" rows ---- */
    'html:root body .gzw-row{display:grid !important;grid-template-columns:auto minmax(0,1fr) auto auto auto;align-items:center;gap:6px 14px;text-align:left !important}',
    'html:root body .gzw-row .nm{text-align:left !important;min-width:0}',
    'html:root body .gzw-row .q{text-align:right}',
    'html:root body .gzw-row .ico{width:38px;height:38px;font-size:17px}',
    '@media(max-width:620px){html:root body .gzw-row{grid-template-columns:auto minmax(0,1fr) auto}html:root body .gzw-row .q{grid-column:2;text-align:left}html:root body .gzw-row button{grid-row:3}}'
  ].join('\n');
  document.head.appendChild(css);

  /* ------------------------------------------------------------------ numbers from finished sets on this device */
  var GZ = window.GZ;
  function dayOf(ts) { var d = new Date(ts); return Math.floor((ts - d.getTimezoneOffset() * 6e4) / 864e5); }
  var fmt = function (n) { return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ','); };
  function stats() {
    var A = GZ && GZ.attempts ? GZ.attempts() : [], today = GZ && GZ.today ? GZ.today() : dayOf(Date.now());
    var byDay = {}, seen = {}, t = { n: 0, ok: 0 }, w = { n: 0, ok: 0 };
    A.forEach(function (a) {
      if (a.result === 'na') return;
      var d = dayOf(a.ts); byDay[d] = (byDay[d] || 0) + 1; seen[a.qid] = 1;
      if (d === today) { t.n++; if (a.result === 'ok') t.ok++; }
      if (today - d < 7) { w.n++; if (a.result === 'ok') w.ok++; }
    });
    var streak = 0, d0 = byDay[today] ? today : today - 1;
    while (byDay[d0 - streak]) streak++;
    var week = []; for (var i = 6; i >= 0; i--) week.push({ day: today - i, n: byDay[today - i] || 0 });
    var bank = (window.QUESTION_BANK || []).length;
    return { today: t, week: w, streak: streak, seen: Object.keys(seen).length, bank: bank, bars: week, any: A.length > 0, total: w.n };
  }
  var DOW = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
  function dow(day) { return DOW[GZ.dayToDate(day).getDay()]; }

  function stripHTML(s) {
    var acc = s.week.n ? Math.round(100 * s.week.ok / s.week.n) + '%' : '–';
    return '<div><small>Today</small><b>' + s.today.n + '</b><span>' + (s.today.n ? s.today.ok + ' right' : 'questions answered') + '</span></div>' +
      '<div><small>Accuracy, last 7 days</small><b>' + acc + '</b><span>' + (s.week.n ? fmt(s.week.n) + ' answered' : 'finish a set to see it') + '</span></div>' +
      '<div><small>Streak</small><b>' + s.streak + '</b><span>' + (s.streak === 1 ? 'day in a row' : 'days in a row') + '</span></div>' +
      '<div><small>Bank covered</small><b>' + (s.bank ? Math.round(100 * s.seen / s.bank) : 0) + '%</b><span>' + fmt(s.seen) + ' of ' + fmt(s.bank) + ' questions</span></div>';
  }
  function weekHTML(s) {
    var max = Math.max.apply(null, s.bars.map(function (b) { return b.n; }).concat([1])), tot = s.bars.reduce(function (a, b) { return a + b.n; }, 0);
    return '<h3>Last 7 days</h3><p>' + (tot ? fmt(tot) + ' questions answered' : 'Nothing answered yet. Your week fills in as you finish sets.') + '</p><div class="gz-wk-bars" role="img" aria-label="Questions answered each day for the last 7 days">' +
      s.bars.map(function (b, i) { return '<div class="' + (b.n ? 'on ' : '') + (i === 6 ? 'now' : '') + '" title="' + b.n + ' questions"><i style="--h:' + (b.n ? Math.max(8, Math.round(100 * b.n / max)) : 3) + '%"></i><span>' + dow(b.day) + '</span></div>'; }).join('') + '</div>';
  }

  /* ------------------------------------------------------------------ build the page pieces */
  /* The strip, the full mock card, the 7-day chart and the marking scheme are TEST things: they are built here but live in the Test studio
     (gz-tests.js picks them up from window.GZStudioParts). Practice studio keeps only the builder and the question bank card. */
  var strip = document.createElement('div'); strip.id = 'gz-stats';

  var rail = document.createElement('aside'); rail.id = 'gz-rail'; rail.setAttribute('aria-label', 'Question bank');
  var builder = home.querySelector('.builder'), qm = home.querySelector('.quick-mix'), lower = home.querySelector('.lower');
  var wk = document.createElement('section'); wk.className = 'gz-wk';
  var tip = lower ? lower.querySelector('.tip') : null;
  if (tip) tip.parentNode.removeChild(tip);
  if (qm && qm.parentNode) qm.parentNode.removeChild(qm);
  if (builder) builder.insertAdjacentElement('afterend', rail); else home.appendChild(rail);
  if (lower) rail.appendChild(lower);
  [qm, lower].forEach(function (el) { if (el && el.classList) el.classList.add('in'); });
  window.GZStudioParts = { strip: strip, wk: wk, qm: qm, tip: tip };

  function refresh() {
    try { var s = stats(); strip.innerHTML = stripHTML(s); wk.innerHTML = weekHTML(s); } catch (e) { if (GZ && GZ.log) GZ.log('studio refresh failed', e); }
  }
  refresh();
  /* gz-core.js loads after this file, so connect to it once the page has loaded */
  addEventListener('load', function () {
    GZ = window.GZ; refresh();
    if (GZ && GZ.on) { GZ.on('finished', refresh); GZ.on('page', function (d) { if (d.page === 'home') refresh(); }); }
  });

  /* ------------------------------------------------------------------ page name on <body> (the layout above depends on it) */
  function tag() { try { document.body.setAttribute('data-gz-page', currentPage); } catch (e) {} }
  function wire() {
    if (typeof window.show === 'function' && !window.show.gzs) {
      var o = window.show;
      window.show = function () { var r = o.apply(this, arguments); tag(); return r; };
      window.show.gzs = 1;
    }
  }
  tag(); wire(); addEventListener('load', wire);
})();