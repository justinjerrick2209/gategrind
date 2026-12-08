/* Gate Zone: PURE PRACTICE (needs gz-core.js and gz-mistakes.js loaded BEFORE it).
   Practice sessions (Practice studio, Question library, Grind) are now free of marking:
     - no "Check answer", no Correct / Incorrect, no marks, no confetti
     - "Show answer & solution" reveals the key and the worked solution whenever you ask (and "Hide" puts it away again)
     - the AI hint / explanation buttons are always available
     - every question carries one row of tags (Concept gap, Silly mistake, ...). A tagged question goes to Grind. Tap the tag again to untag.
     - ending a practice set makes NO review screen and NO report, and saves nothing to your analysis. It just takes you back.
   Timed tests (Test studio) are untouched: they are still marked and reported.
   Load after gz-report.js:  <script src="gz-practice-only.js"></script>     Undo: delete that line. */
(function () {
  if (window.__gzPracticeOnly) return; window.__gzPracticeOnly = 1;
  var GZ = window.GZ; if (!GZ) return;
  var $ = function (id) { return document.getElementById(id); };
  var isPractice = function () { try { return mode !== 'Timed' && !mock; } catch (e) { return false; } };

  /* ---------- the answer panel, without marking ---------- */
  var origAnswerBlock = window.answerBlock;
  window.answerBlock = function (q) {
    if (!isPractice()) return origAnswerBlock.apply(this, arguments);
    var t = norm(q), shown = !!checked[q.id], cur = String(answers[q.id] || ''), dis = shown ? 'disabled' : '', k = keyOf(q);
    var h = '<div class="answer-box">';
    if (t === 'NAT') h += '<input id="nat-answer" class="search" placeholder="Type your numerical answer (optional)" value="' + esc(cur) + '" ' + dis + ' oninput="remember()">';
    else h += '<div class="opt-label">' + (t === 'MSQ' ? 'Select all correct options' : 'Select one correct option') + '</div><div class="opts' + (t === 'MSQ' ? ' msq' : '') + '" role="group">' +
      ['A', 'B', 'C', 'D'].map(function (L) {
        var on = cur.split(',').indexOf(L) > -1;
        return '<button class="opt opt-row' + (on ? ' on' : '') + (shown && Array.isArray(k) && k.indexOf(L) > -1 ? ' right' : '') + '" ' + dis + ' aria-pressed="' + on + '" onclick="pick(\'' + L + '\')"><i class="radio"></i><b>(' + L + ')</b></button>';
      }).join('') + '</div>';
    h += '<div class="check-row"><button class="primary" onclick="gzReveal()">' + (shown ? 'Hide answer' : 'Show answer &amp; solution') + '</button>' +
      '<button class="secondary" ' + dis + ' onclick="clearResponse()">Clear response</button>';
    if (shown) h += '<span class="verdict"><span class="key">Answer: ' + esc(q.answer) + '</span></span>';
    h += '</div>';
    if (GZ.mistakes && GZ.mistakes.row) h += GZ.mistakes.row(q.id);
    if (shown) h += solHTML(q);
    return h + gemBlock(q, 'q', true) + '</div>';
  };
  window.gzReveal = function () {
    remember();
    var q = questions[index]; if (!q) return;
    if (checked[q.id]) delete checked[q.id]; else checked[q.id] = true;
    persistSession(); renderQuestion();
  };

  /* ---------- ending a practice set: no review, no report, nothing recorded ---------- */
  function toast(msg) {
    var old = $('gzp-toast'); if (old) old.remove();
    var d = document.createElement('div'); d.id = 'gzp-toast'; d.textContent = msg; d.setAttribute('role', 'status');
    document.body.appendChild(d); setTimeout(function () { d.classList.add('out'); setTimeout(function () { d.remove(); }, 400); }, 3200);
  }
  var origFinish = window.finish;
  window.finish = function () {
    if (!isPractice()) return origFinish.apply(this, arguments);
    if (!questions.length) return;
    var o = questions.__origin;
    try { remember(); } catch (e) {}
    try { clearInterval(timer); } catch (e) {}
    try { clearSession(); } catch (e) {}
    questions = []; answers = {}; checked = {}; index = 0; seconds = 0; mock = false; limitedMessage = ''; sessionDescription = ''; activeSession = false;
    try { updateResumeUI(); } catch (e) {}
    if (o && window.gzGo) window.gzGo(o); else show('home');
    toast('Practice ended. Tagged questions are waiting in Grind.');
  };

  /* labels on the Exit buttons follow the kind of session */
  var origRender = window.renderQuestion;
  window.renderQuestion = function () {
    var r = origRender.apply(this, arguments);
    try {
      var lbl = isPractice() ? 'Exit practice' : 'Exit test';
      document.querySelectorAll('#gzx-exit,#gzx-exit2').forEach(function (b) { if (b.textContent !== lbl) b.textContent = lbl; });
    } catch (e) {}
    return r;
  };

  var css = document.createElement('style');
  css.textContent =
    '#gzp-toast{position:fixed;left:50%;bottom:28px;transform:translateX(-50%);z-index:2147483001;max-width:min(520px,92vw);padding:12px 18px;border-radius:14px;border:1px solid rgba(96,165,250,.5);background:rgba(7,12,26,.96);color:#eef4ff;font:500 14px/1.45 "IBM Plex Sans",system-ui,sans-serif;box-shadow:0 18px 50px rgba(0,0,0,.5);transition:opacity .35s,transform .35s}' +
    '#gzp-toast.out{opacity:0;transform:translate(-50%,10px)}' +
    '.answer-box .opt.right{border-color:#34d399 !important}' +
    '@media (prefers-reduced-motion:reduce){#gzp-toast{transition:none}}';
  document.head.appendChild(css);

  /* a practice set that was already open when the page loaded: draw it with the new panel */
  try { if (typeof currentPage !== 'undefined' && currentPage === 'session' && questions.length) renderQuestion(); } catch (e) {}
})();
