/* Gate Zone Grind: sidebar page with practice sets built from your mistakes. Undo: empty this file. */
addEventListener('load', function () {
  var GZ = window.GZ, $ = function (i) { return document.getElementById(i); };
  var home = $('home'), lib = $('nav-library'), app = document.querySelector('.app');
  if (!GZ || !home || !lib || $('grind')) return;
  var esc = GZ.esc, cur = 0, pg = 0, info = null, mode = 'Practice', sets = [];

  var page = document.createElement('section'); page.id = 'grind'; page.className = 'page hide';
  page.innerHTML = '<h1>Grind</h1><p class="gr-sub">Sets built from the questions you got wrong or skipped. Attempt them whenever you want.</p><div id="gr-main"></div>';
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
    /* the exact questions you missed or skipped, all together and by tag */
    var latest = {}, cut = +GZ.store('weak-cleared').get(0) || 0, tags = GZ.mistakes ? GZ.mistakes.all() : {};
    GZ.attempts().forEach(function (a) { if (a.ts > cut && a.result !== 'na') latest[a.qid] = a; });
    var missed = Object.keys(latest).filter(function (id) { return latest[id].result !== 'ok' && GZ.q(id); }).sort(function (a, b) { return latest[b].ts - latest[a].ts; });
    function exact(name, ids) {
      var list = ids.slice(0, 20).map(GZ.q), m = {};
      list.forEach(function (q) { var k = q.subject + '|' + q.topic; m[k] = m[k] || { t: { subject: q.subject, topic: q.topic, err: 0 }, n: 0 }; m[k].n++; m[k].t.err++; });
      return { name: name, list: list, rows: Object.keys(m).map(function (k) { return m[k]; }) };
    }
    var tagN = {}, subN = {};
    missed.forEach(function (id) {
      var t = (tags[id] && GZ.mistakes.names[tags[id].t]) || 'Not tagged', sub = GZ.q(id).subject;
      tagN[t] = (tagN[t] || 0) + 1; subN[sub] = (subN[sub] || 0) + 1;
    });
    info = { n: missed.length, skip: missed.filter(function (id) { return latest[id].result === 'skip'; }).length, tags: tagN, subs: subN };
    var first = [exact('Wrong and skipped', missed)];
    if (GZ.mistakes) Object.keys(GZ.mistakes.names).forEach(function (t) {
      first.push(exact('Tag: ' + GZ.mistakes.names[t], missed.filter(function (id) { return tags[id] && tags[id].t === t; })));
    });
    first.push(exact('Not tagged', missed.filter(function (id) { return !tags[id]; })));
    sets = first.concat(sets).filter(function (s) { return s.list.length; });
    cur = 0; pg = 0;
  }

  function draw() {
    var box = $('gr-main'), s = sets[cur];
    if (!s) { box.innerHTML = '<div class="gr-detail"><h3>No sets yet</h3><p>Finish a practice or timed set. Wrong and skipped questions create your Grind sets.</p></div>'; return; }
    var marks = s.list.reduce(function (a, q) { return a + (+q.marks || 0); }, 0);
    var pages = Math.ceil(s.rows.length / 10), tagged = info.n - (info.tags['Not tagged'] || 0);
    function stat(v, l) { return '<div><b>' + v + '</b><span>' + l + '</span></div>'; }
    function bars(title, m) {
      var k = Object.keys(m).sort(function (a, b) { return m[b] - m[a]; });
      return '<div class="gr-detail"><h4>' + title + '</h4>' + k.map(function (x) {
        return '<div class="gr-bar"><p>' + esc(x) + '<em>' + m[x] + '</em></p><i style="width:' + Math.round(100 * m[x] / m[k[0]]) + '%"></i></div>';
      }).join('') + '</div>';
    }
    box.innerHTML = '<div class="gr-stats">' + stat(info.n, 'questions to revise') + stat(info.n - info.skip, 'wrong') + stat(info.skip, 'skipped') + stat(tagged, 'tagged') + '</div>' +
      '<div class="gr-list">' + sets.map(function (x, i) {
        return '<button type="button" data-gr="' + i + '" aria-pressed="' + (i === cur) + '"><b>' + esc(x.name) + '</b><span>' + x.list.length + ' questions, ' + x.rows.length + ' topic' + (x.rows.length > 1 ? 's' : '') + '</span></button>';
      }).join('') + '</div><div class="gr-grid"><div class="gr-detail"><h3>' + esc(s.name) + '</h3><table><thead><tr><th>Syllabus topic</th><th>Mistakes</th><th>Questions</th></tr></thead><tbody>' +
      s.rows.slice(pg * 10, pg * 10 + 10).map(function (r) { return '<tr><td>' + esc(r.t.topic) + '<small>' + esc(r.t.subject) + '</small></td><td>' + r.t.err + '</td><td>' + r.n + '</td></tr>'; }).join('') + '</tbody></table>' +
      (pages > 1 ? '<div class="gr-go"><button type="button" class="gz-chip" data-grp="-1"' + (pg ? '' : ' disabled') + '>Previous</button><span>Page ' + (pg + 1) + ' of ' + pages + '</span><button type="button" class="gz-chip" data-grp="1"' + (pg + 1 < pages ? '' : ' disabled') + '>Next</button></div>' : '') +
      '</div><div class="gr-side"><div class="gr-detail"><h4>Ready to start</h4><p>' + s.list.length + ' questions, ' + marks + ' marks, about ' + Math.round(marks * 1.8) + ' minutes</p><div class="gr-go">' +
      ['Practice', 'Timed'].map(function (m) { return '<button type="button" class="gz-chip' + (m === mode ? ' on' : '') + '" data-grm="' + m + '">' + m + '</button>'; }).join('') +
      '<button type="button" class="gz-btn" data-grstart>Start practice</button></div></div>' + bars('Mistakes by tag', info.tags) + bars('Mistakes by subject', info.subs) + '</div></div>';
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
    if (t.hasAttribute('data-gr')) { cur = +t.getAttribute('data-gr'); pg = 0; draw(); }
    else if (t.hasAttribute('data-grp')) { pg += +t.getAttribute('data-grp'); draw(); }
    else if (t.hasAttribute('data-grm')) { mode = t.getAttribute('data-grm'); draw(); }
    else if (t.hasAttribute('data-grstart') && sets[cur]) { leave(); GZ.startSet(sets[cur].list, 'Grind: ' + sets[cur].name, mode); }
  });
  document.addEventListener('gz-weak-cleared', function () { build(); draw(); });

  var css = document.createElement('style');
  css.textContent = [
    '#nav-grind{--ic:url("data:image/svg+xml,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27 viewBox=%270 0 24 24%27 fill=%27none%27 stroke=%27black%27 stroke-width=%272%27 stroke-linecap=%27round%27 stroke-linejoin=%27round%27%3E%3Cpath d=%27M13 2 4 14h7l-1 8 9-12h-7z%27/%3E%3C/svg%3E")}',
    '#gz-home-slot{display:none !important}.gr-go button:disabled{opacity:.4}',
    '#home section.gzw,#review section.gzw{display:none !important}',
    '#grind{color:var(--ink)}#grind h1{font:700 40px "Fraunces",Georgia,serif;margin:0 0 4px}#grind h2{font-size:19px;margin:30px 0 12px}',
    '.gr-sub,.gr-detail p{color:var(--muted);margin:0 0 18px}',
    'html:root body[data-gz-page="grind"] .content{max-width:none !important}html:root body #grind{width:100%;max-width:none !important}',
    '.gr-stats,.gr-list{display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:12px;margin-bottom:14px}',
    '.gr-stats div{padding:14px 18px;border:1px solid var(--line);border-radius:14px;background:rgba(37,99,235,.1)}.gr-stats b{display:block;font:700 30px "Fraunces",Georgia,serif}.gr-stats span,.gr-list span,.gr-detail small{display:block;color:var(--muted);font-size:13px}',
    '.gr-list button{text-align:left;padding:12px 16px;border:1px solid var(--line);border-radius:12px;background:transparent;color:var(--ink);cursor:pointer}.gr-list button[aria-pressed=true]{border-color:#60a5fa;background:rgba(37,99,235,.25)}',
    '.gr-grid{display:grid;grid-template-columns:minmax(0,2fr) minmax(280px,1fr);gap:14px}.gr-side{display:flex;flex-direction:column;gap:14px}.gr-side>:last-child{flex:1}',
    '.gr-detail{padding:18px 20px;border:1px solid var(--line);border-radius:16px;background:rgba(127,127,127,.07)}.gr-detail h3,.gr-detail h4{margin:0 0 10px}',
    '.gr-detail table{width:100%;border-collapse:collapse}.gr-detail th,.gr-detail td{padding:7px 8px;border-bottom:1px solid var(--line);text-align:right}.gr-detail th:first-child,.gr-detail td:first-child{text-align:left}',
    '.gr-bar{margin-bottom:10px}.gr-bar p{display:flex;justify-content:space-between;gap:8px;margin:0 0 4px;color:var(--ink);font-size:13.5px}.gr-bar em{font-style:normal}.gr-bar i{display:block;height:6px;border-radius:4px;background:#60a5fa}',
    '.gr-go{display:flex;flex-wrap:wrap;gap:10px;margin-top:12px;align-items:center}.gr-go .gz-btn{flex:1 0 100%}',
    '@media(max-width:900px){.gr-grid{grid-template-columns:1fr}}',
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

/* Full mode during practice and tests: browser full screen, no sidebar, full-width layout. */
addEventListener('load', function () {
  var body = document.body, btn = document.createElement('button');
  btn.type = 'button'; btn.id = 'gz-fullbtn'; btn.textContent = '⛶ Full mode';
  function set(on) {
    body.classList.toggle('gz-full', on); btn.textContent = on ? '⛶ Exit full mode' : '⛶ Full mode';
    var d = document, el = d.documentElement, p;
    try {
      if (on && !d.fullscreenElement && el.requestFullscreen) p = el.requestFullscreen();
      else if (!on && d.fullscreenElement) p = d.exitFullscreen();
      if (p && p.catch) p.catch(function () {});
    } catch (e) {}
  }
  btn.onclick = function () { set(!body.classList.contains('gz-full')); };
  function place() {
    var head = document.getElementById('gxe-head');
    if (head && btn.parentNode !== head) head.appendChild(btn);
    if (!body.classList.contains('in-session') && body.classList.contains('gz-full')) set(false);
  }
  new MutationObserver(place).observe(body, { attributes: true, attributeFilter: ['class'], childList: true });
  var head = document.getElementById('gxe-head'); if (head) new MutationObserver(place).observe(head, { childList: true });
  document.addEventListener('fullscreenchange', function () { if (!document.fullscreenElement && body.classList.contains('gz-full')) set(false); });
  place();
  var css = document.createElement('style');
  css.textContent =
    '#gz-fullbtn{display:none;padding:10px 16px;border-radius:12px;border:1px solid var(--line);background:transparent;color:var(--ink);cursor:pointer;font:600 14px "IBM Plex Sans",sans-serif;white-space:nowrap}' +
    'body.in-session #gz-fullbtn{display:inline-block}' +
    /* no profile button while practising or testing */
    'html:root body.in-session button.gz-pfab{display:none !important}html:root body.in-session #gxe-head{padding-right:18px}' +
    'html body.in-session.gz-full .sidebar,html body.in-session.gz-full .topbar,html body.in-session.gz-full .footer{display:none !important}' +
    'html body.in-session.gz-full .app{display:block !important;width:100% !important;max-width:none !important;margin:0 !important;padding:0 !important}' +
    'html body.in-session.gz-full .app>*{margin-left:0 !important;max-width:none !important}' +
    'html body.in-session.gz-full .content{width:100% !important;max-width:none !important;margin:0 !important;padding:10px 14px !important;box-sizing:border-box}';
  document.head.appendChild(css);
});