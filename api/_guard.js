// Shared helpers for API routes: origin check, client IP, in-memory rate limits (best effort per server instance).
const buckets = new Map();
function ip(req) {
  const h = req.headers;
  return String(h['x-vercel-forwarded-for'] || h['x-real-ip'] || (h['x-forwarded-for'] || '').split(',')[0] || 'unknown').trim().slice(0, 64);
}
function sameOrigin(req) {
  const o = req.headers.origin;
  if (!o) return true;                       // non-browser clients send no Origin; they are rate-limited instead
  try { return new URL(o).host === req.headers.host; } catch (e) { return false; }
}
// returns true if the caller is over the limit: more than `max` hits within `windowMs` for this key
function over(key, max, windowMs) {
  const now = Date.now();
  const w = (buckets.get(key) || []).filter(t => now - t < windowMs);
  w.push(now); buckets.set(key, w);
  if (buckets.size > 20000) { for (const k of buckets.keys()) { buckets.delete(k); if (buckets.size < 10000) break; } }
  return w.length > max;
}
module.exports = { ip, sameOrigin, over };
