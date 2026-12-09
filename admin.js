'use strict';
// v30 admin panel: every student in one searchable list with per-student level control,
// a code generator (discount % + max uses + chosen levels) and the list of codes.
// Codes are created and redeemed by Postgres functions, so nothing paid ever depends on the browser.
const ALLV = [['hsk2',2],['hsk2',3],['hsk2',4],['hsk2',5],['hsk2',6],
              ['hsk3',2],['hsk3',3],['hsk3',4],['hsk3',5],['hsk3',6],['hsk3',7],
              ['yct',2],['yct',3],['yct',4]];
const AD = {profs:[], unl:{}, reqs:[], codes:[], total:0, open:null, q:''};
const lvKey = (c,n) => c+n;
const lvLabel = (c,n) => LN(c,n);

async function adLoad(){
  const [pr, rq, un, cd] = await Promise.all([
    rest('hsk_profiles?select=user_id,email,name,created_at,last_seen&order=created_at.desc&limit=1000',{h:{Prefer:'count=exact'}}),
    rest('hsk_requests?select=id,email,c,n,phone,note,status,created_at&order=created_at.desc&limit=200'),
    rest('hsk_unlocks?select=user_id,c,n&limit=8000'),
    rest('rpc/hsk_admin_codes',{method:'POST',body:{}}).catch(()=>({d:[]}))
  ]);
  AD.profs = pr.d || [];
  AD.total = (pr.h.get('content-range')||'').split('/')[1] || AD.profs.length;
  AD.reqs = rq.d || [];
  AD.unl = {};
  (un.d||[]).forEach(x => { (AD.unl[x.user_id] = AD.unl[x.user_id]||[]).push(lvKey(x.c,x.n)) });
  AD.codes = cd.d || [];
}

function adStudents(){
  const q = AD.q.toLowerCase();
  const list = AD.profs.filter(p => !q || (p.email+' '+(p.name||'')).toLowerCase().includes(q));
  if (!list.length) return '<p class="mut">مفيش نتائج.</p>';
  return list.slice(0,200).map(p => {
    const got = AD.unl[p.user_id] || [];
    const open = AD.open === p.user_id;
    const lv = ALLV.map(([c,n]) => {
      const on = got.includes(lvKey(c,n));
      return `<button class="btn sm ${on?'':'g'} lv" data-u="${p.user_id}" data-c="${c}" data-n="${n}" style="margin:4px 4px 0 0">${on?'✓ ':''}${esc(lvLabel(c,n))}</button>`;
    }).join('');
    return `<div class="card" style="margin-bottom:8px"><div class="row tap st" data-u="${p.user_id}"><b dir="ltr">${esc(p.email)}</b><span class="sp"></span><span class="pill">${got.length} مستوى</span><span class="mut">${open?'▲':'▼'}</span></div>
      <div class="mut" style="font-size:12px">${esc(p.name||'-')} · سجّل ${esc((p.created_at||'').slice(0,10))} · آخر دخول ${esc((p.last_seen||'').slice(0,10))}</div>
      ${open?`<div style="margin-top:8px">${lv}<div style="margin-top:8px"><button class="btn sm al" data-u="${p.user_id}" data-on="1">فتح كل المستويات</button> <button class="btn sm g al" data-u="${p.user_id}" data-on="0">إغلاق الكل</button></div></div>`:''}</div>`;
  }).join('');
}

function adCodes(){
  if (!AD.codes.length) return '<p class="mut">مفيش أكواد لسه.</p>';
  return AD.codes.slice(0,60).map(k => {
    const lv = (k.levels||[]).map(x => x[0]==='all' ? 'كل المستويات' : lvLabel(x[0], +x[1])).join(' ، ');
    return `<div class="card" style="margin-bottom:8px"><div class="row"><b dir="ltr" style="font-size:17px">${esc(k.code)}</b><span class="sp"></span><span class="pill ${k.uses<k.max_uses?'free':'lock'}">${k.uses}/${k.max_uses}</span><span class="pill">خصم ${k.percent}%</span></div><div class="mut" style="font-size:12px">${esc(lv)}${k.note?' · '+esc(k.note):''} · ${esc((k.created_at||'').slice(0,10))}</div></div>`;
  }).join('');
}

