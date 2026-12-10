// Captures an approved PayPal order and writes the unlock row only after amount, currency and custom_id check out.
// Nothing here treats "not captured yet" as a failure: an order that reads back APPROVED is retried with the same
// idempotency key, and an order the payer has not approved is left pending. Only a voided or missing order, or a
// capture whose money does not match, is final. A replay after a failed unlock write returns the original capture.
const { ip, sameOrigin, over } = require('../_guard');
const P = require('./_pp');
const H = t => ({ Authorization: 'Bearer ' + t, 'Content-Type': 'application/json' });
function matches(d, uid, c, n) {
  const unit = (d.purchase_units || [])[0] || {};
  const cap = ((unit.payments || {}).captures || [])[0] || {};
  const amount = cap.amount || {};
  return String(d.status) === 'COMPLETED' && String(cap.status || d.status) === 'COMPLETED'
    && String(amount.value) === P.price() && String(amount.currency_code) === 'USD'
    && String(unit.custom_id || '') === P.cid(uid, c, n);
}
async function capture(t, id) {
  try {
    const r = await fetch(P.base() + '/v2/checkout/orders/' + encodeURIComponent(id) + '/capture', {
      method: 'POST', headers: { ...H(t), 'PayPal-Request-Id': 'hsk-cap-' + id }, body: '{}', signal: AbortSignal.timeout(15000)
    });
    return { ok: r.ok, status: r.status, d: await r.json().catch(() => ({})) };
  } catch (e) { return { ok: false, status: 0, d: {}, net: true }; }
}
async function readOrder(t, id) {
  try {
    const r = await fetch(P.base() + '/v2/checkout/orders/' + encodeURIComponent(id), { headers: H(t), signal: AbortSignal.timeout(12000) });
    return { ok: r.ok, status: r.status, d: await r.json().catch(() => ({})) };
  } catch (e) { return { ok: false, status: 0, d: {}, net: true }; }
}
async function grant(uid, c, n, res, extra) {
  try { await P.grant(uid, c, n); return res.status(200).json({ ok: true, c, n, ...extra }); }
  catch (e) { return res.status(503).json({ error: 'unavailable', captured: true, retry: true }); }
}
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
  let t;
  try { t = await P.token(); } catch (e) { return res.status(503).json({ error: 'unavailable', retry: true }); }

  // first attempt
  const a = await capture(t, id);
  if (a.ok) {
    if (matches(a.d, uid, c, n)) return grant(uid, c, n, res);
    // money taken but not for this purchase: final. Any other non-completed 200 is read back below.
    if (String(a.d.status) === 'COMPLETED') return res.status(409).json({ error: 'mismatch', final: true });
  }

  // ambiguous: ask PayPal what the order really is
  const o = await readOrder(t, id);
  if (o.status === 404) return res.status(409).json({ error: 'not_found', final: true });
  if (o.ok) {
    const st = String(o.d.status || '');
    if (st === 'COMPLETED') {
      if (!matches(o.d, uid, c, n)) return res.status(409).json({ error: 'mismatch', final: true, reconciled: true });
      return grant(uid, c, n, res, { reconciled: true });
    }
    if (st === 'VOIDED') return res.status(409).json({ error: 'voided', final: true, state: st });
    if (st === 'APPROVED') {
      // payer approved but the first capture did not land: retry once with the same idempotency key
      const b2 = await capture(t, id);
      if (b2.ok) {
        if (!matches(b2.d, uid, c, n)) return res.status(409).json({ error: 'mismatch', final: true, retried: true });
        return grant(uid, c, n, res, { retried: true });
      }
      const o2 = await readOrder(t, id);
      if (o2.ok && String(o2.d.status) === 'COMPLETED') {
        if (!matches(o2.d, uid, c, n)) return res.status(409).json({ error: 'mismatch', final: true, retried: true });
        return grant(uid, c, n, res, { retried: true, reconciled: true });
      }
      if (o2.status === 404) return res.status(409).json({ error: 'not_found', final: true });
      if (o2.ok && String(o2.d.status) === 'VOIDED') return res.status(409).json({ error: 'voided', final: true });
      return res.status(503).json({ error: 'unavailable', state: o2.ok ? String(o2.d.status || '') : 'unknown', retry: true });
    }
    // CREATED / SAVED / PAYER_ACTION_REQUIRED / anything else: not approved, not captured, not a cancellation
    return res.status(503).json({ error: 'pending', state: st, retry: true });
  }
  return res.status(503).json({ error: 'unavailable', retry: true });
};
