'use strict';
// v29: study reminders (web push + calendar file) and shareable progress card / level certificate.
const b64u=s=>{const p='='.repeat((4-s.length%4)%4),r=atob((s+p).replace(/-/g,'+').replace(/_/g,'/'));return Uint8Array.from(r,c=>c.charCodeAt(0))};
const buf2b64=b=>btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
const sbRpc=(fn,body)=>fetch(SB.url+'/rest/v1/rpc/'+fn,{method:'POST',headers:{apikey:SB.key,Authorization:'Bearer '+SB.key,'Content-Type':'application/json'},body:JSON.stringify(body)});
const pushOK=()=>'serviceWorker' in navigator&&'PushManager' in window&&'Notification' in window;
const vapidKey=async()=>{try{return (await (await fetch('/api/config')).json()).vapid||''}catch(_){return ''}};
async function pushSave(sub){const j=sub.toJSON();const r=await sbRpc('hsk_push_save',{p_endpoint:j.endpoint,p_p256dh:j.keys.p256dh,p_auth:j.keys.auth});if(!r.ok)throw new Error('save')}
async function pushOn(){const vk=await vapidKey();if(!vk)throw new Error('cfg');if(!SB.url)await sbReady();
 const perm=await Notification.requestPermission();if(perm!=='granted')throw new Error('perm');
 const reg=await navigator.serviceWorker.ready;let sub=await reg.pushManager.getSubscription();
 if(!sub)sub=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:b64u(vk)});
 await pushSave(sub);S.push=1;S.pushDay=new Date().toISOString().slice(0,10);save()}
async function pushOff(){try{const reg=await navigator.serviceWorker.ready,sub=await reg.pushManager.getSubscription();if(sub){await sbRpc('hsk_push_del',{p_endpoint:sub.endpoint}).catch(()=>{});await sub.unsubscribe()}}catch(_){}S.push=0;save()}
// once a day, tell the server the app was opened (so it skips the reminder on days you already studied)
(async()=>{if(!S.push||!pushOK()||Notification.permission!=='granted')return;const d=new Date().toISOString().slice(0,10);if(S.pushDay===d)return;
 try{if(!await sbReady())return;const reg=await navigator.serviceWorker.ready,sub=await reg.pushManager.getSubscription();if(sub){await pushSave(sub);S.pushDay=d;save()}else{S.push=0;save()}}catch(_){}})();
function ics(h){const z=n=>String(n).padStart(2,'0'),d=new Date(),ds=`${d.getFullYear()}${z(d.getMonth()+1)}${z(d.getDate())}`,t=z(h)+'0000';
 return ['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//HSK with Omar//AR','BEGIN:VEVENT','UID:hsk-daily-reminder@hsk-with-omar','DTSTAMP:'+ds+'T000000Z','DTSTART:'+ds+'T'+t,'DTEND:'+ds+'T'+z(h)+'1500','RRULE:FREQ=DAILY','SUMMARY:\u0645\u0630\u0627\u0643\u0631\u0629 \u0627\u0644\u0635\u064a\u0646\u064a \u0645\u0639 HSK \u0645\u0639 \u0639\u0645\u0631','DESCRIPTION:10 \u062f\u0642\u0627\u064a\u0642 \u0645\u0630\u0627\u0643\u0631\u0629 \u0627\u0644\u064a\u0648\u0645.','BEGIN:VALARM','ACTION:DISPLAY','DESCRIPTION:HSK','TRIGGER:PT0S','END:VALARM','END:VEVENT','END:VCALENDAR'].join('\r\n')}
