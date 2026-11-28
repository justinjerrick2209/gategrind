/* Gate Zone fresh picker: questions you have already seen are much less likely to come back.
   Additive. Does not edit any of your existing code. Load LAST in practice.html:  <script src="gz-fresh.js"></script>

   How it works
   - Every question you actually SEE (shown on screen in a practice set, timed set, library set or mock) is remembered
     on this device, per account (when it was last seen and how many times).
   - When a new set is built, questions you have never seen are picked first (still random among themselves).
     Seen questions are not banned: they get a small chance that is lower the more often and the more recently
     you saw them. When you have seen everything in a selection, the ones you saw longest ago come back first.
   - Your equal-weightage rules (equal split across subjects / topics, mock paper pattern) are untouched:
     this only changes WHICH question is taken from each group, never how many.
   - Works for: Practice studio, quick mix, Library "Practise" sets (pyq.js) and the full mock paper.

   Console helpers:  gzFreshStatus()  shows how much of the bank you have seen.
                     gzFreshReset()   forgets everything and starts fresh. */
(function () {
  if (window.__gzFresh) return; window.__gzFresh = 1;

  var PREFIX = 'gz-fresh-v1:', DAY = 864e5;
  var W_UNSEEN = 1;            /* weight of a never-seen question */
  var W_SEEN_BASE = 0.02;      /* a question seen just now keeps this small weight (never zero) */
  var W_SEEN_GAIN = 0.20;      /* extra weight that grows back as the days pass (full after 21 days) */
  var RECOVER_DAYS = 21;
  var SAME_VIEW_MS = 3 * 36e5; /* re-rendering the same question within 3 h (resume, re-check) is not a new view */

  /* ---------- storage: one small map per account ---------- */
  var cacheKey = null, cache = {};
  function who() {
    try { if (typeof user !== 'undefined' && user && (user.id || user.email)) return String(user.id || user.email); } catch (e) {}
    try {
      for (var i = 0; i < localStorage.length; i++) {
        var k = localStorage.key(i);
        if (/^sb-.*-auth-token$/.test(k)) { var s = JSON.parse(localStorage.getItem(k)), u = s && (s.user || (s.currentSession && s.currentSession.user)); if (u && (u.id || u.email)) return String(u.id || u.email); }
      }
    } catch (e) {}
    return 'guest';
  }
  function seen() {
    var k = PREFIX + who();
    if (k !== cacheKey) {
      cacheKey = k; cache = {};
      try { cache = JSON.parse(localStorage.getItem(k) || '{}') || {}; } catch (e) { cache = {}; }
    }
    return cache;
  }
  var saveT = 0;
  function save() {
    if (saveT) return;
    saveT = setTimeout(function () { saveT = 0; try { localStorage.setItem(cacheKey, JSON.stringify(cache)); } catch (e) {} }, 400);
  }
  addEventListener('pagehide', function () { if (saveT) { clearTimeout(saveT); saveT = 0; try { localStorage.setItem(cacheKey, JSON.stringify(cache)); } catch (e) {} } });

  /* ---------- weighting ---------- */
  function weight(id) {
    var r = seen()[id];
    if (!r) return W_UNSEEN;
    var ageDays = Math.max(0, (Date.now() - r[0]) / DAY), n = Math.max(1, r[1] || 1);
    return W_SEEN_BASE + W_SEEN_GAIN * Math.min(1, ageDays / RECOVER_DAYS) / Math.sqrt(n);
  }
  /* weighted random order (Efraimidis-Spirakis): returns a copy, MOST favoured question LAST,
     because rrPick() takes questions from the end of each group with pop(). */
  function favourLast(list) {
    return list.map(function (q) { return { q: q, k: Math.pow(Math.random(), 1 / weight(q.id)) }; })
      .sort(function (a, b) { return a.k - b.k; })
      .map(function (x) { return x.q; });
  }
  function favourOne(list) {
    var best = null, bk = -1;
    list.forEach(function (q) { var k = Math.pow(Math.random(), 1 / weight(q.id)); if (k > bk) { bk = k; best = q; } });
    return best;
  }

  /* ---------- 1. every set built through rrPick (Practice studio, quick mix, Library sets) ---------- */
  if (typeof window.rrPick === 'function' && !window.rrPick.gzf) {
    var origRR = window.rrPick;
    window.rrPick = function (groups, n) {
      var g;
      try { g = groups.map(function (a) { return favourLast(a); }); } catch (e) { g = groups; }
      return origRR.call(this, g, n);
    };
    window.rrPick.gzf = 1;
  }

  /* ---------- 2. the full mock paper: same topic-balancing rule, fresher question inside the topic ---------- */
  if (typeof window.mockPick === 'function' && !window.mockPick.gzf) {
    var origMock = window.mockPick;
    window.mockPick = function (sid, marks, n, usedIds, topicUse) {
      try {
        var pool = (window.QUESTION_BANK || []).filter(function (q) { return subjectOf(q) === sid && +q.marks === marks && !usedIds.has(q.id); }), out = [];
        while (out.length < n && pool.length) {
          var topics = Array.from(new Set(pool.map(function (q) { return q.topic; })));
          var use = function (t) { return topicUse[sid + '|' + t] || 0; };
          var min = Math.min.apply(null, topics.map(use));
          var cand = topics.filter(function (t) { return use(t) === min; });
          var t = cand[Math.floor(Math.random() * cand.length)];
          var q = favourOne(pool.filter(function (x) { return x.topic === t; }));
          out.push(q); usedIds.add(q.id); topicUse[sid + '|' + t] = use(t) + 1;
          pool = pool.filter(function (x) { return x !== q; });
        }
        return out;
      } catch (e) { return origMock.apply(this, arguments); }
    };
    window.mockPick.gzf = 1;
  }

  /* ---------- 3. remember a question once it is actually shown ---------- */
  function mark(q) {
    if (!q || !q.id) return;
    var s = seen(), r = s[q.id], now = Date.now();
    if (r && now - r[0] < SAME_VIEW_MS) { r[0] = now; }
    else s[q.id] = [now, (r ? r[1] : 0) + 1];
    save();
  }
  if (typeof window.renderQuestion === 'function' && !window.renderQuestion.gzf) {
    var origRender = window.renderQuestion;
    window.renderQuestion = function () {
      var r = origRender.apply(this, arguments);
      try { if (typeof questions !== 'undefined' && typeof index !== 'undefined') mark(questions[index]); } catch (e) {}
      return r;
    };
    window.renderQuestion.gzf = 1;
  }

  /* ---------- helpers for you ---------- */
  window.gzFreshStatus = function () {
    var bank = window.QUESTION_BANK || [], s = seen(), n = 0, twice = 0;
    bank.forEach(function (q) { var r = s[q.id]; if (r) { n++; if (r[1] > 1) twice++; } });
    var o = { total_questions: bank.length, seen_at_least_once: n, never_seen: bank.length - n, seen_more_than_once: twice, account: who() };
    console.table(o); return o;
  };
  window.gzFreshReset = function () { seen(); cache = {}; try { localStorage.removeItem(cacheKey); } catch (e) {} console.log('[gz-fresh] history cleared'); };
})();