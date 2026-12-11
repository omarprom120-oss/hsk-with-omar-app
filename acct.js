'use strict';
const GATE0=(document.getElementById('gate')||{}).outerHTML||'';
// Accounts + admin (Supabase Auth over REST). Admin rights are enforced by the database (RLS + RPC), this file only draws the UI.
const AK='hska';let A=null;try{A=JSON.parse(localStorage.getItem(AK)||'null')}catch(_){}
let ADM=false;
const aSave=()=>A?localStorage.setItem(AK,JSON.stringify(A)):localStorage.removeItem(AK);
const sbReady=()=>new Promise(r=>{let i=0;const t=setInterval(()=>{if(sbOn()||++i>40){clearInterval(t);r(sbOn())}},150)});
const H=(tok)=>({apikey:SB.key,Authorization:'Bearer '+(tok||SB.key),'Content-Type':'application/json'});
async function gotrue(path,body){const r=await fetch(SB.url+'/auth/v1/'+path,{method:'POST',headers:H(),body:JSON.stringify(body)});let d={};try{d=await r.json()}catch(_){}return {ok:r.ok,status:r.status,d}}
function setSess(d){if(d&&d.access_token){A={tok:d.access_token,ref:d.refresh_token,exp:Date.now()+((d.expires_in||3600)-60)*1000,id:d.user&&d.user.id,email:d.user&&d.user.email};aSave();return true}return false}
async function token(){if(!A)return null;if(Date.now()<A.exp)return A.tok;const r=await gotrue('token?grant_type=refresh_token',{refresh_token:A.ref});if(r.ok&&setSess(r.d))return A.tok;A=null;ADM=false;aSave();return null}
async function rest(path,opt={}){const t=await token();if(!t)throw new Error('auth');const r=await fetch(SB.url+'/rest/v1/'+path,{cache:'no-store',method:opt.method||'GET',headers:{...H(t),...(opt.h||{})},body:opt.body?JSON.stringify(opt.body):undefined});if(!r.ok)throw new Error('http '+r.status);const tx=await r.text();return {d:tx?JSON.parse(tx):null,h:r.headers}}
async function sync(){if(!A||!sbOn())return;try{
 await rest('hsk_profiles?on_conflict=user_id',{method:'POST',h:{Prefer:'resolution=merge-duplicates,return=minimal'},body:{user_id:A.id,email:A.email,name:S.name||null,last_seen:new Date().toISOString()}}).catch(()=>{});
 const u=(await rest('hsk_unlocks?select=c,n&user_id=eq.'+A.id)).d||[];let ch=0;u.forEach(x=>{if(!S.unl[x.c+x.n]){S.unl[x.c+x.n]=1;ch++}});if(ch){for(const k in D)delete D[k];save();toast('✅ اتفعّلت '+ch+' مستوى على حسابك')}
 const a=await rest('rpc/hsk_am_admin',{method:'POST',body:{}});ADM=a.d===true
 const pr=await pPull();if(pr&&pMerge(pr))save();await pPush()}catch(_){}}

// --- progress lives on the account: points, days, SRS schedule, learned words ---
let pT=null;
function pSnap(){return {user_id:A.id,pts:S.pts|0,days:S.days||{},srs:S.srs||{},learned:S.learned||{},lb_pid:S.pid||null,lb_secret:S.psec||null,updated_at:new Date().toISOString()}}
async function pPull(){try{const r=await rest('hsk_progress?select=pts,days,srs,learned,lb_pid,lb_secret&user_id=eq.'+encodeURIComponent(A.id));return (r.d&&r.d[0])||null}catch(_){return null}}
function pMerge(row){if(!row)return false;let ch=false;
 const lr=row.learned||{};for(const k in lr){if(!S.learned[k]){S.learned[k]=1;ch=true}}
 const sr=row.srs||{};for(const k in sr){const a=S.srs[k],b=sr[k]||{};if(!a){S.srs[k]=b;ch=true}else{const ad=+a.due||0,bd=+b.due||0;if(bd>ad||(bd===ad&&(+b.b||0)>(+a.b||0))){S.srs[k]=b;ch=true}}}
 const dr=row.days||{};for(const k in dr){const v=+dr[k]||0;if(v>(+S.days[k]||0)){S.days[k]=v;ch=true}}
 if((+row.pts||0)>(+S.pts||0)){S.pts=+row.pts;ch=true}
 if(!S.pid&&row.lb_pid){S.pid=row.lb_pid;ch=true}
 if(!S.psec&&row.lb_secret){S.psec=row.lb_secret;ch=true}
 return ch}
