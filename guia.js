/* Guía (GUIDEES P1): the filters, the "Hecha" ticks, the search and the solver slots. Loaded only by the guide's pages (guia.html, guia-NN.html).
   Everything is saved in the visitor's browser (localStorage); where that is blocked the page works the same, it just forgets. */
(function () {
  'use strict';
  var KF = 'ohg.guia.filters.v1', KD = 'ohg.guia.done.v1';
  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  function load(k, d) { try { var v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (x) { return d; } }
  function save(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (x) { /* blocked: the page just forgets */ } }
  function plain(s) { return (s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, ''); }
  var done = load(KD, {}), F = load(KF, {});
  F = { starter: F.starter || '', gender: F.gender || '', kind: F.kind || '', post: F.post !== false, hidedone: !!F.hidedone };
  var W = {}, ready = false;

  /* Solver slots: a widget registers itself with OHG_GUIDE.widget(name, function (box) {...}); a slot nobody fills stays hidden */
  function mount() {
    $$('.g-widget[data-widget]').forEach(function (b) {
      var f = W[b.getAttribute('data-widget')];
      if (f && !b.getAttribute('data-on')) { b.setAttribute('data-on', '1'); b.hidden = false; f(b); }
    });
  }
  window.OHG_GUIDE = { widget: function (name, fn) { W[name] = fn; if (ready) mount(); } };

  function target() {
    var id = '';
    try { id = decodeURIComponent((location.hash || '').slice(1)); } catch (x) { id = ''; }
    return id ? document.getElementById(id) : null;
  }
  function shown(el, keep) {
    if (keep) return true;
    var d = el.dataset;
    if (F.starter && d.starter && d.starter.split(',').indexOf(F.starter) < 0) return false;
    if (F.gender && d.gender && d.gender !== F.gender) return false;
    if (F.kind && d.kind !== F.kind) return false;
    if (!F.post && d.postgame === 'yes') return false;
    if (F.hidedone && done[d.q]) return false;
    return true;
  }
  function apply() {
    var t = target(), n = 0, total = 0;
    $$('.g-quest, .g-qli, .g-toc li[data-q]').forEach(function (el) {
      var isCard = el.classList.contains('g-quest'), keep = t && (el === t || el.contains(t));
      var ok = shown(el, keep);
      el.classList.toggle('g-hide', !ok);
      el.classList.toggle('is-done', !!done[el.dataset.q]);
      if (isCard) { total++; if (ok) n++; }
    });
    var c = $('#g-fcount');
    if (c) c.textContent = total && n < total ? 'Se muestran ' + n + ' de ' + total + ' misiones.' : '';
    $$('[data-f]').forEach(function (b) {
      var k = b.getAttribute('data-f');
      if (b.type === 'checkbox') b.checked = !!F[k];
      else b.setAttribute('aria-pressed', F[k] === b.getAttribute('data-v') ? 'true' : 'false');
    });
  }
  function openHash() {
    var t = target();
    if (!t) return;
    for (var p = t; p; p = p.parentElement) if (p.tagName === 'DETAILS') p.open = true;
    $$('.g-quest.is-target').forEach(function (x) { x.classList.remove('is-target'); });
    if (t.classList.contains('g-quest')) { t.classList.add('is-target'); t.scrollIntoView({ block: 'start' }); }
  }

  function chapterPage() {
    var bar = $('#g-filters');
    if (bar) {
      bar.hidden = false;
      var wide = window.matchMedia && matchMedia('(min-width:720px)');   /* wide: the filters stay open (the summary is hidden); a phone starts them closed */
      bar.open = !wide || wide.matches;
      if (wide && wide.addEventListener) wide.addEventListener('change', function (m) { if (m.matches) bar.open = true; });
    }
    document.addEventListener('click', function (ev) {
      var b = ev.target.closest && ev.target.closest('button[data-f]');
      if (b) { F[b.getAttribute('data-f')] = b.getAttribute('data-v'); save(KF, F); apply(); }
      if (ev.target.id === 'g-open' || ev.target.id === 'g-close') {
        var open = ev.target.id === 'g-open';
        $$('.g-quest:not(.g-hide)').forEach(function (d) { d.open = open; });
      }
    });
    document.addEventListener('change', function (ev) {
      var i = ev.target;
      if (i.matches && i.matches('input[data-f]')) { F[i.getAttribute('data-f')] = i.checked; save(KF, F); apply(); }
      if (i.matches && i.matches('input[data-done]')) {
        var id = i.getAttribute('data-done');
        if (i.checked) done[id] = 1; else delete done[id];
        save(KD, done); apply();
      }
    });
    $$('input[data-done]').forEach(function (i) { i.checked = !!done[i.getAttribute('data-done')]; });
    apply(); openHash();
    window.addEventListener('hashchange', function () { apply(); openHash(); });
  }

  /* The hub (guia.html) and the Misiones page (guia-misiones.html): the search over the page's list of every quest; the chapter boxes' progress on the Misiones page */
  function indexPage() {
    var box = $('#g-search'), q = $('#g-q'), idx = $('#g-idx');
    $$('.g-c[data-chapter]').forEach(function (c) {
      var ids = $$('.g-iq[data-chapter="' + c.getAttribute('data-chapter') + '"] li[data-q]'), n = 0;
      ids.forEach(function (li) { if (done[li.getAttribute('data-q')]) n++; });
      if (n) c.textContent = n + ' de ' + ids.length + ' hechas';
      c.classList.toggle('all-done', n === ids.length && n > 0);
    });
    if (!box) return;
    box.hidden = false;
    var cnt = $('#g-qcount');
    q.addEventListener('input', function () {
      var words = plain(q.value).split(/\s+/).filter(Boolean), n = 0;
      $$('.g-iql li[data-t]').forEach(function (li) {
        var ok = words.every(function (w) { return li.getAttribute('data-t').indexOf(w) >= 0; });
        li.classList.toggle('g-hide', !ok);
        if (ok) n++;
      });
      $$('.g-iq').forEach(function (g) { g.classList.toggle('g-hide', !$('li:not(.g-hide)', g)); });
      if (idx.tagName === 'DETAILS') { if (words.length) idx.open = true; } else idx.hidden = !words.length;   /* GUIDEHUB: the hub has no "Ver todas" list, only the matches while there is text */
      cnt.textContent = words.length ? (n ? n + (n === 1 ? ' misión encontrada.' : ' misiones encontradas.') : 'Ninguna misión se llama así.') : '';
    });
    /* GUIDEDESIGN part 3: the chapter pages' search form sends guia.html?q=...: fill the box and show the matches */
    var m = /[?&]q=([^&#]*)/.exec(location.search), v = '';
    if (m) { try { v = decodeURIComponent(m[1].replace(/\+/g, ' ')); } catch (e) { v = ''; } }
    if (v.trim()) { q.value = v; q.dispatchEvent(new Event('input')); q.focus({preventScroll: true}); }
  }

  /* ---- Helpers (GUIDEES P1b): the four solver widgets. Each one is a slot the quest text already answers in words (a table or a sentence), so without script nothing is lost. ---- */
  function mk(tag, cls, text) { var n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; }
  function txt(e) { return ((e && e.textContent) || '').replace(/\s+/g, ' ').trim(); }
  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  var wseq = 0;
  function wid(p) { return p + (++wseq); }

  /* Widget: the Celadon base's password. The same numbers as the table in the quest (that table is the manual fallback: change both together).
     CEL_COLORS = the six clue colours (digit 1-6) and the three letters the quest gives for the Morse devices (digit 1-5; T2's list, the quest repeats it: change both together). */
  var CEL_DAYS = [['Domingo', '1654'], ['Lunes', '2431'], ['Martes', '2431'], ['Miércoles', '4365'], ['Jueves', '5412'], ['Viernes', '2513'], ['Sábado', '3465']];
  var CEL_COLORS = [['Rojo', 'ROJ'], ['Naranja', 'NAR'], ['Amarillo', 'AMA'], ['Verde', 'VER'], ['Azul', 'AZU'], ['Morado', '']];
  window.OHG_GUIDE.widget('celadon-password', function (box) {
    var now = new Date(), id = wid('cp'), o = '';
    box.innerHTML = '<p class="g-wt">Calculadora de la contraseña</p><div class="g-wf"><div class="g-wfi"><label for="' + id + 'd">Día de la semana del juego</label><select id="' + id + 'd"></select></div>'
      + '<div class="g-wfi"><label for="' + id + 'h">Hora del juego</label><select id="' + id + 'h"></select></div></div>'
      + '<p class="g-wh">El juego lee el reloj de tu DS o de tu emulador, no el de esta página. Los campos empiezan con la hora de este aparato: si el reloj del juego marca otra, elige la que ves en el juego.</p>'
      + '<p class="g-wo">Contraseña: <strong id="' + id + 'o" aria-live="polite"></strong></p><ol class="g-wd" id="' + id + 'l" aria-label="Los cinco dígitos, en el orden en que se ingresan"></ol><p class="g-wh" id="' + id + 'n"></p>';
    var sd = box.querySelector('#' + id + 'd'), sh = box.querySelector('#' + id + 'h'), out = box.querySelector('#' + id + 'o'), list = box.querySelector('#' + id + 'l'), nx = box.querySelector('#' + id + 'n');
    CEL_DAYS.forEach(function (d, i) { o += '<option value="' + i + '"' + (i === now.getDay() ? ' selected' : '') + '>' + d[0] + '</option>'; });
    sd.innerHTML = o; o = '';
    for (var h = 0; h < 24; h++) o += '<option value="' + h + '"' + (h === now.getHours() ? ' selected' : '') + '>' + pad2(h) + ':00</option>';
    sh.innerHTML = o;
    function code(d, hr) { return CEL_DAYS[d][1] + (Math.floor(hr / 4) + 1); }
    function show() {
      var d = +sd.value, hr = +sh.value, c = code(d, hr), start = Math.floor(hr / 4) * 4, end = start + 4, nd = end === 24 ? (d + 1) % 7 : d, nh = end % 24;
      out.textContent = c.split('').join(' ');
      list.innerHTML = c.split('').map(function (ch) {
        var k = CEL_COLORS[+ch - 1];
        return '<li><b>' + ch + '</b><span>' + k[0] + '</span>' + (k[1] ? '<small>' + k[1] + '</small>' : '') + '</li>';
      }).join('');
      nx.textContent = 'Vale de ' + pad2(start) + ':00 a ' + pad2(end - 1) + ':59. A las ' + pad2(nh) + ':00' + (end === 24 ? ' (' + CEL_DAYS[nd][0].toLowerCase() + ')' : '') + ' cambia: pasa a ser ' + code(nd, nh).split('').join(' ') + '. Cerca de esa hora, mira el reloj del juego antes de ingresarla.';
    }
    sd.addEventListener('change', show); sh.addEventListener('change', show); show();
  });

  /* Widget: Primo's passwords (Ciudad Malva Pokémon Center). The game checks two phrases of two words each against the player's public Trainer ID (16 bits).
     encode = a port of the English team's primo_passwords.py encode(); the table below is generated (the word list is the ROM's NARC a/2/1/2 member 0, the same
     360 ids in the English and the Spanish ROM; the words are our text/es; each word's picker category and 1-based position come from the ROM's category lists). */
  /* PRIMO-DATA begin: generated by guidees/parts/P1b/mk_primo.py from the ROM (word list, picker positions) and text/es (words); do not edit by hand */
  var PRIMO = {"c":["HABILIDAD","ENTRENADOR","GENTE","DÍA A DÍA","EMOCIONES"],"w":[["Normal",0,86],["Lucha",0,19],["Volador",0,94],["Veneno",0,76],["Tierra",0,43],["Roca",0,13],["Bicho",0,122],["Acero",0,89],["Fuego",0,113],["Agua",0,119],["Planta",0,32],["Eléctrico",0,70],["Psíquico",0,16],["Hielo",0,36],["Dragón",0,78],["Siniestro",0,2],["Hedor",0,3],["Llovizna",0,7],["Impulso",0,21],["Armad. Batalla",0,23],["Robustez",0,25],["Humedad",0,42],["Flexibilidad",0,44],["Velo Arena",0,54],["Elec. Estática",0,58],["Absorbe Elec.",0,64],["Absorbe Agua",0,66],["Despiste",0,80],["Aclimatación",0,85],["Ojo Compuesto",0,99],["Insomnio",0,103],["Cambio Color",0,109],["Inmunidad",0,125],["Absorbe Fuego",0,128],["Polvo Escudo",0,138],["Ritmo Propio",0,116],["Ventosas",0,29],["Intimidación",0,9],["Sombra Trampa",0,20],["Piel Tosca",0,38],["Superguarda",0,102],["Levitación",0,104],["Efecto Espora",0,112],["Sincronía",0,47],["Cuerpo Puro",0,33],["Cura Natural",0,41],["Pararrayos",0,96],["Dicha",0,74],["Nado Rápido",0,49],["Clorofila",0,133],["Iluminación",0,90],["Calco",0,79],["Potencia",0,63],["Punto Tóxico",0,77],["Fuerza Mental",0,57],["Escudo Magma",0,117],["Velo Agua",0,120],["Imán",0,45],["Insonorizar",0,111],["Cura Lluvia",0,6],["Chorro Arena",0,53],["Presión",0,107],["Sebo",0,4],["Madrugar",0,92],["Cuerpo Llama",0,114],["Fuga",0,82],["Vista Lince",0,55],["Corte Fuerte",0,18],["Recogida",0,127],["Ausente",0,81],["Entusiasmo",0,93],["Gran Encanto",0,124],["Más",0,105],["Menos",0,115],["Predicción",0,72],["Viscosidad",0,83],["Mudar",0,61],["Escama Espec.",0,101],["Lodo Líquido",0,108],["Espesura",0,48],["Mar Llamas",0,126],["Torrente",0,34],["Enjambre",0,123],["Cabeza Roca",0,11],["Sequía",0,95],["Trampa Arena",0,8],["Espíritu Vital",0,129],["Humo Blanco",0,46],["Energía Pura",0,134],["Caparazón",0,40],["Bucle Aire",0,15],["Tumbos",0,65],["Electromotor",0,71],["Rivalidad",0,75],["Impasible",0,100],["Manto Níveo",0,131],["Gula",0,31],["Irascible",0,10],["Liviano",0,24],["Ignífugo",0,59],["Simple",0,62],["Piel Seca",0,26],["Descarga",0,60],["Puño Férreo",0,69],["Antídoto",0,110],["Adaptable",0,67],["Encadenado",0,50],["Hidratación",0,14],["Poder Solar",0,39],["Pies Rápidos",0,91],["Normalidad",0,87],["Francotirador",0,52],["Muro Mágico",0,118],["Indefenso",0,84],["Rezagado",0,5],["Experto",0,68],["Defensa Hoja",0,137],["Zoquete",0,98],["Rompemoldes",0,22],["Afortunado",0,30],["Detonación",0,130],["Anticipación",0,27],["Alerta",0,135],["Ignorante",0,73],["Cromolente",0,12],["Filtro",0,97],["Inicio Lento",0,56],["Intrépido",0,28],["Colector",0,136],["Gélido",0,1],["Roca Sólida",0,88],["Nevada",0,132],["Recogemiel",0,121],["Cacheo",0,17],["Audaz",0,51],["Don Floral",0,106],["DUELO",1,1],["N.º 1",1,2],["PASADO",1,3],["VICTORIAS",1,4],["SIN RIVAL",1,5],["ESPÍRITU",1,6],["VAMOS",1,8],["ATAQUE",1,9],["RENDIRSE",1,10],["TALENTO",1,12],["ESTRATEGIA",1,13],["PARTIDA",1,14],["TRIUNFO",1,15],["INSTINTO",1,16],["CONTRA",1,17],["PELEAS",1,18],["PODER",1,19],["DESAFÍO",1,20],["FUERTE",1,21],["TRANQUI",1,22],["ENEMIGO",1,23],["GENIO",1,24],["LEYENDA",1,25],["COMBATE",1,27],["LUCHA",1,28],["REVIVIR",1,29],["PUNTOS",1,30],["PODER REAL",1,31],["DERROTA",1,32],["COMPAÑERO",1,33],["INVENCIBLE",1,34],["FÁCIL",1,35],["DÉBIL",1,36],["PAN COMIDO",1,37],["MOVIMIENTO",1,38],["ENTRENADOR",1,26],["OPONENTE",2,1],["YO",2,2],["TÚ",2,3],["MADRE",2,4],["ABUELO",2,5],["TÍO",2,6],["PADRE",2,7],["CHICO",2,8],["ADULTO",2,9],["HERMANO",2,10],["HERMANA",2,11],["ABUELA",2,12],["TÍA",2,13],["PADRES",2,14],["ANCIANO",2,15],["MÍ",2,16],["CHICA",2,17],["MUCHACHA",2,18],["FAMILIA",2,19],["NOVIA",2,20],["ÉL",2,21],["USTED",2,22],["HERMANOS",2,23],["NIÑOS",2,24],["MAESTRO",2,25],["SEÑOR",2,26],["YO MISMO",2,27],["QUIÉN",2,28],["AMIGO",2,29],["ALIADO",2,30],["PERSONA",2,31],["NIÑO",2,33],["ESTE TIPO",2,34],["TODOS",2,35],["RIVAL",2,36],["ESTE VIEJO",2,37],["SU SERVIDOR",2,38],["BEBÉ",2,32],["ÍDOLO",3,1],["MAÑANA",3,2],["JUEGO",3,3],["ANIME",3,4],["TRABAJO",3,5],["CANCIÓN",3,6],["CASA",3,7],["PELÍCULA",3,8],["DULCES",3,9],["DINERO",3,10],["DOMINGO",3,11],["CUENTO",3,13],["BAÑO",3,14],["CASITA",3,15],["JUGUETES",3,16],["MÚSICA",3,17],["CARTAS",3,18],["COMPRAS",3,19],["CONVERSACIÓN",3,20],["ESCUELA",3,21],["CÁMARA",3,22],["ENTROMETERSE",3,23],["COMPLETO",3,24],["ANIVERSARIO",3,25],["AYER",3,26],["HOY",3,27],["HÁBITO",3,28],["GRUPO",3,29],["GOURMET",3,30],["VIDEOJUEGO",3,31],["PALABRA",3,32],["COLECCIÓN",3,33],["TIENDA",3,34],["COMPLETAR",3,35],["SERVICIO",3,36],["REVISTA",3,37],["PASEO",3,38],["OFICIO",3,39],["PROGRAMA",3,40],["BICICLETA",3,41],["PROFESIÓN",3,42],["CLASE",3,43],["LECCIONES",3,44],["AFICIÓN",3,45],["INFORMACIÓN",3,46],["DEPORTES",3,47],["DÍA A DÍA",3,48],["PROFESOR",3,49],["SOFTWARE",3,50],["CANCIONES",3,51],["DIETA",3,52],["TORNEO",3,53],["TESORO",3,54],["VIAJE",3,55],["CUMPLEAÑOS",3,56],["BAILE",3,57],["FRECUENCIA",3,58],["PESCA",3,59],["CITA",3,60],["CARTA",3,61],["EVENTO",3,62],["DISEÑO",3,63],["DIGITAL",3,64],["EXAMEN",3,65],["GRAN TIENDA",3,66],["TELEVISIÓN",3,67],["TREN",3,68],["TELÉFONO",3,69],["OBJETO",3,70],["NOMBRE",3,71],["NOTICIAS",3,72],["POPULARIDAD",3,73],["PELUCHE",3,74],["FIESTA",3,75],["COMPUTADORA",3,76],["FLORES",3,77],["HÉROE",3,78],["SIESTA",3,79],["HEROÍNA",3,80],["MODA",3,81],["ESTUDIO",3,82],["AVENTURA",3,83],["TABLERO",3,84],["PELOTA",3,85],["LIBRO",3,86],["MÁQUINA",3,87],["FESTIVAL",3,88],["CÓMICS",3,89],["CORREO",3,90],["MENSAJE",3,91],["HISTORIA",3,92],["PROMESA",3,93],["FERIADO",3,94],["SUEÑO",3,95],["KÍNDER",3,96],["PLANES",3,97],["VIDA",3,98],["RADIO",3,99],["EXCURSIÓN",3,100],["VACACIONES",3,101],["APARIENCIA",3,102],["ALQUILER",3,103],["MUNDO",3,104],["BELLEZA",4,1],["DELEITE",4,2],["RAREZA",4,3],["INGENIO",4,5],["DECEPCIÓN",4,6],["CARISMA",4,7],["TRISTEZA",4,8],["DULZURA",4,9],["CULPA",4,11],["SANO",4,12],["PENA",4,13],["FELICIDAD",4,14],["DEPRIMIDO",4,15],["INCREÍBLE",4,16],["GUSTOS",4,17],["DISGUSTO",4,18],["ABURRIDO",4,19],["IMPORTANTE",4,20],["ESTÁ BIEN",4,21],["ADORAR",4,22],["DUREZA",4,23],["DISFRUTE",4,24],["INÚTIL",4,25],["AGOTADO",4,26],["EMOCIONADO",4,27],["HÁBIL",4,28],["LÁGRIMAS",4,30],["TORPE",4,31],["ME PARTO",4,32],["FELIZ",4,33],["ELECTRIZADO",4,34],["SORPRESA",4,35],["NERVIOSO",4,37],["QUERER",4,38],["SATISFECHO",4,39],["RARO",4,41],["DE VERDAD",4,42],["IMPOSIBLE",4,43],["OH, OH",4,44],["ACARAMELADOS",4,45],["EMOCIÓN",4,46],["SONRISA",4,47],["SUTIL",4,36],["RECOMENDAR",4,4],["SENCILLO",4,10],["GENIAL",4,29],["DIFÍCIL",4,40]],"r":[["e","Mareep"],["e","Wooper"],["e","Slugma"],["w","HEART"],["w","SOUL"],["w","HERMANO MAYOR"],["w","POKéATHLON"],["w","TRÍO"],["w","PICOREJA"],["w","CHICA KIMONO"],["w","RESURGIR"]]};
  /* PRIMO-DATA end */
  function rotl(b, n, count) {
    var total = 8 * n, r = (total - (count % total)) % total, carry, j;
    for (; r > 0; r--) {
      carry = b[n - 1] & 1;
      for (j = n - 1; j > 0; j--) b[j] = ((b[j] >> 1) | ((b[j - 1] & 1) << 7)) & 255;
      b[0] = ((b[0] >> 1) | (carry << 7)) & 255;
    }
  }
  function primoIdx(tid, reward, n) {
    var hi = (tid >> 8) & 255, lo = tid & 255, b0 = (6 << 4) | reward, b = [b0, hi ^ b0, lo ^ b0, ((b0 + hi) * lo) & 255], m, i, idx;
    rotl(b, 3, b[3] & 15);
    m = (b[3] & 240) | (b[3] >> 4);
    for (i = 0; i < 3; i++) b[i] ^= m;
    rotl(b, 4, 5);
    idx = [b[0]];
    for (i = 1; i < 4; i++) idx.push((idx[i - 1] + b[i]) % n);
    return idx;
  }
  window.OHG_GUIDE.widget('primo-passwords', function (box) {
    var id = wid('pr'), KT = 'ohg.guia.tid.v1', N = PRIMO.w.length, seen = {};
    PRIMO.w.forEach(function (w) { seen[w[0]] = (seen[w[0]] || 0) + 1; });
    box.innerHTML = '<p class="g-wt">Las contraseñas de Primo para tu partida</p>'
      + '<div class="g-wf"><div class="g-wfi"><label for="' + id + 't">Tu Nº ID</label><input class="g-wtid" id="' + id + 't" type="text" inputmode="numeric" autocomplete="off" maxlength="5" pattern="[0-9]*" placeholder="p. ej. 12345" aria-describedby="' + id + 'h"></div></div>'
      + '<p class="g-wh" id="' + id + 'h">Es el número de cinco cifras que sale como <strong>Nº ID</strong> en tu Ficha de Entrenador (de 0 a 65535). Solo cuenta ese número: nada más de tu partida cambia las contraseñas.</p>'
      + '<p class="g-we" id="' + id + 'e" role="alert" hidden>Escribe un número de 0 a 65535.</p>'
      + '<p class="g-wsr" id="' + id + 's" role="status" aria-live="polite" aria-atomic="true"></p>'
      + '<div id="' + id + 'o" hidden></div>';
    var OUTHTML = '<p class="g-wh">Dile a Primo la <strong>frase 1</strong> y luego la <strong>frase 2</strong>, de dos palabras cada una. En el selector de palabras, abre la categoría que sale bajo cada palabra y busca la que ocupa ese número (la 1 es la primera de la lista de esa categoría). El orden no es alfabético: el número es lo más rápido para encontrarla.</p>'
      + '<p class="g-wk">Los tres Huevos</p><ul class="g-wl" id="' + id + 'l"></ul>'
      + '<details class="g-wdet"><summary>Los ocho fondos de Caja</summary><ul class="g-wl" id="' + id + 'f"></ul></details>'
      + '<p class="g-wh">Cada premio se da una sola vez. Los Huevos necesitan un lugar libre en tu equipo; el fondo aparece entre los fondos de las Cajas. <strong>No está confirmado en el juego:</strong> sale del control de contraseñas del propio juego, pero todavía no se probó en una partida.</p>';
    var inp = box.querySelector('#' + id + 't'), err = box.querySelector('#' + id + 'e'), st = box.querySelector('#' + id + 's'), out = box.querySelector('#' + id + 'o'), list = null, flist = null;
    function word(w) {
      var s = mk('span', 'g-ww');
      s.appendChild(mk('b', '', w[0]));
      s.appendChild(mk('small', '', PRIMO.c[w[1]] + ' · Nº ' + w[2]));
      if (seen[w[0]] > 1) s.appendChild(mk('small', '', 'una de ' + seen[w[0]] + ' palabras «' + w[0] + '»'));
      return s;
    }
    function update() {
      var raw = inp.value.trim(), ok = /^\d{1,5}$/.test(raw) && +raw <= 65535;
      inp.setAttribute('aria-invalid', String(raw !== '' && !ok));
      err.hidden = raw === '' || ok;
      out.hidden = !ok;
      if (!ok) { st.textContent = ''; if (list) { list.textContent = ''; flist.textContent = ''; } return; }
      if (!list) { out.innerHTML = OUTHTML; list = out.querySelector('#' + id + 'l'); flist = out.querySelector('#' + id + 'f'); }
      list.textContent = ''; flist.textContent = '';
      var tid = +raw, say = [];
      try { localStorage.setItem(KT, String(tid)); } catch (x) { /* blocked: it just forgets */ }
      PRIMO.r.forEach(function (r, k) {
        var reward = k < 3 ? k + 8 : k - 3, ix = primoIdx(tid, reward, N), w = ix.map(function (i) { return PRIMO.w[i]; });
        var li = mk('li', 'g-wrow'), nm = mk('p', 'g-wrn', r[0] === 'e' ? 'Huevo de ' + r[1] : 'Fondo de Caja: ' + r[1]);
        li.appendChild(nm);
        [[w[0], w[1]], [w[2], w[3]]].forEach(function (pair, p) {
          var ph = mk('div', 'g-wph');
          ph.appendChild(mk('p', 'g-wpn', 'Frase ' + (p + 1)));
          ph.appendChild(word(pair[0])); ph.appendChild(word(pair[1]));
          li.appendChild(ph);
        });
        (r[0] === 'e' ? list : flist).appendChild(li);
        say.push((r[0] === 'e' ? 'Huevo de ' : 'Fondo de Caja ') + r[1] + ': ' + w[0][0] + ' ' + w[1][0] + ', luego ' + w[2][0] + ' ' + w[3][0]);
      });
      st.textContent = 'Nº ID ' + tid + '. ' + say.join('. ') + '.';
    }
    inp.addEventListener('input', update);
    try { var sv = localStorage.getItem(KT); if (sv && /^\d{1,5}$/.test(sv)) inp.value = sv; } catch (x) { /* blocked */ }
    update();
  });

  /* Widget: Calle Victoria P3, which competitor is the disguised Janine. The answers are NOT stored here: the script reads the quest's own table (the one whose header says
     "Ruta 11"), its footnote and the "Dónde está cada uno" list, so the picker shows what the guide says. If the table does not have the expected shape the slot stays hidden
     and the table alone answers (as it does without script). */
  var SUPS = '¹²³⁴⁵⁶⁷⁸⁹', JNAME = /^[A-ZÁÉÍÓÚÑ][A-Za-zÁÉÍÓÚÑáéíóúñü.'’ -]+[A-Za-zñáéíóú]$/;
  function janineTable(sec) {
    var table = $$('table', sec).filter(function (t) { return /Ruta 11/.test(txt($('thead', t))); })[0];
    if (!table) return null;
    var head = $$('thead th', table).map(txt);
    if (head.length !== 5 || head[0] !== 'Tú' || head[1] !== 'Inicial') return null;
    var notes = {}, rows = [], trs = $$('tbody tr', table), i, j, m, n, tds, cells, c, t;
    $$('p', sec).forEach(function (p) { var s = txt(p); if (s && SUPS.indexOf(s.charAt(0)) >= 0) notes[s.charAt(0)] = s.slice(1).trim(); });
    for (i = 0; i < trs.length; i++) {
      tds = $$('td, th', trs[i]);
      if (tds.length !== 5) return null;
      cells = [];
      for (j = 2; j < 5; j++) {
        t = txt(tds[j]); c = null;
        if ((m = t.match(/^(.+?) \((.+?) si el S\.S\. Anne se hundió\)$/))) c = { td: tds[j], afloat: [m[1]], sank: [m[2]] };
        else if ((m = t.match(new RegExp('^(.+?)([' + SUPS + '])$')))) {
          n = (notes[m[2]] || '').match(/^Si el S\.S\. Anne se hundió.*?, (.+?) también sirve\.?$/);
          if (n) c = { td: tds[j], afloat: [m[1]], sank: [m[1], n[1]] };
        } else c = { td: tds[j], afloat: [t], sank: [t] };
        if (!c || !c.afloat.concat(c.sank).every(function (x) { return JNAME.test(x); })) return null;
        cells.push(c);
      }
      rows.push({ gender: txt(tds[0]), starter: txt(tds[1]), cells: cells });
    }
    var genders = [], starters = [];
    rows.forEach(function (r) { if (genders.indexOf(r.gender) < 0) genders.push(r.gender); if (starters.indexOf(r.starter) < 0) starters.push(r.starter); });
    if (!rows.length || rows.length !== genders.length * starters.length) return null;
    return { rows: rows, genders: genders, starters: starters };
  }
  window.OHG_GUIDE.widget('janine-picker', function (box) {
    var sec = box.closest('.g-quest'), data = sec && janineTable(sec), id = wid('jn'), o, pw;
    if (!data) { box.hidden = true; return; }
    pw = $$('strong', sec).map(txt).filter(function (s) { return /^\d{6}$/.test(s); })[0];
    function sel(key, label, vals) {
      return '<div class="g-wfi"><label for="' + id + key + '">' + label + '</label><select id="' + id + key + '">' + vals.map(function (v, i) { return '<option value="' + i + '">' + v + '</option>'; }).join('') + '</select></div>';
    }
    box.innerHTML = '<p class="g-wt">Encuentra a la Janine disfrazada en tu partida</p><div class="g-wf">'
      + sel('g', 'Juegas como', data.genders) + sel('s', 'Inicial', data.starters)
      + sel('r', 'Tu elección en la Ruta 11', ['Del lado del cortador de pasto', 'Del lado del ecologista', 'No elegiste nada'])
      + sel('a', 'El S.S. Anne', ['Se mantuvo a flote', 'Se hundió']) + '</div>'
      + '<p class="g-wsr" id="' + id + 'x" role="status" aria-live="polite" aria-atomic="true"></p>'
      + '<div class="g-wres"><p class="g-wk">Habla con</p><p class="g-wwho" id="' + id + 'w"></p><p class="g-wh" id="' + id + 'p"></p>'
      + '<p class="g-wh">Vence primero a Janine en P2, o nadie en P3 revela nada. Luego habla con este Entrenador y gánale el combate: Janine se revela' + (pw ? ' y te da la contraseña verdadera, <strong>' + pw + '</strong>' : '') + '. La casilla que corresponde está marcada en la tabla de arriba.</p></div>';
    var sg = box.querySelector('#' + id + 'g'), ss = box.querySelector('#' + id + 's'), sr = box.querySelector('#' + id + 'r'), sa = box.querySelector('#' + id + 'a');
    var who = box.querySelector('#' + id + 'w'), where = box.querySelector('#' + id + 'p'), say = box.querySelector('#' + id + 'x');
    function placeOf(name) {
      var li = $$('li', sec).filter(function (l) { return txt($('strong', l)) === name; })[0];
      return li ? txt(li).slice(name.length).replace(/^\s*(\([^)]*\))?\s*:\s*/, '') : '';
    }
    function fromFilters() {
      var g = data.genders.indexOf(F.gender === 'male' ? 'Chico' : F.gender === 'female' ? 'Chica' : ''), s = data.starters.indexOf(F.starter);
      if (g >= 0) sg.value = String(g);
      if (s >= 0) ss.value = String(s);
    }
    function update() {
      var row = data.rows.filter(function (r) { return r.gender === data.genders[+sg.value] && r.starter === data.starters[+ss.value]; })[0], cell = row && row.cells[+sr.value], names, w;
      $$('td.g-hit', sec).forEach(function (td) { td.classList.remove('g-hit'); });
      if (!cell) return;
      cell.td.classList.add('g-hit');
      names = sa.value === '1' ? cell.sank : cell.afloat;
      who.textContent = names[0];
      if (names.length > 1) who.appendChild(mk('small', '', names.slice(1).join(', ') + ' también sirve.'));
      w = names.map(function (nm) { return [nm, placeOf(nm)]; }).filter(function (x) { return x[1]; });
      where.textContent = w.map(function (x) { return names.length > 1 ? x[0] + ': ' + x[1] : 'Dónde: ' + x[1]; }).join(' ');
      say.textContent = 'Habla con ' + names.join(' o ') + '.';
    }
    box.addEventListener('change', update);
    document.addEventListener('click', function (ev) { if (ev.target.closest && ev.target.closest('button[data-f]')) setTimeout(function () { fromFilters(); update(); }, 0); });
    fromFilters(); update();
  });

  /* Widget: Bosque del Tiempo, the five exits. A stepper that shows one game capture per exit (media/guia_bosque_1..5.png: the top screen, the player
     at the exit, facing it; GUIDEES P1c). The five pictures are the quest's own: the guide markdown puts them in one picture-only paragraph right after the aside,
     so the page shows them (as captioned figures) without script and the builder ships them; the widget moves them into the stepper and drops that paragraph.
     The steps repeat the quest's own line "Arriba al centro → arriba al centro → arriba a la derecha → arriba a la izquierda → arriba al centro": change both together. */
  var FOREST = [
    { place: 'Claro de entrada', exit: 'Arriba al centro', note: 'Desde el claro donde curaste a Celebi, toma el camino que sube recto.' },
    { place: 'Segundo claro', exit: 'Arriba al centro', note: 'Cruza este claro y toma otra vez el camino que sube recto.' },
    { place: 'Tercer claro', exit: 'Arriba a la derecha', note: 'Ve hasta el camino de arriba a la derecha y camina hacia la DERECHA para entrar.' },
    { place: 'Cuarto claro', exit: 'Arriba a la izquierda', note: 'Ve hasta el camino de arriba a la izquierda y camina hacia la IZQUIERDA para entrar.' },
    { place: 'Último claro', exit: 'Arriba al centro', note: 'Toma el camino que sube recto para llegar a la parte alta del bosque.' }
  ];
  window.OHG_GUIDE.widget('forest-route', function (box) {
    var id = wid('fr'), cur = 0, b, i, root = box.closest('.g-quest') || document, shots = [], strip = null, imgs;
    imgs = $$('img[src*="guia_bosque_"]', root).sort(function (x, y) { return x.getAttribute('src') < y.getAttribute('src') ? -1 : 1; });
    if (imgs.length === FOREST.length) {
      strip = imgs[0].closest('.g-figs') || imgs[0].parentNode;
      imgs.forEach(function (im) { im.loading = 'eager'; });
      shots = imgs;
    }
    box.innerHTML = '<div class="g-wfr' + (shots.length ? ' has-pic' : '') + '"><div class="g-wpic" id="' + id + 'm"></div>'
      + '<div class="g-wfs"><p class="g-wk" id="' + id + 'k"></p><p class="g-wwho" id="' + id + 'w"></p><p class="g-wh" id="' + id + 'n"></p></div></div>'
      + '<div class="g-wnav"><button type="button" class="btn s" id="' + id + 'p">← Anterior</button><span class="g-wsr" id="' + id + 'c" aria-live="polite" aria-atomic="true"></span><button type="button" class="btn s" id="' + id + 'x">Siguiente →</button></div>'
      + '<div class="g-wdots" id="' + id + 'd" role="group" aria-label="Las cinco salidas"></div>';
    var pic = box.querySelector('#' + id + 'm'), kk = box.querySelector('#' + id + 'k'), who = box.querySelector('#' + id + 'w'), nt = box.querySelector('#' + id + 'n'), pv = box.querySelector('#' + id + 'p'), nx = box.querySelector('#' + id + 'x'), cc = box.querySelector('#' + id + 'c'), dots = box.querySelector('#' + id + 'd');
    shots.forEach(function (im) { im.hidden = true; pic.appendChild(im); });
    if (strip && strip.parentNode) strip.parentNode.removeChild(strip);
    for (i = 0; i < FOREST.length; i++) { b = mk('button', 'btn s g-wdot', String(i + 1)); b.type = 'button'; b.setAttribute('data-i', String(i)); b.setAttribute('aria-label', 'Salida ' + (i + 1) + ': ' + FOREST[i].exit.toLowerCase()); dots.appendChild(b); }
    function show(k) {
      var s;
      cur = Math.max(0, Math.min(FOREST.length - 1, k)); s = FOREST[cur];
      shots.forEach(function (im, j) { im.hidden = j !== cur; });
      kk.textContent = 'Salida ' + (cur + 1) + ' de ' + FOREST.length + ' · ' + s.place;
      who.textContent = s.exit; nt.textContent = s.note;
      cc.textContent = 'Paso ' + (cur + 1) + ' de ' + FOREST.length;
      pv.disabled = cur === 0; nx.disabled = cur === FOREST.length - 1;
      $$('.g-wdot', dots).forEach(function (x, j) { x.setAttribute('aria-pressed', String(j === cur)); });
    }
    pv.addEventListener('click', function () { show(cur - 1); });
    nx.addEventListener('click', function () { show(cur + 1); });
    dots.addEventListener('click', function (ev) { var x = ev.target.closest && ev.target.closest('.g-wdot'); if (x) show(+x.getAttribute('data-i')); });
    show(0);
  });

  window.OHG_GUIDE._t = { primoIdx: primoIdx, primo: function () { return PRIMO; }, janineTable: janineTable };

  /* GUIDEDESIGN part 3: the quest search at the top of the chapter, Ajustes and route pages. The CSP forbids form submission (form-action 'none'),
     so the script goes to guia.html?q=... itself; the form stays hidden without script */
  function searchForm() {
    var f = $('.g-qs'); if (!f) return;
    f.hidden = false;
    f.addEventListener('submit', function (ev) {
      ev.preventDefault();
      var v = $('input', f).value.trim();
      location.href = f.getAttribute('action') + (v ? '?q=' + encodeURIComponent(v) : '#search');
    });
  }

  function init() {
    searchForm();
    if ($('.g-quest')) chapterPage();
    if ($('.g-hub') && location.hash === '#chapters') { location.replace('guide-quests.html' + '#chapters'); return; }   /* GUIDEHUB: the chapter list moved to the Misiones page */
    if ($('.g-home')) indexPage();
    ready = true; mount();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
}());
