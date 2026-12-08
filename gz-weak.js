/* Gate Zone "Build my best set" (needs gz-core.js loaded BEFORE it; works with or without gz-spaced.js / gz-mistakes.js / gz-fresh.js).
   - Home gets a card: pick 10 / 20 / 30 questions and Practice or Timed, then "Build my best N".
   - Every topic you have finished sets for is scored from your local attempt log:
       score = 50% (1 - accuracy, pulled gently toward 70% so one bad answer does not flag a topic)
             + 30% days since you last practised it (full weight at 30 days)
     Only topics scoring 0.20 or more count as weak.
             + 20% how many mistakes it has (wrong, skipped, or tagged in gz-mistakes)
   - The set is about 70% questions from the highest-scoring topics (more from the worse ones) and about 30% questions you have
     not seen yet (not in your attempt log and, when gz-fresh.js is present, not in its seen list).
     Inside a topic, questions are chosen through the app's own picker, so gz-fresh's "less likely to repeat" weighting still applies.
   - With no history yet it builds a balanced fresh set. The one-line reason ("Picked 14 from weak topics ... and 6 new questions")
     is shown at the top of the session.
   - "Clear weak areas" (two taps) makes everything before that moment stop counting; shared with the weak-topic panel (gz-weakness.js).
   - Other files can read GZ.weak.stats() (per-topic numbers) and GZ.weak.ranked().
   Load AFTER gz-core.js:  <script src="gz-weak.js"></script>     Undo: delete that line. */