view.reminders=async()=>{const can=pushOK(),on=!!S.push&&can&&Notification.permission==='granted';const vk=can?await vapidKey():'';
 app.innerHTML=`<h1>🔔 تذكير المذاكرة</h1><div class="card"><p>${can&&vk?'تنبيه كل يوم الساعة 5 العصر (بتوقيت القاهرة) على موبايلك، ومش بيوصلك لو فتحت المنصة النهارده.':'التنبيهات من الموقع مش متاحة على المتصفح ده.'}</p>${can&&vk?`<button class="btn" id="pn">${on?'إيقاف التذكير':'تفعيل التذكير'}</button><div id="pm" class="mut" style="margin-top:8px"></div><p class="mut">على الآيفون: لازم تضيف المنصة للشاشة الرئيسية الأول (مشاركة ثم إضافة إلى الشاشة الرئيسية) وبعدين تفعّل التذكير.</p>`:''}</div>
 <h2>تذكير في تقويم الموبايل</h2><div class="card"><p class="mut">بيشتغل على أي موبايل من غير إنترنت. ينزّل ملف تضيفه لتقويمك وبيرن كل يوم.</p><label>الساعة</label><select id="hh">${[7,9,12,15,17,19,20,21,22].map(h=>`<option value="${h}" ${h===17?'selected':''}>${h>12?h-12:h} ${h>=12?'مساءً':'صباحاً'}</option>`).join('')}</select><div style="height:10px"></div><button class="btn g" id="ic">تنزيل ملف التذكير</button></div>`;
 const pn=$('#pn');if(pn)pn.onclick=async()=>{pn.disabled=true;const m=$('#pm');try{if(on){await pushOff();toast('اتوقف التذكير')}else{await pushOn();toast('✅ اتفعّل التذكير')}view.reminders()}catch(e){m.textContent=e.message==='perm'?'لازم تسمح بالإشعارات من إعدادات المتصفح.':'تعذّر التفعيل، جرّب تاني.';pn.disabled=false}};
 $('#ic').onclick=()=>{const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([ics(+$('#hh').value)],{type:'text/calendar'}));a.download='hsk-reminder.ics';document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),4000)}};
// ---- shareable progress card + certificate (drawn on a canvas, image saved on the user's device)
const lvDone=(c,n)=>Object.keys(S.learned).filter(k=>k.startsWith(c+':'+n+':')).length;
function cv(w,h){const c=document.createElement('canvas');c.width=w;c.height=h;return c}
const FF='"Noto Sans Arabic","Segoe UI",Tahoma,Arial,sans-serif',ZF='"Noto Sans SC","PingFang SC","Microsoft YaHei",SimSun,sans-serif';
function txt(x,y,t,sz,col,o={}){x.save();x.direction=o.dir||'rtl';x.textAlign='center';x.fillStyle=col;x.font=(o.w||'700')+' '+sz+'px '+(o.zh?ZF:FF);x.fillText(t,o.x||x.canvas.width/2,y);x.restore()}
const fmtD=()=>new Date().toLocaleDateString('ar-EG',{year:'numeric',month:'long',day:'numeric'});
function progressCard(){const c=cv(1080,1350),x=c.getContext('2d');const g=x.createLinearGradient(0,0,1080,1350);g.addColorStop(0,'#0b1020');g.addColorStop(1,'#1d3a7a');x.fillStyle=g;x.fillRect(0,0,1080,1350);
 x.strokeStyle='#f5c451';x.lineWidth=6;x.strokeRect(40,40,1000,1270);
 txt(x,300,'学',260,'#f5c451',{zh:1});txt(x,400,'HSK مع عمر',72,'#fff');txt(x,490,S.name?S.name:'طالب صيني',64,'#9fd0ff');
 const tot=Object.keys(S.learned).length,box=[[tot,'كلمة اتعلمتها'],[S.pts,'نقطة'],[streak(),'يوم متتالي'],[Object.keys(S.days).length,'يوم مذاكرة']];
 box.forEach((b,i)=>{const bx=110+(i%2)*450,by=580+Math.floor(i/2)*270;x.fillStyle='rgba(255,255,255,.08)';x.beginPath();x.roundRect(bx,by,410,230,28);x.fill();txt(x,by+120,String(b[0]),104,'#fff',{x:bx+205});txt(x,by+190,b[1],40,'#f5c451',{x:bx+205,w:'500'})});
 txt(x,1180,'بتعلّم صيني بالعربي',46,'#fff',{w:'500'});txt(x,1250,location.host,38,'#9fd0ff',{dir:'ltr',w:'500'});return c}
