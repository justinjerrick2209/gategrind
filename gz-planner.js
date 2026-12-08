/* Gate Zone AI Study Planner (additive: does not edit any of your existing code).

   What it does
   - Adds an "AI Study Planner" card in the blank space next to the subject cards in "Build your practice set".
   - You tell it: how many days you have, how many hours you can study per day, which subjects / topics you want,
     your level, study style, PYQ share, Practice or Timed mode, and any free-text notes ("weak in eigenvalues"...).
   - It asks your AI (the keys from Profile > AI tutor, through window.aiCall) to plan every day, then checks the answer
     against the real question bank: topics are matched to real topic names, question counts are limited to the daily budget
     and to what the bank really holds, and the exact questions are chosen (no question is used twice in a plan).
   - If the AI is not available (no key, limit reached, bad reply) the plan is built by an offline planner instead,
     so you always get a plan.
   - Every day of the plan is a ready test: "Start Day N test". Finished days are ticked with their score.
   - The plan is stored on this device only, per account (GZ.store('aiplan')).

   Load it LAST in practice.html (after gz-core.js, gz-plan.js):   <script src="gz-planner.js"></script>
   Undo: delete that line. Console: GZPlanner.get() shows the saved plan. */
(function () {
  if (window.__gzPlanner) return; window.__gzPlanner = 1;
  var GZ = window.GZ;
  if (!GZ || !GZ.startSet || !GZ.store || typeof bank === 'undefined' || typeof subjects === 'undefined' || typeof subjectOf !== 'function') {
    try { console.warn('[gz-planner] needs gz-core.js and the practice page; not started'); } catch (e) {}
    return;
  }

  var esc = GZ.esc, store = GZ.store('aiplan');
  var MAXDAYS = 60, AI_FULL_MAX = 21;
  var MIN_PER_Q = 3.4;                                   /* average minutes to solve + check one GATE question */
  var SOLVE = { Learn: 0.45, Balanced: 0.65, Practice: 0.85 };   /* share of the study time spent on questions */
  var STYLE_LABEL = { Learn: 'Learn first', Balanced: 'Balanced', Practice: 'Practice heavy' };
  var TIPS = [
    'Before the test, spend 15 minutes revising the formulas and rules for today\u2019s topics.',
    'After the test, tag every wrong question and write one line on why you missed it.',
    'Attempt the whole set once without peeking at answers, then review every mistake.',
    'Make a flashcard with the 3 most useful formulas or rules from today.',
    'For each wrong answer, solve a similar question again on paper before you move on.',
    'Skim yesterday\u2019s mistakes for 10 minutes before you start. This is cheap, strong revision.'
  ];

  /* ------------------------------------------------------------------ small helpers */
  var clamp = function (v, a, b) { return Math.max(a, Math.min(b, v)); };
  var low = function (s) { return String(s == null ? '' : s).toLowerCase().trim(); };
  function shuf(a) { a = a.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  function rank(id) {
    var s = low(id);
    return /prob/.test(s) ? 0 : /linear/.test(s) ? 1 : /calc/.test(s) ? 2 : /dsa|prog/.test(s) ? 3 : /dbms|data/.test(s) ? 4 : /^ml|mach/.test(s) ? 5 : /^ai|artif/.test(s) ? 6 : 7;
  }
  function subRow(id) { for (var i = 0; i < subjects.length; i++) if (subjects[i][0] === id) return subjects[i]; return null; }
  var subName = function (id) { var s = subRow(id); return s ? s[1] : id; };
  var subShort = function (id) { var s = subRow(id); return s ? s[2] : id; };
  var subIcon = function (id) { var s = subRow(id); return s ? s[4] : ''; };

  /* ------------------------------------------------------------------ question bank index */
  var CAT = null, CATLEN = -1, BYT = null;
  function catalog() {
    if (CAT && CATLEN === bank.length) return CAT;
    CAT = {}; BYT = {}; CATLEN = bank.length;
    subjects.forEach(function (s) { CAT[s[0]] = { order: [], map: {} }; });
    bank.forEach(function (q) {
      var id = subjectOf(q), c = CAT[id]; if (!c) return;
      var m = c.map[q.topic]; if (!m) { m = c.map[q.topic] = { t: q.topic, n: 0, py: 0 }; c.order.push(m); }
      m.n++; if (q.year) m.py++;
      (BYT[id + '|' + q.topic] = BYT[id + '|' + q.topic] || []).push(q);
    });
    return CAT;
  }
  function topicsOf(id) { var c = catalog()[id]; return c ? c.order : []; }
  function attempted() { var s = {}; try { GZ.attempts().forEach(function (a) { if (a && a.qid) s[a.qid] = 1; }); } catch (e) {} return s; }

  /* ------------------------------------------------------------------ the student's request (form) */
  function defaults() {
    var f = { days: 7, hours: 2, level: 'Intermediate', style: 'Balanced', pyq: 40, mode: 'Practice', notes: '', sel: {} };
    subjects.forEach(function (s) { var o = {}; topicsOf(s[0]).forEach(function (t) { o[t.t] = true; }); f.sel[s[0]] = o; });
    return f;
  }
  function selSubs(f) { return subjects.map(function (s) { return s[0]; }).filter(function (id) { return f.sel[id] && topicsOf(id).some(function (t) { return f.sel[id][t.t]; }); }).sort(function (a, b) { return rank(a) - rank(b); }); }
  function selTopics(f) {          /* [{sub, topic, n, py}] in a sensible teaching order */
    var out = [];
    selSubs(f).forEach(function (id) {
      var ts = topicsOf(id).filter(function (t) { return f.sel[id][t.t]; });
      ts = ts.filter(function (t) { return !/^mixed/i.test(t.t); }).concat(ts.filter(function (t) { return /^mixed/i.test(t.t); }));
      ts.forEach(function (t) { out.push({ sub: id, topic: t.t, n: t.n, py: t.py }); });
    });
    return out;
  }
  var poolSize = function (f) { return selTopics(f).reduce(function (a, x) { return a + x.n; }, 0); };
  var perDay = function (f) { return clamp(Math.round(f.hours * 60 * SOLVE[f.style] / MIN_PER_Q), 5, 60); };

  /* ------------------------------------------------------------------ picking real questions */
  function pick(sub, topic, n, pyWant, used, att) {
    var all = (BYT[sub + '|' + topic] || []).filter(function (q) { return !used[q.id]; });
    var seen = function (a, b) { return (att[a.id] ? 1 : 0) - (att[b.id] ? 1 : 0); };      /* questions you have not attempted first */
    var py = shuf(all.filter(function (q) { return q.year; })).sort(seen), rs = shuf(all.filter(function (q) { return !q.year; })).sort(seen);
    n = Math.max(0, Math.min(n, all.length));
    var P = Math.min(pyWant || 0, n, py.length), R = n - P;
    if (R > rs.length) { P = Math.min(py.length, P + (R - rs.length)); R = rs.length; }
    var out = py.slice(0, P).concat(rs.slice(0, R));
    out.forEach(function (q) { used[q.id] = 1; });
    return out.map(function (q) { return q.id; });
  }
  function addTask(day, sub, topic, ids) {
    if (!ids.length) return;
    for (var i = 0; i < day.tasks.length; i++) if (day.tasks[i].sub === sub && day.tasks[i].topic === topic) { day.tasks[i].ids = day.tasks[i].ids.concat(ids); return; }
    day.tasks.push({ sub: sub, topic: topic, ids: ids.slice() });
  }
  var newDay = function () { return { focus: '', tip: '', tasks: [], done: false, score: null }; };
  var dayIds = function (d) { return [].concat.apply([], d.tasks.map(function (t) { return t.ids; })); };
  function dayMins(d) { var m = 0; dayIds(d).forEach(function (id) { var q = GZ.q(id); m += 2 * ((q && +q.marks) || 1); }); return Math.max(5, Math.round(m / 5) * 5); }
  function taskPy(t) { var n = 0; t.ids.forEach(function (id) { var q = GZ.q(id); if (q && q.year) n++; }); return n; }
  function autoFocus(d) {
    if (!d.tasks.length) return 'Catch-up and revision day';
    var names = [], subs = {};
    d.tasks.forEach(function (t) { if (names.indexOf(t.topic) < 0) names.push(t.topic); subs[t.sub] = 1; });
    var one = Object.keys(subs).length === 1 ? subShort(d.tasks[0].sub) + ': ' : '';
    return one + names[0] + (names.length > 1 ? ' + ' + (names.length - 1) + ' more' : '');
  }

  /* weak topics named in the notes ("weak in eigenvalues, Bayes") get double weight offline too */
  function boost(x, notes) {
    var n = low(notes); if (!n) return 1;
    var words = (low(x.topic) + ' ' + low(subName(x.sub))).split(/[^a-z]+/).filter(function (w) { return w.length > 3 && !/^(data|mixed|basic|theory|learning|and|with|science)$/.test(w); });
    return words.some(function (w) { return n.indexOf(w.replace(/s$/, '')) > -1; }) ? 2 : 1;
  }

  /* ------------------------------------------------------------------ offline planner (also tops up and repairs the AI plan) */
  function localPlan(f) {
    catalog();
    var Q = perDay(f), D = f.days, used = {}, att = attempted(), sel = selTopics(f), P = poolSize(f);
    var rev = D >= 4 ? Math.min(Q, Math.floor(P * 0.2)) : 0, mainDays = D - (rev ? 1 : 0), main = Math.min(P - rev, mainDays * Q);
    var W = sel.reduce(function (s, x) { return s + x.n * boost(x, f.notes); }, 0);
    var al = sel.map(function (x) { var r = main * x.n * boost(x, f.notes) / W; return { x: x, a: Math.min(x.n, Math.floor(r)), r: r - Math.floor(r) }; });
    var left = main - al.reduce(function (s, o) { return s + o.a; }, 0);
    var order = al.slice().sort(function (a, b) { return b.r - a.r; }), moved = true;
    while (left > 0 && moved) { moved = false; order.forEach(function (o) { if (left > 0 && o.a < o.x.n) { o.a++; left--; moved = true; } }); }
    var base = Math.floor(main / mainDays), extra = main - base * mainDays, caps = [], days = [], i;
    for (i = 0; i < mainDays; i++) { caps.push(base + (i < extra ? 1 : 0)); days.push(newDay()); }
    var di = 0, room = caps[0] || 0;
    al.forEach(function (o) {
      var a = o.a;
      while (a > 0 && di < mainDays) {
        if (room <= 0) { di++; room = caps[di] || 0; continue; }
        var take = Math.min(a, room);
        addTask(days[di], o.x.sub, o.x.topic, pick(o.x.sub, o.x.topic, take, Math.round(take * f.pyq / 100), used, att));
        a -= take; room -= take;
      }
    });
    if (rev) {
      var rd = newDay(), lists = sel.map(function (x) { return { x: x, ids: shuf((BYT[x.sub + '|' + x.topic] || []).filter(function (q) { return !used[q.id]; })) }; }), cnt = 0;
      while (cnt < rev) {
        var any = false;
        lists.forEach(function (l) { if (cnt < rev && l.ids.length) { var q = l.ids.pop(); used[q.id] = 1; addTask(rd, l.x.sub, l.x.topic, [q.id]); cnt++; any = true; } });
        if (!any) break;
      }
      rd.focus = 'Mixed revision test'; rd.tip = 'Treat this as a mini exam: no hints, keep an eye on the clock, and review mistakes afterwards.';
      days.push(rd);
    }
    while (days.length < D) days.push(newDay());
    return days;
  }

  /* ------------------------------------------------------------------ AI: prompt, parse, validate */
  function catalogText(f) {
    return selSubs(f).map(function (id) {
      return id + ': ' + subName(id) + '\n' + topicsOf(id).filter(function (t) { return f.sel[id][t.t]; }).map(function (t) { return '  - ' + t.t + ' (n=' + t.n + ', pyq=' + t.py + ')'; }).join('\n');
    }).join('\n');
  }
  function header(f) {
    var left = 0; try { if (typeof daysToExam === 'function') left = daysToExam(); } catch (e) {}
    return 'STUDENT\n- Days available: ' + f.days + '\n- Study time per day: ' + f.hours + ' hours, of which about ' + perDay(f) + ' questions a day can be practised (hard maximum ' + perDay(f) + ')' +
      '\n- Level: ' + f.level + '\n- Study style: ' + STYLE_LABEL[f.style] + '\n- Wants about ' + f.pyq + '% of the questions to be previous-year questions (PYQ)' +
      '\n- Extra notes from the student: ' + (f.notes.trim() ? JSON.stringify(f.notes.trim().slice(0, 600)) : 'none') + (left > 0 ? '\n- Days left to the real GATE DA exam: ' + left : '');
  }
  function fullPrompt(f) {
    return 'You are an expert GATE Data Science & AI (DA) study planner. Build a ' + f.days + '-day practice plan for one student.\n\n' + header(f) +
      '\n\nAVAILABLE TOPICS (use the subject id and the topic text EXACTLY as written; n = questions in the bank, pyq = how many of those are PYQs)\n' + catalogText(f) +
      '\n\nRULES\n1. Return ONLY valid JSON. No markdown, no code fences, no commentary.\n2. Exactly ' + f.days + ' entries in "days", numbered 1 to ' + f.days + '.' +
      '\n3. Each day has 1 to 4 tasks and the day\'s question total is between ' + Math.round(perDay(f) * 0.8) + ' and ' + perDay(f) + '.' +
      '\n4. Cover every listed topic at least once when capacity allows. Give bigger, harder or weaker topics more questions, and obey the student\'s notes and level.' +
      '\n5. Teach in a sensible order (foundations before applications, for example Probability and Linear Algebra before Machine Learning). Mix subjects on a day when it helps, and revisit hard topics a few days later (spaced revision).' +
      '\n6. If there are 4 or more days, make the last day a mixed revision of earlier topics.' +
      '\n7. Across the whole plan never ask for more questions of a topic than its n. "pyq" must not exceed "questions".' +
      '\n\nSCHEMA\n{"summary":"2-3 sentences on the strategy","days":[{"day":1,"focus":"short title","tip":"one practical sentence for the study time outside the test","tasks":[{"subject":"<subject id>","topic":"<exact topic>","questions":10,"pyq":4}]}]}';
  }
  function summaryPrompt(f) {
    return 'You are an expert GATE Data Science & AI (DA) study coach.\n\n' + header(f) + '\n\nTOPICS\n' + catalogText(f) +
      '\n\nWrite a 3 sentence strategy for these ' + f.days + ' days (order of subjects, when to revise, how to use the daily hours). Return ONLY JSON like {"summary":"..."} with no markdown.';
  }
  function parseJSON(t) {
    t = String(t || '').replace(/```json|```/gi, ''); var a = t.indexOf('{'), b = t.lastIndexOf('}');
    if (a < 0 || b <= a) throw new Error('The AI reply was not a plan');
    return JSON.parse(t.slice(a, b + 1));
  }
  function normalize(j, f) {
    var sel = selTopics(f);
    var findSub = function (s) {
      s = low(s); if (!s) return '';
      for (var i = 0; i < subjects.length; i++) { var r = subjects[i]; if (low(r[0]) === s || low(r[1]) === s || low(r[2]) === s) return r[0]; }
      return '';
    };
    var findTopic = function (sub, t) {
      t = low(t); if (!t) return null;
      var pool = sub ? sel.filter(function (x) { return x.sub === sub; }) : sel, i;
      for (i = 0; i < pool.length; i++) if (low(pool[i].topic) === t) return pool[i];
      for (i = 0; i < pool.length; i++) if (low(pool[i].topic).indexOf(t) > -1 || t.indexOf(low(pool[i].topic)) > -1) return pool[i];
      return sub ? findTopic('', t) : null;
    };
    var days = j && j.days; if (!Array.isArray(days) || !days.length) throw new Error('The AI reply had no days');
    var out = [], valid = 0;
    for (var i = 0; i < f.days; i++) {
      var d = days[i] || {}, tasks = [];
      (Array.isArray(d.tasks) ? d.tasks : []).forEach(function (t) {
        var p = findTopic(findSub(t.subject || t.sub), t.topic); if (!p) return;
        var n = Math.max(1, Math.round(+t.questions || +t.n || 0)); tasks.push({ sub: p.sub, topic: p.topic, n: n, py: clamp(Math.round(+t.pyq || 0), 0, n) });
      });
      if (tasks.length) valid++;
      out.push({ focus: String(d.focus || '').slice(0, 80), tip: String(d.tip || '').slice(0, 240), tasks: tasks });
    }
    if (valid < Math.ceil(f.days / 2)) throw new Error('The AI reply could not be used');
    return { days: out, summary: String(j.summary || '').slice(0, 700) };
  }
  function fromAI(raw, f) {
    catalog();
    var Q = perDay(f), used = {}, att = attempted(), list = [];
    raw.days.forEach(function (d) {
      var tot = d.tasks.reduce(function (a, t) { return a + t.n; }, 0), k = tot > Q ? Q / tot : 1, day = newDay();
      day.focus = d.focus; day.tip = d.tip;
      d.tasks.forEach(function (t) { addTask(day, t.sub, t.topic, pick(t.sub, t.topic, Math.max(1, Math.floor(t.n * k)), Math.round(t.py * k), used, att)); });
      list.push(day);
    });
    var sel = selTopics(f);                                   /* top up days that came out too light */
    list.forEach(function (d) {
      var need = Math.ceil(Q * 0.75) - dayIds(d).length; if (need <= 0) return;
      var pairs = d.tasks.map(function (t) { return { sub: t.sub, topic: t.topic }; }).concat(shuf(sel));
      for (var i = 0; i < pairs.length && need > 0; i++) {
        var ids = pick(pairs[i].sub, pairs[i].topic, need, Math.round(need * f.pyq / 100), used, att);
        if (ids.length) { addTask(d, pairs[i].sub, pairs[i].topic, ids); need -= ids.length; }
      }
    });
    return list;
  }

  /* ------------------------------------------------------------------ build a plan */
  async function buildPlan(f) {
    catalog();
    var list = null, summary = '', by = 'offline', note = '';
    try {
      if (typeof window.aiCall !== 'function') throw new Error('The AI is not available on this page.');
      if (f.days <= AI_FULL_MAX) {
        var raw = normalize(parseJSON(await window.aiCall(fullPrompt(f))), f);
        list = fromAI(raw, f); summary = raw.summary; by = 'ai';
      } else {
        list = localPlan(f);
        try { summary = String(parseJSON(await window.aiCall(summaryPrompt(f))).summary || '').slice(0, 700); by = 'ai-summary'; } catch (e2) { by = 'offline'; note = String((e2 && e2.message) || e2); }
      }
    } catch (e) { note = String((e && e.message) || e); list = null; by = 'offline'; }
    if (!list) list = localPlan(f);
    var total = 0; list.forEach(function (d, i) {
      d.focus = d.focus || autoFocus(d); d.tip = d.tip || TIPS[i % TIPS.length]; total += dayIds(d).length;
    });
    if (!total) throw new Error('No questions are available for that selection.');
    if (!summary) summary = 'A ' + f.days + '-day plan of about ' + perDay(f) + ' questions a day for ' + f.hours + ' hour' + (f.hours === 1 ? '' : 's') + ' of study, built from your topics. Use the time outside the test to read concepts and review mistakes.';
    return { v: 1, id: Date.now().toString(36), created: Date.now(), startDay: GZ.today(), nDays: f.days, hours: f.hours, mode: f.mode, by: by, note: note, summary: summary, form: f, list: list, active: -1 };
  }

  /* ------------------------------------------------------------------ saved plan */
  var plan = null;
  function loadPlan() { try { var p = store.get(null); plan = p && p.v === 1 && Array.isArray(p.list) ? p : null; } catch (e) { plan = null; } return plan; }
  function savePlan() { try { if (plan) store.set(plan); else store.remove(); } catch (e) {} }
  var nextDay = function () { if (!plan) return -1; for (var i = 0; i < plan.list.length; i++) if (!plan.list[i].done && dayIds(plan.list[i]).length) return i; return -1; };

  function startDay(i) {
    if (!plan || !plan.list[i]) return;
    var d = plan.list[i], qs = shuf(dayIds(d).map(function (id) { return GZ.q(id); }).filter(Boolean));
    if (!qs.length) return;
    plan.active = i; savePlan(); closeModal();
    GZ.startSet(qs, 'AI plan \u00b7 Day ' + (i + 1) + ' \u00b7 ' + d.focus, plan.mode);
  }
  GZ.on('finished', function (snap) {
    try {
      if (!plan || plan.active < 0 || !plan.list[plan.active]) return;
      var d = plan.list[plan.active], mine = {}; dayIds(d).forEach(function (id) { mine[id] = 1; });
      var res = (snap && snap.results) || [], hit = res.filter(function (r) { return mine[r.qid]; }).length;
      if (res.length && hit >= 0.8 * res.length) {
        var ok = res.filter(function (r) { return r.result === 'ok'; }).length;
        d.done = true; d.score = { ok: ok, tot: res.length }; plan.active = -1; savePlan(); refreshCard();
      }
    } catch (e) { GZ.log('planner finished failed', e); }
  });

  /* ------------------------------------------------------------------ styles */
  var css = document.createElement('style'); css.id = 'gzai-css';
  css.textContent =
    '.gzai-card{grid-column:1/-1;position:relative;overflow:hidden;display:flex;flex-direction:column;justify-content:space-between;gap:8px;min-height:76px;padding:14px 16px;border-radius:18px;border:1px solid rgba(96,165,250,.6);' +
      'background:radial-gradient(120% 150% at 0% 0%,rgba(59,130,246,.30),rgba(5,7,15,.96) 62%);color:var(--ink,#eef4ff);text-align:left;cursor:pointer;transition:transform .15s,box-shadow .2s,border-color .2s}' +
    '.gzai-card:hover,.gzai-card:focus-visible{transform:translateY(-2px);border-color:#93c5fd;box-shadow:0 10px 30px -10px rgba(59,130,246,.7);outline:none}' +
    '.gzai-card::after{content:"\\2726";position:absolute;right:14px;bottom:2px;font-size:74px;line-height:1;color:rgba(96,165,250,.13);pointer-events:none}' +
    '.gzai-card strong{display:flex;align-items:center;gap:8px;font:700 16px "Bricolage Grotesque","IBM Plex Sans",sans-serif;color:var(--ink,#eef4ff)}' +
    '.gzai-card strong i{font-style:normal;display:grid;place-items:center;width:28px;height:28px;border-radius:9px;background:rgba(59,130,246,.25);color:#93c5fd;font-size:14px}' +
    '.gzai-card p{margin:0;color:var(--muted,#9fb0d0);font-size:13px;line-height:1.45;max-width:46ch}' +
    '.gzai-cta{display:inline-flex;align-items:center;gap:6px;align-self:flex-start;padding:7px 13px;border-radius:99px;background:linear-gradient(135deg,#3b82f6,#1d4ed8);color:#fff;font:600 13px "IBM Plex Sans",sans-serif;border:0;cursor:pointer}' +
    '.gzai-cta.ghost{background:rgba(59,130,246,.16);color:#bfdbfe;border:1px solid rgba(96,165,250,.4)}' +
    '.gzai-actions{display:flex;gap:8px;flex-wrap:wrap;position:relative;z-index:1}' +
    '.gzai-wrap{position:fixed;inset:0;z-index:300;display:grid;place-items:center;padding:16px;background:rgba(2,5,14,.72);backdrop-filter:blur(4px)}' +
    '.gzai-panel{width:min(780px,100%);max-height:min(92vh,900px);display:flex;flex-direction:column;border-radius:20px;border:1px solid rgba(96,165,250,.45);background:#080d1c;color:#e8f0ff;box-shadow:0 30px 80px -20px rgba(0,0,0,.8);font:400 14.5px/1.5 "IBM Plex Sans",system-ui,sans-serif}' +
    ':root:not(.dark) .gzai-panel{background:#f7faff;color:#0f1a33;border-color:rgba(37,99,235,.4)}' +
    '.gzai-head{display:flex;align-items:flex-start;gap:12px;padding:18px 20px 10px}.gzai-head h2{margin:0;font:700 21px "Bricolage Grotesque","IBM Plex Sans",sans-serif}' +
    '.gzai-head p{margin:2px 0 0;color:#9fb0d0;font-size:13.5px}:root:not(.dark) .gzai-head p{color:#51618a}.gzai-head>div{flex:1}' +
    '.gzai-x{width:34px;height:34px;border-radius:10px;border:1px solid rgba(96,165,250,.35);background:transparent;color:inherit;cursor:pointer;font-size:16px}' +
    '.gzai-body{padding:6px 20px 14px;overflow:auto;flex:1}.gzai-foot{display:flex;gap:10px;justify-content:flex-end;flex-wrap:wrap;padding:12px 20px 16px;border-top:1px solid rgba(96,165,250,.2)}' +
    '.gzai-sec{margin:14px 0 0}.gzai-sec>h4{margin:0 0 6px;font:600 14.5px "IBM Plex Sans",sans-serif}.gzai-sec>h4 small{font-weight:400;color:#9fb0d0;margin-left:6px}' +
    '.gzai-two{display:grid;grid-template-columns:1fr 1fr;gap:18px}@media(max-width:620px){.gzai-two{grid-template-columns:1fr}}' +
    '.gzai-chips{display:flex;flex-wrap:wrap;gap:7px;margin:6px 0}' +
    '.gzai-chip{padding:7px 12px;border-radius:10px;border:1px solid rgba(96,165,250,.32);background:rgba(255,255,255,.05);color:inherit;cursor:pointer;font:500 13px "IBM Plex Sans",sans-serif}' +
    '.gzai-chip small{margin-left:6px;color:#9fb0d0;font:500 11px "IBM Plex Mono",monospace}' +
    '.gzai-chip.on{border-color:#60a5fa;background:rgba(59,130,246,.3);color:#fff}:root:not(.dark) .gzai-chip.on{color:#0b2a6b}' +
    '.gzai-big{font:800 38px/1 "Bricolage Grotesque","IBM Plex Sans",sans-serif;color:#93c5fd;min-width:2.4ch;display:inline-block}:root:not(.dark) .gzai-big{color:#1d4ed8}' +
    '.gzai-row{display:flex;align-items:center;gap:14px}.gzai-row input[type=range]{flex:1;accent-color:#60a5fa;min-width:120px}' +
    '.gzai-in{width:92px;padding:9px;border-radius:10px;border:1px solid rgba(96,165,250,.4);background:rgba(5,7,15,.5);color:inherit;text-align:center;font:600 16px "IBM Plex Mono",monospace}' +
    ':root:not(.dark) .gzai-in,:root:not(.dark) .gzai-ta{background:#fff}' +
    '.gzai-ta{width:100%;min-height:74px;resize:vertical;padding:10px 12px;border-radius:12px;border:1px solid rgba(96,165,250,.4);background:rgba(5,7,15,.5);color:inherit;font:400 14px/1.45 "IBM Plex Sans",sans-serif;box-sizing:border-box}' +
    '.gzai-sub{border:1px solid rgba(96,165,250,.25);border-radius:14px;padding:9px 12px;margin:0 0 8px;background:rgba(5,7,15,.25)}' +
    '.gzai-subh{display:flex;align-items:center;gap:10px;flex-wrap:wrap}.gzai-subh .ct{flex:1;color:#9fb0d0;font-size:12.5px}' +
    '.gzai-link{background:none;border:0;color:#93c5fd;cursor:pointer;font:500 13px "IBM Plex Sans",sans-serif;padding:4px 6px}:root:not(.dark) .gzai-link{color:#1d4ed8}' +
    '.gzai-budget{margin:14px 0 0;padding:10px 14px;border-radius:12px;background:rgba(59,130,246,.14);border:1px solid rgba(96,165,250,.3);font-size:13.5px}.gzai-budget b{color:#93c5fd}:root:not(.dark) .gzai-budget b{color:#1d4ed8}' +
    '.gzai-err{margin:12px 0 0;padding:10px 14px;border-radius:12px;background:rgba(239,68,68,.14);border:1px solid rgba(239,68,68,.45);font-size:13.5px}' +
    '.gzai-note{margin:10px 0 0;padding:10px 14px;border-radius:12px;background:rgba(245,158,11,.13);border:1px solid rgba(245,158,11,.4);font-size:13px}' +
    '.gzai-btn{padding:10px 18px;border-radius:12px;border:1px solid rgba(96,165,250,.4);background:transparent;color:inherit;cursor:pointer;font:600 14px "IBM Plex Sans",sans-serif}' +
    '.gzai-btn.pri{background:linear-gradient(135deg,#3b82f6,#1d4ed8);border-color:transparent;color:#fff}.gzai-btn:disabled{opacity:.5;cursor:not-allowed}' +
    '.gzai-load{display:grid;place-items:center;gap:14px;padding:60px 10px;text-align:center}' +
    '.gzai-spin{width:46px;height:46px;border-radius:50%;border:4px solid rgba(96,165,250,.25);border-top-color:#60a5fa;animation:gzaispin 1s linear infinite}@keyframes gzaispin{to{transform:rotate(360deg)}}' +
    '.gzai-stats{display:flex;gap:10px;flex-wrap:wrap;margin:10px 0}.gzai-stat{padding:8px 14px;border-radius:12px;border:1px solid rgba(96,165,250,.28);background:rgba(59,130,246,.1)}.gzai-stat b{display:block;font:800 20px "Bricolage Grotesque","IBM Plex Sans",sans-serif;color:#93c5fd}.gzai-stat span{font-size:12px;color:#9fb0d0}' +
    '.gzai-day{border:1px solid rgba(96,165,250,.25);border-radius:16px;padding:12px 14px;margin:0 0 10px;background:rgba(5,7,15,.3)}' +
    '.gzai-day.next{border-color:#60a5fa;box-shadow:0 0 0 1px rgba(96,165,250,.5)}.gzai-day.done{opacity:.8}' +
    '.gzai-dh{display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:2px}.gzai-dn{font:700 13px "IBM Plex Mono",monospace;color:#93c5fd}.gzai-dd{font-size:12.5px;color:#9fb0d0}' +
    '.gzai-badge{margin-left:auto;padding:2px 10px;border-radius:99px;font:600 11.5px "IBM Plex Sans",sans-serif;background:rgba(59,130,246,.25);color:#bfdbfe}.gzai-badge.ok{background:rgba(34,197,94,.22);color:#86efac}' +
    '.gzai-day strong{display:block;font-size:15.5px}.gzai-day ul{margin:6px 0;padding:0;list-style:none}.gzai-day li{display:flex;gap:8px;flex-wrap:wrap;padding:3px 0;font-size:13.5px}' +
    '.gzai-day li em{font-style:normal;color:#93c5fd;font:500 12px "IBM Plex Mono",monospace;margin-left:auto}.gzai-day li span.s{color:#9fb0d0}' +
    '.gzai-tip{margin:4px 0 8px;color:#9fb0d0;font-size:13px}.gzai-df{display:flex;align-items:center;gap:10px;flex-wrap:wrap}.gzai-df span{flex:1;color:#9fb0d0;font-size:12.5px}';
  document.head.appendChild(css);

  /* ------------------------------------------------------------------ the card in the blank space of the subject grid */
  function cardHTML() {
    if (!plan) {
      return '<strong><i>\u2726</i>AI Study Planner</strong><p>Tell me how many days you have, your daily study hours and the topics you want. I plan every day and build a test for each.</p>' +
        '<div class="gzai-actions"><span class="gzai-cta" data-gzai="open">Plan with AI \u2192</span></div>';
    }
    var n = nextDay(), done = plan.list.filter(function (d) { return d.done; }).length;
    if (n < 0) {
      return '<strong><i>\u2726</i>Your AI plan is complete</strong><p>You finished all ' + done + ' test' + (done === 1 ? '' : 's') + '. Open the plan to redo a day, or build a new one.</p>' +
        '<div class="gzai-actions"><span class="gzai-cta" data-gzai="open">Open plan</span><span class="gzai-cta ghost" data-gzai="new">New plan</span></div>';
    }
    var d = plan.list[n];
    return '<strong><i>\u2726</i>Your AI plan \u00b7 Day ' + (n + 1) + ' of ' + plan.list.length + '</strong><p>Next: ' + esc(d.focus) + ' \u00b7 ' + dayIds(d).length + ' questions</p>' +
      '<div class="gzai-actions"><span class="gzai-cta" data-gzai="start" data-i="' + n + '">\u25b6 Start Day ' + (n + 1) + ' test</span><span class="gzai-cta ghost" data-gzai="open">Open plan</span></div>';
  }
  function placeCard() {
    var host = document.querySelector('#gz-wiz .subjects') || document.querySelector('#home .builder .subjects') || document.querySelector('.builder .subjects');
    if (!host) return;
    var c = host.querySelector(':scope > .gzai-card');
    if (!c) { c = document.createElement('div'); c.className = 'gzai-card'; c.setAttribute('role', 'button'); c.tabIndex = 0; c.setAttribute('data-gzai', 'open'); host.appendChild(c); c.innerHTML = cardHTML(); if (window.ResizeObserver) new ResizeObserver(function () { fitCard(host); }).observe(host); }
    fitCard(host);
  }
  /* fill the blank cells after the last subject; if the row is already full, take the whole next row */
  function fitCard(host) {
    var c = host.querySelector(':scope > .gzai-card'), t = getComputedStyle(host).gridTemplateColumns;
    if (!c || !/^[\d.]+px/.test(t)) return;
    var cols = t.split(' ').length, used = host.querySelectorAll(':scope > .subject').length % cols, v = 'span ' + (cols - used);
    if (c.style.gridColumn !== v) c.style.gridColumn = v;
  }
  function refreshCard() { document.querySelectorAll('.gzai-card').forEach(function (c) { c.innerHTML = cardHTML(); }); }
  var watchHost = document.getElementById('gz-wiz') || document.querySelector('.builder');
  if (watchHost) { new MutationObserver(function () { try { placeCard(); } catch (e) {} }).observe(watchHost, { childList: true, subtree: true }); }

  /* ------------------------------------------------------------------ the window */
  var wrap = null, M = null;
  function openModal(view) {
    loadPlan();
    if (!wrap) {
      wrap = document.createElement('div'); wrap.className = 'gzai-wrap';
      wrap.innerHTML = '<div class="gzai-panel" role="dialog" aria-modal="true" aria-labelledby="gzai-t" tabindex="-1"></div>';
      wrap.addEventListener('click', onWrapClick); wrap.addEventListener('input', onWrapInput);
      document.body.appendChild(wrap); document.addEventListener('keydown', onKey);
    }
    M = M || { view: 'form', form: defaults(), err: '', open: '', token: 0 };
    M.view = view || (plan ? 'plan' : 'form');
    if (M.view === 'form' && plan && plan.form && !M.fromPlan) { M.form = JSON.parse(JSON.stringify(plan.form)); M.fromPlan = 1; }
    render();
  }
  function closeModal() { if (wrap) { wrap.remove(); wrap = null; document.removeEventListener('keydown', onKey); } if (M) M.token++; M = null; }
  function onKey(e) { if (e.key === 'Escape' && M && M.view !== 'loading') closeModal(); }

  function chips(key, vals, labels) {
    var f = M.form;
    return '<div class="gzai-chips">' + vals.map(function (v, i) { return '<button type="button" class="gzai-chip ' + (f[key] === v ? 'on' : '') + '" data-gzai="set" data-k="' + key + '" data-v="' + v + '">' + esc(labels ? labels[i] : v) + '</button>'; }).join('') + '</div>';
  }
  function budgetHTML() {
    var f = M.form, P = poolSize(f), Q = perDay(f), tot = Math.min(P, Q * f.days);
    return '\u2248 <b>' + Q + '</b> questions a day \u00b7 <b>' + tot + '</b> in total' + (P < Q * f.days ? ' (your selected topics only hold ' + P + ' questions, so that is the most the plan can use)' : '') + '. The rest of your ' + f.hours + 'h goes to reading concepts and reviewing mistakes.';
  }
  function formHTML() {
    var f = M.form, left = 0; try { if (typeof daysToExam === 'function') left = daysToExam(); } catch (e) {}
    var dayVals = [3, 7, 14, 21, 30, 45], dayLab = dayVals.map(String);
    if (left >= 1 && left <= MAXDAYS && dayVals.indexOf(left) < 0) { dayVals.push(left); dayLab.push('Until GATE (' + left + ')'); }
    var rows = subjects.map(function (s) {
      var id = s[0], T = topicsOf(id), on = f.sel[id] || {}, k = T.filter(function (t) { return on[t.t]; }).length, open = M.open === id;
      return '<div class="gzai-sub"><div class="gzai-subh"><button type="button" class="gzai-chip ' + (k ? 'on' : '') + '" data-gzai="sub" data-id="' + id + '">' + esc(s[4] + ' ' + s[1]) + '</button>' +
        '<span class="ct">' + (k ? k + ' of ' + T.length + ' topics' : 'not included') + '</span>' + (k || open ? '<button type="button" class="gzai-link" data-gzai="exp" data-id="' + id + '">' + (open ? 'Hide topics' : 'Choose topics') + '</button>' : '') + '</div>' +
        (open ? '<div class="gzai-chips"><button type="button" class="gzai-link" data-gzai="tall" data-id="' + id + '">All</button><button type="button" class="gzai-link" data-gzai="tnone" data-id="' + id + '">None</button>' +
          T.map(function (t, i) { return '<button type="button" class="gzai-chip ' + (on[t.t] ? 'on' : '') + '" data-gzai="top" data-id="' + id + '" data-t="' + i + '">' + esc(t.t) + '<small>' + t.n + '</small></button>'; }).join('') + '</div>' : '') + '</div>';
    }).join('');
    return '<div class="gzai-two"><div class="gzai-sec"><h4>How many days do you have?</h4><div class="gzai-row"><input class="gzai-in" id="gzai-days" type="number" min="1" max="' + MAXDAYS + '" value="' + f.days + '" aria-label="Days"><span style="color:#9fb0d0">days (1 to ' + MAXDAYS + ')</span></div>' +
        chips('days', dayVals, dayLab) + '</div>' +
      '<div class="gzai-sec"><h4>Study hours per day</h4><div class="gzai-row"><span class="gzai-big" id="gzai-hbig">' + f.hours + '</span><input id="gzai-hours" type="range" min="0.5" max="10" step="0.5" value="' + f.hours + '" aria-label="Hours per day"></div></div></div>' +
      '<div class="gzai-sec"><h4>Subjects and topics <small>tap a subject to include or leave it out</small></h4><div class="gzai-chips"><button type="button" class="gzai-link" data-gzai="suball">Select all subjects</button><button type="button" class="gzai-link" data-gzai="subnone">Clear all</button></div>' + rows + '</div>' +
      '<div class="gzai-two"><div class="gzai-sec"><h4>Your level</h4>' + chips('level', ['Beginner', 'Intermediate', 'Advanced']) + '</div>' +
      '<div class="gzai-sec"><h4>Study style</h4>' + chips('style', ['Learn', 'Balanced', 'Practice'], ['Learn first', 'Balanced', 'Practice heavy']) + '</div></div>' +
      '<div class="gzai-two"><div class="gzai-sec"><h4>Test mode</h4>' + chips('mode', ['Practice', 'Timed'], ['Practice (reveal answers)', 'Timed']) + '</div>' +
      '<div class="gzai-sec"><h4>PYQs in the tests <small>previous-year questions</small></h4><div class="gzai-row"><span class="gzai-big" id="gzai-pybig">' + f.pyq + '%</span><input id="gzai-pyq" type="range" min="0" max="100" step="10" value="' + f.pyq + '" aria-label="PYQ share"></div></div></div>' +
      '<div class="gzai-sec"><h4>Anything else? <small>optional</small></h4><textarea class="gzai-ta" id="gzai-notes" maxlength="600" placeholder="e.g. I am weak in eigenvalues and Bayes theorem, finish probability first, exam in 3 weeks, add a mixed test at the end">' + esc(f.notes) + '</textarea></div>' +
      '<div class="gzai-budget" id="gzai-budget">' + budgetHTML() + '</div>' + (M.err ? '<div class="gzai-err">' + esc(M.err) + '</div>' : '');
  }
  function planHTML() {
    var p = plan, nx = nextDay(), total = 0; p.list.forEach(function (d) { total += dayIds(d).length; });
    var tIdx = GZ.today() - p.startDay, done = p.list.filter(function (d) { return d.done; }).length;
    var byTxt = p.by === 'ai' ? 'Planned by AI' : p.by === 'ai-summary' ? 'AI strategy + schedule' : 'Offline planner';
    var days = p.list.map(function (d, i) {
      var ids = dayIds(d), dt = ''; try { dt = GZ.dayToDate(p.startDay + i).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' }); } catch (e) {}
      var badge = d.done ? '<span class="gzai-badge ok">\u2713 Done' + (d.score ? ' \u00b7 ' + d.score.ok + '/' + d.score.tot + ' correct' : '') + '</span>' : (i === nx ? '<span class="gzai-badge">Next up</span>' : (i === tIdx ? '<span class="gzai-badge">Today</span>' : ''));
      return '<div class="gzai-day ' + (d.done ? 'done' : i === nx ? 'next' : '') + '"><div class="gzai-dh"><span class="gzai-dn">DAY ' + (i + 1) + '</span><span class="gzai-dd">' + esc(dt) + '</span>' + badge + '</div><strong>' + esc(d.focus) + '</strong>' +
        (ids.length ? '<ul>' + d.tasks.map(function (t) { var py = taskPy(t); return '<li><span class="s">' + esc(subIcon(t.sub) + ' ' + subShort(t.sub)) + '</span><span>' + esc(t.topic) + '</span><em>' + t.ids.length + ' Q' + (py ? ' \u00b7 ' + py + ' PYQ' : '') + '</em></li>'; }).join('') + '</ul>' : '<p class="gzai-tip">No new questions left for this day. Use it to redo your mistakes.</p>') +
        '<p class="gzai-tip">\ud83d\udca1 ' + esc(d.tip) + '</p>' +
        (ids.length ? '<div class="gzai-df"><span>' + ids.length + ' questions \u00b7 about ' + dayMins(d) + ' min</span><button type="button" class="gzai-btn ' + (i === nx ? 'pri' : '') + '" data-gzai="start" data-i="' + i + '">' + (d.done ? 'Redo test' : 'Start Day ' + (i + 1) + ' test') + '</button></div>' : '') + '</div>';
    }).join('');
    return '<p style="margin:6px 0 0">' + esc(p.summary) + '</p><div class="gzai-stats"><div class="gzai-stat"><b>' + p.list.length + '</b><span>days</span></div><div class="gzai-stat"><b>' + total + '</b><span>questions</span></div>' +
      '<div class="gzai-stat"><b>' + p.hours + 'h</b><span>study per day</span></div><div class="gzai-stat"><b>' + done + '/' + p.list.length + '</b><span>tests done</span></div><div class="gzai-stat"><b style="font-size:14px;padding-top:4px">' + byTxt + '</b><span>' + esc(p.mode) + ' mode</span></div></div>' +
      (p.note && p.by !== 'ai' ? '<div class="gzai-note">The AI could not help this time (' + esc(p.note.slice(0, 160)) + '), so this plan was built by the offline planner. Add or check your API key in Profile \u2192 AI tutor, then press \u201cRebuild\u201d for a smarter plan.</div>' : '') + '<div style="margin-top:12px">' + days + '</div>';
  }
  function render() {
    if (!wrap) return;
    var P = wrap.querySelector('.gzai-panel'), old = P.querySelector('.gzai-body'), top = old ? old.scrollTop : 0, h;
    var head = function (t, s, x) { return '<div class="gzai-head"><div><h2 id="gzai-t">\u2726 ' + t + '</h2><p>' + s + '</p></div>' + (x === false ? '' : '<button type="button" class="gzai-x" data-gzai="close" aria-label="Close">\u2715</button>') + '</div>'; };
    if (M.view === 'loading') {
      h = head('Planning your ' + M.form.days + ' days', 'This takes a few seconds.', false) + '<div class="gzai-body"><div class="gzai-load"><div class="gzai-spin"></div><div>Matching your topics to the question bank and balancing each day\u2026</div></div></div>';
    } else if (M.view === 'plan' && plan) {
      var nx = nextDay();
      h = head('Your study plan', 'A test is ready for every day. Start any day when you are ready.') + '<div class="gzai-body">' + planHTML() + '</div><div class="gzai-foot"><button type="button" class="gzai-btn" data-gzai="del">Delete plan</button><button type="button" class="gzai-btn" data-gzai="new">Rebuild</button>' +
        (nx > -1 ? '<button type="button" class="gzai-btn pri" data-gzai="start" data-i="' + nx + '">\u25b6 Start Day ' + (nx + 1) + ' test</button>' : '<button type="button" class="gzai-btn pri" data-gzai="close">Close</button>') + '</div>';
    } else {
      h = head('AI Study Planner', 'Tell me what you need. I will plan every day and build a ready test for each one.') + '<div class="gzai-body">' + formHTML() + '</div><div class="gzai-foot">' +
        (plan ? '<button type="button" class="gzai-btn" data-gzai="back">Back to my plan</button>' : '<button type="button" class="gzai-btn" data-gzai="close">Cancel</button>') + '<button type="button" class="gzai-btn pri" data-gzai="build">\u2726 Build my plan</button></div>';
    }
    P.innerHTML = h; var nb = P.querySelector('.gzai-body'); if (nb) nb.scrollTop = top;
  }
  function liveForm() {
    var b = wrap && wrap.querySelector('#gzai-budget'); if (b) b.innerHTML = budgetHTML();
    wrap.querySelectorAll('[data-k="days"]').forEach(function (c) { c.classList.toggle('on', +c.dataset.v === M.form.days); });
  }

  function onWrapInput(e) {
    if (!M || M.view !== 'form') return; var f = M.form, id = e.target.id;
    if (id === 'gzai-days') { var v = parseInt(e.target.value, 10); if (v >= 1) { f.days = clamp(v, 1, MAXDAYS); liveForm(); } }
    else if (id === 'gzai-hours') { f.hours = clamp(+e.target.value || 2, 0.5, 10); wrap.querySelector('#gzai-hbig').textContent = f.hours; liveForm(); }
    else if (id === 'gzai-pyq') { f.pyq = clamp(+e.target.value || 0, 0, 100); wrap.querySelector('#gzai-pybig').textContent = f.pyq + '%'; }
    else if (id === 'gzai-notes') { f.notes = e.target.value; }
  }
  function onWrapClick(e) {
    if (e.target === wrap && M && M.view !== 'loading') return closeModal();
    var t = e.target.closest && e.target.closest('[data-gzai]'); if (!t || !M) return; var d = t.dataset, f = M.form;
    switch (d.gzai) {
      case 'close': return closeModal();
      case 'back': M.view = 'plan'; break;
      case 'new': M.view = 'form'; M.err = ''; break;
      case 'set': f[d.k] = d.k === 'days' ? +d.v : d.v; if (d.k === 'days') { var di = wrap.querySelector('#gzai-days'); if (di) di.value = f.days; return liveForm(); } if (d.k === 'style') { M.view = 'form'; } break;
      case 'sub': { var on = f.sel[d.id], any = topicsOf(d.id).some(function (x) { return on[x.t]; }); topicsOf(d.id).forEach(function (x) { on[x.t] = !any; }); if (any && M.open === d.id) M.open = ''; break; }
      case 'exp': M.open = M.open === d.id ? '' : d.id; break;
      case 'top': { var tn = topicsOf(d.id)[+d.t].t; f.sel[d.id][tn] = !f.sel[d.id][tn]; break; }
      case 'tall': topicsOf(d.id).forEach(function (x) { f.sel[d.id][x.t] = true; }); break;
      case 'tnone': topicsOf(d.id).forEach(function (x) { f.sel[d.id][x.t] = false; }); break;
      case 'suball': subjects.forEach(function (s) { topicsOf(s[0]).forEach(function (x) { f.sel[s[0]][x.t] = true; }); }); break;
      case 'subnone': subjects.forEach(function (s) { topicsOf(s[0]).forEach(function (x) { f.sel[s[0]][x.t] = false; }); }); M.open = ''; break;
      case 'start': return startDay(+d.i);
      case 'del': if (window.confirm('Delete this study plan? Your practice history is not affected.')) { plan = null; savePlan(); refreshCard(); M.view = 'form'; M.fromPlan = 0; M.form = defaults(); } break;
      case 'build': return runBuild();
      default: return;
    }
    render();
  }
  async function runBuild() {
    var f = M.form; M.err = '';
    f.days = clamp(parseInt(f.days, 10) || 0, 1, MAXDAYS);
    if (!selSubs(f).length) { M.err = 'Pick at least one subject (and at least one topic in it).'; return render(); }
    if (f.days < 1) { M.err = 'Enter the number of days.'; return render(); }
    var tok = ++M.token, mine = M; M.view = 'loading'; render();
    try {
      var p = await buildPlan(JSON.parse(JSON.stringify(f)));
      plan = p; savePlan(); refreshCard();
      if (M === mine && mine.token === tok) { M.view = 'plan'; M.fromPlan = 1; render(); }
    } catch (err) {
      if (M === mine && mine.token === tok) { M.view = 'form'; M.err = String((err && err.message) || err); render(); }
    }
  }

  /* ------------------------------------------------------------------ card clicks (delegated, also keyboard) */
  document.addEventListener('click', function (e) {
    var c = e.target.closest && e.target.closest('.gzai-card'); if (!c) return;
    var t = e.target.closest('[data-gzai]'), a = t && t.dataset.gzai; loadPlan();
    if (a === 'start' && plan) startDay(+t.dataset.i);
    else if (a === 'new') { M = null; openModal('form'); }
    else openModal();
  });
  document.addEventListener('keydown', function (e) {
    if ((e.key === 'Enter' || e.key === ' ') && e.target.classList && e.target.classList.contains('gzai-card')) { e.preventDefault(); loadPlan(); openModal(); }
  });
  GZ.on('page', function () { try { placeCard(); } catch (e) {} });

  loadPlan(); placeCard();
  window.GZPlanner = { open: function () { openModal(); }, get: function () { return loadPlan(); }, build: buildPlan };
})();