(function () {
  if (window.__gzWeak2) return; window.__gzWeak2 = 1;
  var GZ = window.GZ; if (!GZ || !GZ.store || !GZ.on || !GZ.slot) return;

  var DAY = 864e5, WEAK_SHARE = 0.7, TOP_TOPICS = 6, WEAK_MIN = 0.2, PRIOR = 0.7, PRIOR_N = 2, STALE_DAYS = 30;
  var esc = GZ.esc, prefs = GZ.store('weak-prefs');
  var P = (function () { var p = prefs.get({}) || {}; return { count: [10, 20, 30].indexOf(p.count) > -1 ? p.count : 20, mode: p.mode === 'Timed' ? 'Timed' : 'Practice' }; })();

  /* ---------- per-topic numbers from the local attempt log ---------- */
  function stats() {
    var m = {}, tags = (GZ.mistakes && GZ.mistakes.all) ? GZ.mistakes.all() : {}, cut = +GZ.store('weak-cleared').get(0) || 0;
    GZ.attempts().forEach(function (a) {
      if (!a.topic || a.result === 'na' || (cut && a.ts <= cut)) return;
      var k = a.subject + '|' + a.topic, o = m[k] = m[k] || { key: k, subject: a.subject, topic: a.topic, n: 0, ok: 0, bad: 0, skip: 0, secs: 0, timed: 0, last: 0 };
      o.n++; if (a.result === 'ok') o.ok++; else if (a.result === 'bad') o.bad++; else if (a.result === 'skip') o.skip++;
      if (a.seconds > 0) { o.secs += a.seconds; o.timed++; }
      if (a.ts > o.last) o.last = a.ts;
    });
    Object.keys(tags).forEach(function (id) { var q = GZ.q(id); if (cut && tags[id] && tags[id].ts <= cut) return; if (q && m[q.subject + '|' + q.topic]) m[q.subject + '|' + q.topic].tagged = (m[q.subject + '|' + q.topic].tagged || 0) + 1; });
    return m;
  }
  function ranked() {
    var m = stats(), list = Object.keys(m).map(function (k) { return m[k]; }), now = Date.now(), maxMis = 1;
    list.forEach(function (o) { o.mis = o.bad + o.skip * 0.5 + (o.tagged || 0) * 0.5; if (o.mis > maxMis) maxMis = o.mis; });
    list.forEach(function (o) {
      o.acc = (o.ok + PRIOR * PRIOR_N) / (o.ok + o.bad + o.skip * 0.5 + PRIOR_N);
      o.days = o.last ? (now - o.last) / DAY : STALE_DAYS;
      o.score = 0.5 * (1 - o.acc) + 0.3 * Math.min(1, o.days / STALE_DAYS) + 0.2 * Math.min(1, o.mis / maxMis);
    });
    return list.sort(function (a, b) { return b.score - a.score; });
  }
  function weakList() { return ranked().filter(function (t) { return t.score >= WEAK_MIN; }).slice(0, TOP_TOPICS); }   /* only topics that really look weak */
  GZ.weak = { stats: stats, ranked: ranked, weakList: weakList };

  /* ---------- picking ---------- */
  function shuffle(a) { a = a.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  function pick(pool, k) {                   /* k questions from one pool, through the app's picker so gz-fresh weighting applies */
    if (k <= 0 || !pool.length) return [];
    try { if (typeof rrPick === 'function') { var r = rrPick([shuffle(pool)], k); if (r && r.length) return r; } } catch (e) {}
    return shuffle(pool).slice(0, k);
  }
  function seenIds() {
    var s = {};
    GZ.attempts().forEach(function (a) { s[a.qid] = 1; });
    try { var f = JSON.parse(localStorage.getItem('gz-fresh-v1:' + GZ.who()) || '{}') || {}; Object.keys(f).forEach(function (id) { s[id] = 1; }); } catch (e) {}
    return s;
  }
  function split(total, weights) {            /* largest remainder: whole numbers that sum to total, in proportion to weights */
    var sum = weights.reduce(function (a, b) { return a + b; }, 0) || 1, raw = weights.map(function (w) { return total * w / sum; });
    var out = raw.map(Math.floor), left = total - out.reduce(function (a, b) { return a + b; }, 0);
    raw.map(function (r, i) { return [r - Math.floor(r), i]; }).sort(function (a, b) { return b[0] - a[0]; }).slice(0, left).forEach(function (x) { out[x[1]]++; });
    return out;
  }

  function build(n) {
    var bank = (window.QUESTION_BANK || []).filter(function (q) { return q && q.id; }), used = {}, out = [], seen = seenIds();
    var rk = weakList();
    var take = function (list) { list.forEach(function (q) { if (!used[q.id]) { used[q.id] = 1; out.push(q); } }); };

    /* weak part */
    var wantWeak = rk.length ? Math.round(n * WEAK_SHARE) : 0, got = 0, parts = [];
    if (wantWeak) {
      var shares = split(wantWeak, rk.map(function (t) { return t.score + 0.05; }));
      var spill = 0;
      rk.forEach(function (t, i) {
        var pool = bank.filter(function (q) { return q.subject === t.subject && q.topic === t.topic && !used[q.id]; });
        var k = Math.min(pool.length, shares[i] + spill); spill = shares[i] + spill - k;
        var got1 = pick(pool, k); take(got1); got += got1.length; if (got1.length) parts.push(t.topic + ' ' + got1.length);
      });
    }
    /* unseen part (topics you have touched least come first) */
    var touched = {}; ranked().forEach(function (t) { touched[t.key] = t.n; });
    var fresh = bank.filter(function (q) { return !used[q.id] && !seen[q.id]; }), fn = 0;
    var want = n - out.length;
    if (want > 0 && fresh.length) {
      var byTopic = {}; fresh.forEach(function (q) { var k = q.subject + '|' + q.topic; (byTopic[k] = byTopic[k] || []).push(q); });
      var keys = shuffle(Object.keys(byTopic)).sort(function (a, b) { return (touched[a] || 0) - (touched[b] || 0); });
      var groups = keys.map(function (k) { return byTopic[k]; }), before = out.length;
      try { take(typeof rrPick === 'function' ? rrPick(groups.map(shuffle), want) : []); } catch (e) {}
      if (out.length - before < want) take(shuffle(fresh).slice(0, want));
      fn = out.length - before;
    }
    /* anything still missing: any unused question */
    if (out.length < n) take(shuffle(bank.filter(function (q) { return !used[q.id]; })).slice(0, n - out.length));
    out = shuffle(out.slice(0, n));
    var extra = out.length - got - fn;
    var line = !got ? 'Picked ' + out.length + ' fresh questions across subjects (' + (ranked().length ? 'no weak topics yet' : 'no history yet') + ')' :
      'Picked ' + got + ' from weak topics (' + parts.slice(0, 3).join(', ') + (parts.length > 3 ? ' +' + (parts.length - 3) + ' more' : '') + ')' +
      (fn ? ' and ' + fn + ' you have not seen yet' : '') + (extra > 0 ? ' and ' + extra + ' to fill the set' : '');
    return { list: out, why: line };
  }
  GZ.weak.build = build;

  /* ---------- Home card ---------- */
  function chips(name, vals, cur) {
    return vals.map(function (v) { return '<button type="button" class="gz-chip' + (v === cur ? ' on' : '') + '" data-gzw2="' + name + '" data-v="' + v + '" aria-pressed="' + (v === cur) + '">' + v + '</button>'; }).join('');
  }
  var armed = false, armT = 0;
  function refresh() {
    try {
      var rk = weakList().slice(0, 3), pick3 = rk.length ? 'Weakest right now: ' + rk.map(function (t) { return esc(t.topic) + ' (' + Math.round(t.acc * 100) + '% right)'; }).join(' · ') : (ranked().length ? 'No weak topics right now. It will mix fresh questions and stale topics.' : 'Finish a set and this learns where you lose marks. Until then it builds a fresh mix.');
      GZ.slot('weak', '<h3>Build my best ' + P.count + '</h3><p>' + pick3 + '</p>' +
        '<div class="gz-row" style="margin-bottom:10px"><span class="gz-note">Questions</span>' + chips('count', [10, 20, 30], P.count) + '<span class="gz-note" style="margin-left:8px">Mode</span>' + chips('mode', ['Practice', 'Timed'], P.mode) + '</div>' +
        '<div class="gz-row"><button type="button" class="gz-btn" data-gzw2="go">Build my best ' + P.count + '</button><span class="gz-sp"></span>' + (weakList().length ? '<button type="button" class="gz-btn alt" data-gzw2="clear">' + (armed ? 'Tap again to clear all' : 'Clear weak areas') + '</button>' : '') + '</div>');
    } catch (e) { GZ.log('weak refresh failed', e); }
  }
  document.addEventListener('click', function (e) {
    try {
      var b = e.target.closest && e.target.closest('[data-gzw2]'); if (!b) return;
      var a = b.getAttribute('data-gzw2');
      if (a === 'count') { P.count = +b.getAttribute('data-v'); prefs.set(P); refresh(); }
      else if (a === 'mode') { P.mode = b.getAttribute('data-v'); prefs.set(P); refresh(); }
      else if (a === 'clear') {
        if (!armed) { armed = true; clearTimeout(armT); armT = setTimeout(function () { armed = false; refresh(); }, 4000); refresh(); return; }
        armed = false; clearTimeout(armT); GZ.store('weak-cleared').set(Date.now()); document.dispatchEvent(new Event('gz-weak-cleared'));
      }
      else if (a === 'go') { var r = build(P.count); if (r.list.length) GZ.startSet(r.list, r.why, P.mode); }
    } catch (x) { GZ.log('weak click failed', x); }
  });
  document.addEventListener('gz-weak-cleared', refresh);
  GZ.on('finished', refresh);
  GZ.on('page', function (d) { if (d.page === 'home') refresh(); });
  refresh();
})();