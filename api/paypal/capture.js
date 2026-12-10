// Captures an approved PayPal order and writes the unlock row only after amount, currency and custom_id check out.
const { ip, sameOrigin, over } = require('../_guard');
const P = require('./_pp');
module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST only' });
  if (!sameOrigin(req)) return res.status(403).json({ error: 'forbidden' });
  if (!P.on()) return res.status(503).json({ error: 'not_configured' });
  if (over('pc:' + ip(req), 30, 10 * 60 * 1000)) return res.status(429).json({ error: 'slow_down' });
  let b = req.body; if (typeof b === 'string') { try { b = JSON.parse(b) } catch (e) { b = {} } }
  b = b || {};
  const id = String(b.id || '').slice(0, 64), c = String(b.c || ''), n = Number(b.n);
  const uid = P.sub((req.headers.authorization || '').replace(/^Bearer\s+/i, ''));
  if (!uid) return res.status(401).json({ error: 'auth' });
  if (!/^[A-Z0-9]{8,32}$/i.test(id) || !P.valid(c, n)) return res.status(400).json({ error: 'bad_input' });
  try {
    const t = await P.token();
    const r = await fetch(P.base() + '/v2/checkout/orders/' + encodeURIComponent(id) + '/capture', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + t, 'Content-Type': 'application/json', 'PayPal-Request-Id': 'hsk-cap-' + id },
      body: '{}', signal: AbortSignal.timeout(15000)
    });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) return res.status(502).json({ error: 'paypal', detail: String(d.name || r.status).slice(0, 60) });
    const unit = (d.purchase_units || [])[0] || {};
    const cap = ((unit.payments || {}).captures || [])[0] || {};
    const amount = cap.amount || {};
    const ok = String(d.status) === 'COMPLETED' && String(cap.status || d.status) === 'COMPLETED'
      && String(amount.value) === P.price() && String(amount.currency_code) === 'USD'
      && String(unit.custom_id || '') === P.cid(uid, c, n);
    if (!ok) return res.status(409).json({ error: 'mismatch' });
    await P.grant(uid, c, n);
    return res.status(200).json({ ok: true, c, n });
  } catch (e) { return res.status(503).json({ error: 'unavailable' }); }
};