function adDraw(){
  const act = AD.profs.filter(p => Date.parse(p.last_seen) > Date.now()-7*864e5).length;
  const pend = AD.reqs.filter(r => r.status==='pending');
  const unlTotal = Object.values(AD.unl).reduce((a,b)=>a+b.length,0);
  const LVBOX = ALLV.map(([c,n]) => `<label style="display:inline-flex;align-items:center;gap:6px;width:auto;margin:4px 10px 0 0;font-size:13px"><input type="checkbox" class="kl" value="${c}|${n}" style="width:auto">${esc(lvLabel(c,n))}</label>`).join('');
  app.innerHTML = `<h1>لوحة الأدمن 🛠️</h1>
  <div class="grid"><div class="card"><div class="big">${AD.total}</div>طالب</div><div class="card"><div class="big">${act}</div>نشطين ٧ أيام</div><div class="card"><div class="big">${pend.length}</div>طلبات معلّقة</div><div class="card"><div class="big">${unlTotal}</div>مستويات مفتوحة</div><div class="card"><div class="big">${AD.codes.length}</div>أكواد</div></div>
  ${pend.length?`<h2>طلبات محتاجة قرار</h2>${pend.slice(0,30).map(r=>`<div class="card" style="margin-bottom:8px"><div class="row"><b dir="ltr">${esc(r.email)}</b><span class="sp"></span>${esc(lvLabel(r.c,r.n))}</div><div class="mut" style="font-size:12px">${esc(r.phone||'-')}${r.note?' · '+esc(r.note.slice(0,120)):''} · ${esc((r.created_at||'').slice(0,10))}</div><div style="margin-top:8px"><button class="btn sm ap" data-id="${r.id}">موافقة وفتح</button> <button class="btn sm g rj" data-id="${r.id}">رفض</button></div></div>`).join('')}`:''}
  <h2>الطلاب (${AD.profs.length}${AD.total>AD.profs.length?' من '+AD.total:''})</h2>
  <div class="card"><input id="fq" placeholder="ابحث بالإيميل أو الاسم" value="${esc(AD.q)}"><div class="mut" style="font-size:12px;margin-top:6px">دوس على أي طالب تفتح أو تقفل أي مستوى بتاعه، أو تفتح له كل المستويات مرة واحدة.</div></div>
  <div id="ul" style="margin-top:10px">${adStudents()}</div>
  <h2>توليد كود</h2>
  <div class="card"><div class="row"><div style="flex:1;min-width:120px"><label>نسبة الخصم %</label><input id="kp" type="number" min="0" max="100" value="0" inputmode="numeric"></div><div style="flex:1;min-width:120px"><label>أقصى عدد استخدامات</label><input id="ku" type="number" min="1" max="500" value="1" inputmode="numeric"></div></div>
   <div style="margin-top:10px"><label>المستويات</label><label style="display:inline-flex;align-items:center;gap:6px;width:auto;margin:4px 10px 0 0;font-size:13px"><input type="checkbox" id="kall" style="width:auto">كل المستويات</label>${LVBOX}</div>
   <div style="height:8px"></div><input id="kn" placeholder="ملاحظة (اختياري)" maxlength="200">
   <div style="height:10px"></div><button class="btn" id="kg">توليد الكود</button><div id="km" class="mut" style="margin-top:8px"></div></div>
  <h2>الأكواد</h2><div id="kl">${adCodes()}</div>
  <h2>فيديوهات المستوى 🎬</h2>
  <div class="card"><label>المستوى</label><select id="vsel">${[['hsk2',1],['hsk3',1],['yct',1],...ALLV].map(([c,n])=>`<option value="${c}|${n}">${esc(lvLabel(c,n))}</option>`).join('')}</select>
   <div style="height:8px"></div><label>عنوان الفيديو</label><input id="vtitle" maxlength="120" placeholder="مثال: الدرس 1 — التحيات">
   <div style="height:8px"></div><label>الملف (MP4 أو WebM، أقصى 250 ميجا)</label><input id="vfile" type="file" accept="video/mp4,video/webm">
   <div style="height:10px"></div><button class="btn" id="vup">رفع الفيديو</button><div id="vmsg" class="mut" style="margin-top:8px"></div></div>
  <div id="vlist"></div>`;

  $('#fq').oninput = e => { AD.q = e.target.value.trim(); $('#ul').innerHTML = adStudents(); bindList() };
  const drawCodes = () => { $('#kl').innerHTML = adCodes() };
  const decide = async (id, ok) => { try { await rest('rpc/hsk_admin_decide',{method:'POST',body:{p_id:+id,p_approve:ok}}); toast('تم'); await adLoad(); adDraw() } catch(_) { toast('تعذّر التنفيذ') } };
  document.querySelectorAll('.ap').forEach(b => b.onclick = () => decide(b.dataset.id, true));
  document.querySelectorAll('.rj').forEach(b => b.onclick = () => decide(b.dataset.id, false));
  $('#kall').onchange = e => { document.querySelectorAll('.kl').forEach(x => { x.checked = e.target.checked }) };
  $('#kg').onclick = async () => {
    const all = $('#kall').checked;
    const pick = all ? [['all']] : [...document.querySelectorAll('.kl:checked')].map(x => x.value.split('|').map((v,i) => i ? +v : v));
    if (!pick.length) return $('#km').textContent = 'اختار مستوى واحد على الأقل أو "كل المستويات".';
    const b = $('#kg'); b.disabled = true;
    try {
      const r = await rest('rpc/hsk_admin_make_code',{method:'POST',body:{p_percent:+$('#kp').value||0,p_uses:+$('#ku').value||1,p_levels:pick,p_note:$('#kn').value.slice(0,200)||null}});
      const code = (r.d && r.d.code) || '';
      $('#km').innerHTML = code ? `الكود: <b dir="ltr" style="font-size:19px">${esc(code)}</b> <button class="btn sm g" id="kc">نسخ</button>` : 'تعذّر التوليد';
      const kc = $('#kc'); if (kc) kc.onclick = () => { navigator.clipboard && navigator.clipboard.writeText(code); toast('اتنسخ') };
      await adLoad(); drawCodes();
    } catch(_) { $('#km').textContent = 'تعذّر التوليد، تأكد إن SQL الجديد اتشغّل.' }
    b.disabled = false;
  };
  bindList();
  if (typeof bindVideos === 'function') bindVideos();
}

