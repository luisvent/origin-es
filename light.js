/* Light (design/light.md): every clip's colour is sampled from its own poster; the page's ambient light takes the colour of what is on screen or under the pointer. */
(function () {
  var root = document.documentElement;
  var $$ = function (s, e) { return Array.prototype.slice.call((e || document).querySelectorAll(s)); };
  function rgb2hsl(r, g, b) {
    r /= 255; g /= 255; b /= 255;
    var mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, h = 0, s = 0, d = mx - mn;
    if (d) {
      s = l > .5 ? d / (2 - mx - mn) : d / (mx + mn);
      h = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; h *= 60;
    }
    return [h, s, l];
  }
  /* the colour a picture is "about": saturated, mid-light pixels count most; near black and near white count little */
  function glowOf(img) {
    var c = document.createElement('canvas'); c.width = 32; c.height = 18;
    var x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(img, 0, 0, 32, 18);
    var d = x.getImageData(0, 0, 32, 18).data, hx = 0, hy = 0, w = 0, sa = 0;
    for (var i = 0; i < d.length; i += 4) {
      var hsl = rgb2hsl(d[i], d[i + 1], d[i + 2]), k = hsl[1] * hsl[1] * (hsl[2] > .1 && hsl[2] < .9 ? 1 : .1);
      hx += Math.cos(hsl[0] * Math.PI / 180) * k; hy += Math.sin(hsl[0] * Math.PI / 180) * k; sa += hsl[1] * k; w += k;
    }
    if (w < .5) return null;
    var h = Math.atan2(hy, hx) * 180 / Math.PI; if (h < 0) h += 360;
    var s = Math.min(.85, Math.max(.5, sa / w * 1.15));
    return 'hsl(' + Math.round(h) + ' ' + Math.round(s * 100) + '% 56%)';
  }
  var hosts = $$('.mt, .loop, .hl .frame, .tile .mv, .pick-f');
  var amb = '', cur = null;
  function setAmb(c) { if (c && c !== amb) { amb = c; root.style.setProperty('--amb', c); } }
  function sample(host) {
    var v = host.querySelector('video'), im = host.querySelector('img');
    var src = v ? (v.dataset.poster || v.getAttribute('poster') || '') : '';
    if (!src && im) src = im.currentSrc || im.src;
    if (!src) return;
    var pic = new Image();
    pic.onload = function () {
      try { var g = glowOf(pic); if (g) { host.style.setProperty('--glow', g); host.setAttribute('data-glow', g); if (!amb && host.matches('.loop, .hl .frame, .pick-f')) setAmb(g); } } catch (e) {}
    };
    pic.src = src;
  }
  hosts.forEach(sample);
  /* the first picture of the page lights the room at once */
  /* pointer or keyboard on a card lights it with that card's colour; scrolling lights it with the picture at mid screen */
  hosts.forEach(function (h) {
    function on() { var g = h.getAttribute('data-glow'); if (g) setAmb(g); }
    h.addEventListener('pointerenter', on); h.addEventListener('focusin', on);
  });
  if ('IntersectionObserver' in window) {
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (e) { if (e.isIntersecting) { var g = e.target.getAttribute('data-glow'); if (g) setAmb(g); } });
    }, { rootMargin: '-38% 0px -38% 0px' });
    hosts.filter(function (h) { return !h.matches('.mt'); }).forEach(function (h) { io.observe(h); });
  }
  /* a late poster (a clip armed after the page loaded) is sampled when it is ready */
  window.addEventListener('load', function () { hosts.forEach(function (h) { if (!h.getAttribute('data-glow')) sample(h); }); });
})();
