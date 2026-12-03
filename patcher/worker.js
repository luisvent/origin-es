/* The patcher's Worker. Reads the ROM only through slices. Nothing here leaves the device.
   The locked patch (scheme origin-es/lock/1, web/src/lockpatch.py has the byte layout): the key comes from the ROM, and the opened pieces
   live only in this Worker's memory until the patch is applied. */
importScripts('vcdiff_stream.js', 'xz_persist.js', 'sha1.umd.min.js', 'crc32.umd.min.js');
var FR = new FileReaderSync();

function slice(b, off, len) { return new Uint8Array(FR.readAsArrayBuffer(b.slice(off, off + len))); }
var LOCK = 'origin-es/lock/1', TE = new TextEncoder();
function unhex(s) { var u = new Uint8Array(s.length / 2); for (var i = 0; i < u.length; i++) u[i] = parseInt(s.substr(i * 2, 2), 16); return u; }
function hex(u) { return Array.prototype.map.call(u, function (b) { return ('0' + b.toString(16)).slice(-2); }).join(''); }
function u32(v) { var b = new Uint8Array(4); new DataView(b.buffer).setUint32(0, v); return b; }
function pause(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }

/* The key: HMAC-SHA-256 of every ROM chunk (keyed with the manifest's salt), then HKDF. Non-extractable; tested on the probe. */
async function romKey(macs, size, L, version) {
  var ikm = new Uint8Array(macs.length * 32 + 8), dv = new DataView(ikm.buffer);
  macs.forEach(function (m, i) { ikm.set(m, i * 32); });
  dv.setUint32(macs.length * 32, Math.floor(size / 4294967296)); dv.setUint32(macs.length * 32 + 4, size >>> 0);
  var hk = await crypto.subtle.importKey('raw', ikm, 'HKDF', false, ['deriveKey']);
  var key = await crypto.subtle.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt: unhex(L.salt), info: TE.encode(LOCK + '|key|' + version) },
    hk, { name: 'AES-GCM', length: 256 }, false, ['decrypt']);
  try {
    await crypto.subtle.decrypt({ name: 'AES-GCM', iv: new Uint8Array(12).fill(255), additionalData: TE.encode(LOCK + '|probe|' + version) }, key, unhex(L.probe));
  } catch (e) { return null; }
  return key;
}

/* One piece: up to three tries (the later ones skip the cache); its bytes must hash to its name. */
async function fetchPiece(url, name, size, prog) {
  for (var t = 0; ; t++) {
    try {
      var r = await fetch(url + name, t ? { cache: 'reload' } : {});
      if (!r.ok || !r.body) throw new Error('net');
      var rd = r.body.getReader(), buf = new Uint8Array(size), k = 0;
      for (;;) {
        var x = await rd.read();
        if (x.done) break;
        if (k + x.value.length > size) throw new Error('size');
        buf.set(x.value, k); k += x.value.length; prog(k);
      }
      if (k !== size || hex(new Uint8Array(await crypto.subtle.digest('SHA-256', buf)).subarray(0, 10)) + '.bin' !== name) throw new Error('bytes');
      return buf;
    } catch (e) {
      if (t >= 2) throw new Error('net');
      await pause(800 * (t + 1));
    }
  }
}

var opened = null;   /* {version, parts}: the pieces opened so far, kept across a retry, dropped when the patch is done */
async function openPieces(m) {
  var L = m.lock, n = L.pieces.length, done = 0;
  if (!opened || opened.version !== m.version) opened = { version: m.version, parts: new Array(n) };
  for (var i = 0; i < n; i++) if (opened.parts[i]) done += L.pieces[i][1];
  for (i = 0; i < n; i++) {
    if (opened.parts[i]) continue;
    var ct = await fetchPiece(m.url, L.pieces[i][0], L.pieces[i][1], function (k) { postMessage({ fetch: done + k }); });
    var len = Math.min(L.piece, L.size - i * L.piece), pt;
    try {
      pt = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: new Uint8Array([0, 0, 0, 0, 0, 0, 0, 0].concat(Array.from(u32(i)))),
        additionalData: TE.encode(LOCK + '|piece|' + m.version + '|' + i + '|' + n + '|' + len + '|' + L.size) }, m.key, ct));
    } catch (e) { throw new Error('lock'); }
    if (pt.length !== len) throw new Error('lock');
    opened.parts[i] = pt; done += L.pieces[i][1];
  }
  postMessage({ fetched: true });
  return opened.parts;
}

