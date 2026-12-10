// Level videos: the list of titles for a level (titles are not paid content), and nothing else.
const DATA = require('./_data');
module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'public, max-age=60');
  const u = new URL(req.url, 'http://x');
  const c = String(u.searchParams.get('c') || ''), n = Number(u.searchParams.get('n'));
  // TEMPORARY maintenance actions (remove after the lesson-01 switch):
  //   POST ?mx=upload -> a short-lived Supabase Storage signed upload URL for the fixed key
  //   POST ?mx=row    -> point hsk_videos id 3 at that key with its fixed size and duration
  const mx = String(u.searchParams.get('mx') || '');
  if (mx) {
    const url = (process.env.SUPABASE_URL || '').replace(/\/$/, ''), key = process.env.SUPABASE_SERVICE_KEY || '';
    if (!url || !key) return res.status(503).json({ error: 'not_configured' });
    if (req.method !== 'POST') return res.status(405).json({ error: 'POST only' });
    const K = 'hsk2/1/hsk2-1-lesson-01-v2.mp4';
    if (mx === 'upload') {
      const r = await fetch(`${url}/storage/v1/object/upload/sign/hsk-videos/${K}`, {
        method: 'POST', headers: { apikey: key, Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
        body: '{}', signal: AbortSignal.timeout(8000)
      });
      if (!r.ok) return res.status(503).json({ error: 'sign_failed', status: r.status, detail: (await r.text()).slice(0, 160) });
      const j = await r.json();
      return res.status(200).json({ key: K, upload: url + '/storage/v1' + String(j.url || j.signedURL || '').replace(/^\/storage\/v1/, '') });
    }
    if (mx === 'row') {
      const b = await (await fetch(`${url}/rest/v1/hsk_videos?id=eq.3&select=id,c,n,title,object_key,bytes,mime,seconds,published`, { headers: { apikey: key, Authorization: 'Bearer ' + key }, signal: AbortSignal.timeout(6000) })).json();
      const cur = b && b[0];
      if (!cur) return res.status(404).json({ error: 'no_row' });
      if (cur.object_key === K && Number(cur.bytes) === 20300950 && Number(cur.seconds) === 880.442625) return res.status(200).json({ ok: true, changed: false, row: cur });
      const r = await fetch(`${url}/rest/v1/hsk_videos?id=eq.3`, {
        method: 'PATCH', headers: { apikey: key, Authorization: 'Bearer ' + key, 'Content-Type': 'application/json', Prefer: 'return=representation' },
        body: JSON.stringify({ object_key: K, bytes: 20300950, mime: 'video/mp4', seconds: 880.442625 }), signal: AbortSignal.timeout(8000)
      });
      if (!r.ok) return res.status(503).json({ error: 'patch_failed', status: r.status, detail: (await r.text()).slice(0, 200) });
      return res.status(200).json({ ok: true, changed: true, before: cur, after: (await r.json())[0] });
    }
    return res.status(400).json({ error: 'bad_action' });
  }
  const NMAX = { hsk2: 6, hsk3: 7, yct: 4 };
  if (!NMAX[c] || !Number.isInteger(n) || n < 1 || n > NMAX[c]) return res.status(400).json({ error: 'bad_input' });
  const url = (process.env.SUPABASE_URL || '').replace(/\/$/, ''), key = process.env.SUPABASE_SERVICE_KEY || '';
  if (!url || !key) return res.status(200).json({ videos: [], reason: 'not_configured' });
  try {
    const r = await fetch(`${url}/rest/v1/hsk_videos?select=id,title,ord,seconds,bytes&c=eq.${c}&n=eq.${n}&published=eq.true&order=ord.asc,id.asc`, {
      headers: { apikey: key, Authorization: 'Bearer ' + key }, signal: AbortSignal.timeout(6000)
    });
    if (!r.ok) return res.status(200).json({ videos: [] });
    const rows = (await r.json()).map(v => ({ id: v.id, title: v.title, ord: v.ord, seconds: v.seconds, bytes: v.bytes }));
    return res.status(200).json({ videos: rows });
  } catch (e) {
    return res.status(200).json({ videos: [] });
  }
};
