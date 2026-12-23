'use strict';
const $ = selector => document.querySelector(selector);
const local = ['127.0.0.1', 'localhost', '[::1]'].includes(location.hostname);
const api = (local ? 'http://127.0.0.1:8953' : 'https://ex-api.luisvent.com') + '/v1/votes';
const key = 'exv_shiny_v1';
const votedKey = 'exv_shiny_voted_v1';
const valid = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;
function identify() {
  const cookie = () => document.cookie.split('; ').find(x => x.startsWith(key + '='))?.split('=')[1];
  let id;
  try { id = localStorage.getItem(key); } catch {}
  try { if (!valid.test(id)) id = cookie(); } catch {}
  if (!valid.test(id)) id = crypto.randomUUID();
  let saved = false;
  try {
    localStorage.setItem(key, id);
    saved = localStorage.getItem(key) === id;
  } catch {}
  try {
    document.cookie = `${key}=${id}; Path=${location.pathname.replace(/index\.html$/, '')}; Max-Age=34560000; SameSite=Lax${local ? '' : '; Secure'}`;
    saved ||= cookie() === id;
  } catch {}
  return saved ? id : null;
}

const voter = identify();
const pageSize = 12;
const pending = new Map(), denied = new Set();
const cache = new Map();
const revision = new URL(document.currentScript.src).search;
let catalog = [], state = {lines:{}}, page = 0, filter = 0, side = 0;
let loading = true, offline = false, busy = false, generation = 0, request = 0, confirmed;
let choiceLimit, ordered, ranked = false;
const refresh = () => update({reorder:true});
const norm = text => text.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
const voted = id => state.lines[id]?.choice != null;
const final = id => voted(id) && !state.change;
const pct = (count, total) => Math.round(count * 100 / total);
function node(tag, cls, text) {
  const element = document.createElement(tag);
  element.className = cls;
  if (text != null) element.textContent = text;
  return element;
}
function button(cls, label, action, pressed) {
  const b = node('button', cls, label);
  if (pressed != null) b.setAttribute('aria-pressed', pressed);
  b.onclick = action;
  return b;
}
async function get(url) {
  const res = await fetch(url + revision, {signal:AbortSignal.timeout(15000)});
  if (!res.ok) throw Error();
  return res.json();
}
function sprites(index) {
  if (!cache.has(index)) {
    if (cache.size > 15) cache.delete(cache.keys().next().value);
    cache.set(index, get(`sprites-${String(index).padStart(2, '0')}.json`).catch(e => {
      cache.delete(index);
      throw e;
    }));
  }
  return cache.get(index);
}
const channels = color => [0, 5, 10].map(s => color >> s & 31);
const rgb = color => channels(color).map(v => Math.round(v * 255 / 31));
const pack = values => values.reduce((c,v,i) => c | (v << (5*i)), 0);
const snap = values => pack(values.map(v => Math.round(v * 31 / 255)));
const hex = color => '#' + rgb(color).map(v => v.toString(16).padStart(2, '0')).join('');
function pixels(art) {
  const indices = new Uint8Array(art[0] * art[1]);
  let offset = 0;
  for (const ch of atob(art[2])) {
    const byte = ch.charCodeAt(0), end = offset + 1 + (byte >> 4);
    indices.fill(byte & 15, offset, end);
    offset = end;
  }
  return indices;
}
function draw(data, [sprite, palette], zoom = false) {
  const art = data.art[sprite], [width, height] = art;
  const canvas = node('canvas', '');
  canvas.setAttribute('aria-hidden', 'true');
  canvas.width = width;
  canvas.height = height;
  const scale = zoom ? 3 : Math.min(2.3, 100 / Math.max(width, height));
  canvas.style.width = Math.round(width * scale) + 'px';
  const context = canvas.getContext('2d');
  const image = context.createImageData(width, height);
  const colors = palette.map((color, i) => rgb(color).concat(i ? 255 : 0));
  let offset = 0;
  for (const index of pixels(art)) {
    image.data.set(colors[index], offset);
    offset += 4;
  }
  context.putImageData(image, 0, 0);
  return canvas;
}
function template(data, member, index, base) {
  const [[front], [back]] = data.drawings[member];
  const [sprite, palette, rear = palette] = base ? [front[0], front[1], back[1]] : data.normal[index];
  const shared = palette.every((c,i) => c === rear[i]);
  const slots = new Set(pixels(data.art[sprite]));
  if (shared) for (const i of pixels(data.art[back[0]])) slots.add(i);
  slots.delete(0);
  const source = palette.slice(1).map((c,i) => slots.has(i+1) ? c : null);
  return {sprite, back:back[0], source, rear, shared};
}
function closest(source, color) {
  const target = channels(color);
  let slot, distance = Infinity;
  source.forEach((c,i) => {
    if (c == null) return;
    const diff = channels(c).reduce((d,v,k) => d + (target[k]-v)**2, 0);
    if (diff < distance) { slot = i; distance = diff; }
  });
  return {slot, distance};
}
function shift(source, colors, color) {
  const {slot} = closest(source, color);
  const old = channels(source[slot]), next = channels(colors[slot]);
  return pack(channels(color).map((v,i) => Math.min(31, Math.max(0, v + next[i] - old[i]))));
}
function recolored(t, colors, rear) {
  if (!rear || t.shared) return [rear ? t.back : t.sprite, [0, ...colors]];
  return [t.back, t.rear.map(color => shift(t.source, colors, color))];
}
const femaleForms = [678, 876, 916];
function split(members) {
  const base = members.map((_, i) => i).filter(i => members.findIndex(m => m[0] === members[i][0]) === i);
  const females = members.map((_, i) => i).filter(i => base.some(b => members[i][0] === members[b][0] &&
    (members[i][1] === members[b][1] + ' ♀' ||
      femaleForms.includes(members[i][0]) && members[i][1] === members[b][1] + ' (forma 1)')));
  const others = members.map((_, i) => i).filter(i => !base.includes(i) && !females.includes(i));
  return {base, females, others};
}
function communityLabel(design) {
  return `Comunidad ${design.choice - 8}` + (design.name ? ` · ${design.name}` : '');
}
async function readPNG(file, art, source) {
  const [width, height] = art;
  const invalid = 'Elige una imagen PNG de hasta 1 MB.';
  if (file.size > 1048576 || file.size < 33) throw Error(invalid);
  const bytes = new DataView(await file.arrayBuffer());
  if (bytes.getUint32(0) !== 0x89504e47 || bytes.getUint32(4) !== 0x0d0a1a0a ||
      bytes.getUint32(12) !== 0x49484452) throw Error(invalid);
  if (bytes.getUint32(16) !== width || bytes.getUint32(20) !== height) {
    throw Error(`El PNG debe medir ${width} × ${height} píxeles. Usa la plantilla sin cambiar su tamaño.`);
  }
  for (let p = 8; p + 12 <= bytes.byteLength; p += 12 + bytes.getUint32(p)) {
    if (bytes.getUint32(p+4) === 0x6163544c) throw Error('Usa un PNG sin animación.');
  }
  const bitmap = await createImageBitmap(file, {colorSpaceConversion:'none'}).catch(() => { throw Error(invalid); });
  const canvas = node('canvas', '');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  context.drawImage(bitmap, 0, 0);
  bitmap.close();
  const image = context.getImageData(0, 0, width, height).data;
  const mapping = new Map(), unique = new Set();
  pixels(art).forEach((slot, i) => {
    const offset = i * 4;
    if (image[offset+3] !== (slot ? 255 : 0)) {
      throw Error('La silueta cambió. Conserva la transparencia de la plantilla.');
    }
    if (!slot) return;
    const color = image[offset] * 65536 + image[offset+1] * 256 + image[offset+2];
    unique.add(color);
    const old = source[slot-1];
    if (unique.size > 15 || (mapping.has(old) && mapping.get(old) !== color)) {
      throw Error('Sustituye cada color por uno solo en todo el dibujo. Usa hasta 15 colores y transparencia.');
    }
    mapping.set(old, color);
  });
  return source.map(c => {
    if (!mapping.has(c)) return c ?? 0;
    const v = mapping.get(c);
    return snap([v >> 16, v >> 8 & 255, v & 255]);
  });
}
function edit([id, , members], data) {
  const {base:males, females, others} = split(members);
  const base = [...males, ...(state.females ? females : []), ...(state.forms ? others : [])];
  const root = base.map(m => males.findIndex(b => members[b][0] === members[m][0]));
  const partner = base.map((m,i) => {
    if (i < males.length) return -1;
    const form = base.findIndex(b => members[b][1] + ' ♀' === members[m][1]);
    return form < 0 ? root[i] : form;
  });
  const own = base.map(() => false);
  const dialog = $('#editor'), species = $('#species');
  const templates = base.map((member,i) => template(data, member, i, 1));
  const initial = i => ({base:1, colors:templates[i].source.map(v => v ?? 0)});
  const palettes = base.map((_,i) => initial(i));
  const follows = base.map((_,i) => templates[i].source.map(c =>
    partner[i] >= 0 && c != null && closest(templates[partner[i]].source, c).distance <= 12));
  const history = base.map(() => []);
  let current = 0, waiting = false;
  function follow() {
    partner.forEach((p,i) => {
      if (p < 0 || own[i]) return;
      palettes[i] = {base:1, colors:templates[i].source.map((c,j) =>
        follows[i][j] ? shift(templates[p].source, palettes[p].colors, c) : c ?? 0)};
    });
  }
  const feedback = text => { $('#feedback').textContent = text; };
  const wait = value => {
    waiting = value;
    for (const el of dialog.querySelectorAll('button,input,select')) el.disabled = value;
    if (!value) $('#undo').disabled = !history[current].length;
  };
  function remember() {
    const stack = history[current];
    if (stack.length >= 50) stack.shift();
    stack.push(palettes[current]);
    own[current] = true;
  }
  function views(art) {
    return ['Frente','Dorso'].map((title, rear) => {
      const view = node('div', 'pose');
      view.append(draw(data, art(rear), true), node('span', '', title));
      return view;
    });
  }
  function preview() {
    follow();
    $('#custom').replaceChildren(...views(rear => recolored(templates[current], palettes[current].colors, rear)));
    $('#undo').disabled = !history[current].length;
    $('#publish').disabled = !palettes.some(({colors},i) =>
      colors.some((c,j) => c !== (templates[i].source[j] ?? 0)));
  }
  function paint() {
    feedback('');
    follow();
    $('#follows').hidden = partner[current] < 0;
    if (partner[current] >= 0) $('#follows').textContent = `Copia los colores que comparte con ${label(partner[current])} hasta que la edites.`;
    const {colors} = palettes[current], t = templates[current];
    const swatches = $('#swatches');
    swatches.replaceChildren();
    $('#hex').textContent = '';
    t.source.forEach((c, i) => {
      if (c == null || t.source.indexOf(c) !== i) return;
      const swatch = node('input', 'swatch');
      swatch.type = 'color';
      swatch.value = hex(colors[i]);
      swatch.setAttribute('aria-label', 'Color ' + (i+1));
      let editing = false;
      swatch.oninput = () => {
        const color = snap(swatch.value.match(/\w\w/g).map(s => parseInt(s,16)));
        if (color === palettes[current].colors[i]) return;
        if (!editing) remember();
        editing = true;
        palettes[current] = {base:1, colors:palettes[current].colors.map((v,j) => t.source[j] === c ? color : v)};
        $('#hex').textContent = hex(color).toUpperCase();
        feedback('');
        preview();
      };
      swatch.onchange = () => {
        swatch.oninput();
        swatch.value = hex(palettes[current].colors[i]);
        editing = false;
      };
      swatches.append(swatch);
    });
    $('#reference').replaceChildren(...views(rear => data.drawings[base[current]][rear][0]));
    $('#template').href = $('#reference canvas').toDataURL();
    $('#template').download = `${label(current)}-variocolor.png`;
    preview();
  }
  const label = i => females.includes(base[i]) ? members[males[root[i]]][1] + ' ♀' : members[base[i]][1];
  const order = base.map((_,i) => i).sort((a,b) => root[a] - root[b] || a - b);
  species.replaceChildren(...order.map((i,n) => new Option(`${n+1}/${base.length} · ${label(i)}`, i)));
  const show = n => {
    species.selectedIndex = (n + order.length) % order.length;
    current = order[species.selectedIndex];
    paint();
  };
  species.onchange = () => show(species.selectedIndex);
  for (const [id, step] of [['#previous-form', -1], ['#next-form', 1]]) {
    $(id).hidden = order.length < 2;
    $(id).onclick = () => show(species.selectedIndex + step);
  }
  $('#undo').onclick = () => {
    palettes[current] = history[current].pop();
    own[current] = history[current].length > 0;
    paint();
  };
  $('#reset').onclick = () => {
    remember();
    palettes[current] = initial(current);
    paint();
  };
  $('#import').onclick = () => $('#png').click();
  $('#png').onchange = async e => {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    const t = templates[current];
    wait(true);
    try {
      const colors = await readPNG(file, data.art[t.sprite], t.source);
      remember();
      palettes[current] = {base:1, colors};
      paint();
    } catch (error) {
      feedback(error.message);
    } finally {
      wait(false);
      preview();
    }
  };
  $('#design-name').value = '';
  $('#publish').onclick = async () => {
    busy = true;
    ++request;
    wait(true);
    feedback('');
    try {
      const res = await fetch(api + '/recolors', {
        method:'POST', headers:{'X-Voter-ID':voter, 'Content-Type':'application/json'},
        body:JSON.stringify({line:id, name:$('#design-name').value.trim(), palettes}),
        signal:AbortSignal.timeout(15000)
      });
      const next = await res.json();
      if (!res.ok) {
        feedback(({
          invalid_name:'Usa otro nombre de hasta 24 caracteres, con letras, números, espacios o guiones.',
          upload_limit:'Ahora no se pueden publicar más diseños desde tu red. Inténtalo más tarde.',
          duplicate_recolor:'Este diseño ya está publicado. Prueba con otros colores.',
          unchanged:'Cambia al menos un color antes de publicar.',
          rate_limited:'Espera un momento antes de volver a publicar.'
        })[next.error] ?? 'No se pudo publicar el diseño. Comprueba los colores e inténtalo de nuevo.');
        return;
      }
      state = next;
      spotlight = {line:id, choice:next.published};
      const counted = next.lines[id]?.choice === next.published;
      if (counted) {
        pending.delete(id);
        confirmed = id;
      } else if (next.autovote) denied.add(id);
      dialog.close();
      notice('Tu diseño ya está publicado. ' + (counted ? 'Es tu voto para esta línea.' :
        next.autovote ? 'No se sumó tu voto: ya hay uno para esta línea desde tu red.' : 'Publicarlo no cuenta como voto.'));
      render();
    } catch {
      feedback('No pudimos confirmar la publicación. Comprueba tu conexión.');
    } finally {
      busy = false;
      wait(false);
      preview();
    }
  };
  $('#close-editor').onclick = () => dialog.close();
  dialog.oncancel = e => { if (waiting) e.preventDefault(); };
  paint();
  dialog.showModal();
}
const link = new URLSearchParams(location.search);
const linkedLine = link.get('line'), linkedChoice = Number(link.get('choice'));
let spotlight = linkedLine ? {line:linkedLine, choice:linkedChoice} : null;
let toastTimer;
function toast(text) {
  clearTimeout(toastTimer);
  $('#toast').textContent = text;
  toastTimer = setTimeout(() => { $('#toast').textContent = ''; }, 2300);
}
function shareButton(id, title, choice) {
  const url = new URL('./', location.href);
  url.searchParams.set('line', id);
  if (choice != null) url.searchParams.set('choice', choice);
  const share = button('share', 'Copiar enlace', async () => {
    if (navigator.share && matchMedia('(pointer: coarse), (max-width: 680px)').matches) {
      try {
        await navigator.share({title, url:url.href});
        return;
      } catch (error) {
        if (error.name === 'AbortError') return;
      }
    }
    try {
      await navigator.clipboard.writeText(url.href);
      toast('Enlace copiado');
    } catch {
      prompt('Copia este enlace:', url.href);
    }
  });
  share.setAttribute('aria-label', 'Copiar enlace: ' + title);
  return share;
}
function formLabel(name) {
  if (name.endsWith(' ♀')) return '♀';
  if (name.startsWith('Mega-')) return name.replace(/^Mega-\S+/, 'Mega');
  if (name.includes('Gigamax')) return name.slice(name.indexOf('Gigamax'));
  if (name.includes(' (forma ')) return name.replace(/^.*\(forma (\d+)\)$/, 'Forma $1');
  return name.split(' ').at(-1);
}
function formRow(data, members, extras, choice, custom) {
  const row = node('span', 'forms');
  if (custom === null) row.append(node('span', 'official-note', 'Variocolor oficial'));
  for (const m of extras) {
    const name = members[m][1], item = node('span', 'form');
    item.title = name;
    item.setAttribute('role', 'img');
    item.setAttribute('aria-label', name);
    const art = custom ? recolored(template(data, m, 0, 1), custom.get(m).colors, side) : data.drawings[m][side][choice];
    item.append(draw(data, art), node('span', '', custom && split(members).females.includes(m) ? '♀' : formLabel(name)));
    row.append(item);
  }
  return row;
}
function card(article, line, data) {
  const [id, , members] = line;
  const info = state.lines[id], winner = info?.winner ?? 0;
  const designs = state.recolors?.[id] ?? [];
  const names = data.names.slice();
  for (const design of designs) names[design.choice] = communityLabel(design);
  const retired = state.retired?.[id] ?? [];
  if (!names[pending.get(id)] || retired.includes(pending.get(id)) || pending.get(id) === info?.choice) pending.delete(id);
  const choice = pending.get(id) ?? info?.choice;
  const {base, females, others} = split(members);
  const extras = members.map((_, i) => i).filter(i => !base.includes(i));
  const upgrading = !loading && !offline && data.names.length > choiceLimit;
  const locked = final(id) || loading || offline || denied.has(id) || !voter || upgrading;
  const head = node('div', 'head');
  const number = members[0][0];
  const title = node('h2', '', base.map(i => members[i][1]).join(' · '));
  title.prepend(node('span', 'number', '#' + String(number).padStart(4, '0')));
  const leader = node('div', 'winner');
  leader.innerHTML = '<svg viewBox="0 0 20 16" aria-hidden="true"><path d="M0 2h2v2h2v2h2V4h2V2h1V0h2v2h1v2h2v2h2V4h2V2h2v4h-1v3h-1v3H2V9H1V6H0zm2 12h16v2H2z"/></svg>';
  leader.append(loading ? 'Consultando votos…' : info ? `Va ganando: ${names[winner] ?? `Diseño ${winner}`} · ${info.percent} %` : offline ? 'Resultados no disponibles' : 'Oficial · 0 % · Sin votos');
  head.append(title, leader);
  const tools = node('div', 'line-tools');
  if (voter && state.recolors && !offline) {
    const create = button('create', 'Crear mi variocolor', () => edit(line, data));
    create.disabled = busy;
    tools.append(create);
  }
  tools.append(shareButton(id, title.textContent));
  head.append(tools);
  const grid = node('div', 'choices');
  grid.style.setProperty('--columns', Math.min(3, base.length));
  if (extras.length) {
    grid.style.setProperty('--forms', Math.min(6, extras.length));
    grid.style.setProperty('--small-forms', extras.length === 4 ? 2 : Math.min(3, extras.length));
  }
  const total = info?.counts?.reduce((a,b) => a+b);
  names.forEach((label, i) => {
    if (retired.includes(i)) return;
    const option = button('choice' + (choice === i ? ' selected' : ''), null, () => {
      pending.set(id, i);
      card(article, line, data);
      article.querySelector('.selected').focus({preventScroll:true});
    }, choice === i);
    option.disabled = locked || busy;
    const box = node('span', 'drawing');
    const design = designs.find(d => d.choice === i);
    base.forEach((m, index) => {
      const custom = design?.palettes[index];
      const art = custom ? recolored(template(data, m, index, custom.base), custom.colors, side) : data.drawings[m][side][i];
      box.append(draw(data, art));
    });
    option.append(box);
    const custom = design && new Map(design.palettes.slice(base.length).map((p, k) => [[...females, ...others][k], p]));
    if (custom?.size) option.append(formRow(data, members, extras.filter(m => custom.has(m)), 0, custom));
    const rest = custom?.size ? extras.filter(m => !custom.has(m)) : extras;
    if (rest.length) option.append(formRow(data, members, rest, design ? 0 : i, design ? null : undefined));
    option.append(node('span', 'label', label));
    option.dataset.choice = i;
    if (link.has('choice') && id === linkedLine && linkedChoice === i) option.classList.add('highlight');
    if (design) option.classList.add('community');
    else if (i >= 6) option.append(node('span', 'new', 'Nuevo'));
    if (voted(id)) {
      const count = info.counts[i] ?? 0, percent = pct(count, total);
      const result = node('span', 'answer');
      result.append(node('span', '', count === 1 ? '1 voto' : `${count} votos`), node('b', '', percent + ' %'));
      const bar = node('span', 'bar'), fill = node('i', '');
      fill.style.width = percent + '%';
      bar.append(fill);
      option.append(result, bar);
    } else if (!locked) option.append(node('span','radio'));
    if (design) {
      const item = node('div', 'community-card');
      item.append(option, shareButton(id, `${members[0][1]} · ${label}`, i));
      grid.append(item);
    } else grid.append(option);
  });
  const actions = node('div', 'actions');
  if (voted(id)) {
    actions.append(node('span', 'voted', '✓ Tu voto: ' + (names[info.choice] ?? `Diseño ${info.choice}`)), node('span', '', total === 1 ? '1 voto en total' : `${total} votos en total`));
    if (pending.has(id) && !locked) {
      const change = button('submit', busy ? 'Enviando…' : 'Cambiar voto', () => cast(id, choice));
      change.disabled = busy;
      actions.append(node('span', '', `Nueva elección: ${names[choice]}`), change);
    } else if (!locked) actions.append(node('span', '', 'Elige otro diseño para cambiar tu voto.'));
  } else if (denied.has(id)) {
    actions.textContent = 'Ya se registró un voto para esta línea desde tu red.';
  } else if (upgrading) {
    actions.append(node('span', '', 'Estamos activando las nueve opciones. Podrás votar en esta línea en breve.'), button('retry', 'Actualizar', refresh));
  } else if (!locked) {
    const submit = button('submit', busy ? 'Enviando…' : 'Votar', () => cast(id, choice));
    submit.disabled = choice == null || busy;
    actions.append(node('span', '', choice == null ? 'Elige un diseño para toda la línea.' : `Tu elección: ${names[choice]} · ${state.change ? 'Podrás cambiarla después.' : 'No podrás cambiarla.'}`), submit);
  }
  article.replaceChildren(head, grid);
  article.classList.toggle('linked', id === linkedLine);
  if (actions.childNodes.length) article.append(actions);
  if (spotlight?.line === id) {
    const target = grid.querySelector(`[data-choice="${spotlight.choice}"]`);
    if (target) {
      target.classList.add('highlight');
      target.scrollIntoView({block:'center'});
    } else article.scrollIntoView({block:'start'});
    spotlight = null;
  }
}
function notice(text) {
  $('#message').textContent = text;
}
function render() {
  if (loading) return;
  const serial = ++generation;
  const query = norm($('#search').value).replace(/^#/, '');
  const numeric = /^\d+$/.test(query);
  const shown = [];
  for (const line of ordered ?? catalog) {
    if (filter && (filter === 2) !== voted(line[0]) && line[0] !== confirmed) continue;
    const index = line[2].findIndex(([d,n,a]) => numeric ? d === Number(query) : norm(n + ' ' + a).includes(query));
    if (index >= 0) shown.push([line, index]);
  }
  if (linkedLine && !query && !filter) {
    const index = shown.findIndex(([line]) => line[0] === linkedLine);
    if (index > 0) shown.unshift(...shown.splice(index, 1));
  }
  const n = catalog.filter(([id]) => voted(id)).length;
  $('#count').textContent = `${n} de ${catalog.length}`;
  $('#progress').value = n;
  const pages = Math.ceil(shown.length / pageSize);
  page = Math.max(0, Math.min(pages-1, page));
  const start = page * pageSize;
  $('#summary').textContent = shown.length ? `${start+1}–${Math.min(start+pageSize, shown.length)} de ${shown.length} ${shown.length===1?'línea':'líneas'}` : '0 líneas';
  $('#pages').hidden = pages <= 1;
  $('#page').replaceChildren(...Array.from({length:pages}, (_,i) => new Option(i+1, i)));
  $('#page').value = page;
  $('#prev').disabled = !page;
  $('#next').disabled = page >= pages-1;
  const list = $('#list');
  const mounted = new Map([...list.children].map(el => [el.id,el]));
  list.replaceChildren();
  if (!shown.length) list.append(node('div','empty',query ? 'No encontramos ese Pokémon. Prueba con otro nombre o número.' : filter === 2 ? 'Aún no has votado por ninguna línea.' : 'Ya votaste en todas las líneas.'));
  observer?.disconnect();
  observer = new IntersectionObserver(entries => {
    for (const entry of entries) if (entry.isIntersecting) {
      observer.unobserve(entry.target);
      entry.target.load();
    }
  }, {rootMargin:'500px'});
  for (const [line, match] of shown.slice(start, start+pageSize)) {
    const article = mounted.get(line[0]) || node('article','waiting','Cargando ' + line[2][match][1] + '…');
    article.id = line[0];
    article.load = async () => {
      try {
        const data = await sprites(line[1]);
        if (serial !== generation) return;
        article.className = '';
        card(article, line, data[line[0]]);
      } catch {
        article.replaceChildren(button('retry', 'Reintentar la carga de diseños', article.load));
      }
    };
    list.append(article);
    if (article.querySelector('canvas')) article.load();
    else observer.observe(article);
  }
}
let observer;
async function publicTally() {
  const res = await fetch(api, {cache:'no-store', signal:AbortSignal.timeout(12000)});
  if (!res.ok) throw Error();
  const tally = await res.json();
  return tally.lines;
}
function knownVotes() {
  try { return new Set(JSON.parse(localStorage.getItem(votedKey))); } catch { return new Set(); }
}
function unvotedFirst(tally, mine) {
  const totals = new Map();
  for (const [id, item] of Object.entries(tally)) {
    totals.set(id, item.counts.reduce((a,b) => a+b, 0));
  }
  return catalog.slice().sort(([a], [b]) => mine.has(a) - mine.has(b) || (totals.get(a) ?? 0) - (totals.get(b) ?? 0));
}
async function update({vote, reorder = false} = {}) {
  const serial = ++request;
  const headers = voter ? {'X-Voter-ID':voter} : {};
  const options = {headers, cache:'no-store', signal:AbortSignal.timeout(12000)};
  if (vote) {
    options.method = 'POST';
    options.body = JSON.stringify(vote);
    headers['Content-Type'] = 'application/json';
  }
  try {
    const [res, tally] = await Promise.all([
      fetch(api, options),
      voter && (reorder || choiceLimit < 9) ? publicTally() : null
    ]);
    const next = await res.json();
    if (serial !== request) return;
    if (vote && res.status === 400) {
      pending.delete(vote.line);
      await update();
      if (!offline) notice('Ese diseño ya no está disponible. Elige otro para votar.');
      return;
    }
    if (!res.ok && res.status !== 409) throw Error();
    if (!next.lines) throw Error();
    const counts = tally ?? next.lines;
    choiceLimit = next.recolors ? 9 : Object.values(counts)[0]?.counts?.length ?? 9;
    if (next.version === 1) {
      for (const item of Object.values(next.lines)) {
        item.percent = pct(item.counts[item.winner], item.counts.reduce((a,b) => a+b));
      }
    }
    const mine = new Set(Object.keys(next.lines).filter(id => next.lines[id].choice != null));
    if (voter) try { localStorage.setItem(votedKey, JSON.stringify([...mine])); } catch {}
    if (reorder) {
      ordered = unvotedFirst(counts, mine);
      ranked = true;
    }
    state = next;
    $('#create-help').hidden = !next.recolors;
    $('#change-help').hidden = !next.change;
    $('#base-help').hidden = next.forms;
    $('#female-help').hidden = !next.females || next.forms;
    $('#forms-help').hidden = !next.forms;
    $('#autovote-help').textContent = next.autovote ?
      'Al publicar un diseño, votas por él. Si ya votaste en esa línea, tu voto cambia.' : 'Publicar el diseño no cuenta como voto.';
    $('#vote-rule').textContent = next.change ? 'Puedes cambiar tu voto.' : 'Tu voto es definitivo.';
    if (vote) {
      pending.delete(vote.line);
      if (!voted(vote.line)) denied.add(vote.line);
      else if (filter === 1) confirmed = vote.line;
    }
    offline = false;
    notice(!voter ? 'Permite las cookies o el almacenamiento local para votar.' : '');
  } catch {
    if (serial !== request) return;
    ordered ??= unvotedFirst({}, knownVotes());
    offline = true;
    notice(vote ? 'No pudimos confirmar tu voto. Actualiza para comprobarlo.' : 'Sin conexión con la votación. Los resultados pueden estar desactualizados.');
    $('#message').append(' ', button('retry', 'Actualizar', refresh));
  }
  $('#order').hidden = !ranked;
  loading = false;
  busy = false;
  render();
}
async function cast(line, choice) {
  if (busy || final(line) || choice == null) return;
  busy = true;
  for (const b of document.querySelectorAll('article .submit,.choice,.create')) b.disabled = true;
  const target = $('#' + line);
  target.querySelector('.submit').textContent = 'Enviando…';
  await update({vote:{line, choice}});
  if (offline) $('#message').scrollIntoView({block:'center'});
}
function go(index) {
  confirmed = null;
  page = index;
  render();
  $('.tools').scrollIntoView({block:'start'});
}
function bind(name, action) {
  const buttons = document.querySelectorAll(`#${name} button`);
  buttons.forEach((b,i) => b.onclick = () => {
    buttons.forEach(x => x.setAttribute('aria-pressed', x === b));
    action(i);
    render();
  });
}
$('#rules').onclick = () => $('dialog').showModal();
$('#prev').onclick = () => go(page-1);
$('#next').onclick = () => go(page+1);
$('#page').onchange = e => go(Number(e.target.value));
$('#search').oninput = () => { page = 0; confirmed = null; render(); };
bind('filter', i => { filter = i; confirmed = null; page = 0; });
bind('side', i => { side = i; });
get('catalogo.json').then(lines => {
  catalog = lines;
  if (catalog.some(l => l[0] === linkedLine)) {
    $('#order').textContent = 'Después de la línea compartida aparecen las que no has votado, de menos a más votos.';
  }
  refresh();
  setInterval(() => {if (!document.hidden && !busy) update();}, 90000);
}).catch(() => notice('No pudimos cargar el catálogo. Recarga la página para volver a intentarlo.'));
