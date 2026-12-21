'use strict';
const $ = selector => document.querySelector(selector);
const local = ['127.0.0.1', 'localhost', '[::1]'].includes(location.hostname);
const api = (local ? 'http://127.0.0.1:8953' : 'https://ex-api.luisvent.com') + '/v1/votes';
const key = 'exv_shiny_v1';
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
const pending = new Map(), current = new Map(), expanded = new Set(), denied = new Set();
const cache = new Map();
let catalog = [], state = {open:false, lines:{}}, page = 0, filter = 0, side = 0;
let loading = true, offline = false, busy = false, generation = 0, request = 0, confirmed;
const norm = text => text.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
const voted = id => state.lines[id]?.choice != null;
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
  const res = await fetch(url, {signal:AbortSignal.timeout(15000)});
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
function draw(data, member, choice, small) {
  const [sprite, palette] = data.drawings[member][side][choice];
  const [width, height, runs] = data.art[sprite];
  const canvas = node('canvas', '');
  canvas.setAttribute('aria-hidden', 'true');
  canvas.width = width;
  canvas.height = height;
  const scale = small ? 38 / Math.max(width, height, 45) : Math.min(2.6, 109 / Math.max(width, height));
  canvas.style.width = Math.round(width * scale) + 'px';
  const context = canvas.getContext('2d');
  const image = context.createImageData(width, height);
  const colors = palette.map((color, i) => [0, 5, 10].map(s => Math.round((color >> s & 31) * 255 / 31)).concat(i ? 255 : 0));
  let offset = 0;
  for (const ch of atob(runs)) {
    const byte = ch.charCodeAt(0);
    for (let k = 0; k <= (byte >> 4); k++) {
      image.data.set(colors[byte & 15], offset);
      offset += 4;
    }
  }
  context.putImageData(image, 0, 0);
  return canvas;
}
function card(article, line, data, match) {
  const [id, , members] = line;
  const info = state.lines[id], winner = info?.winner ?? 0;
  const choice = info?.choice ?? pending.get(id);
  const selected = current.get(id) ?? match;
  const locked = voted(id) || !state.open || denied.has(id) || !voter;
  const head = node('div', 'head');
  const [number, name] = members[selected];
  const title = node('h2', '', name);
  title.prepend(node('span', 'number', '#' + String(number).padStart(4, '0')));
  const leader = node('div', 'winner');
  leader.innerHTML = '<svg viewBox="0 0 20 16" aria-hidden="true"><path d="M0 2h2v2h2v2h2V4h2V2h1V0h2v2h1v2h2v2h2V4h2V2h2v4h-1v3h-1v3H2V9H1V6H0zm2 12h16v2H2z"/></svg>';
  leader.append(loading ? 'Consultando votos…' : info ? `${state.open || offline ? 'Va ganando' : 'Ganador'}: ${data.names[winner]} · ${info.percent} %` : 'Oficial · 0 % · Sin votos');
  head.append(title, leader);
  const strip = node('div', 'members');
  const seen = new Set();
  const other = [];
  const refresh = selector => {
    card(article, line, data, match);
    article.querySelector(selector)?.focus({preventScroll:true});
  };
  members.forEach(([dex, label], i) => {
    const extra = seen.has(dex);
    seen.add(dex);
    if (extra) other.push(i);
    if (extra && selected !== i && !expanded.has(id)) return;
    const member = button('member', label, () => {
      current.set(id, i);
      refresh('.member[aria-pressed=true]');
    }, selected === i);
    member.prepend(draw(data, i, winner, true));
    strip.append(member);
  });
  if (other.length) {
    const more = button('extra', expanded.has(id) ? 'Menos formas' : `+${other.length} ${other.length === 1 ? 'forma' : 'formas'}`, () => {
      if (expanded.has(id)) expanded.delete(id); else expanded.add(id);
      refresh('.extra');
    });
    more.setAttribute('aria-expanded', expanded.has(id));
    strip.append(more);
  }
  const grid = node('div', 'choices');
  const total = info?.counts?.reduce((a,b) => a+b);
  data.names.forEach((label, i) => {
    const option = button('choice' + (choice === i ? ' selected' : ''), null, () => {
      pending.set(id, i);
      refresh('.selected');
    }, choice === i);
    option.disabled = locked || busy;
    const box = node('span', 'drawing');
    box.append(draw(data, selected, i, false));
    option.append(box, node('span', 'label', label));
    if (voted(id)) {
      const count = info.counts[i], percent = pct(count, total);
      const result = node('span', 'answer');
      result.append(node('span', '', count === 1 ? '1 voto' : `${count} votos`), node('b', '', percent + ' %'));
      const bar = node('span', 'bar'), fill = node('i', '');
      fill.style.width = percent + '%';
      bar.append(fill);
      option.append(result, bar);
    } else if (!locked) option.append(node('span','radio'));
    grid.append(option);
  });
  const actions = node('div', 'actions');
  if (voted(id)) {
    actions.append(node('span', 'voted', '✓ Tu voto: ' + data.names[choice]), node('span', '', total === 1 ? '1 voto en total' : `${total} votos en total`));
  } else if (denied.has(id)) {
    actions.textContent = 'Ya se registró un voto para esta línea desde tu red.';
  } else if (!locked) {
    const submit = button('submit', busy ? 'Enviando…' : 'Votar', () => cast(id, choice));
    submit.disabled = choice == null || busy;
    actions.append(node('span', '', choice == null ? 'Elige un diseño para toda la línea.' : `Tu elección: ${data.names[choice]} · No podrás cambiarla.`), submit);
  }
  article.replaceChildren(head, strip, grid);
  if (actions.childNodes.length) article.append(actions);
}
function notice(text) {
  $('#message').textContent = text;
}
function render() {
  const serial = ++generation;
  const query = norm($('#search').value).replace(/^#/, '');
  const numeric = /^\d+$/.test(query);
  const shown = [];
  for (const line of catalog) {
    if (filter && (filter === 2) !== voted(line[0]) && line[0] !== confirmed) continue;
    const index = line[2].findIndex(([d,n,a]) => numeric ? d === Number(query) : norm(n + ' ' + a).includes(query));
    if (index >= 0) shown.push([line, index]);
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
        card(article, line, data[line[0]], match);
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
async function update(vote) {
  const serial = ++request;
  const headers = voter ? {'X-Voter-ID':voter} : {};
  const options = {headers, cache:'no-store', signal:AbortSignal.timeout(12000)};
  if (vote) {
    options.method = 'POST';
    options.body = JSON.stringify(vote);
    headers['Content-Type'] = 'application/json';
  }
  try {
    const res = await fetch(api, options);
    const next = await res.json();
    if (serial !== request) return;
    if (res.status === 403 && next.error === 'closed') {
      state.open = false;
    } else if (res.ok || res.status === 409) {
      state = next;
      if (vote) {
        pending.delete(vote.line);
        if (!voted(vote.line)) denied.add(vote.line);
        else if (filter === 1) confirmed = vote.line;
      }
    } else throw Error();
    offline = false;
    notice(!state.open ? 'La votación está cerrada.' : !voter ? 'Permite las cookies o el almacenamiento local para votar.' : '');
  } catch {
    if (serial !== request) return;
    offline = true;
    state.open = false;
    if (loading) {
      try {
        const {lines} = await get('votes.json');
        for (const [id, {winner,counts}] of Object.entries(lines)) {
          state.lines[id] = {winner, percent:pct(counts[winner], counts.reduce((a,b) => a+b))};
        }
      } catch {}
    }
    notice(vote ? 'No pudimos confirmar tu voto. Actualiza para comprobarlo.' : 'Sin conexión con la votación. Los resultados pueden estar desactualizados.');
    $('#message').append(' ', button('retry', 'Actualizar', () => update()));
  }
  loading = false;
  busy = false;
  render();
}
async function cast(line, choice) {
  if (busy || voted(line) || choice == null) return;
  busy = true;
  for (const b of document.querySelectorAll('article .submit,.choice')) b.disabled = true;
  const target = $('#' + line);
  target.querySelector('.submit').textContent = 'Enviando…';
  await update({line, choice});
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
$('#search').oninput = () => { page = 0; confirmed = null; current.clear(); render(); };
bind('filter', i => { filter = i; confirmed = null; page = 0; });
bind('side', i => { side = i; });
get('catalogo.json').then(lines => {
  catalog = lines;
  render();
  update();
  setInterval(() => {if (!document.hidden && !busy) update();}, 90000);
}).catch(() => notice('No pudimos cargar el catálogo. Recarga la página para volver a intentarlo.'));
