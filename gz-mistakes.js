/* Gate Zone mistake tags (needs gz-core.js loaded BEFORE it).
   - After you Check a wrong answer (Practice mode), one optional row of tap-tags appears:
     Concept gap / Silly mistake / Calculation error / Too slow / Guessed. Tap again to remove the tag.
   - On the Review screen every wrong or skipped question gets the same row (also works for Timed sets and mocks).
   - Profile gets a "Where I lose marks" card: by reason and by topic.
   - Stored on this device, per account (localStorage 'gz-mistakes:<account>'). Other files can read GZ.mistakes.all() / GZ.mistakes.tagOf(id).
   Load AFTER gz-core.js:  <script src="gz-mistakes.js"></script>     Undo: delete that line (tags stay stored). */
(function () {
  if (window.__gzMistakes) return; window.__gzMistakes = 1;
  var GZ = window.GZ; if (!GZ || !GZ.store || !GZ.on) return;

  var TAGS = [['concept', 'Concept gap'], ['silly', 'Silly mistake'], ['calc', 'Calculation error'], ['slow', 'Too slow'], ['guess', 'Guessed']];
  var NAME = {}; TAGS.forEach(function (t) { NAME[t[0]] = t[1]; });
  var store = GZ.store('mistakes');
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
  var all = function () { return store.get({}) || {}; };
  var tagOf = function (id) { var m = all()[id]; return m && m.t; };
  GZ.mistakes = { all: all, tagOf: tagOf, names: NAME, tags: TAGS, set: null, row: null, untag: null };

  function setTag(id, t) {
    var m = all();
    if (m[id] && m[id].t === t) delete m[id]; else m[id] = { t: t, ts: Date.now() };
    store.set(m);
  }

  /* ---------- styles ---------- */
  var st = document.createElement('style');
  st.textContent =
    'html body button.gzm-chip.on{background:#fde047 !important;border-color:#fde047 !important;color:#fff !important}button.gzm-chip.on::before{content:"\\2713  "}' +
    '.gzm-tags{max-width:100%;min-width:0}.gzm-l{flex:1 0 100%}' +
    '.gzm-sum{margin:0 0 18px;padding:16px 18px;border:1px solid rgba(253,224,71,.35);border-radius:16px;color:var(--ink,#fff)}.gzm-sum h3{margin:0 0 8px}.gzm-sum p{margin:0 0 6px}' +
    'html body .gxe-right{overflow-y:auto !important;box-sizing:border-box}' +
    '.gzm-tags{display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin:12px 0 4px}' +
    '.gzm-l{font:600 11px "DM Mono",monospace;letter-spacing:.08em;text-transform:uppercase;color:var(--muted,#a19e96);margin-right:4px}' +
    '.gzm-chip{padding:7px 11px;border-radius:999px;border:1px solid rgba(253,224,71,.4);background:rgba(127,127,127,.08);color:var(--ink,#fff);cursor:pointer;font:500 12.5px "Poppins",system-ui,sans-serif;transition:background .15s,border-color .15s}' +
    '.gzm-chip:hover{border-color:#fde047}.gzm-chip.on{background:rgba(253,224,71,.35);border-color:#fde047;font-weight:600}' +
    '.gzm-card .gzm-cols{display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:22px;margin-top:10px}' +
    '.gzm-card h4{margin:0 0 8px;font:600 12px "DM Mono",monospace;letter-spacing:.08em;text-transform:uppercase;color:var(--muted,#a19e96)}' +
    '.gzm-row{margin:0 0 11px}.gzm-top{display:flex;justify-content:space-between;gap:10px;font-size:14px;color:var(--ink,#fff)}' +
    '.gzm-top small{color:var(--muted,#a19e96);white-space:nowrap}' +
    '.gzm-bar{height:6px;margin-top:5px;border-radius:4px;background:rgba(127,127,127,.22);overflow:hidden}.gzm-bar i{display:block;height:100%;border-radius:4px;background:#fde047}' +
    '.gzm-note{font-size:12.5px;color:var(--muted,#a19e96);margin:10px 0 0}' +
    '@media (prefers-reduced-motion:reduce){.gzm-chip{transition:none}}' +
    '@media (max-width:420px){.gzm-chip{padding:7px 9px;font-size:12px}}';
  document.head.appendChild(st);

  /* ---------- tag row ---------- */
  function row(id) {
    var cur = tagOf(id);
    return '<div class="gzm-tags" data-qid="' + esc(id) + '"><span class="gzm-l">Tag this question \u2192 it goes to Grind</span>' +
      TAGS.map(function (t) { return '<button type="button" class="gzm-chip' + (cur === t[0] ? ' on' : '') + '" data-t="' + t[0] + '">' + t[1] + '</button>'; }).join('') + '</div>';
  }
  GZ.mistakes.row = row;
  GZ.mistakes.untag = function (id) { var m = all(); if (m[id]) { delete m[id]; store.set(m); } };
  window.addEventListener('click', function (e) {
    try {
      var b = e.target.closest && e.target.closest('.gzm-chip'); if (!b) return;
      var r = b.parentNode, id = r.getAttribute('data-qid'); if (!id) return;
      e.preventDefault(); e.stopPropagation();
      setTag(id, b.getAttribute('data-t'));
      var cur = tagOf(id);
      [].forEach.call(r.querySelectorAll('.gzm-chip'), function (c) { c.classList.toggle('on', c.getAttribute('data-t') === cur); });
      summary();
    } catch (x) {}
  }, true);

  /* ---------- in the session (after Check shows a wrong answer) ---------- */
  var qt = 0;
  function inject() {
    qt = 0;
    try {
      if (typeof questions === 'undefined' || typeof mode === 'undefined' || mode === 'Timed') return;
      var q = questions[index], box = document.querySelector('#question .answer-box');
      if (!q || !box || box.querySelector('.gzm-tags') || !checked[q.id] || !box.querySelector('.verdict.bad')) return;
      var cr = box.querySelector('.check-row'), h = row(q.id);
      if (cr) cr.insertAdjacentHTML('afterend', h); else box.insertAdjacentHTML('beforeend', h);
    } catch (e) {}
  }
  var Q = document.getElementById('question');
  if (Q) {
    /* childList only (not subtree): our own insert is deeper, so it cannot re-trigger this */
    new MutationObserver(function () { if (!qt) qt = requestAnimationFrame(inject); }).observe(Q, { childList: true });
    inject();
  }

  /* ---------- on the Review screen ---------- */
  var last = [];
  function summary() {
    var list = document.getElementById('review-list'); if (!list) return;
    var old = list.querySelector('.gzm-sum'); if (old) old.remove();
    var groups = {};
    last.forEach(function (r, i) {
      if (r.result !== 'bad' && r.result !== 'skip') return;
      var k = NAME[tagOf(r.qid)] || 'Not tagged';
      (groups[k] = groups[k] || []).push('Q' + (i + 1) + (r.result === 'skip' ? ' (skipped)' : ' (wrong)'));
    });
    var keys = Object.keys(groups); if (!keys.length) return;
    var c = document.createElement('section'); c.className = 'gzm-sum';
    c.innerHTML = '<h3>Wrong and skipped, by tag</h3>' + keys.map(function (k) { return '<details style="margin:0 0 8px"><summary style="cursor:pointer"><b>' + esc(k) + '</b> (' + groups[k].length + ')</summary><p>' + groups[k].join(', ') + '</p></details>'; }).join('') +
      '<button type="button" class="gzm-chip" onclick="document.getElementById(\'nav-grind\').click()">Practise these in Grind</button>';
    list.insertBefore(c, list.firstChild);
  }
  GZ.on('finished', function (d) {
    setTimeout(function () {
      try {
        last = d.results; summary();
        var items = document.querySelectorAll('#review-list > article.item');
        d.results.forEach(function (r, i) {
          var a = items[i];
          if (!a || a.querySelector('.gzm-tags')) return;
          var det = a.querySelector('details'), h = row(r.qid);
          if (det) det.insertAdjacentHTML('beforebegin', h); else a.insertAdjacentHTML('beforeend', h);
        });
      } catch (e) {}
    }, 60);
  });

  /* ---------- Profile card ---------- */
  function bars(list, max, unit) {
    return list.map(function (x) {
      return '<div class="gzm-row"><div class="gzm-top"><span>' + esc(x.name) + '</span><small>' + x.n + ' q · ' + x.marks + ' marks' + (x.extra ? ' · ' + esc(x.extra) : '') + '</small></div>' +
        '<div class="gzm-bar"><i style="width:' + Math.max(4, Math.round(100 * x.marks / max)) + '%"></i></div></div>';
    }).join('');
  }
  function card() {
    var tags = all(), byTag = {}, topicTag = {};
    Object.keys(tags).forEach(function (id) {
      var q = GZ.q(id), t = tags[id].t; if (!q || !NAME[t]) return;
      var o = byTag[t] = byTag[t] || { name: NAME[t], n: 0, marks: 0 };
      o.n++; o.marks += +q.marks || 0;
      var k = topicTag[q.topic] = topicTag[q.topic] || {}; k[t] = (k[t] || 0) + 1;
    });
    var tagList = Object.keys(byTag).map(function (k) { return byTag[k]; }).sort(function (a, b) { return b.marks - a.marks; });
    var byTopic = {};
    GZ.attempts().forEach(function (a) {
      if (a.result !== 'bad' && a.result !== 'skip') return;
      var o = byTopic[a.topic] = byTopic[a.topic] || { name: a.topic || 'Unknown', n: 0, marks: 0 };
      o.n++; o.marks += +a.marks || 0;
    });
    var topicList = Object.keys(byTopic).map(function (k) {
      var o = byTopic[k], tt = topicTag[k]; if (tt) { var best = Object.keys(tt).sort(function (a, b) { return tt[b] - tt[a]; })[0]; o.extra = NAME[best]; }
      return o;
    }).sort(function (a, b) { return b.marks - a.marks; }).slice(0, 6);
    if (!tagList.length && !topicList.length) return null;
    var c = document.createElement('div'); c.className = 'pg-card gzm-card';
    c.innerHTML = '<h3>Where I lose marks</h3><p>Marks missed in wrong or skipped questions, by the reason you tagged and by topic.</p><div class="gzm-cols">' +
      '<div><h4>By reason</h4>' + (tagList.length ? bars(tagList, tagList[0].marks) : '<p class="gzm-note">No tags yet. Tap a reason after a wrong answer or on the review screen.</p>') + '</div>' +
      '<div><h4>By topic</h4>' + (topicList.length ? bars(topicList, topicList[0].marks) : '<p class="gzm-note">Finish a set to see this.</p>') + '</div></div>' +
      (topicList.length ? '<p class="gzm-note">By topic counts every finished set on this device.</p>' : '');
    return c;
  }
  function ensure() {
    try {
      var body = document.getElementById('progress-body');
      if (!body || !body.children.length || body.querySelector('.gzm-card') || body.querySelector('.gem-load')) return;
      var c = card(); if (!c) return;
      var rst = body.querySelector('.gz-reset'); if (rst) body.insertBefore(c, rst); else body.appendChild(c);
    } catch (e) {}
  }
  var pb = document.getElementById('progress-body');
  if (pb) { new MutationObserver(ensure).observe(pb, { childList: true }); ensure(); }
})();