function readParts(parts, P, o, l) {
  var out = new Uint8Array(l), k = 0;
  while (k < l) {
    var i = Math.floor((o + k) / P), part = parts[i];
    if (!part) break;
    var off = o + k - i * P, c = Math.min(part.length - off, l - k);
    if (c <= 0) break;
    out.set(part.subarray(off, off + c), k); k += c;
  }
  return k === l ? out : out.subarray(0, k);
}

async function crc(m) {
  var base = m.base, L = m.lock, h = await hashwasm.createCRC32(), CH = L.chunk, macs = [], buf = new Uint8Array(4 + CH);
  var mk = await crypto.subtle.importKey('raw', unhex(L.salt), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  h.init();
  for (var o = 0, i = 0; o < base.size; o += CH, i++) {
    var c = slice(base, o, CH);
    h.update(c);
    buf.set(u32(i)); buf.set(c, 4);
    macs.push(new Uint8Array(await crypto.subtle.sign('HMAC', mk, buf.subarray(0, 4 + c.length))));
    if (o % (16 << 20) === 0) postMessage({ progress: o / base.size });
  }
  var sum = h.digest().toUpperCase();
  if (sum !== m.want) return postMessage({ crc: sum });   /* not the clean ROM: no key at all */
  postMessage({ crc: sum, key: await romKey(macs, base.size, L, m.version) });
}

async function openSink(sink, handle, name) {
  if (sink === 'handle') {
    var wr = await handle.createWritable();
    return { write: function (u, off) { return wr.write({ type: 'write', position: off, data: u }); }, finish: async function () { await wr.close(); return { saved: true }; } };
  }
  if (sink === 'opfs') {
    try {
      var root = await navigator.storage.getDirectory();
      var fh = await root.getFileHandle(name, { create: true });
      var ah = await fh.createSyncAccessHandle();
      ah.truncate(0);
      return { write: function (u, off) { ah.write(u, { at: off }); }, finish: async function () { ah.flush(); ah.close(); return { file: await fh.getFile() }; } };
    } catch (e) { postMessage({ fallback: true }); }   /* private windows refuse it */
  }
  var parts = [];
  return { write: function (u) { parts.push(new Blob([u])); }, finish: async function () { return { file: new Blob(parts) }; } };
}

async function patch(m) {
  var decs = null;
  var sha = await hashwasm.createSHA1();
  sha.init();
  var parts = await openPieces(m);
  var out = await openSink(m.sink, m.handle, m.opfsName);
  await VcdiffStream.apply({
    patchSize: m.lock.size,
    readPatch: async function (o, l) { return readParts(parts, m.lock.piece, o, l); },
    readSource: async function (o, l) { return slice(m.base, o, l); },
    readSourceInto: async function (o, l, dst) {
      var C = 1 << 20;
      for (var i = 0; i < l; i += C) dst.set(slice(m.base, o + i, Math.min(C, l - i)), i);
    },
    xz: async function (u, n, f) {
      if (!decs) {   /* only a patch with secondary compression needs it */
        var wasm = await (await fetch('xz.wasm')).arrayBuffer();
        decs = { 1: await XzPersist.make(wasm), 2: await XzPersist.make(wasm), 4: await XzPersist.make(wasm) };
      }
      return decs[f].next(u, n);
    },
    write: async function (u, off) { sha.update(u); await out.write(u, off); },
    onWindow: function (i) { postMessage({ progress: i.pos / m.lock.size }); }
  });
  opened = null; parts = null;   /* the plain patch is no longer needed */
  var r = await out.finish();
  r.sha1 = sha.digest();
  postMessage(r);
}

onmessage = function (ev) {
  var m = ev.data;
  (m.cmd === 'crc' ? crc(m) : patch(m)).catch(function (e) {
    var s = String(e && e.message || e);
    postMessage({ error: true, code: /checksum mismatch/.test(s) ? 'base' : s === 'net' ? 'net' : s === 'lock' ? 'lock' : 'other' });
  });
};
