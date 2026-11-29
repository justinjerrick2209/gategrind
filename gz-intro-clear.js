/* Gate Zone: make the "Practice Studio" title block transparent so the animated background shows through.
   Additive: changes none of your existing code. Load LAST in practice.html:  <script src="gz-intro-clear.js"></script>
   Removes the dark/glass box (fill, blur, border, shadow) behind the heading in dark AND light mode.
   The faint "∇L(θ) = 0" decoration and the text itself stay. To undo, delete the script line. */
(function () {
  if (window.__gzIntroClear) return; window.__gzIntroClear = 1;
  var st = document.createElement('style');
  st.textContent =
    'html:root:root:root:root body .intro{' +
      'background:none !important;background-color:transparent !important;background-image:none !important;' +
      'border:0 !important;box-shadow:none !important;' +
      '-webkit-backdrop-filter:none !important;backdrop-filter:none !important}';
  document.head.appendChild(st);
})();