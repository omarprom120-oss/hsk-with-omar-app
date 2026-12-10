// Storage for lesson videos. Two free backends behind one interface:
//   supabase (default): private bucket `hsk-videos` on the HSK Supabase project (1 GB, 50 MB/file on free)
//   s3: any S3-compatible host with presigned URLs (Cloudflare R2: 10 GB free, no egress fees;
//       Backblaze B2: 10 GB free, no card needed, egress free up to 3x stored). Env vars only.
// Playback URLs are always short-lived signed URLs; nothing is public.
const crypto = require('crypto');

const SB_URL = () => (process.env.SUPABASE_URL || '').replace(/\/$/, '');
const SB_KEY = () => process.env.SUPABASE_SERVICE_KEY || '';
// Any S3-compatible host: Cloudflare R2 or Backblaze B2. Set S3_ENDPOINT (host only),
// S3_REGION, S3_BUCKET, S3_ACCESS_KEY_ID, S3_SECRET_ACCESS_KEY. R2_* names also work.
const S3 = () => {
  const account = process.env.R2_ACCOUNT_ID || '';
  const endpoint = process.env.S3_ENDPOINT || (account ? `${account}.r2.cloudflarestorage.com` : '');
  return {
    endpoint: endpoint.replace(/^https?:\/\//, '').replace(/\/$/, ''),
    region: process.env.S3_REGION || (account ? 'auto' : ''),
    bucket: process.env.S3_BUCKET || process.env.R2_BUCKET || 'hsk-videos',
    key: process.env.S3_ACCESS_KEY_ID || process.env.R2_ACCESS_KEY_ID || '',
    secret: process.env.S3_SECRET_ACCESS_KEY || process.env.R2_SECRET_ACCESS_KEY || ''
  };
};
const backend = () => { const s = S3(); return s.endpoint && s.region && s.key && s.secret ? 's3' : 'supabase' };

// ---- Cloudflare R2 (S3 API, SigV4 query presign) ----
const enc = s => encodeURIComponent(s).replace(/[!'()*]/g, c => '%' + c.charCodeAt(0).toString(16).toUpperCase());
const sha256 = b => crypto.createHash('sha256').update(b).digest('hex');
const hmac = (k, s) => crypto.createHmac('sha256', k).update(s).digest();
function r2host() { return S3().endpoint }
function r2sign(method, key, expires) {
  const host = r2host();
  const now = new Date();
  const amz = now.toISOString().replace(/[:-]|\.\d{3}/g, '');
  const day = amz.slice(0, 8);
  const scope = `${day}/${S3().region}/s3/aws4_request`;
  const path = '/' + S3().bucket + '/' + key.split('/').map(enc).join('/');
  const q = {
    'X-Amz-Algorithm': 'AWS4-HMAC-SHA256',
    'X-Amz-Credential': `${S3().key}/${scope}`,
    'X-Amz-Date': amz,
    'X-Amz-Expires': String(expires),
    'X-Amz-SignedHeaders': 'host'
  };
  const canonQ = Object.keys(q).sort().map(k => enc(k) + '=' + enc(q[k])).join('&');
  const canon = [method, path, canonQ, 'host:' + host + '\n', 'host', 'UNSIGNED-PAYLOAD'].join('\n');
  const toSign = ['AWS4-HMAC-SHA256', amz, scope, sha256(canon)].join('\n');
  const k = hmac(hmac(hmac(hmac('AWS4' + S3().secret, day), S3().region), 's3'), 'aws4_request');
  const sig = crypto.createHmac('sha256', k).update(toSign).digest('hex');
  return `https://${host}${path}?${canonQ}&X-Amz-Signature=${sig}`;
}

// ---- interface ----
async function sbSign(key, seconds = 3600) {
  const r = await fetch(`${SB_URL()}/storage/v1/object/sign/hsk-videos/${key}`, {
    method: 'POST',
    headers: { apikey: SB_KEY(), Authorization: 'Bearer ' + SB_KEY(), 'Content-Type': 'application/json' },
    body: JSON.stringify({ expiresIn: seconds }),
    signal: AbortSignal.timeout(8000)
  });
  if (!r.ok) return null;
  const j = await r.json();
  if (!j || !j.signedURL) return null;
  return SB_URL() + '/storage/v1' + String(j.signedURL).replace(/^\/storage\/v1/, '');
}

async function playUrl(key, seconds = 3600) {
  if (backend() === 's3') return r2sign('GET', key, seconds);
  return sbSign(key, seconds);
}

// Per-object playback: a lesson may live on either backend. Try the Supabase bucket first
// (new lessons are uploaded there while Backblaze is unavailable), then fall back to the S3/B2
// object so every lesson that already works keeps working unchanged.
async function sbHas(key) {
  if (!SB_URL() || !SB_KEY()) return false;
  const r = await fetch(`${SB_URL()}/storage/v1/object/hsk-videos/${key}`, {
    method: 'HEAD',
    headers: { apikey: SB_KEY(), Authorization: 'Bearer ' + SB_KEY() },
    signal: AbortSignal.timeout(6000)
  });
  return r.ok;
}

async function playUrlFor(key, seconds = 3600) {
  if (backend() === 'supabase') return playUrl(key, seconds);
  try { if (await sbHas(key)) { const u = await sbSign(key, seconds); if (u) return u } } catch (e) { }
  return playUrl(key, seconds);
}

async function uploadUrl(key, seconds = 3600) {
  if (backend() === 's3') return r2sign('PUT', key, seconds);
  const r = await fetch(`${SB_URL()}/storage/v1/object/upload/sign/hsk-videos/${key}`, {
    method: 'POST',
    headers: { apikey: SB_KEY(), Authorization: 'Bearer ' + SB_KEY(), 'Content-Type': 'application/json' },
    body: '{}',
    signal: AbortSignal.timeout(8000)
  });
  if (!r.ok) return null;
  const j = await r.json();
  return SB_URL() + '/storage/v1' + String(j.url || j.signedURL || '').replace(/^\/storage\/v1/, '');
}

async function putObject(key, buf, mime) {
  if (backend() === 's3') {
    const u = r2sign('PUT', key, 900);
    const r = await fetch(u, { method: 'PUT', headers: { 'content-type': mime }, body: buf });
    if (!r.ok) throw new Error('r2 put ' + r.status);
    return true;
  }
  const r = await fetch(`${SB_URL()}/storage/v1/object/hsk-videos/${key}`, {
    method: 'POST',
    headers: { apikey: SB_KEY(), Authorization: 'Bearer ' + SB_KEY(), 'content-type': mime, 'x-upsert': 'false' },
    body: buf
  });
  if (!r.ok) throw new Error('supabase put ' + r.status + ' ' + (await r.text()).slice(0, 120));
  return true;
}

async function remove(key) {
  if (backend() === 's3') {
    const u = r2sign('DELETE', key, 900);
    await fetch(u, { method: 'DELETE' }).catch(() => { });
    return;
  }
  await fetch(`${SB_URL()}/storage/v1/object/hsk-videos/${key}`, {
    method: 'DELETE', headers: { apikey: SB_KEY(), Authorization: 'Bearer ' + SB_KEY() }
  }).catch(() => { });
}

module.exports = { backend, playUrl, playUrlFor, uploadUrl, putObject, remove };
