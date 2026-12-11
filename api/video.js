// Level video playback. Level 1 is free. Levels 2+ need an account whose level is activated
// (checked here with the user's own token, like the paid word data) or the admin.
// Returns a short-lived signed URL; the storage bucket is private so no URL is public or guessable.
const { ip, over } = require('./_guard');
const store = require('./_store');
const NMAX = { hsk2: 6, hsk3: 7, yct: 4 };
const SB = () => ({ url: (process.env.SUPABASE_URL || '').replace(/\/$/, ''), svc: process.env.SUPABASE_SERVICE_KEY || '', anon: process.env.SUPABASE_ANON_KEY || '' });
const H = k => ({ apikey: k, Authorization: 'Bearer ' + k, 'Content-Type': 'application/json' });
function sub(tok) { try { const p = JSON.parse(Buffer.from(tok.split('.')[1], 'base64url').toString()); return /^[0-9a-f-]{36}$/i.test(p.sub || '') ? p.sub : null } catch (e) { return null } }
async function entitled(tok, c, n) {
  const { url, anon } = SB();
  const id = sub(tok);
  if (!url || !anon || !id) return false;
  const h = { apikey: anon, Authorization: 'Bearer ' + tok, 'Content-Type': 'application/json' };
  const r = await fetch(`${url}/rest/v1/hsk_unlocks?select=c&user_id=eq.${id}&c=eq.${c}&n=eq.${n}&limit=1`, { headers: h, signal: AbortSignal.timeout(6000) });
  if (r.ok && (await r.json()).length) return true;
  const a = await fetch(`${url}/rest/v1/rpc/hsk_am_admin`, { method: 'POST', headers: h, body: '{}', signal: AbortSignal.timeout(6000) });
  return a.ok && (await a.json()) === true;
}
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
  const u = new URL(req.url, 'http://x');
  const id = Number(u.searchParams.get('id'));
  if (!Number.isInteger(id) || id < 1) return res.status(400).json({ error: 'bad_input' });
  const { url, svc } = SB();
  if (!url || !svc) return res.status(503).json({ error: 'not_configured' });
  if (over('vid:' + ip(req), 300, 3600 * 1000)) return res.status(429).json({ error: 'slow_down' });
  let v = null;
  try {
    const r = await fetch(`${url}/rest/v1/hsk_videos?id=eq.${id}&select=id,c,n,object_key,published&limit=1`, { headers: H(svc), signal: AbortSignal.timeout(6000) });
    v = r.ok ? (await r.json())[0] : null;
  } catch (e) { return res.status(503).json({ error: 'unavailable' }) }
  const tok0 = (req.headers.authorization || '').replace(/^Bearer\s+/i, '');
  if (!v || !NMAX[v.c]) return res.status(404).json({ error: 'none' });
  // An unpublished row is a preview: invisible to students and to the lesson list, reachable only
  // by an admin token. Students and anonymous callers get the same 404 as an unknown id.
  if (!v.published && !await isAdmin(tok0)) return res.status(404).json({ error: 'none' });
  let ok = v.n === 1;
  if (!ok) {
    const tok = (req.headers.authorization || '').replace(/^Bearer\s+/i, '');
    if (tok) { try { ok = await entitled(tok, v.c, v.n) } catch (e) { ok = false } }
  }
  if (!ok) return res.status(403).json({ error: 'locked' });
  try {
    const full = await store.playUrlFor(v.object_key, 3600);
    if (!full) return res.status(503).json({ error: 'unavailable' });
    if (u.searchParams.get('json') === '1') {
      // A lesson video carries its own practice config: the object key names the lesson and the
      // player fetches /practice/<course>-<level>-<nn>.json. If that file is missing the player
      // says so in the console and shows no practice card, so a lesson never plays with stops
      // that silently cannot fire.
      const m = /-lesson-(\d+)(?:-v(\d+))?\.mp4$/.exec(String(v.object_key || ''));
      const practice = m ? '/practice/' + v.c + '-' + v.n + '-' + m[1] + (m[2] ? '-v' + m[2] : '') + '.json' : null;
      return res.status(200).json({ url: full, ...(practice ? { practice } : {}) });
    }
    res.setHeader('Location', full);
    return res.status(302).end();
  } catch (e) { return res.status(503).json({ error: 'unavailable' }) }
};
