// Verifies a manual-payment activation code. Codes are HMAC-SHA256 (keyed with env UNLOCK_SECRET) so they cannot be forged from the public site code.
const crypto = require('crypto');
const { ip, sameOrigin, over } = require('./_guard');
const CUR = { hsk2: 6, hsk3: 7, yct: 4 };
const ALPHA = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
function b32(buf, n) { let bits = '', out = ''; for (const b of buf) bits += b.toString(2).padStart(8, '0'); for (let i = 0; out.length < n; i += 5) out += ALPHA[parseInt(bits.slice(i, i + 5), 2)]; return out; }
function codeFor(secret, c, n, phone) {
  const who = String(phone).replace(/\D/g, '').slice(-9);
  return b32(crypto.createHmac('sha256', secret).update(`hsk-unlock-v2|${c}|${n}|${who}`).digest(), 10);
}
const norm = s => String(s || '').toUpperCase().replace(/[^0-9A-Z]/g, '').replace(/O/g, '0').replace(/[IL]/g, '1');
module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST only' });
  if (!sameOrigin(req)) return res.status(403).json({ error: 'forbidden' });
  const secret = process.env.UNLOCK_SECRET;
  if (!secret || secret.length < 32) return res.status(503).json({ error: 'not_configured' });
  const who = ip(req);
  if (over('u:' + who, 8, 10 * 60 * 1000)) return res.status(429).json({ error: 'slow_down' });
  let b = req.body; if (typeof b === 'string') { try { b = JSON.parse(b) } catch (e) { b = {} } }
  b = b || {};
  const c = String(b.c || ''), n = Number(b.n), phone = String(b.phone || '').replace(/\D/g, '');
  if (!CUR[c] || !Number.isInteger(n) || n < 1 || n > CUR[c] || phone.length < 8 || phone.length > 15) return res.status(400).json({ error: 'bad_input' });
  if (over('p:' + phone.slice(-9), 10, 60 * 60 * 1000)) return res.status(429).json({ error: 'slow_down' });
  const want = Buffer.from(norm(codeFor(secret, c, n, phone))), got = Buffer.from(norm(b.code));
  const ok = want.length === got.length && crypto.timingSafeEqual(want, got);
  return res.status(ok ? 200 : 403).json({ ok });
};
module.exports.codeFor = codeFor;
