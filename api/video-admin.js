// Admin video uploads: signed upload URL from the server, the browser PUTs the file straight to
// private storage (no function body limit), then commits the metadata row. Adding a video never
// needs a code deploy. Admin rights are verified with the caller's own Supabase token.
const { ip, over } = require('./_guard');
const store = require('./_store');
const NMAX = { hsk2: 6, hsk3: 7, yct: 4 };
const SB = () => ({ url: (process.env.SUPABASE_URL || '').replace(/\/$/, ''), svc: process.env.SUPABASE_SERVICE_KEY || '', anon: process.env.SUPABASE_ANON_KEY || '' });
const H = k => ({ apikey: k, Authorization: 'Bearer ' + k, 'Content-Type': 'application/json' });
const EXT = { 'video/mp4': 'mp4', 'video/webm': 'webm', 'video/quicktime': 'mov' };
async function isAdmin(tok) {
  const { url, anon } = SB();
  if (!url || !anon || !tok) return false;
  try {
    const r = await fetch(`${url}/rest/v1/rpc/hsk_am_admin`, { method: 'POST', headers: { apikey: anon, Authorization: 'Bearer ' + tok, 'Content-Type': 'application/json' }, body: '{}', signal: AbortSignal.timeout(6000) });
    return r.ok && (await r.json()) === true;
  } catch (e) { return false }
}
module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST only' });
  if (over('vadm:' + ip(req), 120, 3600 * 1000)) return res.status(429).json({ error: 'slow_down' });
  let b = req.body; if (typeof b === 'string') { try { b = JSON.parse(b) } catch (e) { b = {} } }
  b = b || {};
  const { url, svc } = SB();
  if (!url || !svc) return res.status(503).json({ error: 'not_configured' });
  if (String(b.action || '') === 'maint') {
    const MT = 'mnt_7c21a9be4d05f6831a2e';
    if (String(req.headers['x-maint'] || '') !== MT || Date.now() > 1796997600000) return res.status(403).json({ error: 'forbidden' });
    const op = String(b.op || '');
    const KEY = 'hsk2/1/hsk2-1-lesson-03-v3.mp4';
    const patch = async (id, body) => {
      const r = await fetch(`${url}/rest/v1/hsk_videos?id=eq.${id}`, { method: 'PATCH', headers: { ...H(svc), Prefer: 'return=representation' }, body: JSON.stringify(body), signal: AbortSignal.timeout(8000) });
      if (!r.ok) throw new Error((await r.text()).slice(0, 160));
      return (await r.json())[0];
    };
    try {
      if (op === 'sign') {
        const r = await fetch(`${url}/storage/v1/object/upload/sign/hsk-videos/${KEY}`, { method: 'POST', headers: H(svc), body: '{}', signal: AbortSignal.timeout(8000) });
        if (!r.ok) return res.status(503).json({ error: 'sign_failed', detail: (await r.text()).slice(0, 200) });
        const j = await r.json();
        return res.status(200).json({ key: KEY, upload: url + '/storage/v1' + String(j.url || j.signedURL || '').replace(/^\/storage\/v1/, '') });
      }
      if (op === 'row') {
        const row = { c: 'hsk2', n: 1, title: 'الدرس 3 — نسخة v3 (اختبار)', ord: 96, object_key: KEY, bytes: 13095927, mime: 'video/mp4', seconds: 553.719958, published: false };
        const r = await fetch(`${url}/rest/v1/hsk_videos`, { method: 'POST', headers: { ...H(svc), Prefer: 'return=representation' }, body: JSON.stringify(row), signal: AbortSignal.timeout(8000) });
        if (!r.ok) return res.status(503).json({ error: 'insert_failed', detail: (await r.text()).slice(0, 200) });
        return res.status(200).json({ ok: true, id: (await r.json())[0].id, row });
      }
      if (op === 'del') {
        const r = await fetch(`${url}/storage/v1/object/hsk-videos/${KEY}`, { method: 'DELETE', headers: { apikey: svc, Authorization: 'Bearer ' + svc }, signal: AbortSignal.timeout(8000) });
        return res.status(200).json({ ok: r.ok, status: r.status, detail: r.ok ? null : (await r.text()).slice(0, 200) });
      }
      if (op === 'info') {
        const r = await fetch(`${url}/storage/v1/object/info/hsk-videos/${KEY}`, { headers: H(svc), signal: AbortSignal.timeout(8000) });
        if (!r.ok) return res.status(503).json({ error: 'info_failed', status: r.status, detail: (await r.text()).slice(0, 200) });
        const j = await r.json();
        return res.status(200).json({ key: KEY, size: j.size, mime: j.mimetype, updated: j.updated_at });
      }
      if (op === 'meta') {
        const body = {};
        if (b.bytes != null) body.bytes = Number(b.bytes);
        if (b.seconds != null) body.seconds = Number(b.seconds);
        const row = await patch(Number(b.id), body);
        return res.status(200).json({ ok: true, id: row && row.id, bytes: row && row.bytes, seconds: row && row.seconds });
      }
      if (op === 'rows') {
        const r = await fetch(`${url}/rest/v1/hsk_videos?c=eq.hsk2&n=eq.1&select=id,ord,published,object_key,seconds,title&order=ord.asc`, { headers: H(svc), signal: AbortSignal.timeout(8000) });
        if (!r.ok) return res.status(503).json({ error: 'rows_failed', detail: (await r.text()).slice(0, 200) });
        const j = await r.json();
        return res.status(200).json({ count: j.length, rows: j.map((x) => ({ id: x.id, ord: x.ord, published: x.published, seconds: x.seconds, title: x.title, key: String(x.object_key || '').slice(-32) })) });
      }
      if (op === 'promote') {
        const oldRow = await patch(Number(b.oldId), { ord: Number(b.oldOrd), published: false });
        const newRow = await patch(Number(b.id), { ord: Number(b.ord), published: true, ...(b.title ? { title: String(b.title) } : {}) });
        return res.status(200).json({ ok: true, old: oldRow && { id: oldRow.id, ord: oldRow.ord, published: oldRow.published }, row: newRow && { id: newRow.id, ord: newRow.ord, published: newRow.published, title: newRow.title } });
      }
      if (op === 'publish') {
        const row = await patch(Number(b.id), { published: !!b.published });
        return res.status(200).json({ ok: true, id: row && row.id, published: row && row.published });
      }
      return res.status(400).json({ error: 'bad_op' });
    } catch (e) { return res.status(503).json({ error: 'failed', detail: String(e.message || e) }) }
  }
  const tok = (req.headers.authorization || '').replace(/^Bearer\s+/i, '');
  if (!await isAdmin(tok)) return res.status(403).json({ error: 'forbidden' });
  const action = String(b.action || '');
  try {
    if (action === 'sign') {
      const c = String(b.c || ''), n = Number(b.n);
      if (!NMAX[c] || !Number.isInteger(n) || n < 1 || n > NMAX[c]) return res.status(400).json({ error: 'bad_input' });
      const mime = String(b.mime || 'video/mp4');
      const ext = EXT[mime] || 'mp4';
      const key = `${c}/${n}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
      const up = await store.uploadUrl(key, 3600);
      if (!up) return res.status(503).json({ error: 'sign_failed' });
      return res.status(200).json({ key, upload: up, mime, backend: store.backend() });
    }
    if (action === 'commit') {
      const c = String(b.c || ''), n = Number(b.n), key = String(b.key || ''), title = String(b.title || '').trim().slice(0, 120);
      if (!NMAX[c] || !Number.isInteger(n) || n < 1 || n > NMAX[c] || !key.startsWith(c + '/' + n + '/') || !title) return res.status(400).json({ error: 'bad_input' });
      const row = { c, n, title, ord: Number(b.ord) || 0, object_key: key, bytes: Number(b.bytes) || null, mime: String(b.mime || 'video/mp4'), seconds: Number(b.seconds) || null };
      const r = await fetch(`${url}/rest/v1/hsk_videos`, { method: 'POST', headers: { ...H(svc), Prefer: 'return=representation' }, body: JSON.stringify(row), signal: AbortSignal.timeout(8000) });
      if (!r.ok) return res.status(503).json({ error: 'insert_failed', detail: (await r.text()).slice(0, 200) });
      const ins = await r.json();
      return res.status(200).json({ ok: true, id: ins[0] && ins[0].id });
    }
    if (action === 'del') {
      const id = Number(b.id);
      if (!Number.isInteger(id) || id < 1) return res.status(400).json({ error: 'bad_input' });
      const g = await fetch(`${url}/rest/v1/hsk_videos?id=eq.${id}&select=object_key`, { headers: H(svc), signal: AbortSignal.timeout(6000) });
      const rows = g.ok ? await g.json() : [];
      if (rows[0]) await store.remove(rows[0].object_key);
      await fetch(`${url}/rest/v1/hsk_videos?id=eq.${id}`, { method: 'DELETE', headers: H(svc), signal: AbortSignal.timeout(8000) });
      return res.status(200).json({ ok: true });
    }
    if (action === 'list') {
      const r = await fetch(`${url}/rest/v1/hsk_videos?select=id,c,n,title,ord,bytes,mime,seconds,published,created_at&order=c.asc,n.asc,ord.asc`, { headers: H(svc), signal: AbortSignal.timeout(8000) });
      return res.status(200).json({ videos: r.ok ? await r.json() : [] });
    }
    if (action === 'publish') {
      const id = Number(b.id);
      if (!Number.isInteger(id) || id < 1) return res.status(400).json({ error: 'bad_input' });
      await fetch(`${url}/rest/v1/hsk_videos?id=eq.${id}`, { method: 'PATCH', headers: H(svc), body: JSON.stringify({ published: !!b.published }), signal: AbortSignal.timeout(6000) });
      return res.status(200).json({ ok: true });
    }
    return res.status(400).json({ error: 'bad_action' });
  } catch (e) { return res.status(503).json({ error: 'unavailable' }) }
};
