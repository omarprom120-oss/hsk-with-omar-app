// Daily study reminder (web push). Called once a day by Vercel Cron (Authorization: Bearer CRON_SECRET).
// Needs env: CRON_SECRET, VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT (mailto:...), SUPABASE_URL, SUPABASE_SERVICE_KEY.
const crypto = require('crypto');
const MSG = [
  ['🔥 وقت المذاكرة', '10 دقايق النهارده كفاية عشان سلسلتك متقطعش.'],
  ['🧠 كلماتك محتاجة مراجعة', 'افتح المراجعة الذكية وخلّص كلمات النهارده.'],
  ['📚 حلقة جديدة مستنياك', 'كلمتين جداد النهارده بيفرقوا. يلا نبدأ!'],
  ['🎯 تحدّي اليوم', 'جرّب اختبار سريع وشوف مستواك.'],
  ['🀄 الصيني بالتكرار', 'القليل كل يوم أحسن من الكتير مرة واحدة.']
];
const day = d => new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo' }).format(d); // YYYY-MM-DD in Cairo
const eq = (a, b) => { a = Buffer.from(String(a)); b = Buffer.from(String(b)); return a.length === b.length && crypto.timingSafeEqual(a, b) };
module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const E = process.env, secret = E.CRON_SECRET || '';
  if (secret.length < 16 || !eq(req.headers.authorization || '', 'Bearer ' + secret)) return res.status(401).json({ error: 'unauthorized' });
  const url = (E.SUPABASE_URL || '').replace(/\/$/, ''), sk = E.SUPABASE_SERVICE_KEY;
  if (!url || !sk || !E.VAPID_PUBLIC_KEY || !E.VAPID_PRIVATE_KEY || !E.VAPID_SUBJECT) return res.status(503).json({ error: 'not_configured' });
  const _wp = await import('web-push'); const webpush = _wp.default || _wp;
  webpush.setVapidDetails(E.VAPID_SUBJECT, E.VAPID_PUBLIC_KEY, E.VAPID_PRIVATE_KEY);
  const H = { apikey: sk, Authorization: 'Bearer ' + sk };
  const since = new Date(Date.now() - 45 * 864e5).toISOString();
  const r = await fetch(`${url}/rest/v1/hsk_push?select=endpoint,p256dh,auth,last_seen&last_seen=gt.${since}&limit=5000`, { headers: H });
  if (!r.ok) return res.status(502).json({ error: 'db' });
  const subs = await r.json(), today = day(new Date());
  const m = MSG[Math.floor(Date.now() / 864e5) % MSG.length];
  const out = { total: subs.length, sent: 0, skipped: 0, gone: 0, failed: 0 };
  const todo = subs.filter(s => { if (day(new Date(s.last_seen)) === today) { out.skipped++; return false } return true }); // already opened the app today
  for (let i = 0; i < todo.length; i += 20) {
    await Promise.all(todo.slice(i, i + 20).map(async s => {
      try {
        await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, JSON.stringify({ t: m[0], b: m[1] }), { TTL: 6 * 3600, urgency: 'normal' });
        out.sent++;
      } catch (e) {
        if (e && (e.statusCode === 404 || e.statusCode === 410)) {
          out.gone++;
          await fetch(`${url}/rest/v1/hsk_push?endpoint=eq.${encodeURIComponent(s.endpoint)}`, { method: 'DELETE', headers: H }).catch(() => {});
        } else out.failed++;
      }
    }));
  }
  return res.status(200).json(out);
};
