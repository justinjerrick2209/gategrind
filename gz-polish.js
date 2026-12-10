/* gz-polish.js — small, additive UI fixes for Gate Zone. Nothing in the other files is edited.
   Load LAST (after gz-unify.js):  <script src="gz-polish.js"></script>     Undo: delete that line.

   Why these are needed: gz-unify.js styles most things through selectors that carry several
   ":not(#_z)" style ID selectors, so a later rule without an ID can never win, whatever its order.
   Every rule below carries more ID weight (ID6) than any of those, so it wins no matter where
   the stylesheet sits in <head>.

   1. Question strip: visited-but-not-answered numbers now show the pink "Not answered" outline
      (the legend promised it, but .gxe-n.vis was being overridden by the generic button rule).
   2. Practice screen: removes the empty band above the header (the session padding rules in
      gz-unify.js were losing to the global .content padding). Full mode uses the whole width.
   3. Test Studio > Full-length: the yellow "Full GATE DA mock paper" card had the Practice-page
      margin-top:40px, which pushed it down over the "Your test activity" heading.            */
(function () {
  if (window.__gzPolish) return; window.__gzPolish = 1;
  if (document.body && document.body.classList.contains('gz-land')) return;

  var ID6 = ':not(#_p1):not(#_p2):not(#_p3):not(#_p4):not(#_p5):not(#_p6)';
  var P = 'html:root:root:root:root:root:root:root:root:root body:not(.gz-land)' + ID6;

  var css = [
    /* 1. question strip */
    P + ' .gxe-n.vis:not(.cur):not(.ans){border-color:#F9A8D4!important;color:#F9A8D4!important;-webkit-text-fill-color:#F9A8D4!important}',
    P + ' .gxe-n.vis:not(.cur):not(.ans):hover{border-color:#FDE047!important;color:#FDE047!important;-webkit-text-fill-color:#FDE047!important}',

    /* 2. practice screen: no dead space above the header */
    P + '.in-session .content{padding-top:8px!important;padding-bottom:20px!important}',
    P + '.in-session.gz-full .content{width:100%!important;max-width:none!important;margin:0!important;padding:6px 14px 14px!important;box-sizing:border-box}',
    P + '.in-session #session,' + P + '.in-session #session.page{padding-top:0!important;margin-top:0!important}',

    /* 4. revision: subject chips share the row evenly (no stray gap before "+ Add PDFs", no sideways scrolling); no top band in focus mode */
    P + ' #revision .rev-chips{flex-wrap:wrap!important;overflow:visible!important;gap:8px!important}',
    P + ' #revision .rev-chip{flex:1 1 auto!important;justify-content:center;white-space:nowrap}',
    P + ' #revision .rev-add,' + P + ' #revision .rev-focusbtn,' + P + ' #revision .rev-exit{flex:0 0 auto!important;margin-left:0!important;white-space:nowrap}',
    P + ' #revision.rev-focus .rev-chips{padding:8px 14px!important;gap:6px!important;overflow-x:visible!important}',
    P + ' #revision.rev-focus .rev-chip{padding:7px 10px!important}',
    P + ' #revision.rev-focus .eyebrow{display:none!important}',

    /* 5. phones: Test Studio subject cards line up like the Practice Studio ones; stat captions wrap instead of being cut off */
    P + ' .gt-subjects .subject{grid-template-columns:44px minmax(0,1fr) auto!important;align-items:center!important}',
    P + ' .gt-subjects .subject small{text-align:right}',
    P + ' #gz-stats span{white-space:normal!important;text-overflow:clip!important}',

    P + ' .gt-subjects .subject strong{text-align:left!important;justify-self:start}',
    '@media(max-width:700px){' + P + ' .qtop{flex-wrap:wrap!important;gap:8px!important}' + P + ' .qtop .crumbs{flex:1 1 100%!important}' + P + ' .qtop button{white-space:nowrap!important;flex:0 0 auto!important}}',

    /* 3. test studio: mock-paper card must stay inside its grid cell */
    P + ' .gt-grid2 .quick-mix{margin:0!important}',
    P + ' #gt-extra{margin-top:28px!important}',
    P + ' #gt-extra>h2{margin-top:0!important}'
  ].join('\n');

  function ensure() {
    var st = document.getElementById('gz-polish');
    if (!st) { st = document.createElement('style'); st.id = 'gz-polish'; st.textContent = css; (document.head || document.documentElement).appendChild(st); }
  }
  ensure();
})();