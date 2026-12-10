// Server-side bookkeeping for PayPal orders, so a capture that lands while the browser is gone can still be
// reconciled. Service key only; never reached from the browser. The recovery job only ever grants for orders
// PayPal reports as COMPLETED. It never captures: an approval without a capture stays uncharged.
const conf = () => {
  const url = (process.env.SUPABASE_URL || '').replace(/\/$/, ''), key = process.env.SUPABASE_SERVICE_KEY || '';
  return url && key ? { url, key } : null;
};
const H = k => ({ apikey: k, Authorization: 'Bearer ' + k, 'Content-Type': 'application/json' });
const T = 'hsk_pp_orders';
async function add(order_id, uid, c, n) {
  const s = conf(); if (!s) return false;
  const r = await fetch(s.url + '/rest/v1/' + T, {
    method: 'POST', headers: { ...H(s.key), Prefer: 'return=minimal,resolution=merge-duplicates' },
    body: JSON.stringify({ order_id, user_id: uid, c, n, status: 'PENDING', created_at: new Date().toISOString() }),
    signal: AbortSignal.timeout(6000)
  });
  return r.ok;
}
async function list(minAgeMs, maxAgeMs, limit) {
  const s = conf(); if (!s) return [];
  const now = Date.now();
  const q = '/rest/v1/' + T + '?select=order_id,user_id,c,n,created_at&status=eq.PENDING'
    + '&created_at=lt.' + encodeURIComponent(new Date(now - minAgeMs).toISOString())
    + '&created_at=gt.' + encodeURIComponent(new Date(now - maxAgeMs).toISOString())
    + '&limit=' + (limit || 50);
  const r = await fetch(s.url + q, { headers: H(s.key), signal: AbortSignal.timeout(6000) });
  if (!r.ok) return [];
  const d = await r.json().catch(() => []);
  return Array.isArray(d) ? d : [];
}
async function mark(order_id, status) {
  const s = conf(); if (!s) return false;
  const r = await fetch(s.url + '/rest/v1/' + T + '?order_id=eq.' + encodeURIComponent(order_id), {
    method: 'PATCH', headers: { ...H(s.key), Prefer: 'return=minimal' },
    body: JSON.stringify({ status, settled_at: new Date().toISOString() }),
    signal: AbortSignal.timeout(6000)
  });
  return r.ok;
}
module.exports = { add, list, mark };
