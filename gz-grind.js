/* Gate Zone Grind: sidebar page with practice sets built from your mistakes. Undo: empty this file. */
addEventListener('load', function () {
  var GZ = window.GZ, $ = function (i) { return document.getElementById(i); };
  var home = $('home'), lib = $('nav-library'), app = document.querySelector('.app');
  if (!GZ || !home || !lib || $('grind')) return;
  var esc = GZ.esc, cur = 0, mode = 'Practice', sets = [];

  var page = document.createElement('section'); page.id = 'grind'; page.className = 'page hide';
  page.innerHTML = '<h1>Grind</h1><p class="gr-sub">Sets built from the questions you got wrong or skipped. Attempt them whenever you want.</p><div id="gr-main"></div><h2>More ways to revise</h2>';
  home.parentNode.appendChild(page);
  var slot = $('gz-home-slot') || document.createElement('div'); slot.id = 'gz-home-slot'; page.appendChild(slot);
  var nav = document.createElement('button'); nav.id = 'nav-grind'; nav.textContent = 'Grind';
  lib.parentNode.insertBefore(nav, lib);

  function mix(a) { return a.map(function (x) { return [Math.random(), x]; }).sort(function (p, q) { return p[0] - q[0]; }).map(function (p) { return p[1]; }); }

  /* mistakes per topic */
  function weak() {
    var cut = +GZ.store('weak-cleared').get(0) || 0, last = {}, m = {};
    GZ.attempts().forEach(function (a) { if (a.ts > cut && a.result !== 'na') last[a.qid] = a; });   /* latest result of each question */
    Object.keys(last).forEach(function (id) {
      var a = last[id]; if (a.result === 'ok' || !a.topic) return;
      var k = a.subject + '|' + a.topic, t = m[k] = m[k] || { subject: a.subject, topic: a.topic, err: 0, ids: {} };
      t.err++; t.ids[id] = 1;
    });
    return Object.keys(m).map(function (k) { return m[k]; }).sort(function (a, b) { return b.err - a.err; });
  }
  /* 1 weak topic: 2-3 questions. 2: 10, 3: 15, 4 or more: 20. More mistakes = bigger share. */
  function make(name, topics, seen) {
    topics = topics.slice(0, 5);
    var total = topics.length === 1 ? (topics[0].err > 1 ? 3 : 2) : Math.min(20, topics.length * 5);
    var pools = topics.map(function (t) {
      var all = mix((window.QUESTION_BANK || []).filter(function (q) { return q.subject === t.subject && q.topic === t.topic; }));
      var rank = function (q) { return t.ids[q.id] ? 1 : seen[q.id] ? 2 : 0; };   /* new, then missed, then the rest */
      return all.sort(function (a, b) { return rank(a) - rank(b); });
    });
    var got = topics.map(function () { return 0; }), n = 0;
    while (n < total) {
      var best = -1, score = -1;
      topics.forEach(function (t, i) { var s = t.err / (got[i] + 1) + (got[i] < 2 ? 1000 : 0); if (got[i] < pools[i].length && s > score) { score = s; best = i; } });
      if (best < 0) break; got[best]++; n++;
    }
    var list = [], rows = [];
    topics.forEach(function (t, i) { if (got[i]) { list = list.concat(pools[i].slice(0, got[i])); rows.push({ t: t, n: got[i] }); } });
    return { name: name, list: mix(list), rows: rows };
  }
  function build() {
    var w = weak(), seen = {}, by = {};
    GZ.attempts().forEach(function (a) { seen[a.qid] = 1; });
    w.forEach(function (t) { (by[t.subject] = by[t.subject] || []).push(t); });
    var subs = Object.keys(by);
    sets = w.length ? [make(subs.length > 1 ? 'Top mistakes, mixed' : 'Top mistakes', w, seen)] : [];
    if (subs.length > 1) subs.forEach(function (s) { sets.push(make(s, by[s], seen)); });
    /* the exact questions you missed or skipped, all together and by tag */
    var latest = {}, cut = +GZ.store('weak-cleared').get(0) || 0, tags = GZ.mistakes ? GZ.mistakes.all() : {};
    GZ.attempts().forEach(function (a) { if (a.ts > cut && a.result !== 'na') latest[a.qid] = a; });
    var missed = Object.keys(latest).filter(function (id) { return latest[id].result !== 'ok' && GZ.q(id); }).sort(function (a, b) { return latest[b].ts - latest[a].ts; });
    function exact(name, ids) {
      var list = ids.slice(0, 20).map(GZ.q), m = {};
      list.forEach(function (q) { var k = q.subject + '|' + q.topic; m[k] = m[k] || { t: { subject: q.subject, topic: q.topic, err: 0 }, n: 0 }; m[k].n++; m[k].t.err++; });
      return { name: name, list: list, rows: Object.keys(m).map(function (k) { return m[k]; }) };
    }
    var first = [exact('Wrong and skipped', missed)];
    if (GZ.mistakes) Object.keys(GZ.mistakes.names).forEach(function (t) {
      first.push(exact('Tag: ' + GZ.mistakes.names[t], missed.filter(function (id) { return tags[id] && tags[id].t === t; })));
    });
    sets = first.concat(sets).filter(function (s) { return s.list.length; });
    cur = 0;
  }

  function draw() {
    var box = $('gr-main'), s = sets[cur];
    if (!s) { box.innerHTML = '<div class="gr-detail"><h3>No sets yet</h3><p>Finish a practice or timed set. Wrong and skipped questions create your Grind sets.</p></div>'; return; }
    var marks = s.list.reduce(function (a, q) { return a + (+q.marks || 0); }, 0);
    box.innerHTML = '<div class="gr-grid"><div class="gr-list">' + sets.map(function (x, i) {
      return '<button type="button" data-gr="' + i + '" aria-pressed="' + (i === cur) + '"><b>' + esc(x.name) + '</b><span>' + x.list.length + ' questions, ' + x.rows.length + ' topic' + (x.rows.length > 1 ? 's' : '') + '</span></button>';
    }).join('') + '</div><div class="gr-detail"><h3>' + esc(s.name) + '</h3><p>' + s.list.length + ' questions, ' + marks + ' marks, about ' + Math.round(marks * 1.8) + ' minutes at exam pace</p><table><thead><tr><th>Syllabus topic</th><th>Mistakes</th><th>Questions</th></tr></thead><tbody>' +
      s.rows.map(function (r) { return '<tr><td>' + esc(r.t.topic) + '<small>' + esc(r.t.subject) + '</small></td><td>' + r.t.err + '</td><td>' + r.n + '</td></tr>'; }).join('') +
      '</tbody></table><div class="gr-go">' + ['Practice', 'Timed'].map(function (m) { return '<button type="button" class="gz-chip' + (m === mode ? ' on' : '') + '" data-grm="' + m + '">' + m + '</button>'; }).join('') +
      '<button type="button" class="gz-btn" data-grstart>Start practice</button></div></div></div>';
  }

  function leave() { page.classList.add('hide'); nav.classList.remove('active'); }
  var orig = window.show;
  window.show = function () { leave(); return orig.apply(this, arguments); };
  nav.onclick = function () {
    window.show('home'); home.classList.add('hide'); page.classList.remove('hide');
    document.querySelectorAll('.nav button').forEach(function (b) { b.classList.toggle('active', b === nav); });
    $('crumb').textContent = 'Grind'; document.body.setAttribute('data-gz-page', 'grind');
    build(); draw();
  };
  document.addEventListener('click', function (e) {
    var t = e.target.closest && e.target.closest('button'); if (!t) return;
    if (t !== nav && t.closest('.nav')) leave();
    if (t.hasAttribute('data-gr')) { cur = +t.getAttribute('data-gr'); draw(); }
    else if (t.hasAttribute('data-grm')) { mode = t.getAttribute('data-grm'); draw(); }
    else if (t.hasAttribute('data-grstart') && sets[cur]) { leave(); GZ.startSet(sets[cur].list, 'Grind: ' + sets[cur].name, mode); }
  });
  document.addEventListener('gz-weak-cleared', function () { build(); draw(); });

  var css = document.createElement('style');
  css.textContent = [
    '#nav-grind{--ic:url("data:image/svg+xml,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27 viewBox=%270 0 24 24%27 fill=%27none%27 stroke=%27black%27 stroke-width=%272%27 stroke-linecap=%27round%27 stroke-linejoin=%27round%27%3E%3Cpath d=%27M13 2 4 14h7l-1 8 9-12h-7z%27/%3E%3C/svg%3E")}',
    '#home section.gzw,#review section.gzw{display:none !important}',
    '#grind{color:var(--ink)}#grind h1{font:700 40px "Fraunces",Georgia,serif;margin:0 0 4px}#grind h2{font-size:19px;margin:30px 0 12px}',
    '.gr-sub,.gr-detail p{color:var(--muted);margin:0 0 18px}',
    '.gr-grid{display:grid;grid-template-columns:minmax(220px,320px) minmax(0,1fr);gap:20px;align-items:start}',
    '.gr-list{display:grid;gap:8px}.gr-list button{text-align:left;padding:14px 16px;border:1px solid var(--line);border-radius:12px;background:transparent;color:var(--ink);cursor:pointer}',
    '.gr-list button[aria-pressed=true]{border-color:#60a5fa;background:rgba(37,99,235,.2)}.gr-list span,.gr-detail small{display:block;color:var(--muted);font-size:13px}',
    '.gr-detail{padding:24px;border:1px solid var(--line);border-radius:18px;background:rgba(127,127,127,.07)}.gr-detail h3{margin:0 0 4px;font-size:23px}',
    '.gr-detail table{width:100%;border-collapse:collapse}.gr-detail th,.gr-detail td{padding:11px 8px;border-bottom:1px solid var(--line);text-align:right}.gr-detail th:first-child,.gr-detail td:first-child{text-align:left}',
    '.gr-go{display:flex;flex-wrap:wrap;gap:10px;margin-top:20px;align-items:center}.gr-go .gz-btn{margin-left:auto}',
    '@media(max-width:760px){.gr-grid{grid-template-columns:1fr}}',
    /* studio: full-width builder, side cards in a row below it, tidy set rows */
    'html:root body #home:not(.hide){display:block}',
    'html:root body #home #gz-rail{grid-template-columns:repeat(auto-fit,minmax(300px,1fr));margin-top:20px;align-items:stretch}',
    'html:root body #home .gzw-row{display:flex !important;flex-wrap:wrap;align-items:center;gap:12px}',
    'html:root body #home .gzw-row .nm{flex:1 1 200px;text-align:left}',
    'html:root body #home .gzw-row button{width:auto !important;flex:0 0 auto;margin:0;padding:8px 18px}',
    /* scrolling ends with the content */
    'html{overflow-y:auto}html:root body{overflow:hidden;min-height:100vh !important;padding-bottom:0 !important}'
  ].join('');
  document.head.appendChild(css);

  if (app && window.ResizeObserver) new ResizeObserver(function () {
    document.body.style.height = Math.max(innerHeight, app.offsetTop + app.offsetHeight) + 'px';
  }).observe(app);
});