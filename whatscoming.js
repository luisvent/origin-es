/* "Lo que viene" (whats-coming.html only): under 560px a group of clips shows one at a time with numbered buttons. The clips themselves
   (lazy loading, play while seen, pause control, reduced motion) are page.js's, which every page loads. */
(function () {
  [].slice.call(document.querySelectorAll('.wc-gm')).forEach(function (g) {
    var fs = [].slice.call(g.children).filter(function (c) { return c.classList.contains('wc-f'); });
    if (fs.length < 2) return;
    g.classList.add('wc-pick'); fs[0].classList.add('wc-on');
    var pk = document.createElement('div'); pk.className = 'wc-pk'; pk.setAttribute('role', 'group'); pk.setAttribute('aria-label', 'Elegir clip');
    var bs = fs.map(function (f, i) {
      var b = document.createElement('button'); b.type = 'button'; b.textContent = String(i + 1);
      b.setAttribute('aria-label', 'Ver clip ' + (i + 1) + ' de ' + fs.length); b.setAttribute('aria-pressed', i === 0 ? 'true' : 'false');
      b.addEventListener('click', function () {
        fs.forEach(function (x, j) { x.classList.toggle('wc-on', j === i); bs[j].setAttribute('aria-pressed', j === i ? 'true' : 'false'); });
      });
      pk.appendChild(b); return b;
    });
    g.parentNode.insertBefore(pk, g.nextSibling);
  });
})();
