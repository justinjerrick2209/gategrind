/* Gate Zone Grind: sidebar page holding ONLY the questions you tagged (Concept gap, Silly mistake, ...). Practice them as a pure practice set. Undo: empty this file. */
addEventListener('load', function () {
  var GZ = window.GZ, $ = function (i) { return document.getElementById(i); };
  var home = $('home'), lib = $('nav-library'), app = document.querySelector('.app');
  if (!GZ || !home || !lib || $('grind')) return;
  var esc = GZ.esc, cur = 0, pg = 0, shown = 15, info = null, sets = [];

  var page = document.createElement('section'); page.id = 'grind'; page.className = 'page hide';
  page.innerHTML = '<h1>Grind</h1><p class="gr-sub">Only the questions you tagged. Tag a question while practising and it lands here; untag it and it leaves.</p><div id="gr-main"></div>';
  home.parentNode.appendChild(page);
  var slot = $('gz-home-slot') || document.createElement('div'); slot.id = 'gz-home-slot'; page.appendChild(slot);
  var nav = document.createElement('button'); nav.id = 'nav-grind'; nav.textContent = 'Grind';
  lib.parentNode.insertBefore(nav, lib);

  function mix(a) { return a.map(function (x) { return [Math.random(), x]; }).sort(function (p, q) { return p[0] - q[0]; }).map(function (p) { return p[1]; }); }
  var NAMES = function () { return (GZ.mistakes && GZ.mistakes.names) || {}; };

  /* Grind holds ONLY the questions you tagged. No tag, no Grind. Untag a question and it leaves. */
  function tagged() {
    var tags = GZ.mistakes ? GZ.mistakes.all() : {}, out = [];
    Object.keys(tags).forEach(function (id) {
      var q = GZ.q(id); if (!q || !NAMES()[tags[id].t]) return;
      out.push({ q: q, tag: tags[id].t, ts: tags[id].ts || 0 });
    });
    return out.sort(function (a, b) { return b.ts - a.ts; });
  }
  function rowsOf(items) {
    var m = {};
    items.forEach(function (x) { var k = x.q.subject + '|' + x.q.topic; m[k] = m[k] || { t: { subject: x.q.subject, topic: x.q.topic }, n: 0 }; m[k].n++; });
    return Object.keys(m).map(function (k) { return m[k]; }).sort(function (a, b) { return b.n - a.n; });
  }
  /* Practice set: for every topic you tagged, take ALL your tagged questions there, then fill up with other
     questions from the same topic (not-yet-solved first) until the topic has MIN..MAX questions. */
  var MIN = 5;
  function perTopic(nTopics) { return nTopics <= 3 ? 10 : nTopics <= 6 ? 8 : MIN; }
  function planOf(items, random) {
    var bank = window.QUESTION_BANK || [], rows = rowsOf(items), target = perTopic(rows.length), done = {}, seen = {}, out = [], info = {}, tagN = 0;
    GZ.attempts().forEach(function (a) { if (a.result === 'ok') done[a.qid] = 1; });
    function rank(q) { return (done[q.id] ? 2 : 0) + (random ? Math.random() : 0); }
    items.forEach(function (x) { seen[x.q.id] = 1; });
    rows.forEach(function (r) {
      var key = r.t.subject + '|' + r.t.topic, mine = items.filter(function (x) { return x.q.subject + '|' + x.q.topic === key; }).map(function (x) { return x.q; });
      var need = Math.max(0, Math.max(target, mine.length) - mine.length);
      function pick(pool) {
        pool.filter(function (q) { return !seen[q.id]; }).sort(function (a, b) { return rank(a) - rank(b); }).slice(0, need).forEach(function (q) { seen[q.id] = 1; mine.push(q); need--; });
      }
      pick(bank.filter(function (q) { return q.subject === r.t.subject && q.topic === r.t.topic; }));
      if (mine.length < MIN) { need = MIN - mine.length; pick(bank.filter(function (q) { return q.subject === r.t.subject; })); }   /* tiny topic: borrow from the same subject */
      info[key] = { total: mine.length, tagged: r.n };
      tagN += r.n; out = out.concat(mine);
    });
    return { list: out, info: info, tagged: tagN };
  }

  function build() {
    var all = tagged(), byTag = {}, bySub = {}, tagN = {}, subN = {};
    all.forEach(function (x) {
      (byTag[x.tag] = byTag[x.tag] || []).push(x); (bySub[x.q.subject] = bySub[x.q.subject] || []).push(x);
      tagN[NAMES()[x.tag]] = (tagN[NAMES()[x.tag]] || 0) + 1; subN[x.q.subject] = (subN[x.q.subject] || 0) + 1;
    });
    function set(name, items) { return { name: name, items: items, list: items.map(function (x) { return x.q; }), rows: rowsOf(items), plan: planOf(items, false) }; }
    sets = [];
    if (all.length) {
      sets.push(set('All tagged', all));
      Object.keys(NAMES()).forEach(function (t) { if (byTag[t]) sets.push(set('Tag: ' + NAMES()[t], byTag[t])); });
      Object.keys(bySub).sort().forEach(function (sb) { sets.push(set('Subject: ' + sb, bySub[sb])); });
    }
    info = { n: all.length, tags: tagN, subs: subN, topics: rowsOf(all).length };
    if (cur >= sets.length) cur = 0;
    pg = 0; shown = 15;
  }

  function draw() {
    var box = $('gr-main'), s = sets[cur];
    if (!s) { box.innerHTML = '<div class="gr-detail"><h3>Nothing tagged yet</h3><p>Grind only holds the questions you tag. While you practise, tap a tag under a question (Concept gap, Silly mistake, Calculation error, Too slow, Guessed) and it appears here. Untag it and it leaves.</p></div>'; return; }
    var pages = Math.ceil(s.rows.length / 10);
    function stat(v, l) { return '<div><b>' + v + '</b><span>' + l + '</span></div>'; }
    function bars(title, m) {
      var k = Object.keys(m).sort(function (a, b) { return m[b] - m[a]; });
      return '<div class="gr-detail"><h4>' + title + '</h4>' + k.map(function (x) {
        return '<div class="gr-bar"><p>' + esc(x) + '<em>' + m[x] + '</em></p><i style="width:' + Math.round(100 * m[x] / m[k[0]]) + '%"></i></div>';
      }).join('') + '</div>';
    }
    var NM = NAMES(), rows = s.items.slice(0, shown).map(function (x) {
      var line = String(x.q.text || '').replace(/\s+/g, ' ').trim(); if (line.length > 150) line = line.slice(0, 150) + '…';
      return '<div class="gr-q"><div class="gr-qm"><span>' + esc(x.q.subject) + ' · ' + esc(x.q.topic) + '</span><em>' + esc(NM[x.tag]) + '</em></div>' +
        (line ? '<p>' + esc(line) + '</p>' : '') + '<button type="button" class="gz-chip" data-gru="' + esc(x.q.id) + '">Remove tag</button></div>';
    }).join('');
    box.innerHTML = '<div class="gr-stats">' + stat(info.n, 'tagged questions') + stat(Object.keys(info.subs).length, 'subjects') + stat(info.topics, 'topics') + stat(Object.keys(info.tags).length, 'tags in use') + '</div>' +
      '<div class="gr-list">' + sets.map(function (x, i) {
        return '<button type="button" data-gr="' + i + '" aria-pressed="' + (i === cur) + '"><b>' + esc(x.name) + '</b><span>' + x.list.length + ' tagged, ' + x.plan.list.length + ' to practise, ' + x.rows.length + ' topic' + (x.rows.length > 1 ? 's' : '') + '</span></button>';
      }).join('') + '</div><div class="gr-grid"><div class="gr-detail"><h3>' + esc(s.name) + '</h3><table><thead><tr><th>Syllabus topic</th><th>Tagged</th><th>Practice set</th></tr></thead><tbody>' +
      s.rows.slice(pg * 10, pg * 10 + 10).map(function (r) { return '<tr><td>' + esc(r.t.topic) + '<small>' + esc(r.t.subject) + '</small></td><td>' + r.n + '</td><td>' + ((s.plan.info[r.t.subject + '|' + r.t.topic] || {}).total || r.n) + '</td></tr>'; }).join('') + '</tbody></table>' +
      (pages > 1 ? '<div class="gr-go"><button type="button" class="gz-chip" data-grp="-1"' + (pg ? '' : ' disabled') + '>Previous</button><span>Page ' + (pg + 1) + ' of ' + pages + '</span><button type="button" class="gz-chip" data-grp="1"' + (pg + 1 < pages ? '' : ' disabled') + '>Next</button></div>' : '') +
      '</div><div class="gr-side"><div class="gr-detail"><h4>Ready to start</h4><p>' + s.plan.list.length + ' questions: your ' + s.list.length + ' tagged + ' + (s.plan.list.length - s.list.length) + ' more from the same topic' + (s.rows.length > 1 ? 's' : '') + '. Pure practice: no marks, no report.</p><div class="gr-go">' +
      '<button type="button" class="gz-btn" data-grstart>Start practice</button></div></div>' + bars('By tag', info.tags) + bars('By subject', info.subs) + '</div></div>' +
      '<div class="gr-detail gr-qs"><h3>Tagged questions in this set</h3>' + rows + (s.items.length > shown ? '<div class="gr-go"><button type="button" class="gz-chip" data-grmore>Show more (' + (s.items.length - shown) + ' left)</button></div>' : '') + '</div>';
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
    if (t.hasAttribute('data-gr')) { cur = +t.getAttribute('data-gr'); pg = 0; shown = 15; draw(); }
    else if (t.hasAttribute('data-grp')) { pg += +t.getAttribute('data-grp'); draw(); }
    else if (t.hasAttribute('data-grmore')) { shown += 15; draw(); }
    else if (t.hasAttribute('data-gru')) { if (GZ.mistakes && GZ.mistakes.untag) GZ.mistakes.untag(t.getAttribute('data-gru')); build(); draw(); }
    else if (t.hasAttribute('data-grstart') && sets[cur]) { var l = mix(planOf(sets[cur].items, true).list); leave(); if (GZ.startSet(l, 'Grind: ' + sets[cur].name, 'Practice')) { try { questions.__origin = 'grind'; } catch (x) {} } }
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
    '.gr-qs{margin-top:14px}.gr-q{padding:12px 0;border-top:1px solid var(--line);display:grid;grid-template-columns:1fr auto;gap:4px 14px;align-items:start}.gr-q:first-of-type{border-top:0}',
    '.gr-qm{grid-column:1;display:flex;flex-wrap:wrap;gap:8px 14px;align-items:baseline;font-size:13px;color:var(--muted)}.gr-qm em{font-style:normal;padding:2px 10px;border-radius:99px;border:1px solid rgba(96,165,250,.45);color:var(--ink);font-size:12px}',
    '.gr-q p{grid-column:1;margin:0;color:var(--ink);font-size:14px;line-height:1.5}.gr-q button{grid-column:2;grid-row:1/span 2;align-self:center}',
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
