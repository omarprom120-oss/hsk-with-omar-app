// Creates a PayPal order for one paid level. The amount comes from _pp.js, never from the request.
const { ip, sameOrigin, over } = require('../_guard');
const P = require('./_pp');
module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST only' });
  if (!sameOrigin(req)) return res.status(403).json({ error: 'forbidden' });
  if (!P.on()) return res.status(503).json({ error: 'not_configured' });
  if (over('pp:' + ip(req), 20, 10 * 60 * 1000)) return res.status(429).json({ error: 'slow_down' });
  let b = req.body; if (typeof b === 'string') { try { b = JSON.parse(b) } catch (e) { b = {} } }
  b = b || {};
  const c = String(b.c || ''), n = Number(b.n);
  const uid = P.sub((req.headers.authorization || '').replace(/^Bearer\s+/i, ''));
  if (!uid) return res.status(401).json({ error: 'auth' });
  if (!P.valid(c, n)) return res.status(400).json({ error: 'bad_input' });
  try {
    const t = await P.token();
    const origin = 'https://' + (req.headers.host || 'hsk-with-omar-app.vercel.app');
    const r = await fetch(P.base() + '/v2/checkout/orders', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + t, 'Content-Type': 'application/json', 'PayPal-Request-Id': 'hsk-' + uid + '-' + c + '-' + n + '-' + Date.now().toString(36) },
      body: JSON.stringify({
        intent: 'CAPTURE',
        purchase_units: [{ amount: { currency_code: 'USD', value: P.price() }, custom_id: P.cid(uid, c, n), description: ('HSK ' + c + ' ' + n).slice(0, 127) }],
        application_context: { brand_name: 'HSK with Omar', user_action: 'PAY_NOW', shipping_preference: 'NO_SHIPPING', return_url: origin + '/#/pay/' + c + '/' + n + '?pp=1', cancel_url: origin + '/#/pay/' + c + '/' + n }
      }),
      signal: AbortSignal.timeout(12000)
    });
    const d = await r.json().catch(() => ({}));
    if (!r.ok || !d.id) return res.status(502).json({ error: 'paypal', detail: String(d.name || r.status).slice(0, 60) });
    return res.status(200).json({ id: d.id });
  } catch (e) { return res.status(503).json({ error: 'unavailable' }); }
};
