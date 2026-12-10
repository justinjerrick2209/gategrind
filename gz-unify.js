/* gz-unify.js — Pitch-Black Neo-Brutalist TAAI-inspired UI for Gate Zone Practice Studio.
   - Index landing page (.gz-land) carries its own native Neo-Brutalist sheet.
   - Practice Studio & all sub-views (practice.html + all gz-*.js modules) receive this unified
     pitch-black Neo-Brutalist layer, pinned as the last <style> element in <head>. */
(function () {
  if (window.__gzUnify) return;
  window.__gzUnify = true;

  if (document.body && document.body.classList.contains('gz-land')) return;

  var R = 'html:root:root:root:root:root:root body:not(.gz-land):not(#_z):not(#_y) ';
  var X = ':not(#_z)';
  var q = function (list, tail) {
    return list.map(function (s) { return R + s + X + (tail || ''); }).join(',');
  };

  /* Neutral dark panels (excludes .quick-mix and .active-session-banner which get accent fills) */
  var panels = [
    '.builder', '.lower-card', '.scorecard', '.pg-card', '.pg-insight',
    '.library-item', '.library-preview', '.item', '.modal-card',
    '.chat-panel', '.question', '.qcard', '.qbox', '.gzai-card', '.gzai-panel', '.gzai-stat',
    '.gzr-box', '.gzr-card', '.gzd-panel', '.gz-panel', '.gz-card', '.test-card',
    '.gzw', '.gzw-card', '.gzms-card', '.gzm-card', '.gzm-sum', '.gt-card', '.gt-paper',
    '.review-card', '.gxe-box', '.gxe-modal', '.gz-modal', '.gr-stats', '.gr-detail',
    '.rev-empty', '.rev-side', '.rev-main', '.rev-head', '.rev-banner', '.rev-note',
    '.rev-list', '.rev-bar', '.gxe-left', '.gxe-right', '#gxe-head', '#gxe-strip',
    '.gz-wk', '#gz-stats', '#gxe-calc .body', '.topic-pop', '.lz-seg', '.lz-pop',
    '.gzp-menu', '.gzx', '.pg-hero', '#gznb', '.nbk-bar', '.nbp-pal', '.gxe-sum'
  ];

  /* Primary yellow CTAs — never overlapped by secondaryBtns */
  var primaryBtns = [
    'button.primary', '.primary', '.btn.p', '#start', '.lz-go', '.gxe-submit',
    '#nat-save', '.gzai-go', '.gzai-cta:not(.ghost)', '.rev-exit', '.rev-bar .go',
    '.rev-btn:not(.ghost)', '.gz-btn:not(.alt):not(.ghost)', '#chat .chat-fab',
    '.chat-fab', '.gt-go', '.gzw-btn', '[data-dd="go"]'
  ];

  /* Secondary / neutral dark buttons — explicitly exclude primary & active classes */
  var NE = ':not(.primary):not(.p):not(.gxe-submit):not(#start):not(.lz-go):not(.gzai-go):not(.rev-exit):not(.gt-go):not(.gzw-btn):not(.on):not(.active):not(.cur):not(.ans)';
  var secondaryBtns = [
    'button.secondary', '.secondary', '.btn.g', '.counts button', '.mode button',
    '.number-grid button', '.topic-toggle', '.back', '.save-q', '.library-actions button',
    '.gzw-chip', '.gzw-row button', '.gzw-nav button', '.gzw-presets button', '.gzw-ghost',
    '.gz-chip', '.gz-btn.alt', '.gzm-chip', '.rev-chip', '.rev-btn.ghost', '.rev-add',
    '.rev-focusbtn', '.rev-bar button', '.rev-docrow button', '.lz-btn', '.lz-seg button',
    '.lz-more', '.gxe-btn', '.gxe-timer', '.gxe-n', '.gxe-pad button', '.gxe-acts button',
    '.check-row button', '.session-bottom button', '.gt-tab', '.gt-paper', '.pg-qa > button',
    '.pg-chip', '.pg-edit', '.gzd-dd-btn', '.gznb-launch', '#gznb .nb-b',
    '#gz-fullbtn', '.gxe-arr', '.gxe-flag', '.chip', '.pill', '.gzx-row button',
    '.gzai-row button', '.gzai-cta.ghost', '.gzai-btn', '.gz-reset-btn',
    '#gxe-calc button.k', '#gxe-calc .deg', '.gr-list button'
  ].map(function (s) { return s + NE; });

  var activeChips = [
    '.counts button.active', '.mode button.active', '.number-grid .here',
    '.gzw-chip.on', '.gz-chip.on', '.gzm-chip.on', '.rev-chip.on', '.chip.on',
    '.pg-chip.on', '.gt-tab.on', '.lz-seg button.on', '.lz-chip.on', '.gxe-n.cur',
    '.gxe-flag.on', '.rev-bar button.on', '#gznb .nb-b.on', '.tabs button.on',
    '.gr-list button[aria-pressed="true"]', '.rev-item.on'
  ];

  var F_BODY = '"Poppins",ui-sans-serif,system-ui,sans-serif';
  var F_MONO = '"DM Mono",ui-monospace,Menlo,monospace';
  var F_NAV  = '"Inter",ui-sans-serif,system-ui,sans-serif';

  var css = [
    /* ===== 1. True Pitch-Black Canvas, Scrollbars & Fonts ===== */
    'html:root:root:root:root:root:root,html:root:root:root:root:root:root body:not(.gz-land){--bg:#000000;--paper:#000000;--surface:#0A0A0D;--card:#0A0A0D;--panel:#0A0A0D;--surface2:#111116;--ink:#F5F2EA;--text:#F5F2EA;--muted:#A19E96;--line:#2E2E38;--border:#2E2E38;--pen:#FDE047;--pen-ink:#111111;--hi:#FDE047;--hi-ink:#111111;--ok:#BEF264;--bad:#F9A8D4;--gzd-ink:#000000;--gzd-paper:#F5F2EA;--gzd-mut:#A19E96;--gzd-ac:#FDE047;--gzd-ac2:#FDE047;--gzd-ac3:#111111;background:#000000!important;background-color:#000000!important;background-image:none!important;color:#F5F2EA!important;font-family:' + F_BODY + '!important;letter-spacing:0!important}',
    R + '::before,' + R + '::after,' + R + ':is(#grid,.orbs,#bg-anim,#gzd-dith,#ml-bg,#splash::before,#scrollbar){display:none!important}',
    'html:root *{scrollbar-color:#2E2E38 #000000!important;scrollbar-width:thin!important}',
    'html:root ::-webkit-scrollbar{width:8px!important;height:8px!important}',
    'html:root ::-webkit-scrollbar-track{background:#000000!important}',
    'html:root ::-webkit-scrollbar-thumb{background:#2E2E38!important;border-radius:0!important;border:1px solid #000000!important}',
    'html:root ::-webkit-scrollbar-thumb:hover{background:#FDE047!important}',
    R + ':is(p,li,label,input,select,textarea,button,summary,td,th,.lede,.btn,.opt,.hint,.selection){font-family:' + F_BODY + '!important}',
    R + ':is(h1,h2,h3,h4,.page-title,.intro h1){font-family:' + F_BODY + '!important;font-weight:700!important;font-style:normal!important;letter-spacing:-.03em!important;color:#F5F2EA!important}',
    R + ':is(h1,h2,.page-title) em{display:inline-block;font-style:normal!important;font-weight:700!important;background:#FDE047!important;color:#111111!important;-webkit-text-fill-color:#111111!important;padding:0 .14em;box-shadow:3px 3px 0 #F5F2EA!important}',
    R + ':is(p,small,label,.hint,.sub,.muted,.lede,.selection,.gzw-sub,.gr-sub,.gt-sub){color:#A19E96!important;opacity:1!important}',
    R + ':is(.crumbs,.qno,.gzm-l,.item-meta){color:#A19E96!important}',
    R + ':is(strong,b,h1,h2,h3,h4){color:#F5F2EA}',
    R + ':is(code,kbd,.mono,.meta,.crumbs,.item-meta,.field-head small,.stats small,.qmeta .qno,.tag,.stats strong,.scorecard strong,.pg-pill,.gxe-timer,.gzw-row .q,#gz-stats b,.gr-stats b){font-family:' + F_MONO + '!important}',
    R + ':is(.stats strong,.scorecard strong,#gz-stats b,.gzw-row .q,.gr-stats b,.gxe-rh,.lz-btn b,.lz-acts button,#gxe-calc .mi){color:#FDE047!important}',
    R + '.gxe-rh::after{background:#2E2E38!important}',
    R + ':focus-visible{outline:2.5px solid #FDE047!important;outline-offset:2px}',

    /* Force square 0px corners on every button in main (overrides gz-nodes border-radius:99px) */
    R + 'main button:not(.subject):not(.chat-fab):not(#totop):not(.gz-pfab)' + X + '{border-radius:0!important}',

    /* ===== 2. Hybrid Dark Glass Top Navigation + Identical Brand Logo ===== */
    R + 'aside.sidebar.sidebar{position:sticky!important;top:0!important;left:0!important;right:0!important;width:100%!important;height:auto!important;min-height:66px!important;z-index:80!important;background:rgba(4,4,6,.94)!important;-webkit-backdrop-filter:saturate(180%) blur(20px)!important;backdrop-filter:saturate(180%) blur(20px)!important;border:0!important;border-bottom:1px solid rgba(255,255,255,.10)!important;border-radius:0!important;box-shadow:none!important;padding:8px clamp(16px,2.4vw,36px)!important}',
    R + ':is(aside.sidebar .brand,.gate-brand){display:inline-flex!important;align-items:center!important;gap:10px!important;border-right:1px solid rgba(255,255,255,.12)!important;padding-right:18px!important;font:700 20px/1 ' + F_BODY + '!important;letter-spacing:-.03em!important;color:#FFFFFF!important}',
    R + '.gate-brand{border-right:0!important;padding-right:0!important}',
    R + ':is(aside.sidebar .brand,.gate-brand) .brand-mark{width:34px!important;height:34px!important;display:grid!important;place-items:center!important;background:#FDE047!important;color:#111111!important;-webkit-text-fill-color:#111111!important;border:2px solid #F5F2EA!important;border-radius:0!important;box-shadow:3px 3px 0 #F5F2EA!important;font:800 18px/1 ' + F_BODY + '!important;flex:none!important}',
    R + ':is(aside.sidebar .brand,.gate-brand) .wm{color:#FFFFFF!important;-webkit-text-fill-color:#FFFFFF!important}',
    R + ':is(aside.sidebar .brand,.gate-brand) .wm :is(b,em),' + R + 'aside.sidebar .brand span:last-child{background:none!important;-webkit-text-fill-color:#FDE047!important;color:#FDE047!important;font-style:normal!important;font-weight:700!important;box-shadow:none!important}',
    R + 'aside.sidebar .nav{gap:4px!important;background:rgba(255,255,255,.04)!important;border:1px solid rgba(255,255,255,.08)!important;border-radius:999px!important;padding:4px!important;height:auto!important}',
    R + 'aside.sidebar .nav button{height:35px!important;padding:0 14px!important;border:0!important;border-radius:999px!important;background:transparent!important;color:rgba(245,242,234,.75)!important;-webkit-text-fill-color:rgba(245,242,234,.75)!important;font:600 12px/1 ' + F_NAV + '!important;letter-spacing:.07em!important;text-transform:uppercase!important;box-shadow:none!important}',
    R + 'aside.sidebar .nav button:hover{color:#FFFFFF!important;-webkit-text-fill-color:#FFFFFF!important;background:rgba(255,255,255,.08)!important}',
    R + 'aside.sidebar .nav button.active{background:#FDE047!important;color:#111111!important;-webkit-text-fill-color:#111111!important;font-weight:700!important;box-shadow:none!important}',
    R + 'aside.sidebar .nav button.active *{color:#111111!important;-webkit-text-fill-color:#111111!important}',
    R + 'aside.sidebar .nav button.resume-nav{border:1.5px dashed #FDE047!important;color:#FDE047!important;-webkit-text-fill-color:#FDE047!important}',
    R + ':is(.gz-user,.gzd-avatar,.gz-me,#acct-btn,.pg-av){border-radius:999px!important;background:#FDE047!important;color:#111111!important;-webkit-text-fill-color:#111111!important;border:2px solid #F5F2EA!important;box-shadow:2px 2px 0 #F5F2EA!important;font:700 14px ' + F_MONO + '!important}',
    R + 'aside.sidebar .topbar button,' + R + '.gzd-dd-btn{border-radius:999px!important;background:rgba(255,255,255,.06)!important;border:1px solid rgba(255,255,255,.18)!important;color:#F5F2EA!important;-webkit-text-fill-color:#F5F2EA!important;box-shadow:none!important}',
    R + '.gzd-dd-btn b{background:#FDE047!important;color:#111111!important;-webkit-text-fill-color:#111111!important;border-radius:999px!important}',

    /* ===== 3. Layout Width, Practice/Test Session & Full Mode Fit ===== */
    R + '.content{width:min(1280px,calc(100% - 32px))!important;margin:0 auto!important;padding:28px 0 64px!important}',
    'html:root:root:root:root:root:root:root body:not(.gz-land):is(.in-session,.gz-focus,.gz-full) aside.sidebar.sidebar{display:none!important}',
    'html:root:root:root:root:root:root:root body:not(.gz-land):is(.in-session,.gz-focus,.gz-full) .app{display:block!important;width:100%!important;max-width:none!important;margin:0!important;padding:0!important}',
    'html:root:root:root:root:root:root:root body:not(.gz-land):is(.in-session,.gz-focus,.gz-full) .app main{padding-top:0!important;margin:0!important;width:100%!important}',
    'html:root:root:root:root:root:root:root body:not(.gz-land).in-session .content{width:100%!important;max-width:none!important;margin:0!important;padding:8px 14px 20px!important}',
    'html:root:root:root:root:root:root:root body:not(.gz-land).in-session.gz-full .content{width:100%!important;max-width:none!important;margin:0!important;padding:6px 10px 14px!important}',
    'html:root:root:root:root:root:root:root body:not(.gz-land).in-session #session.page,html:root:root:root:root:root:root:root body:not(.gz-land).in-session #session{padding-top:0!important;margin-top:0!important;max-width:none!important}',
    'html:root:root:root:root:root:root:root body:not(.gz-land).in-session #session :is(.eyebrow,.page-head,.page-title,.lede,.progress,.layout>aside,#position){display:none!important}',
    'html:root:root:root:root:root:root:root body:not(.gz-land).in-session #gxe-head{margin-top:0!important;margin-bottom:8px!important;padding:9px 14px!important}',
    'html:root:root:root:root:root:root:root body:not(.gz-land).in-session #gxe-strip{margin-bottom:10px!important;padding:8px 12px!important}',
    'html:root:root:root:root:root:root:root body:not(.gz-land).in-session .gxe-split{display:grid!important;grid-template-columns:minmax(0,1fr) 360px!important;gap:14px!important;align-items:start!important}',
    'html:root:root:root:root:root:root:root body:not(.gz-land).in-session .gxe-left{padding:20px 24px!important;min-height:0!important}',
    'html:root:root:root:root:root:root:root body:not(.gz-land).in-session .gxe-right{position:sticky!important;top:8px!important;padding:18px 18px 20px!important;max-height:calc(100vh - 24px)!important;overflow-y:auto!important}',
    'html:root:root:root:root:root:root:root body:not(.gz-land).in-session .gxe-right .answer-box{background:transparent!important;border:0!important;padding:0!important;margin:0!important;box-shadow:none!important}',
    'html:root:root:root:root:root:root:root body:not(.gz-land).in-session .gxe-rh{margin:0 0 10px!important}',
    'html:root:root:root:root:root:root:root body:not(.gz-land).in-session .session-bottom{margin-top:12px!important;gap:12px!important}',
    '@media(max-width:1000px){html:root:root:root:root:root:root:root body:not(.gz-land).in-session .gxe-split{grid-template-columns:1fr!important}html:root:root:root:root:root:root:root body:not(.gz-land).in-session .gxe-right{position:static!important;max-height:none!important}}',
    R + '#home{padding-bottom:68px!important}',

    R + '.intro{background:transparent!important;border:0!important;box-shadow:none!important;padding:0!important;margin-bottom:20px!important}',
    R + '.intro h1,' + R + '.page-title{font-size:clamp(34px,4.6vw,58px)!important;line-height:1.05!important}',
    R + ':is(.eye,.eyebrow){display:inline-flex!important;align-items:center;gap:8px;padding:6px 12px!important;background:#0A0A0D!important;color:#FDE047!important;border:2px solid #F5F2EA!important;border-radius:0!important;box-shadow:3px 3px 0 #FDE047!important;font:500 11.5px/1 ' + F_MONO + '!important;letter-spacing:.1em!important;text-transform:uppercase!important}',
    R + ':is(.eye,.eyebrow)::before{display:none!important}',
    R + '.marquee{border-top:2px solid #2E2E38!important;border-bottom:2px solid #2E2E38!important;background:#050507!important;padding:10px 0!important}',

    /* ===== 4. Darker Neo-Brutalist Cards & Panels ===== */
    q(panels) + '{background:#0A0A0D!important;background-image:none!important;border:2px solid #2E2E38!important;border-radius:0!important;box-shadow:none!important;-webkit-backdrop-filter:none!important;backdrop-filter:none!important;animation:none!important}',
    q(panels, '::before') + ',' + q(panels, '::after') + '{display:none!important}',
    R + ':is(.builder,#gxe-head,#gxe-strip,.gxe-left,.gxe-right,.modal-card,.gxe-box,.gzx,.gzai-panel)' + X + '{border:2px solid rgba(245,242,234,.68)!important;box-shadow:4px 4px 0 rgba(245,242,234,.14)!important}',
    R + '.builder' + X + '{background:#0A0A0D!important;box-shadow:6px 6px 0 #FDE047!important;padding:clamp(20px,2.8vw,32px)!important}',

    /* Accent panels: .quick-mix (Mock paper) and .active-session-banner */
    R + '.quick-mix' + X + '{background:#FDE047!important;background-image:none!important;color:#111111!important;border:2.5px solid #F5F2EA!important;border-radius:0!important;box-shadow:6px 6px 0 #F5F2EA!important}',
    R + '.quick-mix' + X + ' :is(h2,h3,p,label,strong,small){color:#111111!important;-webkit-text-fill-color:#111111!important}',
    R + '.quick-mix' + X + ' :is(.primary,button.primary){background:#111111!important;color:#FDE047!important;-webkit-text-fill-color:#FDE047!important;border:2px solid #111111!important;box-shadow:4px 4px 0 #FFFFFF!important}',
    R + '.active-session-banner' + X + '{background:#7DD3FC!important;background-image:none!important;color:#111111!important;border:2.5px solid #F5F2EA!important;border-radius:0!important;box-shadow:5px 5px 0 #F5F2EA!important}',
    R + '.active-session-banner' + X + ' :is(small,strong,span){color:#111111!important;-webkit-text-fill-color:#111111!important}',
    R + '.active-session-banner' + X + ' .primary{background:#111111!important;color:#FDE047!important;-webkit-text-fill-color:#FDE047!important;border-color:#111111!important;box-shadow:4px 4px 0 #FFFFFF!important}',

    R + ':is(.question .qbody,.question-text,.qtext,.answer-box,.gzai-stat,.stats>div,#gz-stats>div,.gr-stats>div,.pg-days>div,.pg-planrow>div,.gxe-sum)' + X + '{background:#050507!important;border:1.5px solid #262630!important;border-radius:0!important;color:#F5F2EA!important}',
    R + '.stats,' + R + '.gr-stats{gap:10px!important;background:transparent!important;border:0!important;padding:0!important}',
    R + '#gz-stats{display:grid!important;gap:0!important;border:2px solid #2E2E38!important}',
    R + ':is(.gz-wk-bars i,.gzw-bar i,.gzm-bar i,.gr-bar i,.rev-prog i b){border-radius:0!important}',
    R + '.gz-wk-bars i,' + R + '.gzw-bar,' + R + '.gzm-bar,' + R + '.rev-prog i{background:#262630!important}',
    R + ':is(.gz-wk-bars .on i,.gzw-bar i,.gzm-bar i,.gr-bar i,.rev-prog i b){background:#FDE047!important;box-shadow:none!important}',
    R + '.gz-wk-bars .now span{color:#FDE047!important}',
    R + 'hr,' + R + '.rule{border-color:#23232C!important}',
    R + ':is(.modal,.gz-modal-bg,.gxe-overlay,.gzx-wrap,.gzai-wrap){background:rgba(0,0,0,.86)!important}',
    R + 'img.qimg{mix-blend-mode:screen!important;background:transparent!important}',
    R + ':is(#library-list,#saved-list,#review-list){padding-left:0!important}',
    R + ':is(#library-list,#saved-list,#review-list)::before,' + R + ':is(#library-list,#saved-list,#review-list)>*::before{display:none!important}',

    /* Grind specific fixes: no stretched void on left, crisp table & tags */
    R + '.gr-grid{align-items:start!important}',
    R + '.gr-detail table th{color:#A19E96!important;font:500 11.5px ' + F_MONO + '!important;text-transform:uppercase;letter-spacing:.06em;border-bottom:1.5px solid #2E2E38!important}',
    R + '.gr-detail table td{color:#F5F2EA!important;border-bottom:1px solid #23232C!important}',
    R + '.gr-qm em{border:1.5px solid #353542!important;border-radius:0!important;color:#FDE047!important;background:#050507!important}',
    R + '.gr-bar p{color:#F5F2EA!important}.gr-bar em{color:#FDE047!important;font-family:' + F_MONO + '!important}',

    /* Test Studio specific fixes */
    R + '.gt-block h4{color:#FDE047!important;font-family:' + F_MONO + '!important}',
    R + '.gt-paper b{color:#F5F2EA!important}',
    R + '.gt-paper:hover{border-color:#FDE047!important;background:#111116!important}',
    R + '.lz-seg{display:inline-flex!important;padding:4px!important;gap:4px!important}',
    R + '.lz-pop{box-shadow:5px 5px 0 #FDE047!important}',
    R + '#gzp-toast{background:#0A0A0D!important;color:#F5F2EA!important;border:2px solid #FDE047!important;border-radius:0!important;box-shadow:4px 4px 0 #FDE047!important}',

    /* Builder selected subject rows */
    R + '.gzw-row{background:#050507!important;border:1.5px solid #2E2E38!important;border-radius:0!important;box-shadow:none!important;padding:12px 14px!important}',
    R + '.gzw-row .ico{background:#FDE047!important;color:#111111!important;border:2px solid #F5F2EA!important;border-radius:0!important;font-weight:700!important}',
    R + '.gzw-big{color:#FDE047!important;font-family:' + F_MONO + '!important}',
    R + '.gzw-range{accent-color:#FDE047!important}',

    /* ===== 5. Buttons, Disabled States, Keypad & Question Map ===== */
    q(primaryBtns) + '{background:#FDE047!important;background-image:none!important;color:#111111!important;-webkit-text-fill-color:#111111!important;border:2px solid #F5F2EA!important;border-radius:0!important;box-shadow:4px 4px 0 #F5F2EA!important;font-weight:700!important;opacity:1!important;transition:transform .12s,box-shadow .12s!important}',
    q(primaryBtns, ':hover:not(:disabled)') + '{background:#FEF08A!important;color:#111111!important;-webkit-text-fill-color:#111111!important;transform:translate(-2px,-2px)!important;box-shadow:6px 6px 0 #F5F2EA!important}',
    q(primaryBtns, ':active:not(:disabled)') + '{transform:translate(2px,2px)!important;box-shadow:1px 1px 0 #F5F2EA!important}',
    q(primaryBtns, ' *') + '{color:#111111!important;-webkit-text-fill-color:#111111!important}',

    q(secondaryBtns) + '{background:#0A0A0D!important;color:#F5F2EA!important;-webkit-text-fill-color:#F5F2EA!important;border:1.5px solid #353542!important;border-radius:0!important;box-shadow:none!important;opacity:1!important;transition:border-color .12s,color .12s,background .12s!important}',
    q(secondaryBtns, ':hover:not(:disabled)') + '{border-color:#FDE047!important;color:#FDE047!important;-webkit-text-fill-color:#FDE047!important;background:#111116!important}',
    q(secondaryBtns, ' *') + '{color:inherit!important;-webkit-text-fill-color:inherit!important}',
    R + '[data-dd="go"] :is(em,b,i){color:#111111!important;-webkit-text-fill-color:#111111!important}',

    /* Disabled buttons: always clearly legible muted text on dark charcoal */
    R + 'button:disabled' + X + ',' + R + '.primary:disabled' + X + ',' + R + '.secondary:disabled' + X + '{background:#121218!important;color:#8E8C84!important;-webkit-text-fill-color:#8E8C84!important;border:1.5px solid #262630!important;box-shadow:none!important;opacity:1!important;cursor:not-allowed!important;transform:none!important}',

    q(activeChips) + '{background:#FDE047!important;background-image:none!important;color:#111111!important;-webkit-text-fill-color:#111111!important;border:2px solid #F5F2EA!important;border-radius:0!important;box-shadow:2px 2px 0 #F5F2EA!important;font-weight:700!important}',
    q(activeChips, ' *') + '{color:#111111!important;-webkit-text-fill-color:#111111!important}',
    R + '.gzx-go{background:#F9A8D4!important;color:#111111!important;-webkit-text-fill-color:#111111!important;border:2px solid #F5F2EA!important;border-radius:0!important;font-weight:700!important}',
    R + '.gzw-tag{background:#FDE047!important;color:#111111!important;-webkit-text-fill-color:#111111!important;border-radius:0!important;font-family:' + F_MONO + '!important;border:0!important}',
    R + '#gxe-calc .scr{background:#040406!important;border:1.5px solid #2E2E38!important;border-radius:0!important}',
    R + '#gxe-calc button.k.o{background:#FDE047!important;color:#111111!important;-webkit-text-fill-color:#111111!important;border-color:#F5F2EA!important}',

    /* Question Map Strip */
    R + '.gxe-nums{padding:4px 2px!important;gap:7px!important}',
    R + '.gxe-n{width:36px!important;height:36px!important;border-radius:0!important;font-family:' + F_MONO + '!important}',
    R + '.gxe-n.ans,' + R + '.number-grid .done{background:#BEF264!important;color:#111111!important;-webkit-text-fill-color:#111111!important;border:1.5px solid #BEF264!important;font-weight:700!important}',
    R + '.gxe-n.vis{border-color:#F9A8D4!important;color:#F9A8D4!important;-webkit-text-fill-color:#F9A8D4!important}',
    R + '.gxe-n.flag::after{background:#FDE047!important;border-radius:0!important;box-shadow:0 0 0 2px #000!important}',
    R + '.gxe-legend i{border-radius:0!important}',
    R + '.gxe-legend span:nth-child(1) i{background:#BEF264!important}',
    R + '.gxe-legend span:nth-child(2) i{border-color:#F9A8D4!important}',
    R + '.gxe-legend span:nth-child(3) i{background:#FDE047!important}',

    /* ===== 6. Options (MCQ / MSQ), Radio Circles & Verdicts ===== */
    R + '.opt.opt-row{display:grid!important;grid-template-columns:22px auto!important;justify-content:start!important;align-items:center!important;gap:12px!important;min-height:46px!important;padding:10px 14px!important;background:#050507!important;color:#F5F2EA!important;-webkit-text-fill-color:#F5F2EA!important;border:1.5px solid #353542!important;border-radius:0!important;box-shadow:none!important;opacity:1!important}',
    R + '.opt.opt-row:not(:disabled):hover{border-color:#FDE047!important}',
    R + '.opt.opt-row b{color:#F5F2EA!important;-webkit-text-fill-color:#F5F2EA!important;font-family:' + F_MONO + '!important;text-align:left!important}',
    R + '.opt.opt-row .radio{border:2px solid #A19E96!important}',
    R + '.opt.opt-row.on{background:#FDE047!important;color:#111111!important;-webkit-text-fill-color:#111111!important;border:2px solid #F5F2EA!important;box-shadow:3px 3px 0 #F5F2EA!important;font-weight:700!important}',
    R + '.opt.opt-row.right{background:#BEF264!important;color:#111111!important;-webkit-text-fill-color:#111111!important;border:2px solid #BEF264!important;font-weight:700!important}',
    R + '.opt.opt-row.wrong{background:#F9A8D4!important;color:#111111!important;-webkit-text-fill-color:#111111!important;border:2px solid #F9A8D4!important;font-weight:700!important}',
    R + '.opt.opt-row:is(.on,.right,.wrong) :is(b,span,p){color:#111111!important;-webkit-text-fill-color:#111111!important}',
    R + '.opt.opt-row:is(.on,.right,.wrong) .radio{border-color:#111111!important}',
    R + '.opt.opt-row:is(.on,.right) .radio::after{content:""!important;position:absolute!important;inset:3px!important;background:#111111!important;border-radius:50%!important}',
    R + '.msq .opt.opt-row:is(.on,.right) .radio::after{border-radius:0!important}',
    R + '.verdict.ok,' + R + '.verdict-tag.ok{background:#BEF264!important;color:#111111!important;-webkit-text-fill-color:#111111!important;border-radius:0!important}',
    R + '.verdict.bad,' + R + '.verdict-tag.bad{background:#F9A8D4!important;color:#111111!important;-webkit-text-fill-color:#111111!important;border-radius:0!important}',
    R + '.progress,' + R + '.pg-track{height:7px!important;background:#0A0A0D!important;border:1.5px solid #2E2E38!important;border-radius:0!important}',
    R + '.progress i,' + R + '.pg-track i{background:#FDE047!important;border-radius:0!important}',
    R + '.gxe-hint kbd{background:#050507!important;border:1.5px solid #353542!important;border-radius:0!important;color:#FDE047!important}',

    /* ===== 7. Inputs, NAT Field & Topic Dropdown ===== */
    R + ':is(input:not([type=radio]):not([type=checkbox]):not([type=range]),textarea,select,.search,.topic-toggle:not(.on),.gzw-num,.rev-doc select,.rev-list input)' + X + '{background:#040406!important;color:#F5F2EA!important;-webkit-text-fill-color:#F5F2EA!important;border:2px solid #3A3A48!important;border-radius:0!important;box-shadow:none!important}',
    R + '.gxe-right #nat-answer' + X + '{font-size:13px!important;letter-spacing:0!important;padding:10px 12px!important;font-family:' + F_MONO + '!important}',
    R + ':is(input:not([type=radio]):not([type=checkbox]):not([type=range]),textarea,select,.search):focus' + X + '{border-color:#FDE047!important;box-shadow:3px 3px 0 #FDE047!important}',
    R + 'input[type=radio],' + R + 'input[type=checkbox]{accent-color:#FDE047!important}',

    /* ===== 8. Subject Map (No Black Boxes Behind Labels, Icons Guaranteed Visible) ===== */
    R + '.subjects,' + R + ':has(>.subjects){background:transparent!important}',
    R + '.gz-map.gz-map>.subject.subject.subject{background:transparent!important;border:0!important;box-shadow:none!important}',
    R + '.gz-map.gz-map>.subject .ico{display:flex!important;align-items:center!important;justify-content:center!important;width:82px!important;height:82px!important;border-radius:50%!important;background:#0A0A0D!important;border:2.5px solid #F5F2EA!important;box-shadow:3px 3px 0 #FDE047!important;font-size:32px!important;line-height:1!important;color:#FDE047!important;opacity:1!important}',
    R + '.gz-map.gz-map>.subject .ico::before,' + R + '.gz-map.gz-map>.subject .ico::after{display:none!important;content:none!important}',
    R + '.gz-map.gz-map>.subject:is(:hover,.selected) .ico{background:#FDE047!important;color:#111111!important;border-color:#F5F2EA!important;box-shadow:4px 4px 0 #7DD3FC!important}',
    R + '.gz-map.gz-map>.subject :is(strong,small){background:#0A0A0D!important;color:#F5F2EA!important;border-radius:0!important;padding:1px 6px!important}',
    R + '.gz-map.gz-map>.subject small{color:#A19E96!important}',
    R + '.gz-links line{stroke:rgba(245,242,234,.20)!important}.gz-links .on line{stroke:#FDE047!important}.gz-links text{fill:#A19E96!important;stroke:#0A0A0D!important}.gz-links .on text{fill:#FDE047!important}.gz-links marker path{fill:#FDE047!important}',
    R + '.subjects:not(.gz-map) .subject{background:#0A0A0D!important;border:2px solid #2E2E38!important;border-radius:0!important;box-shadow:none!important}',
    R + '.subjects:not(.gz-map) .subject:hover{border-color:#FDE047!important}',
    R + '.subjects:not(.gz-map) .subject .ico{display:grid!important;place-items:center!important;font-size:24px!important;color:#FDE047!important}',
    R + '.subjects:not(.gz-map) .subject .ico::before{display:none!important;content:none!important}',
    R + '.subjects:not(.gz-map) .subject.selected{background:#FDE047!important;color:#111111!important;border-color:#F5F2EA!important;box-shadow:4px 4px 0 #F5F2EA!important}',
    R + '.subjects:not(.gz-map) .subject.selected :is(strong,small,.ico){color:#111111!important}',

    /* ===== 9. Floating Controls & Clean Footer ===== */
    R + '#chat .chat-fab,' + R + '.chat-fab{width:40px!important;height:40px!important;right:14px!important;bottom:14px!important;border-radius:0!important;box-shadow:3px 3px 0 #F5F2EA!important}',
    R + '#totop{right:14px!important;bottom:68px!important;width:40px!important;height:40px!important;border-radius:50%!important;background:linear-gradient(135deg,#0d9488,#0891b2)!important;color:#FFFFFF!important;border:2px solid #FFFFFF!important;box-shadow:0 8px 24px rgba(0,0,0,.6)!important}',
    R + '.gzw-step{border-radius:0!important;border-bottom:2px solid #2E2E38!important;color:#A19E96!important}',
    R + '.gzw-step.on{border-bottom-color:#FDE047!important;color:#F5F2EA!important}',
    R + '.gzw-step.on b{background:#FDE047!important;color:#111111!important;border-color:#FDE047!important}',
    R + 'footer,' + R + '.footer{background:transparent!important;border-top:1px solid rgba(255,255,255,.10)!important;color:#8B8880!important}',

    /* ===== 10. Same logo as the landing page ===== */
    R + 'aside.sidebar .brand.brand,' + R + '.gate-brand.gate-brand{font:700 21px/1 ' + F_BODY + '!important;letter-spacing:-.03em!important;filter:none!important;text-shadow:none!important}',
    R + ':is(.brand,.gate-brand) .wm.wm,' + R + ':is(.brand,.gate-brand) .wm.wm :is(b,em){font:700 21px/1 ' + F_BODY + '!important;font-style:normal!important;letter-spacing:-.03em!important;padding:0!important}',
    R + ':is(.brand,.gate-brand) .brand-mark.brand-mark{filter:none!important;transition:transform .2s!important}',
    R + '.brand:hover .brand-mark.brand-mark{transform:rotate(-5deg) scale(1.05)}',
    R + '#splash .sp b{display:grid!important;place-items:center!important;width:64px!important;height:64px!important;background:#FDE047!important;color:#111111!important;-webkit-text-fill-color:#111111!important;border:3px solid #F5F2EA!important;border-radius:0!important;box-shadow:5px 5px 0 #F5F2EA!important;font:800 34px/1 ' + F_BODY + '!important}',

    /* ===== 11. Headings, page width ===== */
    R + ':is(#library,#saved,#progress,#grind,#tests,#revision){max-width:none!important;width:100%!important}',
    R + ':is(#grind,#tests) h1{font-size:clamp(34px,4.6vw,58px)!important;line-height:1.05!important}',
    R + 'h1:is(.page-title,h1),' + R + '.intro h1{background:none!important;color:#F5F2EA!important;-webkit-text-fill-color:#F5F2EA!important}',

    /* ===== 12. Paused menu, pause / end buttons, toasts ===== */
    R + '.gzd-dd-btn.gzd-dd-btn{border-radius:0!important;border:2px solid #3A3A48!important;background:#0A0A0D!important}',
    R + '.gzd-dd .gzd-dd-btn:hover,' + R + '.gzd-dd.open .gzd-dd-btn{border-color:#FDE047!important;box-shadow:3px 3px 0 #FDE047!important}',
    R + '.gzd-dd-btn b{border-radius:0!important}',
    R + '.gzd-panel.gzd-panel{border:2px solid #F5F2EA!important;box-shadow:5px 5px 0 #FDE047!important;padding:10px!important;min-width:340px}',
    R + '.gzpz-item.gzpz-item{background:#111116!important;border:1.5px solid #2E2E38!important;border-radius:0!important;box-shadow:none!important}',
    R + '.gzpz-item.gzpz-item:hover,' + R + '.gzpz-item.gzpz-item.new{border-color:#FDE047!important}',
    R + ':is(.gzpz-ic,.gzpz-cont){border-radius:0!important;background:#FDE047!important;color:#111111!important;border:0!important}',
    R + '.gzpz-x{border-radius:0!important}',
    R + ':is(#gzpz-toast,#gzp-toast){background:#0A0A0D!important;border:2px solid #FDE047!important;border-radius:0!important;box-shadow:4px 4px 0 #FDE047!important}',
    R + ':is(#gxe-pause,#gxe-endproxy).gxe-btn{background:#0A0A0D!important;background-image:none!important;border:1.5px solid #353542!important;color:#F5F2EA!important;-webkit-text-fill-color:#F5F2EA!important;filter:none!important}',
    R + ':is(#gxe-pause,#gxe-endproxy).gxe-btn:hover{border-color:#FDE047!important;color:#FDE047!important;-webkit-text-fill-color:#FDE047!important}',

    R + '.gzd-dd-btn.gzd-dd-btn b' + X + ':not(#_q):not(#_r):not(#_s){color:#111111!important;-webkit-text-fill-color:#111111!important}',
    /* checked options are disabled buttons: keep their verdict colour instead of the grey disabled style */
    R + 'button.opt.opt-row.right.right:disabled' + X + ':not(#_q){background:#BEF264!important;border:2px solid #BEF264!important;color:#111111!important;-webkit-text-fill-color:#111111!important}',
    R + 'button.opt.opt-row.wrong.wrong:disabled' + X + ':not(#_q){background:#F9A8D4!important;border:2px solid #F9A8D4!important;color:#111111!important;-webkit-text-fill-color:#111111!important}',
    R + 'button.opt.opt-row.on.on:not(.right):not(.wrong):disabled' + X + ':not(#_q){background:#FDE047!important;border:2px solid #F5F2EA!important;color:#111111!important;-webkit-text-fill-color:#111111!important}',
    R + 'button.opt.opt-row:is(.on,.right,.wrong):disabled :is(b,span,p)' + X + ':not(#_q){color:#111111!important;-webkit-text-fill-color:#111111!important}',

    R + ':is(.gzpz-ic,.gzpz-cont) :is(svg,rect,path)' + X + ':not(#_q):not(#_r):not(#_s){color:#111111!important;fill:#111111!important}',

    '@media(max-width:760px){' + R + 'aside.sidebar .brand .wm.wm{display:block!important}' + R + 'aside.sidebar .brand.brand{border-right:0!important;padding-right:0!important;margin-right:0!important}' + R + '.gzd-panel.gzd-panel{position:fixed!important;top:62px!important;left:10px!important;right:10px!important;width:auto!important;min-width:0!important}' + R + 'aside.sidebar .nav{overflow-x:auto!important;max-width:100%!important;justify-content:flex-start!important}}',
    '@media(max-width:420px){' + R + '.gzd-dd-btn.gzd-dd-btn{font-size:0!important;gap:7px!important;padding:0 9px!important}}',

    /* ===== 15. Space under the top bar, calculator, chat ===== */
    R + '.app>main.app-main,' + R + '.app>main{padding-top:0!important}',
    R + '#gxe-calc .bar button' + X + ':not(#_q):not(#_r):not(#_s)' + '{border-radius:0!important;background:#0A0A0D!important;color:#F5F2EA!important;-webkit-text-fill-color:#F5F2EA!important;border:2px solid #F5F2EA!important;box-shadow:2px 2px 0 #FDE047!important}',
    R + '#gxe-calc :is(.body,.scr,button.k,.deg)' + X + ':not(#_q):not(#_r):not(#_s)' + '{border-radius:0!important}',
    R + ':is(.chat-panel,.chat-panel :is(button,input,textarea,.chat-msg,.chat-bubble))' + X + ':not(#_q):not(#_r):not(#_s)' + '{border-radius:0!important}',
    R + '.chat-panel.chat-panel{border:2px solid #F5F2EA!important;box-shadow:6px 6px 0 #FDE047!important}',

    /* ===== 13. Profile ===== */
    R + '#progress .pg-card.pg-card{border:2px solid #2E2E38!important;border-radius:0!important;background:#0A0A0D!important}',
    R + '#progress .pg-hero.pg-hero{border:2.5px solid #F5F2EA!important;box-shadow:6px 6px 0 #FDE047!important;margin-bottom:6px}',
    R + '#progress .pg-av.pg-av{box-shadow:4px 4px 0 #F5F2EA!important;font-size:28px!important}',
    R + '#progress .pg-pill{background:#050507!important;border:1.5px solid #353542!important;border-radius:0!important;color:#F5F2EA!important}',
    R + '#progress .pg-edit{border-radius:0!important}',
    R + '#progress .pg-days.pg-days{background:#FDE047!important;border:2px solid #F5F2EA!important;border-radius:0!important;box-shadow:4px 4px 0 #F5F2EA!important}',
    R + '#progress .pg-days.pg-days,' + R + '#progress .pg-days.pg-days *{color:#111111!important;-webkit-text-fill-color:#111111!important}',
    R + '#progress .pg-qa>button.pg-qa-btn' + X + ':not(#_q):not(#_r):not(#_s)' + ',' + R + '#progress .pg-qa>button' + X + ':not(#_q):not(#_r):not(#_s)' + '{border:2px solid #F5F2EA!important;box-shadow:4px 4px 0 #F5F2EA!important;transition:transform .12s,box-shadow .12s!important}',
    R + '#progress .pg-qa>button:nth-child(4n+1)' + X + ':not(#_q):not(#_r):not(#_s)' + '{background:#F9A8D4!important}',
    R + '#progress .pg-qa>button:nth-child(4n+2)' + X + ':not(#_q):not(#_r):not(#_s)' + '{background:#7DD3FC!important}',
    R + '#progress .pg-qa>button:nth-child(4n+3)' + X + ':not(#_q):not(#_r):not(#_s)' + '{background:#C4B5FD!important}',
    R + '#progress .pg-qa>button:nth-child(4n)' + X + ':not(#_q):not(#_r):not(#_s)' + '{background:#BEF264!important}',
    R + '#progress .pg-qa>button' + X + ':not(#_q):not(#_r):not(#_s)' + ',' + R + '#progress .pg-qa>button *' + X + ':not(#_q):not(#_r):not(#_s)' + '{color:#111111!important;-webkit-text-fill-color:#111111!important;opacity:1!important}',
    R + '#progress .pg-qa>button:hover' + X + ':not(#_q):not(#_r):not(#_s)' + '{transform:translate(-2px,-2px);box-shadow:6px 6px 0 #F5F2EA!important}',
    R + '#progress :is(.pg-planrow>div,.pg-ghost>div,.gzai-stat){border:1.5px solid #2E2E38!important;border-radius:0!important;background:#050507!important}',
    R + '#progress :is(.pg-goalbar,.pg-goalbar i,.pg-bar,.pg-bar i){border-radius:0!important}',

    R + '#progress>.lede{margin-bottom:22px!important}',

    /* ===== 14. Topic mastery ===== */
    R + '#progress .gzms-sub{margin:0!important;padding:16px 0 18px;border-top:1.5px solid #23232C}',
    R + '#progress .gzms-sub h4{font:700 15px/1.3 ' + F_BODY + '!important;letter-spacing:0!important;text-transform:none!important;color:#F5F2EA!important;margin:0 0 10px!important}',
    R + '#progress .gzms-sub h4 small{font:500 11.5px ' + F_MONO + '!important;color:#A19E96!important}',
    R + '#progress .gzms-grid{grid-template-columns:repeat(auto-fill,minmax(200px,1fr))!important;gap:8px!important}',
    R + '#progress .gzms-cell.gzms-cell{border-radius:0!important;border-width:1.5px!important;border-style:solid!important;min-height:68px;justify-content:space-between;gap:8px;padding:10px 12px}',
    R + '#progress .gzms-cell.gzms-cell.none{background:#111116!important;border-color:#2E2E38!important}',
    R + '#progress .gzms-cell.gzms-cell:is(:hover,:focus-visible){border-color:#FDE047!important;outline:0!important;box-shadow:3px 3px 0 #FDE047!important}'
  ].join('\n');

  function ensure() {
    var head = document.head || document.documentElement;
    var st = document.getElementById('gz-unify');
    if (!st) {
      st = document.createElement('style');
      st.id = 'gz-unify';
      st.textContent = css;
    }
    if (head.lastElementChild !== st) head.appendChild(st);
  }
  ensure();
  document.addEventListener('DOMContentLoaded', ensure);
  window.addEventListener('load', ensure);
  try {
    new MutationObserver(function (m) {
      for (var i = 0; i < m.length; i++) {
        for (var j = 0; j < m[i].addedNodes.length; j++) {
          var n = m[i].addedNodes[j];
          if (n.id !== 'gz-unify' && (n.tagName === 'STYLE' || n.tagName === 'LINK')) {
            ensure();
            return;
          }
        }
      }
    }).observe(document.head, { childList: true });
  } catch (e) {}
})();
