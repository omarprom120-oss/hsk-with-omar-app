// Level videos: the list of titles for a level (titles are not paid content), and nothing else.
const DATA = require('./_data');
module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'public, max-age=60');
  const u = new URL(req.url, 'http://x');
  const c = String(u.searchParams.get('c') || ''), n = Number(u.searchParams.get('n'));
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
