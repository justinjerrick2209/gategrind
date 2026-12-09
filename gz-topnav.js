/* gz-topnav.js (v5) - fully transparent top bar that sits ON the page background.
   Layout:
     [ logo ]  |  [ Practice · Test · Grind      ]  |  [ 📓 notebook ] [ J avatar ]
               |  [ Library  · Revision · Saved  ]  |  [   Paused ▾ (full width)  ]
   The bar itself paints nothing: no background, no blur, no border, no shadow.
   Only the controls (tabs, notebook, paused, avatar) are visible, as glass chips.
   Bar hides during practice / test sessions. Load LAST. */
(function () {
  var LINE = 'rgba(96,165,250,.16)';
  var css = `
/* ---------- the bar: invisible, page background shows straight through ---------- */
:root body aside.sidebar{position:sticky!important;inset:auto!important;top:0!important;left:0!important;right:auto!important;width:100%!important;height:auto!important;max-height:none!important;min-height:92px;margin:0!important;
  overflow:visible!important;transform:none!important;clip-path:none!important;-webkit-mask:none!important;mask:none!important;
  display:grid!important;grid-template-columns:auto 1fr auto!important;grid-template-rows:auto auto!important;align-items:center!important;gap:0 24px!important;
  padding:12px clamp(16px,2vw,32px)!important;z-index:60!important;
  border:0!important;border-bottom:0!important;border-radius:0!important;
  background:transparent!important;background-color:transparent!important;background-image:none!important;
  -webkit-backdrop-filter:none!important;backdrop-filter:none!important;
  box-shadow:none!important}
:root.dark body aside.sidebar,:root:not(.dark) body aside.sidebar{
  background:transparent!important;background-color:transparent!important;background-image:none!important;
  -webkit-backdrop-filter:none!important;backdrop-filter:none!important;
  box-shadow:none!important;border-bottom:0!important}
:root body aside.sidebar::before,:root body aside.sidebar::after{display:none!important}
:root body main{margin-left:0!important}
:root body .app{display:block!important}

/* ---------- removed from the bar ---------- */
:root body aside.sidebar .side-title,:root body aside.sidebar .side-bottom,:root body aside.sidebar #side-subjects,
:root body aside.sidebar #nav-progress,:root body aside.sidebar .nav:has(>#nav-progress:only-child),
:root body aside.sidebar .topbar>span:first-child,:root body aside.sidebar .topbar .status,:root body .side-toggle,
:root body aside.sidebar .exam-countdown-pill,:root body .exam-countdown-pill{display:none!important}

/* ---------- left: brand, spans both rows, centred vertically ---------- */
:root body aside.sidebar .brand{grid-column:1;grid-row:1 / span 2;align-self:center!important;
  margin:0 22px 0 0!important;padding:0 22px 0 0!important;font-size:22px!important;
  display:flex!important;align-items:center;gap:10px;
  background:transparent!important;border:0!important;border-right:1px solid ${LINE}!important;box-shadow:none!important}
:root body aside.sidebar .brand .logo{width:36px;height:36px;filter:drop-shadow(0 0 12px rgba(59,130,246,.55))}

/* ---------- middle: tabs, 3 per row, two rows ---------- */
:root body aside.sidebar .nav{grid-column:2;grid-row:1 / span 2;align-self:stretch;
  display:grid!important;grid-template-columns:repeat(3,minmax(0,1fr));grid-auto-rows:1fr;gap:6px!important;
  margin:0!important;padding:0!important;position:static!important;width:auto!important;min-width:0;
  background:none!important;border:0!important;box-shadow:none!important}
:root body aside.sidebar .nav button{position:relative;width:100%!important;margin:0!important;
  padding:0 14px!important;min-height:36px;display:inline-flex!important;align-items:center;justify-content:center!important;gap:8px;
  text-align:center!important;white-space:nowrap;font-size:13.5px!important;font-weight:560;letter-spacing:.005em;border-radius:9px!important;
  color:rgba(203,213,235,.80)!important;
  background:rgba(4,9,20,.42)!important;border:1px solid rgba(96,165,250,.14)!important;
  box-shadow:none!important;transform:none!important;transition:background .18s,color .18s,border-color .18s}
:root body aside.sidebar .nav button[hidden]{display:none!important}
:root body aside.sidebar .nav button::before{content:"";flex:none;width:15px;height:15px;background:currentColor;opacity:.8;
  position:static;inset:auto;transform:none;border:0;box-shadow:none;
  -webkit-mask:var(--ic) center/contain no-repeat;mask:var(--ic) center/contain no-repeat}
:root body aside.sidebar .nav button:hover{color:#fff!important;background:rgba(15,31,62,.52)!important;border-color:rgba(96,165,250,.26)!important}
:root body aside.sidebar .nav button.active{color:#fff!important;
  background:linear-gradient(180deg,rgba(30,64,130,.58),rgba(20,42,86,.50))!important;
  border-color:rgba(96,165,250,.55)!important;
  box-shadow:inset 3px 0 0 #60a5fa,0 0 22px -12px rgba(96,165,250,.75)!important}
:root body aside.sidebar .nav button.active::before{color:#7dd3fc;opacity:1}
:root body aside.sidebar .nav button.active::after{display:none!important}
:root body aside.sidebar .nav button:focus-visible{outline:2px solid #93c5fd;outline-offset:-3px}
:root body aside.sidebar .nav button small{font-size:11px;opacity:.75}
:root:not(.dark) body aside.sidebar .nav button{color:rgba(30,41,75,.80)!important;background:rgba(255,255,255,.55)!important;border-color:rgba(37,99,235,.16)!important}
:root:not(.dark) body aside.sidebar .nav button:hover{background:rgba(255,255,255,.78)!important;color:#0b1b44!important}
:root:not(.dark) body aside.sidebar .nav button.active{background:rgba(219,234,254,.85)!important;border-color:rgba(37,99,235,.45)!important;color:#0b1b44!important;box-shadow:inset 3px 0 0 #2563eb!important}

/* ---------- right cluster: notebook + avatar on top, Paused below ---------- */
.gz-right{grid-column:3;grid-row:1 / span 2;align-self:stretch;
  display:grid!important;grid-template-columns:auto auto;grid-template-rows:auto auto;gap:6px 8px;
  align-items:center;justify-items:end;
  margin:0 0 0 22px;padding-left:22px;
  background:transparent!important;box-shadow:none!important;
  border:0!important;border-left:1px solid ${LINE}!important}

/* notebook / tools row (top-left of the right cluster) */
:root body aside.sidebar .topbar{grid-column:1;grid-row:1;
  display:flex!important;align-items:center;gap:6px;
  position:static!important;margin:0!important;padding:0!important;
  background:transparent!important;border:0!important;box-shadow:none!important;
  flex:none;width:auto!important;min-height:0!important}
:root body aside.sidebar .topbar button{border-radius:10px!important;
  background:rgba(4,9,20,.42)!important;border:1px solid rgba(96,165,250,.32)!important;
  color:rgba(219,230,255,.90)!important;box-shadow:none!important}
:root body aside.sidebar .topbar button:hover{background:rgba(15,31,62,.52)!important;border-color:rgba(96,165,250,.55)!important;color:#fff!important}
:root:not(.dark) body aside.sidebar .topbar button{background:rgba(255,255,255,.62)!important;border-color:rgba(37,99,235,.24)!important;color:#0b1b44!important}

/* avatar (top-right of the right cluster) */
:root body aside.sidebar .gz-avatar{grid-column:2;grid-row:1;
  position:relative!important;inset:auto!important;top:auto!important;right:auto!important;left:auto!important;bottom:auto!important;transform:none!important;margin:0!important;
  flex:none;width:40px!important;height:40px!important;min-width:40px;padding:0!important;
  border-radius:50%!important;display:inline-grid!important;place-items:center;overflow:visible!important;cursor:pointer;
  background:rgba(4,9,20,.42)!important;border:1px solid rgba(96,165,250,.32)!important;box-shadow:none!important}
:root:not(.dark) body aside.sidebar .gz-avatar{background:rgba(255,255,255,.62)!important;border-color:rgba(37,99,235,.24)!important}

/* Paused dropdown spans both columns, sits below (row 2) */
.gz-dd{grid-column:1 / span 2;grid-row:2;position:relative;justify-self:stretch;width:100%;background:transparent!important}
.gz-dd-btn{display:inline-flex;align-items:center;justify-content:center;gap:8px;width:100%;height:34px;padding:0 12px;border-radius:9px;
  border:1px solid rgba(96,165,250,.32);background:rgba(4,9,20,.42);
  color:rgba(219,230,255,.88);font:600 13px/1 inherit;cursor:pointer;white-space:nowrap;animation:none!important;
  transition:background .18s,border-color .18s,color .18s;box-shadow:none!important;outline:0}
.gz-dd-btn:hover,.gz-dd.open .gz-dd-btn{background:rgba(15,31,62,.52);border-color:rgba(96,165,250,.55);color:#fff}
.gz-dd-btn:focus-visible{outline:2px solid #93c5fd;outline-offset:2px}
.gz-dd-btn .ico{width:9px;height:12px;display:inline-flex;gap:2.5px}
.gz-dd-btn .ico i{flex:1;background:#60a5fa;border-radius:1px}
.gz-dd-btn b{min-width:20px;height:20px;padding:0 6px;border-radius:5px;background:rgba(96,165,250,.20);color:#dbeafe;font-size:12px;font-weight:700;display:inline-grid;place-items:center}
.gz-dd-btn .caret{width:10px;height:10px;flex:none;opacity:.75;transition:transform .2s}
.gz-dd.open .caret{transform:rotate(180deg)}
.gz-dd *{animation:none!important}
:root:not(.dark) .gz-dd-btn{background:rgba(255,255,255,.62);border-color:rgba(37,99,235,.24);color:#0b1b44}
:root:not(.dark) .gz-dd-btn:hover,:root:not(.dark) .gz-dd.open .gz-dd-btn{background:rgba(255,255,255,.85);border-color:rgba(37,99,235,.45)}

.gz-panel{position:absolute;top:calc(100% + 10px);right:0;width:min(380px,92vw);max-height:70vh;overflow:auto;padding:10px;border-radius:12px;
  background:rgba(11,18,38,.96);border:1px solid rgba(96,165,250,.32);
  -webkit-backdrop-filter:blur(14px);backdrop-filter:blur(14px);
  box-shadow:0 28px 60px -14px rgba(0,0,0,.9);display:none;flex-direction:column;gap:8px;z-index:70}
:root:not(.dark) .gz-panel{background:rgba(244,248,255,.97)}
.gz-dd.open .gz-panel{display:flex}
.gz-panel>*{width:100%!important;max-width:none!important;margin:0!important;position:static!important;transform:none!important}
.gz-panel .gzpz-item,.gz-panel .gzpz-item.new{animation:none!important}

/* ---------- narrower screens: everything stacks cleanly ---------- */
@media(max-width:1100px){
  :root body aside.sidebar{grid-template-columns:auto auto;grid-template-rows:auto auto!important;min-height:0;padding:10px 16px!important}
  :root body aside.sidebar .brand{grid-column:1;grid-row:1;border-right:0!important;margin:0!important;padding:0!important}
  .gz-right{grid-column:2;grid-row:1;margin:0;padding-left:0;border-left:0!important;
    grid-template-columns:auto auto auto;grid-template-rows:auto;gap:6px}
  .gz-right .topbar{grid-column:1;grid-row:1}
  .gz-right .gz-dd{grid-column:2;grid-row:1;width:auto}
  .gz-right .gz-avatar{grid-column:3;grid-row:1}
  :root body aside.sidebar>.nav{grid-column:1 / -1;grid-row:2;grid-template-columns:repeat(3,minmax(0,1fr));padding-top:8px!important;margin-top:4px!important;border-top:0!important}
}
@media(max-width:620px){
  :root body aside.sidebar>.nav{grid-template-columns:repeat(2,minmax(0,1fr))}
  :root body aside.sidebar .nav button{padding:0 10px!important;font-size:12.5px!important;min-height:34px}
}

/* ---------- gone while you practise or sit a test ---------- */
body.in-session aside.sidebar,body.gz-focus aside.sidebar{display:none!important}
`;
  var st = document.createElement('style'); st.id = 'gz-topnav-css'; st.textContent = css; document.head.appendChild(st);

  function init() {
    var sb = document.querySelector('aside.sidebar'); if (!sb || sb.dataset.gzTop) return; sb.dataset.gzTop = '1';

    /* kill any inline background the original sidebar carried */
    try {
      sb.style.setProperty('background', 'transparent', 'important');
      sb.style.setProperty('background-image', 'none', 'important');
      sb.style.setProperty('box-shadow', 'none', 'important');
      sb.style.setProperty('border', '0', 'important');
    } catch (e) {}

    var right = document.createElement('div'); right.className = 'gz-right';
    var dd = document.createElement('div'); dd.className = 'gz-dd'; dd.hidden = true;
    dd.innerHTML = '<button class="gz-dd-btn" aria-haspopup="true" aria-expanded="false"><span class="ico"><i></i><i></i></span>Paused <b>0</b>' +
      '<svg class="caret" viewBox="0 0 10 10" aria-hidden="true"><path d="M2 3.5 5 6.5 8 3.5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg></button><div class="gz-panel" role="menu"></div>';
    var panel = dd.querySelector('.gz-panel'), btn = dd.querySelector('.gz-dd-btn'), badge = dd.querySelector('b');
    var tb = document.querySelector('.topbar');

    sb.appendChild(right);
    if (tb) {
      try {
        tb.style.setProperty('background', 'transparent', 'important');
        tb.style.setProperty('border', '0', 'important');
        tb.style.setProperty('box-shadow', 'none', 'important');
      } catch (e) {}
      right.appendChild(tb);   /* notebook / tool buttons (top-left of right cluster) */
    }
    right.appendChild(dd);     /* Paused (bottom row, full width) */

    function setOpen(o) { dd.classList.toggle('open', o); btn.setAttribute('aria-expanded', o); }
    btn.onclick = function (e) { e.stopPropagation(); setOpen(!dd.classList.contains('open')); };
    document.addEventListener('click', function (e) { if (!dd.contains(e.target)) setOpen(false); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') setOpen(false); });

    /* gz-pause.js's own #gzpz-list lives in the dropdown (same node, handlers keep working) */
    var list = null, lastN = -1, listObs = null;
    function organize() {
      list = list || document.getElementById('gzpz-list'); var ttl = document.getElementById('gzpz-title');
      if (ttl) ttl.style.display = 'none';
      if (list && list.parentNode !== panel) { list.style.display = ''; panel.appendChild(list); }
      if (list && !listObs) { listObs = new MutationObserver(count); listObs.observe(list, { childList: true }); }
      count();
    }
    function count() {
      var n = list ? list.querySelectorAll('.gzpz-item').length : 0;
      if (n === lastN) return; lastN = n;
      badge.textContent = n; dd.hidden = !n; if (!n) setOpen(false);
    }
    organize(); new MutationObserver(organize).observe(sb, { childList: true });

    /* profile avatar ("J") goes top-right of the right cluster */
    var tries = 0;
    function adopt() {
      var av = document.querySelector('.gz-avatar');
      if (!av) {
        var w = document.documentElement.clientWidth, e = document.elementFromPoint(w - 50, 36);
        if (!e || e === document.body || e === document.documentElement || e === sb || e === right) return;
        av = e; while (av.parentElement && av.parentElement !== sb && av.parentElement !== right && av.parentElement !== document.body && av.parentElement.getBoundingClientRect().width <= 100) av = av.parentElement;
        var r = av.getBoundingClientRect(); if (r.width > 100 || r.height > 100 || r.left < w * .6 || av.matches('.nav button,.gz-dd,.gz-dd *,.gz-panel *,.topbar,.topbar *')) return;
        av.classList.add('gz-avatar');
      }
      if (right.lastElementChild !== av) right.appendChild(av);
    }
    adopt(); var t = setInterval(function () { adopt(); if (++tries > 40) clearInterval(t); }, 500);

    /* ---- hide the bar during a test ----
       Practice + full mock set body.in-session (CSS handles them). The Test studio runner is in gz-tests.js, so it is
       detected: a full-screen fixed test/exam layer, or a visible "Submit/End/Finish test" button -> body.gz-focus.
       Other scripts may also call gzTopnav.focus(true/false). */
    var forced = false, pending = 0;
    function testRunning() {
      var els = document.querySelectorAll('[id*="gzt"],[class*="gzt"],[id*="test"],[class*="test"],[id*="exam"],[class*="exam"]');
      for (var i = 0; i < els.length; i++) {
        var el = els[i];
        if (sb.contains(el) || el.closest('.gz-panel')) continue;
        var s = (el.id + ' ' + (typeof el.className === 'string' ? el.className : '')).toLowerCase();
        if (!/(run|live|taking|player|paper|attempt|active|session|sit)/.test(s) || /(countdown|studio|nav|tab|card|chip|list|history|result|review|setup|builder|banner)/.test(s)) continue;
        var cs = getComputedStyle(el);
        if (cs.display === 'none' || cs.visibility === 'hidden') continue;
        var r = el.getBoundingClientRect();
        if (cs.position === 'fixed' && r.width > innerWidth * .85 && r.height > innerHeight * .85) return true;
      }
      var bs = document.querySelectorAll('main button');
      for (var j = 0; j < bs.length; j++) {
        if (/^\s*(submit|end|finish)\s+(the\s+)?(test|exam|paper|attempt)/i.test(bs[j].textContent) && bs[j].offsetParent) return true;
      }
      return false;
    }
    function sync() { pending = 0; document.body.classList.toggle('gz-focus', forced || testRunning()); }
    function queue() { if (!pending) pending = setTimeout(sync, 150); }
    new MutationObserver(queue).observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['class', 'style', 'hidden'] });
    window.gzTopnav = { focus: function (on) { forced = !!on; sync(); } };
    sync();
  }
  function safe() { try { init(); } catch (e) { console.warn('gz-topnav', e); } }
  if (document.readyState === 'complete') setTimeout(safe, 300); else window.addEventListener('load', function () { setTimeout(safe, 300); });
})();