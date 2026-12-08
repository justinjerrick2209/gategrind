/* Gate Zone: TEST STUDIO (needs gz-core.js, gz-practice-fixes.js and gz-studio.js loaded BEFORE it).
   A sidebar page for exam-style tests. Every test here is TIMED and MARKED (MCQ wrong = -1/3 or -2/3, MSQ and NAT no negative marking)
   and ends with the usual review and report. Practice studio stays marking-free.
     Topic-wise          one subject, the topics you tick, 10 to 30 questions, spread evenly across the topics
     Subject-wise        one subject, every topic of it, 15 to 55 questions
     Full-length         the Full GATE DA mock paper (65 questions, 100 marks, 3 hours) and the real GATE DA 2024, 2025 and 2026 papers
     Generate GATE DA test   the subject > topics > questions > PYQs builder, as a timed test across as many subjects as you like
   Time limit: "Auto" gives 1.8 minutes per mark (the GATE pace, 180 min for 100 marks); the test submits itself at zero. "No limit" is a stopwatch.
   The stats strip, the 7-day chart and the marking scheme that used to sit in Practice studio live at the bottom of this page.
   Load after gz-practice-only.js:  <script src="gz-tests.js"></script>     Undo: delete that line. */
(function () {
  if (window.__gzTests) return; window.__gzTests = 1;

  /* make the generic "go back to where this set was started" helper */
  window.gzGo = window.gzGo || function (o) { var b = document.getElementById('nav-' + o); if (b) b.click(); else show('home'); };

  addEventListener('load', function () {
    var GZ = window.GZ, $ = function (i) { return document.getElementById(i); };
    var home = $('home'), nav = $('nav-tests');
    if (!GZ || !home || !nav || $('tests') || typeof subjects === 'undefined' || typeof bank === 'undefined') return;
    var esc = GZ.esc, PACE = 108;                         /* seconds per mark: 180 min / 100 marks */
    var parts = window.GZStudioParts || {};

    /* ------------------------------------------------------------ page */
    var page = document.createElement('section'); page.id = 'tests'; page.className = 'page hide';
    page.innerHTML =
      '<div class="eyebrow">EXAM-STYLE TESTS &nbsp;&middot;&nbsp; GATE DA 2027</div><h1>Test Studio</h1>' +
      '<p class="gt-sub">Timed tests that are marked and reported when you submit. For relaxed, marking-free work use Practice studio.</p>' +
      '<div class="gt-tabs" id="gt-tabs" role="tablist"></div><div id="gt-panel"></div>' +
      '<div class="gt-extra" id="gt-extra"></div>';
    home.parentNode.appendChild(page);
    var extra = $('gt-extra');
    if (parts.strip || parts.wk || parts.tip) {
      extra.innerHTML = '<h2>Your test activity</h2>';
      if (parts.strip) extra.appendChild(parts.strip);
      var row = document.createElement('div'); row.className = 'gt-row2'; extra.appendChild(row);
      if (parts.wk) row.appendChild(parts.wk);
      if (parts.tip) row.appendChild(parts.tip);
    }

    /* ------------------------------------------------------------ state */
    var TABS = [['topic', 'Topic-wise test'], ['subject', 'Subject-wise test'], ['full', 'Full-length test'], ['gen', 'Generate GATE DA test']];
    var tab = 'topic', T = { sub: '', topics: [], n: 15 }, SW = { sub: '', n: 30 }, limitMode = 'auto', wiz = null;
    var subOf = function (id) { return subjects.filter(function (s) { return s[0] === id; })[0]; };
    var pool = function (id, tops) { return bank.filter(function (q) { return subjectOf(q) === id && (!tops || !tops.length || tops.indexOf(q.topic) > -1); }); };
    function topicsOf(id) {
      var m = {}; pool(id).forEach(function (q) { m[q.topic] = (m[q.topic] || 0) + 1; });
      return Object.keys(m).sort().map(function (t) { return { t: t, n: m[t] }; });
    }
    var mins = function (marks) { return Math.max(1, Math.round(marks * PACE / 60)); };

    /* ------------------------------------------------------------ launching a timed test */
    function launch(list, o) {
      if (!list || !list.length) return false;
      var marks = list.reduce(function (a, q) { return a + (+q.marks || 0); }, 0);
      var limit = limitMode === 'none' ? 0 : (o.limit != null ? o.limit : Math.round(marks * PACE));
      mock = false; startedAt = Date.now(); mode = 'Timed';
      questions = list.slice(); questions.__test = { title: o.title, limit: limit }; questions.__origin = 'tests';
      limitedMessage = ''; answers = {}; checked = {}; index = 0; seconds = 0;
      sessionDescription = o.title + ' · ' + list.length + ' questions · ' + marks + ' marks · ' + (limit ? mins(limit / PACE) + ' min' : 'no time limit');
      activeSession = true;
      GZ.store('testmeta').set({ startedAt: startedAt, test: questions.__test, origin: 'tests' });
      clearInterval(timer); show('session'); updateSessionClock(); renderQuestion(); persistSession();
      timer = setInterval(tick, 1000);
      return true;
    }
    /* a test left open and reloaded keeps its title and limit */
    try {
      var meta = GZ.store('testmeta').get(null);
      if (activeSession && questions.length && meta && meta.startedAt === startedAt && mode === 'Timed' && !mock) { questions.__test = meta.test; questions.__origin = meta.origin; }
    } catch (e) {}
    /* the test submits itself when its time is up (the full mock keeps the app's own timer) */
    setInterval(function () {
      try {
        var t = questions && questions.__test;
        if (activeSession && mode === 'Timed' && !mock && t && t.limit && seconds >= t.limit) finish();
      } catch (e) {}
    }, 1000);

    /* ------------------------------------------------------------ small view helpers */
    function timeRow(marksGuess) {
      var auto = marksGuess ? 'Auto · about ' + mins(marksGuess) + ' min' : 'Auto · 1.8 min per mark';
      return '<div class="gt-block"><h4>Time limit</h4><div class="gzw-presets">' +
        '<button type="button" class="gzw-chip ' + (limitMode === 'auto' ? 'on' : '') + '" data-gtl="auto">' + auto + '</button>' +
        '<button type="button" class="gzw-chip ' + (limitMode === 'none' ? 'on' : '') + '" data-gtl="none">No limit (stopwatch)</button></div></div>';
    }
    function subjectCards(cur, withCount) {
      return '<div class="subjects gt-subjects">' + subjects.map(function (s) {
        var tn = topicsOf(s[0]).length, n = pool(s[0]).length;
        return '<button type="button" class="subject ' + (cur === s[0] ? 'selected' : '') + '" data-gts="' + s[0] + '"' + (n ? '' : ' disabled') + '><span class="ico">' + s[4] + '</span><strong>' + esc(s[1]) + '</strong><small>' + n + ' questions · ' + tn + ' topics</small></button>';
      }).join('') + '</div>';
    }
    function counts(list, cur, attr) {
      return '<div class="gzw-presets">' + list.map(function (n) { return '<button type="button" class="gzw-chip ' + (n === cur ? 'on' : '') + '" ' + attr + '="' + n + '">' + n + '</button>'; }).join('') + '</div>';
    }
    function fit(opts, max) { var o = opts.filter(function (n) { return n <= max; }); return o.length ? o : [max]; }

    /* ------------------------------------------------------------ panels */
    function vTopic() {
      var h = '<div class="gt-card"><h3>Topic-wise test</h3><p class="gt-sub">Drill the topics you choose in one subject. Questions are spread evenly across them.</p>' +
        '<div class="gt-block"><h4>1 &middot; Subject</h4>' + subjectCards(T.sub) + '</div>';
      if (T.sub) {
        var tl = topicsOf(T.sub), av = pool(T.sub, T.topics).length;
        h += '<div class="gt-block"><h4>2 &middot; Topics</h4><div class="gzw-nav" style="margin:0 0 6px"><button type="button" class="secondary gzw-mini" data-gtt="all">Select all</button><button type="button" class="secondary gzw-mini" data-gtt="none">Clear</button><span class="gzw-hint">' + (T.topics.length ? T.topics.length + ' of ' + tl.length + ' selected' : 'Tick at least one topic') + '</span></div><div class="gzw-topics">' +
          tl.map(function (x, i) { return '<button type="button" class="gzw-chip ' + (T.topics.indexOf(x.t) > -1 ? 'on' : '') + '" data-gtt="' + i + '">' + esc(x.t) + ' <small>' + x.n + '</small></button>'; }).join('') + '</div></div>';
        if (T.topics.length) {
          var cs = fit([10, 15, 20, 25, 30], Math.min(30, av)); if (cs.indexOf(T.n) < 0) T.n = cs[cs.length - 1];
          h += '<div class="gt-block"><h4>3 &middot; Number of questions</h4>' + counts(cs, T.n, 'data-gtn') + '</div>' + timeRow(T.n * 1.5) +
            '<div class="gt-go"><button type="button" class="primary" data-gtgo="topic">Start topic test &middot; ' + T.n + ' questions</button></div>';
        }
      }
      return h + '</div>';
    }
    function vSubject() {
      var h = '<div class="gt-card"><h3>Subject-wise test</h3><p class="gt-sub">A test on a whole subject, spread evenly over all of its topics.</p><div class="gt-block"><h4>1 &middot; Subject</h4>' + subjectCards(SW.sub) + '</div>';
      if (SW.sub) {
        var av = pool(SW.sub).length, cs = fit([15, 20, 25, 30, 40, 55], Math.min(55, av)); if (cs.indexOf(SW.n) < 0) SW.n = cs.indexOf(30) > -1 ? 30 : cs[cs.length - 1];
        h += '<div class="gt-block"><h4>2 &middot; Number of questions</h4>' + counts(cs, SW.n, 'data-gtw') + '</div>' + timeRow(SW.n * 1.5) +
          '<div class="gt-go"><button type="button" class="primary" data-gtgo="subject">Start ' + esc(subOf(SW.sub)[2]) + ' test &middot; ' + SW.n + ' questions</button></div>';
      }
      return h + '</div>';
    }
    function vFull() {
      var yrs = [2024, 2025, 2026].filter(function (y) { return bank.filter(function (q) { return q.year === y; }).length >= 65; });
      return '<div class="gt-grid2"><div id="gt-mockslot"></div><div class="gt-card"><h3>Real GATE DA papers</h3><p class="gt-sub">The actual papers, in the original question order. 65 questions, 100 marks, 3 hours, marked at the end.</p>' +
        '<div class="gt-papers">' + (yrs.length ? yrs.map(function (y) { return '<button type="button" class="gt-paper" data-gtp="' + y + '"><b>GATE DA ' + y + '</b><span>65 questions · 100 marks · 3 h</span></button>'; }).join('') : '<p class="gt-sub">The real papers are not in this question bank.</p>') + '</div>' + timeRow(0).replace('Auto · 1.8 min per mark', 'Auto · 3 hours') + '</div></div>';
    }
    function vGen() {
      return '<div class="gt-card"><h3>Generate GATE DA test</h3><p class="gt-sub">Build your own test. Pick a subject, choose its topics, set the number of questions and how many should be PYQs. Repeat for every subject you want, then generate the timed test.</p>' +
        '<div id="gt-wiz"></div>' + timeRow(0) + '<div class="gt-go"><button type="button" class="primary" id="gt-genbtn" style="display:none">Generate GATE DA test</button></div></div>';
    }
    function mountMock() {
      var slot = $('gt-mockslot');
      if (slot && parts.qm && parts.qm.parentNode !== slot) slot.appendChild(parts.qm);
    }
    function drawTabs() {
      $('gt-tabs').innerHTML = TABS.map(function (t) { return '<button type="button" role="tab" aria-selected="' + (t[0] === tab) + '" class="gt-tab ' + (t[0] === tab ? 'on' : '') + '" data-gtab="' + t[0] + '">' + t[1] + '</button>'; }).join('');
    }
    function draw() {
      drawTabs();
      var p = $('gt-panel');
      p.innerHTML = tab === 'topic' ? vTopic() : tab === 'subject' ? vSubject() : tab === 'full' ? vFull() : vGen();
      if (tab === 'full') mountMock();
      if (tab === 'gen') {
        wiz = window.GZ_makeWizard({ host: $('gt-wiz'), btn: $('gt-genbtn'), onGenerate: function (list, parts2) {
          launch(list, { title: 'GATE DA · Custom test' });
          if (questions.__test) { sessionDescription = 'Custom test · ' + sessionDescription.split(' · ').slice(1).join(' · ') + ' · ' + parts2.join(', '); persistSession(); }
        } });
      } else wiz = null;
    }
    /* time-limit toggles re-draw only their own row, so wizard progress is never lost */
    function setLimit(v) {
      limitMode = v;
      document.querySelectorAll('#gt-panel [data-gtl]').forEach(function (b) { b.classList.toggle('on', b.getAttribute('data-gtl') === v); });
    }

    /* ------------------------------------------------------------ test builders */
    function startTopic() {
      var p = pool(T.sub, T.topics); if (!p.length) return;
      var list = shuffleQuestions(rrPick(Array.from(groupBy(shuffleQuestions(p), function (q) { return q.topic; }).values()), Math.min(T.n, p.length)));
      launch(list, { title: 'Topic test · ' + subOf(T.sub)[2] + (T.topics.length === 1 ? ' · ' + T.topics[0] : '') });
    }
    function startSubject() {
      var p = pool(SW.sub); if (!p.length) return;
      var list = shuffleQuestions(rrPick(Array.from(groupBy(shuffleQuestions(p), function (q) { return q.topic; }).values()), Math.min(SW.n, p.length)));
      launch(list, { title: 'Subject test · ' + subOf(SW.sub)[2] });
    }
    function startPaper(y) {
      var list = bank.filter(function (q) { return q.year === y; }).sort(function (a, b) { return a.examQuestion - b.examQuestion; });
      launch(list, { title: 'GATE DA ' + y + ' · Full paper', limit: 3 * 3600 });
    }

    /* ------------------------------------------------------------ clicks */
    page.addEventListener('click', function (e) {
      var t = e.target.closest && e.target.closest('button'); if (!t || t.disabled) return;
      if (t.hasAttribute('data-gtab')) { tab = t.getAttribute('data-gtab'); return draw(); }
      if (t.hasAttribute('data-gtl')) return setLimit(t.getAttribute('data-gtl'));
      if (t.hasAttribute('data-gts')) {
        var id = t.getAttribute('data-gts');
        if (tab === 'topic') { if (T.sub !== id) { T.sub = id; T.topics = []; } } else SW.sub = id;
        return draw();
      }
      if (t.hasAttribute('data-gtt')) {
        var v = t.getAttribute('data-gtt'), tl = topicsOf(T.sub);
        if (v === 'all') T.topics = tl.map(function (x) { return x.t; });
        else if (v === 'none') T.topics = [];
        else { var nm = tl[+v].t, k = T.topics.indexOf(nm); if (k > -1) T.topics.splice(k, 1); else T.topics.push(nm); }
        return draw();
      }
      if (t.hasAttribute('data-gtn')) { T.n = +t.getAttribute('data-gtn'); return draw(); }
      if (t.hasAttribute('data-gtw')) { SW.n = +t.getAttribute('data-gtw'); return draw(); }
      if (t.hasAttribute('data-gtp')) return startPaper(+t.getAttribute('data-gtp'));
      var go = t.getAttribute('data-gtgo');
      if (go === 'topic') startTopic(); else if (go === 'subject') startSubject();
    });

    /* ------------------------------------------------------------ navigation (same pattern as Grind) */
    function leave() { page.classList.add('hide'); nav.classList.remove('active'); }
    var origShow = window.show;
    window.show = function () { leave(); return origShow.apply(this, arguments); };
    function open() {
      window.show('home'); home.classList.add('hide'); page.classList.remove('hide');
      document.querySelectorAll('.nav button').forEach(function (b) { b.classList.toggle('active', b === nav); });
      $('crumb').textContent = 'Test studio'; document.body.setAttribute('data-gz-page', 'tests');
      draw(); window.scrollTo(0, 0);
      if (GZ.emit) GZ.emit('page', { page: 'tests' });
    }
    nav.onclick = open;
    document.addEventListener('click', function (e) {
      var b = e.target.closest && e.target.closest('.nav button');
      if (b && b !== nav) leave();
    });
    window.gzTests = { tab: function (t) { tab = t; open(); } };
    /* the full mock starts through the app's own button; mark it as a Test studio set so Exit returns here */
    document.addEventListener('click', function (e) {
      if (e.target.closest && e.target.closest('#quick-start')) setTimeout(function () { try { if (mock && questions.length) questions.__origin = 'tests'; } catch (x) {} }, 0);
    });

    /* ------------------------------------------------------------ look */
    var css = document.createElement('style');
    css.textContent = [
      '#tests{color:var(--ink)}#tests h1{font:700 40px "Fraunces",Georgia,serif;margin:0 0 4px}#tests h2{font-size:19px;margin:30px 0 12px}',
      '#tests h3{margin:0 0 4px;font:700 20px "Bricolage Grotesque","IBM Plex Sans",sans-serif;color:var(--ink)}',
      '#tests h4{margin:0 0 8px;font:600 13px "IBM Plex Mono",monospace;letter-spacing:.06em;text-transform:uppercase;color:var(--muted)}',
      '.gt-sub{color:var(--muted);margin:0 0 16px;font-size:14.5px}',
      'html:root body[data-gz-page="tests"] .content{max-width:1280px !important}html:root body #tests{width:100%;max-width:none !important}',
      '.gt-tabs{display:flex;flex-wrap:wrap;gap:8px;margin:0 0 18px}',
      '.gt-tab{padding:11px 18px;border-radius:14px;border:1px solid var(--line);background:transparent;color:var(--ink);font:600 14.5px "IBM Plex Sans",system-ui,sans-serif;cursor:pointer;transition:background .15s,border-color .15s}',
      '.gt-tab:hover{border-color:#60a5fa}.gt-tab.on{background:linear-gradient(120deg,#2563eb,#60a5fa);border-color:#93c5fd;color:#00040f}',
      '.gt-card{padding:22px 24px;border:1px solid var(--line);border-radius:26px 26px 26px 8px;background:rgba(5,7,15,.62)}',
      ':root:not(.dark) .gt-card{background:rgba(255,255,255,.7)}',
      '.gt-block{margin:18px 0 0}.gt-go{margin-top:22px}.gt-go .primary{padding:14px 26px}',
      '.gt-subjects{grid-template-columns:repeat(auto-fill,minmax(210px,1fr)) !important}.gt-subjects .subject:disabled{opacity:.4;cursor:not-allowed}',
      '.gt-grid2{display:grid;grid-template-columns:repeat(auto-fit,minmax(340px,1fr));gap:18px;align-items:stretch}',
      '.gt-grid2 .quick-mix{height:100%;margin:0 !important;display:grid !important;grid-template-columns:1fr !important;align-content:space-between;gap:16px !important;border-radius:26px 26px 26px 8px !important;padding:22px 24px !important}',
      '.gt-grid2 .quick-mix h2{font-size:23px !important;margin:0 0 6px}.gt-grid2 .quick-mix p{font-size:14px !important;margin:0}',
      '.gt-grid2 .quick-actions{display:block !important}.gt-grid2 .quick-actions button{width:100%}',
      '.gt-papers{display:grid;gap:10px;margin:0 0 6px}',
      '.gt-paper{display:flex;justify-content:space-between;align-items:center;gap:12px;padding:14px 18px;border-radius:14px;border:1px solid var(--line);background:rgba(127,127,127,.07);color:var(--ink);cursor:pointer;text-align:left;font:600 15px "IBM Plex Sans",system-ui,sans-serif}',
      '.gt-paper:hover{border-color:#60a5fa;background:rgba(37,99,235,.2)}.gt-paper span{color:var(--muted);font-weight:400;font-size:13px}',
      '.gt-extra{margin-top:12px}.gt-extra>#gz-stats{margin-bottom:18px}',
      '.gt-row2{display:grid;grid-template-columns:repeat(auto-fit,minmax(320px,1fr));gap:18px;align-items:stretch}.gt-row2>*{margin:0 !important;width:auto !important;max-width:none !important}',
      '#tests .gzw-chip,#tests .gzw-mini{cursor:pointer}',
      '@media(max-width:620px){#tests h1{font-size:32px}.gt-card{padding:18px}}',
      '@media (prefers-reduced-motion:reduce){.gt-tab{transition:none}}'
    ].join('');
    document.head.appendChild(css);
  });
})();