function bindList(){
  document.querySelectorAll('.st').forEach(el => el.onclick = () => { AD.open = AD.open === el.dataset.u ? null : el.dataset.u; $('#ul').innerHTML = adStudents(); bindList() });
  document.querySelectorAll('.lv').forEach(el => el.onclick = async () => {
    const u = el.dataset.u, c = el.dataset.c, n = +el.dataset.n;
    const on = !(AD.unl[u]||[]).includes(lvKey(c,n));
    el.disabled = true;
    try {
      await rest('rpc/hsk_admin_grant_user',{method:'POST',body:{p_user:u,p_c:c,p_n:n,p_on:on}});
      const got = AD.unl[u] = AD.unl[u] || [];
      if (on && !got.includes(lvKey(c,n))) got.push(lvKey(c,n));
      if (!on) AD.unl[u] = got.filter(x => x !== lvKey(c,n));
      toast(on?'اتفتح':'اتقفل'); $('#ul').innerHTML = adStudents(); bindList();
    } catch(_) { toast('تعذّر التنفيذ'); el.disabled = false }
  });
  document.querySelectorAll('.al').forEach(el => el.onclick = async () => {
    const u = el.dataset.u, on = el.dataset.on === '1';
    el.disabled = true;
    try {
      await rest('rpc/hsk_admin_grant_user',{method:'POST',body:{p_user:u,p_c:'all',p_n:0,p_on:on}});
      AD.unl[u] = on ? ALLV.map(([c,n]) => lvKey(c,n)) : [];
      toast(on?'اتفتح كل المستويات':'اتقفلت كل المستويات'); $('#ul').innerHTML = adStudents(); bindList();
    } catch(_) { toast('تعذّر التنفيذ'); el.disabled = false }
  });
}

view.admin = async () => {
  if (!A) { app.innerHTML = '<h1>الأدمن</h1><div class="card"><p>سجّل دخول بإيميل الأدمن.</p><a class="btn" href="#/account">تسجيل الدخول</a></div>'; return }
  app.innerHTML = '<h1>لوحة الأدمن</h1><p class="mut">جاري التحميل…</p>';
  await sync();
  if (!ADM) { app.innerHTML = '<h1>الأدمن</h1><div class="card"><p>الحساب ده مش أدمن.</p></div>'; return }
  try { await adLoad(); adDraw() } catch(_) { app.innerHTML = '<h1>الأدمن</h1><div class="card"><p>تعذّر التحميل. جرّب تاني.</p><button class="btn" id="rr">إعادة المحاولة</button></div>'; $('#rr').onclick = () => view.admin() }
};
