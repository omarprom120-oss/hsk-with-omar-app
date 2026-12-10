// PAYMENT.CAPTURE.COMPLETED safety net for closed tabs. Every event is verified with PayPal before it is trusted.
const P = require('./_pp');
module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST only' });
  const c = P.conf();
  if (!c.hook) return res.status(503).json({ error: 'not_configured' });
  let ev = req.body;
  if (typeof ev === 'string') { try { ev = JSON.parse(ev) } catch (e) { ev = null } }
  if (!ev || typeof ev !== 'object') return res.status(400).json({ error: 'bad_body' });
  const h = req.headers;
  try {
    const t = await P.token();
    const v = await fetch(P.base() + '/v1/notifications/verify-webhook-signature', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + t, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        auth_algo: h['paypal-auth-algo'], cert_url: h['paypal-cert-url'], transmission_id: h['paypal-transmission-id'],
        transmission_sig: h['paypal-transmission-sig'], transmission_time: h['paypal-transmission-time'],
        webhook_id: c.hook, webhook_event: ev
      }),
      signal: AbortSignal.timeout(12000)
    });
    const vd = await v.json().catch(() => ({}));
    if (!v.ok || vd.verification_status !== 'SUCCESS') return res.status(400).json({ error: 'bad_signature' });
  } catch (e) { return res.status(503).json({ error: 'unavailable' }); }
  const type = String(ev.event_type || '');
  const r0 = ev.resource || {};
  const custom = r0.custom_id || ((r0.purchase_units || [])[0] || {}).custom_id || '';
  const info = P.parse(custom);
  if (type === 'PAYMENT.CAPTURE.COMPLETED' && info && String(r0.status || '') === 'COMPLETED' && String((r0.amount || {}).value || '') === P.price()) {
    try { await P.grant(info.uid, info.c, info.n); } catch (e) { return res.status(500).json({ error: 'db' }); }
  }
  return res.status(200).json({ ok: true });
};
