// Hard paywall: paid level content is delivered only after the server verifies an unlock.
// Proof is either (a) a manual-payment code (same HMAC as /api/unlock) or (b) a Supabase login whose
// account has an unlock row for this level (or is the admin). Nothing paid is in the public site files.
const crypto = require('crypto');
const { ip, sameOrigin, over } = require('./_guard');
const { codeFor } = require('./unlock');
const DATA = require('./_data');
const NMAX = { hsk2: 6, hsk3: 7, yct: 4 };
const norm = s => String(s || '').toUpperCase().replace(/[^0-9A-Z]/g, '').replace(/O/g, '0').replace(/[IL]/g, '1');
const SB = () => ({ url: (process.env.SUPABASE_URL || '').replace(/\/$/, ''), key: process.env.SUPABASE_ANON_KEY || '' });
function sub(tok) { try { const p = JSON.parse(Buffer.from(tok.split('.')[1], 'base64url').toString()); return /^[0-9a-f-]{36}$/i.test(p.sub || '') ? p.sub : null } catch (e) { return null } }
async function viaAccount(tok, c, n) {
  const { url, key } = SB(); const id = sub(tok);
  if (!url || !key || !id) return false;
  const H = { apikey: key, Authorization: 'Bearer ' + tok, 'Content-Type': 'application/json' };
  const sig = AbortSignal.timeout(6000);
  // PostgREST validates the token itself; a forged token is rejected there.
  const r = await fetch(`${url}/rest/v1/hsk_unlocks?select=c&user_id=eq.${id}&c=eq.${c}&n=eq.${n}&limit=1`, { headers: H, signal: sig });
  if (!r.ok) return false;
  if ((await r.json()).length) return true;
  const a = await fetch(`${url}/rest/v1/rpc/hsk_am_admin`, { method: 'POST', headers: H, body: '{}', signal: AbortSignal.timeout(6000) });
  return a.ok && (await a.json()) === true;
}
function viaCode(c, n, phone, code) {
  const secret = process.env.UNLOCK_SECRET;
  phone = String(phone || '').replace(/\D/g, '');
  if (!secret || secret.length < 32 || phone.length < 8 || phone.length > 15 || !code) return false;
  const want = Buffer.from(norm(codeFor(secret, c, n, phone))), got = Buffer.from(norm(code));
  return want.length === got.length && crypto.timingSafeEqual(want, got);
}
module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST only' });
  if (!sameOrigin(req)) return res.status(403).json({ error: 'forbidden' });
  const who = ip(req);
  if (over('lv:' + who, 120, 3600 * 1000)) return res.status(429).json({ error: 'slow_down' });
  let b = req.body; if (typeof b === 'string') { try { b = JSON.parse(b) } catch (e) { b = {} } }
  b = b || {};
  const c = String(b.c || ''), n = Number(b.n);
  if (!NMAX[c] || !Number.isInteger(n) || n < 2 || n > NMAX[c]) return res.status(400).json({ error: 'bad_input' });
  let ok = false;
  try {
    const tok = (req.headers.authorization || '').replace(/^Bearer\s+/i, '');
    if (tok) ok = await viaAccount(tok, c, n);
    if (!ok && b.code) ok = viaCode(c, n, b.phone, b.code);
  } catch (e) { return res.status(503).json({ error: 'unavailable' }) }
  if (!ok) { if (over('lf:' + who, 20, 10 * 60 * 1000)) return res.status(429).json({ error: 'slow_down' }); return res.status(403).json({ error: 'locked' }) }
  const f = DATA[c + n];
  if (!f) return res.status(404).json({ error: 'none' });
  return res.status(200).json(f());
};
