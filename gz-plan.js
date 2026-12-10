/* Gate Zone daily plan (needs gz-core.js loaded BEFORE it; uses gz-weak.js and gz-spaced.js when they are loaded).
   Home gets a card "Today's plan" built from the days left to the first paper (6 Feb 2027, the app's own daysToExam()):
     questions per day:  more than 90 days left = 15,  46-90 = 20,  22-45 = 30,  8-21 = 40,  last 7 days = 25 (lighter, revise only)
     the plan is made of: mistakes due today (gz-spaced, at most 40% of the day),
                          then the rest from your weak topics (about 70%) and new questions (about 30%) like "Build my best".
   The bar shows how many questions you have already finished today (finished sets on this device).
   "Start today's plan" starts one Practice set for what is left of today's target (at least 5 questions).
   Load AFTER gz-core.js (and after gz-spaced.js, gz-weak.js):  <script src="gz-plan.js"></script>     Undo: delete that line. */
(function () {
  if (window.__gzPlan) return; window.__gzPlan = 1;
  var GZ = window.GZ; if (!GZ || !GZ.slot || !GZ.startSet) return;

  var esc = GZ.esc, MIN_SET = 5;

  function daysLeft() { try { if (typeof daysToExam === 'function') return daysToExam(); } catch (e) {} return Math.max(0, Math.ceil((Date.UTC(2027, 1, 5, 18, 30, 0) - Date.now()) / 864e5)); }
  function target(d) { return d > 90 ? 15 : d > 45 ? 20 : d > 21 ? 30 : d > 7 ? 40 : 25; }
  function doneToday() {
    var t = GZ.today(), n = 0;
    GZ.attempts().forEach(function (a) { var d = new Date(a.ts); if (Math.floor((a.ts - d.getTimezoneOffset() * 6e4) / 864e5) === t) n++; });
    return n;
  }
  function parts(n) {
    var due = GZ.spaced && GZ.spaced.due ? GZ.spaced.due() : [], D = Math.min(due.length, Math.floor(n * 0.4)), rest = n - D;
    var weak = GZ.weak && GZ.weak.weakList ? GZ.weak.weakList() : [], W = weak.length ? Math.round(rest * 0.7) : 0;
    return { due: due, D: D, W: W, F: rest - W, weak: weak };
  }

  function refresh() {
    try {
      var d = daysLeft(), n = target(d), done = doneToday(), left = Math.max(0, n - done), p = parts(Math.max(left, MIN_SET));
      var h;
      if (d <= 0) { h = '<h3>Today\'s plan</h3><p>The first paper date (6 Feb 2027) has passed or is today. Good luck.</p>'; }
      else {
        var bits = [];
        if (p.D) bits.push(p.D + ' mistake' + (p.D > 1 ? 's' : '') + ' due');
        if (p.W) bits.push(p.W + ' from weak topics' + (p.weak.length ? ' (' + p.weak.slice(0, 2).map(function (t) { return esc(t.topic); }).join(', ') + ')' : ''));
        if (p.F) bits.push(p.F + ' new');
        var pct = Math.min(100, Math.round(100 * done / n)), finished = done >= n;
        h = '<h3>Today\'s plan · ' + d + ' day' + (d === 1 ? '' : 's') + ' to GATE</h3>' +
          '<p>' + (finished ? 'Target reached: ' + done + ' of ' + n + ' questions done today. Extra practice is a bonus.' : 'Target ' + n + ' questions today' + (d <= 7 ? ' (light revision week)' : '') + '. ' + (bits.length ? 'Plan: ' + bits.join(' · ') + '.' : '')) + '</p>' +
          '<div class="gzp-bar" role="progressbar" aria-valuemin="0" aria-valuemax="' + n + '" aria-valuenow="' + Math.min(done, n) + '"><i style="width:' + pct + '%"></i></div><p class="gz-note" style="margin:4px 0 10px">' + Math.min(done, n) + ' / ' + n + ' done today</p>' +
          '<div class="gz-row"><button type="button" class="gz-btn" data-gzp="go">' + (finished ? 'Start another ' + MIN_SET + '+' : 'Start today\'s plan') + '</button></div>';
      }
      GZ.slot('plan', h);
    } catch (e) { GZ.log('plan refresh failed', e); }
  }

  function startPlan() {
    var d = daysLeft(), n = target(d), left = Math.max(MIN_SET, n - doneToday()), p = parts(left), list = [], used = {};
    var add = function (q) { if (q && !used[q.id]) { used[q.id] = 1; list.push(q); } };
    p.due.slice(0, p.D).map(GZ.q).forEach(add);
    if (GZ.weak && GZ.weak.build) { try { GZ.weak.build(left + list.length + 10).list.forEach(function (q) { if (list.length < left) add(q); }); } catch (e) {} }
    if (list.length < left) {                    /* no weak module: top up with any unused questions */
      var bank = (window.QUESTION_BANK || []).filter(function (q) { return !used[q.id]; }).sort(function () { return Math.random() - 0.5; });
      bank.slice(0, left - list.length).forEach(add);
    }
    list.sort(function () { return Math.random() - 0.5; });
    GZ.startSet(list, 'Today\'s plan · ' + (p.D ? p.D + ' mistakes due, ' : '') + (list.length - p.D) + ' weak/new', 'Practice');
  }

  document.addEventListener('click', function (e) {
    try { var b = e.target.closest && e.target.closest('[data-gzp="go"]'); if (b) startPlan(); } catch (x) { GZ.log('plan click failed', x); }
  });
  GZ.on('finished', refresh);
  GZ.on('page', function (d) { if (d.page === 'home') refresh(); });
  document.addEventListener('gz-weak-cleared', refresh);

  var st = document.createElement('style');
  st.textContent = '.gzp-bar{height:8px;border-radius:5px;background:rgba(127,127,127,.25);overflow:hidden}.gzp-bar i{display:block;height:100%;border-radius:5px;background:linear-gradient(90deg,#fde047,#fde047)}';
  document.head.appendChild(st);
  refresh();
})();