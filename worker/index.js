// Juarawr Shop - Cloudflare Worker + D1 (tanpa dependensi)
const SUBS = ['Makanan', 'Snack', 'Aplikasi Premium', 'Top Up Game'];
const bad = (m, s = 400) => Object.assign(new Error(m), { status: s });
const str = (v, n) => String(v ?? '').trim().slice(0, n), int = v => Math.max(0, Math.floor(+v) || 0), hexc = v => /^#[0-9a-f]{6}$/i.test(v);
const eff = p => (p.promo > 0 && p.promo < p.price ? p.promo : p.price);
const enc = new TextEncoder(), hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
const rnd = n => hex(crypto.getRandomValues(new Uint8Array(n)));
const same = (a, b) => { if (a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0; };
async function hmac(key, msg) { const k = await crypto.subtle.importKey('raw', enc.encode(key), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']); return hex(await crypto.subtle.sign('HMAC', k, enc.encode(msg))); }
async function pbk(pw, salt) { const k = await crypto.subtle.importKey('raw', enc.encode(pw), 'PBKDF2', false, ['deriveBits']); return hex(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode(salt), iterations: 30000 }, k, 256)); }

const SEED = {
  settings: { shop: 'Juarawr Shop', slogan: 'Everything You Need, All in One Place!', tagline: 'Food • Snacks • Digital • Game Top Up', wa: '', pay: 'QRIS: scan kode QRIS di bawah\nDANA / OVO / GoPay: 08xxxxxxxxxx a.n. Nama\nBCA: 0000000000 a.n. Nama', qris: '', logo: '', promo: 'Promo minggu ini: cek produk yang bertanda diskon.', theme: { primary: '#3ccb9f', accent: '#f0955a', bg: '#0d1614', card: '#151f1d', text: '#eaf2ef', radius: 20 } },
  products: [
    { id: 1, name: 'Nasi Ayam Geprek', sub: 'Makanan', desc: 'Ayam crispy sambal bawang pedas.', price: 20000, promo: 17000, stok: '', img: '', emo: '🍗' },
    { id: 2, name: 'Keripik Pisang Coklat', sub: 'Snack', desc: 'Renyah dan manis, 200 gram.', price: 15000, promo: 0, stok: 30, img: '', emo: '🍌' },
    { id: 3, name: 'Netflix Premium 1 Bulan', sub: 'Aplikasi Premium', desc: 'Akun sharing, garansi selama durasi.', price: 45000, promo: 39000, stok: '', img: '', emo: '🎬' },
    { id: 4, name: 'Diamond Mobile Legends 86', sub: 'Top Up Game', desc: 'Proses cepat, isi ID & server saat pesan.', price: 23000, promo: 0, stok: '', img: '', emo: '💎' }],
  vouchers: [{ code: 'JUARA10', kind: 'pct', val: 10, min: 20000, quota: 50, used: 0, on: true }]
};
let ready;
function init(env) {
  return ready || (ready = (async () => {
    const q = s => env.DB.prepare(s), pj = (t, k, v) => q(`INSERT OR IGNORE INTO ${t}(${k},json) VALUES(?,?)`).bind(v[k] ?? 1, JSON.stringify(v));
    await env.DB.batch([
      q('CREATE TABLE IF NOT EXISTS settings(id INTEGER PRIMARY KEY, json TEXT)'), q('CREATE TABLE IF NOT EXISTS products(id INTEGER PRIMARY KEY, json TEXT)'),
      q('CREATE TABLE IF NOT EXISTS vouchers(code TEXT PRIMARY KEY, json TEXT)'), q('CREATE TABLE IF NOT EXISTS orders(code TEXT PRIMARY KEY, date TEXT, json TEXT)'),
      q('CREATE TABLE IF NOT EXISTS meta(k TEXT PRIMARY KEY, v TEXT)'), q('CREATE TABLE IF NOT EXISTS images(name TEXT PRIMARY KEY, type TEXT, data TEXT)'), q('CREATE TABLE IF NOT EXISTS tries(ip TEXT, t INTEGER)')]);
    if (!(await q('SELECT 1 x FROM settings WHERE id=1').first()))
      await env.DB.batch([q('INSERT OR IGNORE INTO settings(id,json) VALUES(1,?)').bind(JSON.stringify(SEED.settings)), ...SEED.products.map(p => pj('products', 'id', p)), ...SEED.vouchers.map(v => pj('vouchers', 'code', v))]);
  })().catch(x => { ready = null; throw x; }));
}
const list = async (env, sql) => (await env.DB.prepare(sql).all()).results.map(r => JSON.parse(r.json));
const getSettings = async env => JSON.parse((await env.DB.prepare('SELECT json FROM settings WHERE id=1').first()).json);
const putP = (env, p) => env.DB.prepare('INSERT OR REPLACE INTO products(id,json) VALUES(?,?)').bind(p.id, JSON.stringify(p));
const putV = (env, v) => env.DB.prepare('INSERT OR REPLACE INTO vouchers(code,json) VALUES(?,?)').bind(v.code, JSON.stringify(v));
const putO = (env, o) => env.DB.prepare('INSERT OR REPLACE INTO orders(code,date,json) VALUES(?,?,?)').bind(o.code, o.date, JSON.stringify(o));
const putS = (env, s) => env.DB.prepare('UPDATE settings SET json=? WHERE id=1').bind(JSON.stringify(s));
const meta = async (env, k) => (await env.DB.prepare('SELECT v FROM meta WHERE k=?').bind(k).first())?.v;
async function secret(env) { let s = await meta(env, 'secret'); if (!s) { await env.DB.prepare('INSERT OR IGNORE INTO meta(k,v) VALUES(?,?)').bind('secret', rnd(32)).run(); s = await meta(env, 'secret'); } return s; }

async function mkTok(env) { const exp = Date.now() + 7 * 864e5; return exp + '.' + await hmac(await secret(env), '' + exp); }
const cookie = (v, age) => `jw_s=${v}; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=${age}`;
async function isAdmin(req, env) {
  const m = /(?:^|;\s*)jw_s=([^;]+)/.exec(req.headers.get('Cookie') || ''); if (!m) return false;
  const [exp, sig] = m[1].split('.'); if (!exp || !sig || +exp < Date.now()) return false;
  return same(sig, await hmac(await secret(env), exp));
}
async function throttle(env, ip) {
  const n = Date.now(); await env.DB.prepare('DELETE FROM tries WHERE t<?').bind(n - 6e5).run();
  const r = await env.DB.prepare('SELECT COUNT(*) c FROM tries WHERE ip=?').bind(ip).first(); if (r.c >= 8) throw bad('Terlalu banyak percobaan, coba lagi 10 menit lagi', 429);
  await env.DB.prepare('INSERT INTO tries(ip,t) VALUES(?,?)').bind(ip, n).run();
}
async function checkPw(env, pw) {
  const h = await meta(env, 'pw_hash');
  if (h) return same(await pbk(pw, await meta(env, 'pw_salt')), h);
  if (!env.ADMIN_PASSWORD) throw bad('ADMIN_PASSWORD belum diatur di Cloudflare', 500);
  const s = await secret(env); return same(await hmac(s, pw), await hmac(s, env.ADMIN_PASSWORD));
}

const json = (code, o, extra = {}) => new Response(JSON.stringify(o), { status: code, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', ...extra } });
async function body(req) { if (+req.headers.get('Content-Length') > 2e6) throw bad('Data terlalu besar', 413); try { return await req.json(); } catch { throw bad('JSON tidak valid'); } }
const okImg = v => !v || /^\/img\/[\w.-]+$/.test(v);

function cleanProduct(b, old = {}) {
  const name = str(b.name, 120); if (!name) throw bad('Nama produk wajib diisi');
  const img = str(b.img, 200); if (!okImg(img)) throw bad('Gambar tidak valid');
  return { id: old.id || Date.now(), name, sub: SUBS.includes(b.sub) ? b.sub : 'Makanan', desc: str(b.desc, 500), price: int(b.price), promo: int(b.promo), stok: b.stok === '' || b.stok == null ? '' : int(b.stok), img, emo: str(b.emo, 4) || '🛍️' };
}
function checkVoucher(vs, code, sub) {
  const v = vs.find(x => x.code === str(code, 30).toUpperCase());
  if (!v || !v.on) throw bad('Voucher tidak valid'); if (v.quota && v.used >= v.quota) throw bad('Kuota voucher habis'); if (sub < v.min) throw bad('Minimal belanja Rp' + v.min.toLocaleString('id-ID'));
  return { v, d: v.kind === 'pct' ? Math.round(sub * v.val / 100) : Math.min(v.val, sub) };
}
function priceItems(P, list) {
  const items = []; let sub = 0;
  for (const it of Array.isArray(list) ? list.slice(0, 50) : []) {
    const p = P.find(x => x.id === it.id), q = Math.floor(+it.q); if (!p || !(q > 0)) continue;
    if (p.stok !== '' && p.stok < q) throw bad('Stok "' + p.name + '" tidak cukup'); items.push({ p, q }); sub += eff(p) * q;
  }
  if (!items.length) throw bad('Keranjang kosong'); return { items, sub };
}
async function makeOrder(env, b) {
  const name = str(b.name, 80); if (!name) throw bad('Nama wajib diisi');
  const P = await list(env, 'SELECT json FROM products'), { items, sub } = priceItems(P, b.items); let d = 0, v = null;
  if (b.voucher) { const r = checkVoucher(await list(env, 'SELECT json FROM vouchers'), b.voucher, sub); d = r.d; v = r.v; }
  const total = sub - d, code = 'JW-' + rnd(3).toUpperCase(), pay = str(b.pay, 60), note = str(b.note, 300);
  items.forEach(({ p, q }) => { if (p.stok !== '') p.stok -= q; }); if (v) v.used++;
  const o = { code, date: new Date().toISOString(), name, total, discount: d, voucher: v ? v.code : '', pay, note, status: 'Baru', items: items.map(({ p, q }) => ({ name: p.name, q, price: eff(p) })) };
  await env.DB.batch([putO(env, o), ...items.filter(x => x.p.stok !== '').map(x => putP(env, x.p)), ...(v ? [putV(env, v)] : [])]);
  const s = await getSettings(env), rp = n => 'Rp' + n.toLocaleString('id-ID');
  const text = `Halo admin ${s.shop}, saya mau pesan:\nKode: ${code}\n` + o.items.map(i => `- ${i.name} x${i.q} = ${rp(i.price * i.q)}`).join('\n') + `\nSubtotal: ${rp(sub)}` + (v ? `\nVoucher ${v.code}: -${rp(d)}` : '') + `\nTotal: ${rp(total)}\nNama: ${name}\nPembayaran: ${pay}` + (note ? `\nCatatan: ${note}` : '');
  return { code, total, waUrl: s.wa ? 'https://wa.me/' + s.wa + '?text=' + encodeURIComponent(text) : '' };
}

async function api(req, env, p) {
  const M = req.method, ip = req.headers.get('CF-Connecting-IP') || 'x';
  if (M !== 'GET' && !/^application\/json/.test(req.headers.get('Content-Type') || '')) throw bad('Content-Type harus JSON', 415);
  if (M === 'GET' && p === '/api/store') return json(200, { settings: await getSettings(env), products: await list(env, 'SELECT json FROM products ORDER BY id') });
  if (M === 'POST' && p === '/api/voucher') { const b = await body(req), P = await list(env, 'SELECT json FROM products'), r = checkVoucher(await list(env, 'SELECT json FROM vouchers'), b.code, priceItems(P, b.items).sub); return json(200, { code: r.v.code, discount: r.d }); }
  if (M === 'POST' && p === '/api/order') return json(200, await makeOrder(env, await body(req)));
  if (M === 'POST' && p === '/api/login') {
    await throttle(env, ip); const b = await body(req); if (!(await checkPw(env, str(b.password, 200)))) throw bad('Password salah', 401);
    return json(200, { ok: true }, { 'Set-Cookie': cookie(await mkTok(env), 604800) });
  }
  if (M === 'POST' && p === '/api/logout') return json(200, { ok: true }, { 'Set-Cookie': cookie('', 0) });
  if (!p.startsWith('/api/admin/')) throw bad('Tidak ditemukan', 404);
  if (!(await isAdmin(req, env))) throw bad('Belum login', 401);
  if (M === 'GET' && p === '/api/admin/data') return json(200, { settings: await getSettings(env), products: await list(env, 'SELECT json FROM products ORDER BY id'), vouchers: await list(env, 'SELECT json FROM vouchers'), orders: await list(env, 'SELECT json FROM orders ORDER BY date DESC LIMIT 1000') });
  if (M === 'PUT' && p === '/api/admin/settings') {
    const b = await body(req), s = await getSettings(env), t = b.theme || {};
    s.shop = str(b.shop, 60) || s.shop; s.slogan = str(b.slogan, 120); s.tagline = str(b.tagline, 120); s.promo = str(b.promo, 200); s.wa = str(b.wa, 20).replace(/\D/g, '').replace(/^0/, '62'); s.pay = str(b.pay, 1000);
    for (const k of ['qris', 'logo']) { const v = str(b[k], 200); if (!okImg(v)) throw bad('Gambar tidak valid'); s[k] = v; }
    for (const k of ['primary', 'accent', 'bg', 'card', 'text']) if (hexc(t[k])) s.theme[k] = t[k];
    s.theme.radius = Math.min(28, int(t.radius)); await putS(env, s).run(); return json(200, s);
  }
  if (M === 'PUT' && p === '/api/admin/password') {
    const b = await body(req); await throttle(env, ip); if (!(await checkPw(env, str(b.old, 200)))) throw bad('Password lama salah', 401);
    const n = str(b.new, 200); if (n.length < 8) throw bad('Password baru minimal 8 karakter');
    const salt = rnd(16), st = (k, v) => env.DB.prepare('INSERT OR REPLACE INTO meta(k,v) VALUES(?,?)').bind(k, v);
    await env.DB.batch([st('pw_salt', salt), st('pw_hash', await pbk(n, salt)), st('secret', rnd(32))]);
    return json(200, { ok: true }, { 'Set-Cookie': cookie(await mkTok(env), 604800) });
  }
  if (M === 'POST' && p === '/api/admin/upload') {
    const b = await body(req), m = /^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/=]+)$/.exec(b.data || ''); if (!m) throw bad('Format gambar harus PNG/JPG/WEBP');
    if (m[2].length > 1.4e6) throw bad('Gambar terlalu besar (maks sekitar 1 MB)'); const ext = m[1] === 'jpeg' ? 'jpg' : m[1], name = rnd(8) + '.' + ext;
    await env.DB.prepare('INSERT INTO images(name,type,data) VALUES(?,?,?)').bind(name, 'image/' + m[1], m[2]).run(); return json(200, { url: '/img/' + name });
  }
  if (M === 'POST' && p === '/api/admin/products') { const o = cleanProduct(await body(req)); await putP(env, o).run(); return json(200, o); }
  if (M === 'POST' && p === '/api/admin/vouchers') {
    const b = await body(req), code = str(b.code, 30).toUpperCase().replace(/[^A-Z0-9_-]/g, ''); if (!code || !int(b.val)) throw bad('Kode dan nilai wajib diisi');
    if (await env.DB.prepare('SELECT 1 x FROM vouchers WHERE code=?').bind(code).first()) throw bad('Kode sudah ada');
    const v = { code, kind: b.kind === 'nom' ? 'nom' : 'pct', val: int(b.val), min: int(b.min), quota: int(b.quota), used: 0, on: true }; if (v.kind === 'pct' && v.val > 100) throw bad('Persen maksimal 100');
    await putV(env, v).run(); return json(200, v);
  }
  if (M === 'POST' && p === '/api/admin/orders') {
    const b = await body(req), name = str(b.name, 80); if (!name || !int(b.total)) throw bad('Nama dan total wajib diisi');
    const o = { code: 'JW-' + rnd(3).toUpperCase(), date: new Date().toISOString(), name, total: int(b.total), discount: 0, voucher: '', pay: 'Manual', note: '', status: 'Baru', items: [{ name: str(b.items, 200) || 'Pesanan manual', q: 1, price: int(b.total) }] };
    await putO(env, o).run(); return json(200, o);
  }
  const m = /^\/api\/admin\/(products|vouchers|orders)\/([^/]+)$/.exec(p);
  if (m) {
    const [, kind, raw] = m, id = decodeURIComponent(raw), key = kind === 'products' ? 'id' : 'code', tbl = kind;
    const row = await env.DB.prepare(`SELECT json FROM ${tbl} WHERE ${key}=?`).bind(kind === 'products' ? +id : id).first(); if (!row) throw bad('Data tidak ditemukan', 404);
    const cur = JSON.parse(row.json);
    if (M === 'DELETE') { await env.DB.prepare(`DELETE FROM ${tbl} WHERE ${key}=?`).bind(kind === 'products' ? +id : id).run(); return json(200, { ok: true }); }
    if (M === 'PUT') {
      const b = await body(req);
      if (kind === 'products') { const o = cleanProduct(b, cur); await putP(env, o).run(); return json(200, o); }
      if (kind === 'vouchers') { cur.on = !!b.on; await putV(env, cur).run(); return json(200, cur); }
      if (!['Baru', 'Dibayar', 'Selesai', 'Batal'].includes(b.status)) throw bad('Status tidak valid'); cur.status = b.status; await putO(env, cur).run(); return json(200, cur);
    }
  }
  throw bad('Tidak ditemukan', 404);
}

async function image(req, env, ctx, name) {
  const c = typeof caches !== 'undefined' ? caches.default : null, hit = c && await c.match(req); if (hit) return hit;
  const r = await env.DB.prepare('SELECT type,data FROM images WHERE name=?').bind(name).first(); if (!r) throw bad('Gambar tidak ditemukan', 404);
  const bin = atob(r.data), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
  const res = new Response(u, { headers: { 'Content-Type': r.type, 'Cache-Control': 'public, max-age=31536000, immutable', 'X-Content-Type-Options': 'nosniff' } });
  if (c && ctx) ctx.waitUntil(c.put(req, res.clone())); return res;
}

export default {
  async fetch(req, env, ctx) {
    try {
      const p = new URL(req.url).pathname;
      if (!p.startsWith('/api/') && !p.startsWith('/img/')) return env.ASSETS.fetch(req);
      await init(env);
      const im = /^\/img\/([\w.-]+)$/.exec(p); if (im && req.method === 'GET') return await image(req, env, ctx, im[1]);
      return await api(req, env, p);
    } catch (x) { if (!x.status) console.error(x); return json(x.status || 500, { error: x.status ? x.message : 'Terjadi kesalahan server' }); }
  }
};
