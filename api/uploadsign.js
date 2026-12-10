// One-off: hand back a short-lived Supabase Storage signed upload URL for the replacement
// lesson-01 object, so the file can be PUT straight to the bucket without the service key
// leaving the server. Fixed key, POST only, no request input.
const SB = () => ({ url: (process.env.SUPABASE_URL || '').replace(/\/$/, ''), svc: process.env.SUPABASE_SERVICE_KEY || '' });
const KEY = 'hsk2/1/hsk2-1-lesson-01-v2.mp4';
module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST only' });
  const { url, svc } = SB();
  if (!url || !svc) return res.status(503).json({ error: 'not_configured' });
  const r = await fetch(`${url}/storage/v1/object/upload/sign/hsk-videos/${KEY}`, {
    method: 'POST',
    headers: { apikey: svc, Authorization: 'Bearer ' + svc, 'Content-Type': 'application/json' },
    body: '{}', signal: AbortSignal.timeout(8000)
  });
  if (!r.ok) return res.status(503).json({ error: 'sign_failed', status: r.status, detail: (await r.text()).slice(0, 160) });
  const j = await r.json();
  return res.status(200).json({ key: KEY, upload: url + '/storage/v1' + String(j.url || j.signedURL || '').replace(/^\/storage\/v1/, '') });
};