function certCard(name,lv,words,total){const c=cv(1600,1130),x=c.getContext('2d');x.fillStyle='#fffaf0';x.fillRect(0,0,1600,1130);x.strokeStyle='#b8860b';x.lineWidth=14;x.strokeRect(40,40,1520,1050);x.lineWidth=3;x.strokeRect(70,70,1460,990);
 txt(x,190,'学',130,'#b8860b',{zh:1});txt(x,290,'شهادة إتمام مستوى',92,'#0b1020');txt(x,380,'تشهد منصة HSK مع عمر بأن',46,'#444',{w:'500'});
 txt(x,520,name,110,'#1d3a7a');txt(x,630,'أتمّ بنجاح مستوى',46,'#444',{w:'500'});txt(x,740,lv,92,'#0b1020',{dir:'ltr'});txt(x,820,'وتعلّم '+words+' من '+total+' كلمة',46,'#444',{w:'500'});
 txt(x,940,fmtD(),42,'#444',{w:'500'});txt(x,1015,'شهادة من المنصة وليست شهادة HSK الرسمية',34,'#777',{w:'400'});return c}
const dl=(c,fn)=>{const a=document.createElement('a');a.href=c.toDataURL('image/png');a.download=fn;document.body.appendChild(a);a.click();a.remove()};
async function share(c,fn,t){try{const bl=await new Promise(r=>c.toBlob(r,'image/png'));const f=new File([bl],fn,{type:'image/png'});if(navigator.canShare&&navigator.canShare({files:[f]})){await navigator.share({files:[f],text:t});return}}catch(e){if(e&&e.name==='AbortError')return}
 dl(c,fn);toast('اتحفظت الصورة، ابعتها لأصحابك')}
view.cert=async()=>{await baseLoad();const done=[];for(const [c,v] of Object.entries(CUR))for(const n of v.lv){const N=BASE.cnt[c][n],d=lvDone(c,n);if(d>=Math.ceil(N*.9))done.push([c,n,N,d])}
 app.innerHTML=`<h1>🎓 تقدّمي وشهادتي</h1><div class="card"><label>الاسم اللي هيظهر</label><input id="cn" value="${esc(S.name)}" placeholder="اسمك"><div style="height:10px"></div><canvas id="pv" style="width:100%;max-width:340px;border-radius:12px"></canvas><div class="row" style="margin-top:10px"><button class="btn" id="ps">مشاركة</button><button class="btn g" id="pd">حفظ الصورة</button></div></div>
 <h2>شهادات المستويات</h2>${done.length?done.map(([c,n,N,d],i)=>`<div class="card"><b>${LN(c,n)}</b><div class="mut">اتعلّمت ${d} من ${N} كلمة</div><div class="row" style="margin-top:8px"><button class="btn sm cs" data-i="${i}">مشاركة الشهادة</button> <button class="btn sm g cd" data-i="${i}">حفظ</button></div></div>`).join(''):'<div class="card mut">الشهادة بتظهر لما تتعلّم 90% من كلمات أي مستوى. كمّل مذاكرة!</div>'}`;
 const nm=()=>($('#cn').value.trim()||'طالب صيني').slice(0,40);const draw=()=>{const c=progressCard();const p=$('#pv');p.width=360;p.height=450;p.getContext('2d').drawImage(c,0,0,360,450)};
 $('#cn').oninput=()=>{S.name=$('#cn').value.trim().slice(0,40);save();draw()};draw();
 const T='تعلّم الصينية بالعربي مع HSK مع عمر: '+location.origin+location.pathname;
 $('#ps').onclick=()=>share(progressCard(),'hsk-progress.png',T);$('#pd').onclick=()=>dl(progressCard(),'hsk-progress.png');
 document.querySelectorAll('.cs').forEach(b=>b.onclick=()=>{const [c,n,N,d]=done[b.dataset.i];share(certCard(nm(),LN(c,n),d,N),'hsk-certificate.png',T)});
 document.querySelectorAll('.cd').forEach(b=>b.onclick=()=>{const [c,n,N,d]=done[b.dataset.i];dl(certCard(nm(),LN(c,n),d,N),'hsk-certificate.png')})};
route();
