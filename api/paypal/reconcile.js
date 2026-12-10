// Recovery job for PayPal orders whose buyer never came back. Grants only what PayPal already reports as
// COMPLETED; it never captures, so an approval without a capture stays uncharged and expires on its own.
const P = require('./_pp');
const Q = require('./_pending');
const MIN_AGE = 2 * 60 * 1000;        // let the browser's own capture win first
const MAX_AGE = 72 * 60 * 60 * 1000;  // PayPal orders expire well inside this
const MAX_ROWS = 50;
function matches(d, uid, c, n) {
  const unit = (d.purchase_units || [])[0] || {};
  const cap = ((unit.payments || {}).captures || [])[0] || {};
  const amount = cap.amount || {};
  return String(d.status) === 'COMPLETED' && String(cap.status || d.status) === 'COMPLETED'
    && String(amount.value) === P.price() && String(amount.currency_code) === 'USD'
    && String(unit.custom_id || '') === P.cid(uid, c, n);
}
module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'GET' && req.method !== 'POST') return res.status(405).json({ error: 'GET only' });
  const secret = process.env.CRON_SECRET || '';
  if (!secret || (req.headers.authorization || '') !== 'Bearer ' + secret) return res.status(403).json({ error: 'forbidden' });
  if (!P.on()) return res.status(503).json({ error: 'not_configured' });
  let rows;
  try { rows = await Q.list(MIN_AGE, MAX_AGE, MAX_ROWS); } catch (e) { return res.status(503).json({ error: 'db' }); }
  let t;
  try { t = await P.token(); } catch (e) { return res.status(503).json({ error: 'unavailable' }); }
  const out = { checked: 0, granted: 0, skipped: 0, closed: 0, review: 0 };
  for (const row of rows) {
    out.checked++;
    const id = String(row.order_id || ''), uid = String(row.user_id || '');
    const c = String(row.c || ''), n = Number(row.n);
    if (!id || !P.valid(c, n)) { await Q.mark(id, 'REVIEW'); out.review++; continue; }
    let d = {};
    try {
      const r = await fetch(P.base() + '/v2/checkout/orders/' + encodeURIComponent(id), {
        headers: { Authorization: 'Bearer ' + t }, signal: AbortSignal.timeout(12000)
      });
      if (r.status === 404) { await Q.mark(id, 'CLOSED'); out.closed++; continue; }
      d = await r.json().catch(() => ({}));
      if (!r.ok) { out.skipped++; continue; }
    } catch (e) { out.skipped++; continue; }
    const st = String(d.status || '');
    if (st === 'COMPLETED') {
      if (!matches(d, uid, c, n)) { await Q.mark(id, 'REVIEW'); out.review++; continue; }
      try { await P.grant(uid, c, n); await Q.mark(id, 'GRANTED'); out.granted++; }
      catch (e) { out.skipped++; }
      continue;
    }
    if (st === 'VOIDED') { await Q.mark(id, 'CLOSED'); out.closed++; continue; }
    // APPROVED / CREATED / PAYER_ACTION_REQUIRED: never captured here, left uncharged
    out.skipped++;
  }
  return res.status(200).json({ ok: true, ...out });
};