async function pPush(){if(!A||!sbOn())return;try{await rest('hsk_progress?on_conflict=user_id',{method:'POST',h:{Prefer:'resolution=merge-duplicates,return=minimal'},body:pSnap()})}catch(_){}}
function pQueue(){if(!A||!sbOn())return;clearTimeout(pT);pT=setTimeout(()=>{pT=null;pPush()},5000)}
window.__pPush=pQueue;window.__acctId=()=>A?A.id:null;
window.__pFlush=()=>{if(pT){clearTimeout(pT);pT=null;return pPush()}return Promise.resolve()};
addEventListener('pagehide',()=>{window.__pFlush()});

sbReady().then(ok=>{if(ok&&A)sync().then(()=>{if(/^#\/(account|admin|more)/.test(location.hash))route()})});
// return from Google / password-recovery link: tokens arrive in the URL fragment
(async function(){const h=location.hash;if(/^#error=|[#&]error_description=/.test(h)){history.replaceState(null,'','#/account');toast('تعذّر تسجيل الدخول');return}
 if(!/^#(.*&)?access_token=/.test(h))return;const q=new URLSearchParams(h.slice(1));const t=q.get('access_token');history.replaceState(null,'','#/');if(!t||!await sbReady())return;
 try{const r=await fetch(SB.url+'/auth/v1/user',{headers:H(t)});if(!r.ok)throw 0;const u=await r.json();A={tok:t,ref:q.get('refresh_token'),exp:Date.now()+((+q.get('expires_in')||3600)-60)*1000,id:u.id,email:u.email};aSave();
  if(q.get('type')=='recovery'){await sync();location.hash='#/newpw';route();return}await sync();toast('أهلاً بيك');route()}catch(_){toast('تعذّر تسجيل الدخول')}})();
const em=s=>/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(s);
view.account=()=>{
 if(A){app.innerHTML=`<h1>حسابي</h1><div class="card"><div class="mut">مسجّل دخول بـ</div><b dir="ltr">${esc(A.email)}</b><p class="mut">المستويات اللي بتتفعّل لحسابك بتظهر على أي جهاز تدخل منه.</p><button class="btn" id="sy">تحديث مستوياتي</button> <button class="btn g" id="lo">تسجيل خروج</button></div>${ADM?'<a class="card" href="#/admin"><div class="big">🛠️</div>لوحة الأدمن</a>':''}`;
  $('#sy').onclick=async()=>{await sync();toast('تم التحديث');route()};$('#lo').onclick=async()=>{A=null;ADM=false;aSave();for(const k of Object.keys(S.unl))if(!(S.proof&&S.proof[k]))delete S.unl[k];save();for(const k in D)delete D[k];for(const k in FUL)delete FUL[k];try{await caches.delete(PK)}catch(_){}toast('تم الخروج');route()};return}
 if(!document.getElementById('gate')){document.documentElement.classList.remove('auth');if(GATE0)app.innerHTML=GATE0;else{location.replace(location.pathname+location.search);return}}
 const msg=t=>$('#am').textContent=t;
 const go=async mode=>{const e=$('#em').value.trim().toLowerCase(),p=$('#pw').value;if(!em(e))return msg('اكتب إيميل صحيح');if(p.length<8)return msg('كلمة السر لازم 8 حروف على الأقل');if(!await sbReady())return msg('مفيش اتصال بالخدمة');
  msg('...');try{if(mode=='su'){const r=await gotrue('signup',{email:e,password:p});if(!r.ok)return msg(r.status==429?'محاولات كتير، جرّب بعد شوية':'تعذّر إنشاء الحساب: '+((r.d&&(r.d.msg||r.d.error_description))||r.status));
    if(setSess(r.d)){await sync();toast('تم إنشاء الحساب');location.hash='#/';route()}else msg('اتبعتلك إيميل تأكيد. افتحه وبعدين اضغط دخول.')}
   else{const r=await gotrue('token?grant_type=password',{email:e,password:p});if(!r.ok)return msg(r.status==429?'محاولات كتير، جرّب بعد شوية':(r.d&&r.d.msg=='Email not confirmed'?'لازم تأكد الإيميل الأول من الرسالة اللي وصلتك':'إيميل أو كلمة سر غلط'));setSess(r.d);await sync();toast('أهلاً بيك');location.hash='#/';route()}}catch(_){msg('مفيش اتصال')}};
 $('#li').onclick=()=>go('li');$('#su').onclick=()=>go('su');
 $('#gg').onclick=async()=>{if(!await sbReady())return msg('مفيش اتصال بالخدمة');location.href=SB.url+'/auth/v1/authorize?provider=google&redirect_to='+encodeURIComponent(location.origin+'/')};
 $('#fp').onclick=async()=>{const e=$('#em').value.trim().toLowerCase();if(!em(e))return msg('اكتب إيميلك فوق الأول');if(!await sbReady())return msg('مفيش اتصال بالخدمة');const r=await gotrue('recover',{email:e,redirect_to:location.origin+'/'}).catch(()=>({ok:false}));msg(r.ok?'لو الإيميل مسجّل هيوصلك لينك لتغيير كلمة السر.':r.status==429?'محاولات كتير، جرّب بعد شوية':'تعذّر الإرسال')}};
view.newpw=()=>{if(!A){location.hash='#/account';return}app.innerHTML='<h1>كلمة سر جديدة</h1><div class="card"><input id="np" type="password" dir="ltr" placeholder="8 حروف على الأقل" autocomplete="new-password"><div style="height:10px"></div><button class="btn" id="npb">حفظ</button><div id="nm2" class="mut" style="margin-top:8px"></div></div>';
 $('#npb').onclick=async()=>{const p=$('#np').value;if(p.length<8)return $('#nm2').textContent='8 حروف على الأقل';const t=await token();const r=await fetch(SB.url+'/auth/v1/user',{method:'PUT',headers:H(t),body:JSON.stringify({password:p})});if(r.ok){toast('تم تغيير كلمة السر');location.hash='#/account'}else $('#nm2').textContent='تعذّر التغيير'}};
// pay screen: request tied to the account
const _pay=view.pay;view.pay=([c,n])=>{_pay([c,n]);n=+n;const h0=location.hash;const box=document.createElement('div');
 if(!A){box.innerHTML='<h2>عندك حساب؟</h2><div class="card"><p class="mut">سجّل دخول عشان طلبك يوصل للأدمن ويتفعّل على حسابك تلقائي.</p><a class="btn" href="#/account">تسجيل الدخول</a></div>'}
 else{box.innerHTML=`<h2>طلب فتح على حسابي</h2><div class="card"><p class="mut">بعد التحويل ابعت الطلب هنا، ولما الأدمن يوافق المستوى بيتفتح لحسابك.</p><input id="rph" placeholder="رقم موبايلك" inputmode="numeric"><div style="height:8px"></div><input id="rnt" placeholder="ملاحظة (اختياري)" maxlength="300"><div style="height:8px"></div><button class="btn" id="rq">ابعت الطلب</button></div>`;
  setTimeout(()=>{if(location.hash!==h0)return;const b=$('#rq');if(b)b.onclick=async()=>{b.disabled=true;b.textContent='جاري الإرسال…';try{await rest('hsk_requests',{method:'POST',h:{Prefer:'return=minimal'},body:{user_id:A.id,email:A.email,c,n,phone:$('#rph').value.replace(/\D/g,'').slice(0,20)||null,note:$('#rnt').value.slice(0,300)||null}});toast('✅ الطلب اتبعت');b.textContent='تم الإرسال';sync().catch(()=>{})}catch(_){toast('تعذّر الإرسال، جرّب تاني');b.textContent='ابعت الطلب';b.disabled=false}}},0)}
 app.appendChild(box)};
view.admin=async()=>{
 if(!A){app.innerHTML='<h1>الأدمن</h1><div class="card"><p>سجّل دخول بإيميل الأدمن.</p><a class="btn" href="#/account">تسجيل الدخول</a></div>';return}
 app.innerHTML='<h1>لوحة الأدمن</h1><p class="mut">جاري التحميل…</p>';await sync();
 if(!/^#\/admin/.test(location.hash))return;
 if(!ADM){app.innerHTML='<h1>الأدمن</h1><div class="card"><p>الحساب ده مش أدمن.</p></div>';return}
 try{const [pr,rq,un]=await Promise.all([rest('hsk_profiles?select=user_id,email,name,created_at,last_seen&order=created_at.desc&limit=500',{h:{Prefer:'count=exact'}}),rest('hsk_requests?select=id,email,c,n,phone,note,status,created_at&order=created_at.desc&limit=200'),rest('hsk_unlocks?select=user_id,c,n&limit=5000')]);
  if(!/^#\/admin/.test(location.hash))return;
  const total=(pr.h.get('content-range')||'').split('/')[1]||pr.d.length;const pend=rq.d.filter(x=>x.status=='pending');const by={};un.d.forEach(x=>(by[x.user_id]=by[x.user_id]||[]).push(x.c+x.n));
  const wk=Date.now()-7*864e5,act=pr.d.filter(p=>Date.parse(p.last_seen)>wk).length;
  const LV=Object.entries(CUR).flatMap(([c,v])=>v.lv.map(n=>`<option value="${c}|${n}">${esc(LN(c,n))}</option>`)).join('');
  app.innerHTML=`<h1>لوحة الأدمن 🛠️</h1><div class="grid"><div class="card"><div class="big">${total}</div>طلاب</div><div class="card"><div class="big">${act}</div>نشطين آخر 7 أيام</div><div class="card"><div class="big">${pend.length}</div>طلبات معلّقة</div><div class="card"><div class="big">${un.d.length}</div>مستويات مفعّلة</div></div>
  <h2>الطلبات</h2>${rq.d.length?rq.d.slice(0,50).map(r=>`<div class="card"><div class="row"><b dir="ltr">${esc(r.email)}</b><span class="sp"></span>${esc(LN(r.c,r.n))}</div><div class="mut">${esc(r.phone||'-')} · ${esc((r.note||'').slice(0,300))} · ${esc(r.created_at.slice(0,10))} · ${r.status=='pending'?'⏳ معلّق':r.status=='approved'?'✅ اتوافق':'❌ مرفوض'}</div>${r.status=='pending'?`<div style="margin-top:8px"><button class="btn ap" data-id="${r.id}">موافقة وفتح</button> <button class="btn g rj" data-id="${r.id}">رفض</button></div>`:''}</div>`).join(''):'<p class="mut">مفيش طلبات.</p>'}
  <h2>تفعيل يدوي</h2><div class="card"><input id="ge" type="email" dir="ltr" placeholder="إيميل الطالب"><div style="height:8px"></div><select id="gl">${LV}</select><div style="height:8px"></div><button class="btn" id="gon">تفعيل</button> <button class="btn g" id="goff">إلغاء التفعيل</button></div>
  <h2>الطلاب</h2><input id="fq" placeholder="ابحث بالإيميل أو الاسم">${'<div id="ul"></div>'}`;
  const draw=q=>{$('#ul').innerHTML=pr.d.filter(p=>!q||(p.email+' '+(p.name||'')).toLowerCase().includes(q)).slice(0,100).map(p=>`<div class="card"><div class="row"><b dir="ltr">${esc(p.email)}</b><span class="sp"></span>${esc(p.name||'')}</div><div class="mut">${esc(p.created_at.slice(0,10))} · مستويات: ${esc((by[p.user_id]||[]).join(' ، ')||'-')}</div></div>`).join('')||'<p class="mut">مفيش نتائج.</p>'};draw('');$('#fq').oninput=e=>draw(e.target.value.toLowerCase());
  const dec=async(id,ok)=>{try{await rest('rpc/hsk_admin_decide',{method:'POST',body:{p_id:+id,p_approve:ok}});toast('تم');view.admin()}catch(_){toast('تعذّر التنفيذ')}};
  document.querySelectorAll('.ap').forEach(b=>b.onclick=()=>dec(b.dataset.id,true));document.querySelectorAll('.rj').forEach(b=>b.onclick=()=>dec(b.dataset.id,false));
  const gr=async on=>{const [c,n]=$('#gl').value.split('|');try{const r=await rest('rpc/hsk_admin_grant',{method:'POST',body:{p_email:$('#ge').value,p_c:c,p_n:+n,p_on:on}});toast(r.d=='ok'?'تم':'مفيش طالب بالإيميل ده');if(r.d=='ok')view.admin()}catch(_){toast('تعذّر التنفيذ')}};
  $('#gon').onclick=()=>gr(true);$('#goff').onclick=()=>gr(false)}catch(_){app.innerHTML='<h1>الأدمن</h1><div class="card"><p>تعذّر التحميل. جرّب تاني.</p></div>'}};

// v30: redeem a general unlock code (admin picks discount %, max uses and the levels it covers)
const _pay2=view.pay;view.pay=([c,n])=>{_pay2([c,n]);const h0=location.hash;const box=document.createElement('div');
 box.innerHTML='<h2>عندك كود تفعيل؟</h2><div class="card"><p class="mut">الكود بيفتح المستويات اللي هو مخصص لها على حسابك على طول.</p><input id="gc" placeholder="XXXX-XXXX" dir="ltr" autocapitalize="characters"><div style="height:8px"></div><button class="btn" id="gcb">تفعيل الكود</button><div id="gcm" class="mut" style="margin-top:8px"></div></div>';
 app.appendChild(box);
 setTimeout(()=>{if(location.hash!==h0)return;const b=$('#gcb');if(!b)return;b.onclick=async()=>{const m=$('#gcm');const code=$('#gc').value.trim();if(!code)return m.textContent='اكتب الكود';if(!A)return m.textContent='سجّل دخول الأول عشان الكود يتفعّل على حسابك.';
  b.disabled=true;m.textContent='...';
  try{const r=await rest('rpc/hsk_redeem_code',{method:'POST',body:{p_code:code}});const d=r.d||{};
   if(d.ok){const lv=(d.levels||[]).map(x=>x[0]==='all'?'كل المستويات':LN(x[0],+x[1])).join(' ، ');
    await sync();delete D[c];delete FUL[c+n];m.innerHTML='✅ تم فتح: '+esc(lv)+(d.percent?' · خصم '+d.percent+'%':'');toast('اتفعّل');
    setTimeout(()=>{location.hash='#/level/'+c+'/'+n;route()},900)}
   else m.textContent=d.error==='used_up'?'الكود خلص عدد استخداماته.':d.error==='slow_down'?'محاولات كتير، جرّب بعد شوية.':d.error==='auth'?'سجّل دخول الأول.':'كود غلط.'}catch(_){m.textContent='تعذّر التفعيل، جرّب تاني'}
  b.disabled=false}},0)};

// re-route once the account view exists: app.js boots before this file defines view.account
if(!document.querySelector('#li')||!document.querySelector('#li').onclick)route();
