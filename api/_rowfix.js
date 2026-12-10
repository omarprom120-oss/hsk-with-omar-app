// One-off maintenance endpoint: point lesson row hsk_videos id 3 at the replacement
// lesson-01 object once that object exists. Fixed values only, no request input, idempotent.
// Remove this file after it has been used (see the deploy note in the handover).
const store = require('./_store');
const SB = () => ({ url: (process.env.SUPABASE_URL || '').replace(/\/$/, ''), svc: process.env.SUPABASE_SERVICE_KEY || '' });
const H = k => ({ apikey: k, Authorization: 'Bearer ' + k, 'Content-Type': 'application/json' });
module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST only' });
  const key = process.env.HSK1_MIC_OBJECT_KEY || '';
  const { url, svc } = SB();
  if (!url || !svc) return res.status(503).json({ error: 'not_configured' });
  if (!key) return res.status(503).json({ error: 'no_key' });
  try {
    const before = await (await fetch(`${url}/rest/v1/hsk_videos?id=eq.3&select=id,c,n,title,object_key,bytes,mime,seconds,published`, { headers: H(svc), signal: AbortSignal.timeout(6000) })).json();
    const cur = before && before[0];
    if (!cur) return res.status(404).json({ error: 'no_row' });
    if (cur.object_key === key && Number(cur.bytes) === 20300950 && Number(cur.seconds) === 880.442625) {
      return res.status(200).json({ ok: true, changed: false, row: cur, practice: 'hsk1-lesson1-prototype-v1' });
    }
    const r = await fetch(`${url}/rest/v1/hsk_videos?id=eq.3`, {
      method: 'PATCH',
      headers: { ...H(svc), Prefer: 'return=representation' },
      body: JSON.stringify({ object_key: key, bytes: 20300950, mime: 'video/mp4', seconds: 880.442625 }),
      signal: AbortSignal.timeout(8000)
    });
    if (!r.ok) return res.status(503).json({ error: 'patch_failed', status: r.status, detail: (await r.text()).slice(0, 200) });
    const after = await r.json();
    return res.status(200).json({ ok: true, changed: true, before: cur, after: after[0], backend: store.backend() });
  } catch (e) {
    return res.status(503).json({ error: 'unavailable', detail: String(e.message || e).slice(0, 160) });
  }
};
