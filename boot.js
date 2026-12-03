/* Runs in the head, before the first paint. All motion CSS sits behind class motion, so without it everything is simply visible.
   It also sizes the opening's title screen and battle loop now, so the first paint doesn't jump. */
(function () {
  var r = document.documentElement;
  r.classList.add('js');
  var motion = !(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
  if (motion) r.classList.add('motion');
  /* Sizes the opening's stage before the first paint (design/components/Hero); page.js calls it again on resize with the real wrap width.
     Every picture is a whole or half multiple of its art on the device's pixels (design/media.md). Sets --hl (the battle loop's width),
     --ht (the title screen's), and on a wide screen --tw (the name's column, from the stage's inner left edge) and --vs/--ve (where the
     veil over the loop is solid and where it has faded, from the loop's left edge). The loop sits at the stage's right; its art is
     256 wide and Dragonite starts 28 game pixels from its left, so the loop takes the largest size that leaves the name's column,
     the solid veil and a short fade to the left of Dragonite. */
  window.OHG_size = function (wrapW) {
    var d = window.devicePixelRatio || 1, w = innerWidth, h = innerHeight;
    var W = wrapW || Math.min(w - 40, 1280), F, T, set = function (n, x) { r.style.setProperty(n, x + 'px'); };
    var q = function (x) { return Math.max(Math.floor(x * d / 128) * 128 / d, 128 / d); };
    if (r.classList.contains('fit')) {             /* Inicio on one screen (rounds 2 to 5): the loop also fits the screen's height */
      r.classList.remove('tight');
      if (w < 720) { F = q(W - 6); set('--hl', F); set('--ht', q(F * .5)); return; }
      var st = getComputedStyle(r), cols = parseInt(st.getPropertyValue('--mc'), 10) || 5, n = parseInt(r.style.getPropertyValue('--mtn'), 10) || 9,
          rows = Math.ceil(n / cols), g = parseInt(st.getPropertyValue('--mg'), 10) || 8, mt = document.querySelector('.mtiles');
      /* round 6: the loop is the page's big picture, twice round 5's (704 at 1280 on a 1x screen, 768 on a 2x one), the title screen on
         the loop's lower right corner (--ov of its height over the loop; 256px wide beside a loop of 576 or more, 192 from 384, else 128). Sizes are fractions of the art (sp: eighths on
         a 1x screen, quarters on a 2x one). The page's own height decides: the tight look first, then smaller loops, until it fits with 8px free. */
      var sp = d >= 1.5 ? 64 : 32;
      var q4 = function (x) { return Math.max(Math.floor(x * d / sp + 1e-6) * sp / d, sp / d); };
      var near = function (x) { var lo = q4(x), hi = lo + sp / d; return x - lo < hi - x ? lo : hi; };
      /* the cards: the page's own height once they exist, else the model (a clip's 16:9, its name, the card's padding and border) */
      var cardH = Math.min(150, (W - (cols - 1) * g) / cols) * .5625 + 30, tilesH = mt ? mt.getBoundingClientRect().height : rows * cardH + (rows - 1) * g;
      var C = W - 430 - 32 - 6;                                       /* the text column keeps 430px at least, then the gap and the loop's border */
      var A = h - 56 - 24 - 64 - tilesH - 16;
      var sb = document.querySelector('.soon'); if (sb) A -= sb.getBoundingClientRect().height;   /* WEBLIVE010b: the band under the menu */                         /* menu, padding, the footer, the cards, the gap above them */
      var OV = .38, TH = function () { return TT * .75 * (1 - OV) + 6; };   /* how far the title screen hangs below the loop */
      var TT = 192, Fmin = q4(256);
      var put = function () { TT = F >= 576 ? 256 : F >= 384 ? 192 : 128; OV = TT >= 256 ? .45 : .38; set('--hl', F); set('--ht', TT); r.style.setProperty('--ov', OV); };   /* round 7: 256 (a whole 1x on a 1x screen, 2x on a 2x one) beside a loop of 576 or more */
      var r4 = q(Math.min(W - Math.min(560, W * .46) - 38, W * .38)); /* round 4's loop: 384 at 1280 on a 1x screen, 448 on a 2x one */
      F = Math.max(Math.min(2 * near(.875 * r4), q4(C)), Fmin);
      put();
      F = Math.max(Math.min(F, q4((A - TH()) / .5625)), Fmin); put();
      /* too tall: past the screen, or with less than 8px free in the hero box (scrollHeight can't show that margin) */
      var tall = function () { var hr = document.querySelector('.hero.fit'), gd = document.querySelector('.fit-grid'), cs = getComputedStyle(hr);
        return r.scrollHeight > h + .5 || hr.getBoundingClientRect().height - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom) - gd.getBoundingClientRect().height < 8; };
      if (document.body && mt) {
        if (tall()) r.classList.add('tight');
        while (F > Fmin && tall()) { F = q4(F - 1 / d); put(); }
      }
      return;
    }
    if (w < 900) {                                  /* one column, the game first */
      F = q(W - 6); T = q((W - 6) * .62);
      set('--hl', F); set('--ht', T);
      return;
    }
    var I = W - 6, fs = Math.min(125, Math.max(60, w * .083)), name = 32 + fs * 5.3;   /* "en español", the name's widest line */
    for (F = q(Math.min(I, (h - 96) / .5625)); F > 256; F = q(F - 1 / d)) {
      if (I - F + F * 28 / 256 - 40 >= name) break;
    }
    var left = I - F, drag = left + F * 28 / 256, tw = drag - 40;
    T = Math.max(q(F * .5), q(256));
    set('--hl', F); set('--ht', T); set('--tw', tw);
    set('--vs', Math.max(0, tw + 8 - left)); set('--ve', drag - 4 - left);
  };
  try { window.OHG_size(); } catch (e) {}
  /* The title writes itself once its font is there, or after 300ms, whichever comes first. */
  if (motion) {
    var done = false, on = function () { if (!done) { done = true; r.classList.add('on'); } };
    setTimeout(on, 300);
    try { document.fonts.load('400 60px "VT323"').then(on, on); } catch (e) { on(); }
  }
})();
