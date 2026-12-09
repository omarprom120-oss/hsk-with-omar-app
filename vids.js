'use strict';
// v30 admin: lesson videos per level. The browser uploads straight to private storage with a
// short-lived signed URL from /api/video-admin (no function body limit), then commits the row.
// Adding a video never needs a code deploy.
function bindVideos() {
  const call = async body => {
    let tk = null; try { tk = await token() } catch (_) { }
    const r = await fetch('/api/video-admin', {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...(tk ? { Authorization: 'Bearer ' + tk } : {}) },
      body: JSON.stringify(body)
    });
    let d = {}; try { d = await r.json() } catch (_) { }
    return { ok: r.ok, status: r.status, d };
  };
  const msg = t => { const m = document.getElementById('vmsg'); if (m) m.textContent = t };
  let all = [];
  const draw = () => {
    const box = document.getElementById('vlist'); if (!box) return;
    const sel = document.getElementById('vsel'); const v = sel ? sel.value.split('|') : ['hsk2', '2'];
    const list = all.filter(x => x.c === v[0] && +x.n === +v[1]);
    if (!list.length) { box.innerHTML = '<p class="mut">مفيش فيديوهات للمستوى ده لسه.</p>'; return }
    box.innerHTML = list.map(x => `<div class="card" style="margin-bottom:8px"><div class="row"><b>${esc(x.title)}</b><span class="sp"></span><span class="pill">${x.bytes ? (Math.round(x.bytes / 1048576 * 10) / 10) + ' ميجا' : ''}</span><span class="pill ${x.published ? 'free' : 'lock'}">${x.published ? 'منشور' : 'مخفي'}</span></div><div class="mut" style="font-size:12px">ترتيب ${x.ord || 0} · ${esc(String(x.created_at || '').slice(0, 10))}</div><div style="margin-top:6px"><button class="btn sm g vp" data-id="${x.id}" data-on="${x.published ? 0 : 1}">${x.published ? 'إخفاء' : 'نشر'}</button> <button class="btn sm g vd" data-id="${x.id}">حذف</button></div></div>`).join('');
    box.querySelectorAll('.vp').forEach(b => b.onclick = async () => { await call({ action: 'publish', id: +b.dataset.id, published: b.dataset.on === '1' }); await load() });
    box.querySelectorAll('.vd').forEach(b => b.onclick = async () => { if (!confirm('تحذف الفيديو؟')) return; await call({ action: 'del', id: +b.dataset.id }); await load() });
  };
  const load = async () => { const r = await call({ action: 'list' }); all = (r.d && r.d.videos) || []; draw() };
  const sel = document.getElementById('vsel'); if (sel) sel.onchange = draw;
  const up = document.getElementById('vup');
  if (up) up.onclick = async () => {
    const f = document.getElementById('vfile').files[0];
    if (!f) return msg('اختار ملف الأول');
    const v = document.getElementById('vsel').value.split('|');
    const c = v[0], n = +v[1];
    const title = (document.getElementById('vtitle').value.trim() || f.name).slice(0, 120);
    if (f.size > 262144000) return msg('الملف أكبر من 250 ميجا. اضغطه أو قسّمه.');
    up.disabled = true; msg('جاري التحضير…');
    try {
      const s1 = await call({ action: 'sign', c, n, mime: f.type || 'video/mp4' });
      if (!s1.ok) { msg('تعذّر التحضير: ' + (s1.d.error || s1.status)); up.disabled = false; return }
      msg('جاري رفع الملف… 0%');
      await new Promise((res, rej) => {
        const x = new XMLHttpRequest();
        x.open('PUT', s1.d.upload);
        x.setRequestHeader('content-type', f.type || 'video/mp4');
        x.setRequestHeader('x-upsert', 'false');
        x.upload.onprogress = e => { if (e.lengthComputable) msg('جاري رفع الملف… ' + Math.round(e.loaded / e.total * 100) + '%') };
        x.onload = () => (x.status < 400 ? res() : rej(new Error('upload ' + x.status)));
        x.onerror = () => rej(new Error('network'));
        x.send(f);
      });
      msg('جاري الحفظ…');
      const s2 = await call({ action: 'commit', c, n, key: s1.d.key, title, bytes: f.size, mime: f.type || 'video/mp4' });
      if (!s2.ok) { msg('تعذّر الحفظ: ' + (s2.d.error || s2.status)) } else {
        msg('✅ اترفع: ' + title);
        document.getElementById('vtitle').value = '';
        document.getElementById('vfile').value = '';
        await load();
      }
    } catch (e) { msg('تعذّر الرفع (' + (e.message || '') + ')') }
    up.disabled = false;
  };
  load();
}
