// PayPal orders v2 helpers. Credentials come from env only (PAYPAL_CLIENT_ID, PAYPAL_CLIENT_SECRET,
// PAYPAL_ENV = live|sandbox, PAYPAL_WEBHOOK_ID). The price is fixed here and never sent by the browser.
const LEVELS = { hsk2: 6, hsk3: 7, yct: 4 };
const USD = '10.00';
const base = () => (String(process.env.PAYPAL_ENV || 'live').toLowerCase() === 'sandbox' ? 'https://api-m.sandbox.paypal.com' : 'https://api-m.paypal.com');
const conf = () => ({ id: process.env.PAYPAL_CLIENT_ID || '', secret: process.env.PAYPAL_CLIENT_SECRET || '', hook: process.env.PAYPAL_WEBHOOK_ID || '' });
const on = () => { const c = conf(); return !!(c.id && c.secret); };
const price = () => USD;
const valid = (c, n) => !!LEVELS[c] && Number.isInteger(n) && n >= 2 && n <= LEVELS[c];
const cid = (uid, c, n) => uid + '|' + c + '|' + n;
function parse(s) { const p = String(s || '').split('|'); if (p.length !== 3) return null; const n = Number(p[2]); return valid(p[1], n) && /^[0-9a-f-]{36}$/i.test(p[0]) ? { uid: p[0], c: p[1], n } : null; }
function sub(tok) { try { const p = JSON.parse(Buffer.from(String(tok).split('.')[1], 'base64url').toString()); return /^[0-9a-f-]{36}$/i.test(p.sub || '') ? p.sub : null } catch (e) { return null } }
let cache = { tok: '', exp: 0 };
async function token() {
  const c = conf();
  if (!c.id || !c.secret) throw new Error('cfg');
  if (cache.tok && Date.now() < cache.exp) return cache.tok;
  const r = await fetch(base() + '/v1/oauth2/token', {
    method: 'POST',
    headers: { Authorization: 'Basic ' + Buffer.from(c.id + ':' + c.secret).toString('base64'), 'Content-Type': 'application/x-www-form-urlencoded' },
    body: 'grant_type=client_credentials', signal: AbortSignal.timeout(8000)
  });
  if (!r.ok) throw new Error('auth ' + r.status);
  const d = await r.json();
  cache = { tok: d.access_token, exp: Date.now() + Math.max(60, (d.expires_in || 300) - 60) * 1000 };
  return cache.tok;
}
function sb() { const url = (process.env.SUPABASE_URL || '').replace(/\/$/, ''), key = process.env.SUPABASE_SERVICE_KEY; return url && key ? { url, key } : null; }
async function granted(uid, c, n) {
  const s = sb(); if (!s) throw new Error('cfg');
  const q = `/rest/v1/hsk_unlocks?select=c&user_id=eq.${uid}&c=eq.${c}&n=eq.${n}&limit=1`;
  const r = await fetch(s.url + q, { headers: { apikey: s.key, Authorization: 'Bearer ' + s.key }, signal: AbortSignal.timeout(6000) });
  if (!r.ok) throw new Error('db ' + r.status);
  return (await r.json()).length > 0;
}
async function grant(uid, c, n) {
  const s = sb(); if (!s) throw new Error('cfg');
  if (await granted(uid, c, n)) return true;
  const r = await fetch(s.url + '/rest/v1/hsk_unlocks', {
    method: 'POST',
    headers: { apikey: s.key, Authorization: 'Bearer ' + s.key, 'Content-Type': 'application/json', Prefer: 'return=minimal' },
    body: JSON.stringify({ user_id: uid, c, n }), signal: AbortSignal.timeout(6000)
  });
  if (!r.ok) throw new Error('db ' + r.status);
  return true;
}
module.exports = { base, conf, on, price, valid, cid, parse, sub, token, grant, granted };
