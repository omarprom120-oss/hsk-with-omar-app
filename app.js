'use strict';
const $=s=>document.querySelector(s),app=$('#app');
const WA='201119436671';
const CUR={hsk2:{t:'HSK 2.0 (المنهج القديم)',s:'6 مستويات · 5000 كلمة',lv:[1,2,3,4,5,6]},hsk3:{t:'HSK 3.0 (المنهج الجديد)',s:'7 مستويات · 11,092 كلمة',lv:[1,2,3,4,5,6,7]},yct:{t:'YCT للناشئين',s:'4 مستويات · 600 كلمة',lv:[1,2,3,4]}};
const LN=(c,n)=>c==='hsk3'&&n==7?'HSK 3.0 · المستوى 7-9':c==='yct'?'YCT '+n:(c==='hsk3'?'HSK 3.0 ':'HSK ')+n;
const PRICE=100;
let S=JSON.parse(localStorage.getItem('hsk')||'{}');
S.learned=S.learned||{};S.srs=S.srs||{};S.pts=S.pts||0;S.unl=S.unl||{};S.hist=S.hist||[];S.days=S.days||{};S.en=S.en||false;S.name=S.name||'';
const save=()=>localStorage.setItem('hsk',JSON.stringify(S));
const D={};
let BASE=null;const CNT={},FUL={};
const baseLoad=()=>BASE?Promise.resolve(BASE):fetch('base.json').then(r=>r.json()).then(j=>BASE=j);
const PK='hsk-paid',WEEK=6048e5;
// Paid levels come from /api/level after the server verifies a code or an account unlock; kept in the Cache API for offline use.
async function getFull(c,n){const k=c+n;if(FUL[k])return FUL[k];let pc=null;try{pc=await caches.open(PK)}catch(_){}
 const rq=new Request(location.origin+'/_p/'+k);let hit=null;
 try{const m=pc&&await pc.match(rq);if(m)hit=await m.json()}catch(_){}
 if(hit&&Date.now()-hit.t<WEEK){return FUL[k]=hit.j}
 let tk=null;try{tk=typeof token==='function'?await token():null}catch(_){}
 const pr=(S.proof||{})[k];
 if(tk||pr){try{const r=await fetch('/api/level',{method:'POST',headers:{'content-type':'application/json',...(tk?{Authorization:'Bearer '+tk}:{})},body:JSON.stringify({c,n,phone:pr&&pr.phone,code:pr&&pr.code})});
  if(r.ok){const j=await r.json();try{pc&&await pc.put(rq,new Response(JSON.stringify({t:Date.now(),j})))}catch(_){}return FUL[k]=j}
  if(r.status===403){delete S.unl[k];if(S.proof)delete S.proof[k];save();try{pc&&await pc.delete(rq)}catch(_){}return null}}catch(_){}}
 return hit?(FUL[k]=hit.j):null}
async function load(c){if(D[c])return D[c];await baseLoad();const o={};CNT[c]=BASE.cnt[c];
 for(const n of CUR[c].lv)o[n]=n===1?BASE.fr[c]:[];
 await Promise.all(CUR[c].lv.filter(n=>n>1&&S.unl[c+n]).map(async n=>{const j=await getFull(c,n);if(j){o[n]=j.w;if(j.ex){await exLoad();EX[c+':'+n]=j.ex}}}));
 return D[c]=o}
const cntOf=(c,n,d)=>(CNT[c]&&CNT[c][n])||d[n].length;
const key=(c,n,h)=>c+':'+n+':'+h;
const esc=s=>String(s??'').replace(/[&<>"]/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[m]));
const mean=w=>S.en?(w.en||w.ar):(w.ar||w.en);
let AU=null;fetch('audio.json').then(r=>r.json()).then(j=>AU=j).catch(()=>{});let curA=null;
function sayTTS(t){try{speechSynthesis.cancel();const u=new SpeechSynthesisUtterance(t);u.lang='zh-CN';u.rate=.85;speechSynthesis.speak(u)}catch(e){}}
const WARM=new Set();
function warm(list){if(!list||!AU)return;
 const ids=list.slice(0,30).map(w=>AU[w.h]).filter(Boolean);
 if(!ids.length)return;
 const sw=navigator.serviceWorker&&navigator.serviceWorker.controller;
 if(sw){sw.postMessage({type:'cache-audio',ids});return}
 ids.forEach(id=>{if(WARM.has(id))return;WARM.add(id);
  fetch('audio/'+id+'.mp3',{cache:'force-cache'}).then(r=>{if(!r.ok)throw new Error('HTTP '+r.status)}).catch(e=>{WARM.delete(id);console.warn('[audio] could not preload audio/'+id+'.mp3:',e.message)})})}
function say(t){try{speechSynthesis.cancel()}catch(e){}if(curA){try{curA.pause()}catch(e){}curA=null}
 const id=AU&&AU[t];
 if(!id){console.warn('[audio] no bundled file for "'+t+'" - using the device voice');return sayTTS(t)}
 fetch('audio/'+id+'.mp3',{cache:'force-cache'}).then(r=>{if(!r.ok)throw new Error('HTTP '+r.status);return r.blob()}).then(b=>{const a=new Audio(URL.createObjectURL(b));curA=a;a.onended=()=>URL.revokeObjectURL(a.src);return a.play()})
  .catch(e=>{console.warn('[audio] bundled file missing for "'+t+'" (audio/'+id+'.mp3): '+e.message+' - falling back to the device voice');sayTTS(t)})}
function sayOld(t){try{speechSynthesis.cancel();const u=new SpeechSynthesisUtterance(t);u.lang='zh-CN';u.rate=.85;speechSynthesis.speak(u)}catch(e){}}
function toast(m){const d=document.createElement('div');d.className='toast';d.textContent=m;document.body.appendChild(d);setTimeout(()=>d.remove(),2200)}
function addPts(n){S.pts+=n;const d=new Date().toISOString().slice(0,10);S.days[d]=(S.days[d]||0)+1;save();hdr()}
function streak(){let n=0,d=new Date();while(S.days[d.toISOString().slice(0,10)]){n++;d.setDate(d.getDate()-1)}return n}
function hdr(){$('#pts').textContent='⭐ '+S.pts;$('#stk').textContent='🔥 '+streak()}
const free=(c,n)=>n===1;
const unlocked=(c,n)=>free(c,n)||S.unl[c+n];
const shuf=a=>{a=a.slice();for(let i=a.length-1;i>0;i--){const j=Math.random()*(i+1)|0;[a[i],a[j]]=[a[j],a[i]]}return a};
const tag=w=>'';
// SRS (Leitner)
const BOX=[0,1,2,4,8,16];
function srsRate(k,ok){const s=S.srs[k]||{b:0};s.b=ok?Math.min(5,s.b+1):0;s.due=Date.now()+BOX[s.b]*864e5;S.srs[k]=s;if(ok)S.learned[k]=1;save()}
const dueKeys=()=>Object.entries(S.srs).filter(([k,v])=>v.due<=Date.now()).map(([k])=>k);
// unlock codes (manual payment flow)
const view={};
const authed=()=>{try{return !!JSON.parse(localStorage.getItem('hska'))}catch(_){return false}};
function route(){const g=!authed();document.body.classList.toggle('gated',g);if(g){if(!view.account)return;window.scrollTo(0,0);return view.account([])}const h=(location.hash.slice(1).split('?')[0])||'/';const p=h.split('/').filter(Boolean);const r=p[0]||'home';if(lazy(r))return;
 document.querySelectorAll('nav.tab a').forEach(a=>a.classList.toggle('on',a.dataset.r===(['level','study','lessons','pay'].includes(r)?'levels':r)));
 window.scrollTo(0,0);(view[r]||view.home)(p.slice(1))}
const LAZY={admin:['admin.js','vids.js'],cert:['extra.js'],reminders:['extra.js']};let lzBusy=false;
function lazy(r){const need=(LAZY[r]||[]).filter(f=>!document.querySelector('script[data-lz="'+f+'"]'));if(!need.length)return false;if(lzBusy)return true;lzBusy=true;
 (function n(i){if(i>=need.length){lzBusy=false;route();return}const s=document.createElement('script');s.src=need[i];s.dataset.lz=need[i];s.onload=s.onerror=()=>n(i+1);document.body.appendChild(s)})(0);return true}
addEventListener('hashchange',route);
view.home=async()=>{const t=Object.values(S.learned).length;
 app.innerHTML=`<div class="hero"><h1>اتعلّم الصيني من الصفر لـ HSK 6 — بالعربي</h1><p class="mut">11,065 كلمة HSK 3.0 · 4,997 كلمة HSK 2.0 · 600 كلمة YCT · كل مستوى أول مجاني</p><div class="row"><a class="btn" href="#/levels">ابدأ دلوقتي</a><a class="btn g" href="#/placement">حدّد مستواك</a></div></div>
 <div class="grid"><div class="card"><div class="big">${t}</div><div class="mut">كلمة اتعلمتها</div></div><div class="card"><div class="big">${streak()}🔥</div><div class="mut">أيام متتالية</div></div><div class="card"><div class="big">${dueKeys().length}</div><div class="mut">كلمات للمراجعة اليوم</div></div></div>
 <h2>المناهج</h2><div class="grid" style="grid-template-columns:repeat(auto-fill,minmax(260px,1fr))">${Object.entries(CUR).map(([c,v])=>`<a class="card" href="#/levels/${c}"><b>${v.t}</b><div class="mut">${v.s}</div></a>`).join('')}</div>
 <h2>ليه المنصة؟</h2><div class="grid" style="grid-template-columns:repeat(auto-fill,minmax(220px,1fr))"><div class="card">🔤 ترجمة عربية لكل كلمة<br><span class="mut">مع النطق والبينيين</span></div><div class="card">🧠 مراجعة بالتكرار المتباعد<br><span class="mut">الكلمة ترجع قبل ما تنساها</span></div><div class="card">🎮 ألعاب واختبارات<br><span class="mut">مطابقة، سلم وثعبان، اختبار نهائي</span></div><div class="card">📴 بتشتغل من غير نت<br><span class="mut">ثبّتها على موبايلك كتطبيق</span></div></div>
 <h2>الأسعار</h2><div class="card">كل مستوى <b>${PRICE} ج.م</b> · المستوى الأول من كل منهج <span class="pill free">مجاني</span><br><a class="btn sm" style="margin-top:10px" href="https://wa.me/${WA}">تواصل واتساب</a></div>`;};
view.levels=async([c])=>{c=c||'hsk2';
 const tabs=`<div class="tabs">${Object.entries(CUR).map(([k,v])=>`<a class="${k===c?'on':''}" href="#/levels/${k}">${v.t}</a>`).join('')}</div>`;
 const d=await load(c);
 app.innerHTML=`<h1>المستويات</h1>${tabs}<div class="grid" style="margin-top:12px">${CUR[c].lv.map(n=>{const L=d[n],N=cntOf(c,n,d),l=L.filter(w=>S.learned[key(c,n,w.h)]).length;return `<a class="card" href="#/level/${c}/${n}"><div class="big hz">${'一二三四五六七'[n-1]}</div><b>${LN(c,n)}</b><div class="mut">${N} كلمة</div><div class="bar" style="margin:8px 0"><i style="width:${l/N*100}%"></i></div><span class="pill ${unlocked(c,n)?'free':'lock'}">${free(c,n)?'مجاني':unlocked(c,n)?'مفتوح':PRICE+' ج.م 🔒'}</span></a>`}).join('')}</div>
 ${c==='hsk3'?'<p class="mut">ملاحظة: القائمة الرسمية لـ HSK 3.0 بتنشر المستويات 7 و 8 و 9 كقائمة واحدة (5636 كلمة)، فبنعرضها كمستوى واحد 7-9.</p>':''}`;};
view.level=async([c,n])=>{n=+n;const d=await load(c),L=d[n];const un=unlocked(c,n);
 const ms=[['cards','🃏','البطاقات'],['list','📋','القائمة'],['learn','🧩','الحفظ'],['listen','🎧','الاستماع'],['write','✍️','الكتابة'],['strokes','🖌️','ترتيب الخطوط'],['quiz','📝','الاختبار'],['exam','🏆','الاختبار النهائي'],['lessons','📖','الدروس']];
 app.innerHTML=`<a class="mut" href="#/levels/${c}">← رجوع</a><h1>${LN(c,n)}</h1><p class="mut">${cntOf(c,n,d)} كلمة · تعلمت ${L.filter(w=>S.learned[key(c,n,w.h)]).length}</p>
 ${un&&L.length<cntOf(c,n,d)?'<div class="card" style="border-color:var(--gold)">📶 المستوى مفتوح بس محتاج نت مرة واحدة عشان يتحمّل على الجهاز. بعدها بيشتغل من غير نت.</div>':''}${un?'':`<div class="card" style="border-color:var(--gold)">🔒 المستوى ده مدفوع (${PRICE} ج.م).<br><a class="btn sm" style="margin-top:8px" href="#/pay/${c}/${n}">افتح المستوى</a></div>`}
 <div class="grid" style="margin-top:12px">${ms.map(([m,i,t])=>`<a class="card" href="#/study/${c}/${n}/${m}"><div class="big">${i}</div>${t}</a>`).join('')}</div><div id="vids"></div>`;
 setTimeout(async()=>{const box=document.getElementById('vids');if(!box)return;
  try{const j=await (await fetch('/api/videos?c='+c+'&n='+n)).json();const vs=(j.videos||[]);
   box.innerHTML=vs.length?`<h2>🎬 دروس مرئية (${vs.length})</h2><div class="grid">${vs.map(v=>`<a class="card" href="#/video/${v.id}"><div class="big">▶️</div>${esc(v.title)}<div class="mut">${v.seconds?Math.round(v.seconds/60)+' دقيقة':''}</div></a>`).join('')}</div>`:'<h2>🎬 دروس مرئية</h2><div class="card mut">لسه مفيش فيديوهات للمستوى ده.</div>'}catch(_){box.innerHTML=''}},0);};
view.video=async([id])=>{id=+id;app.innerHTML='<p class="mut">جاري التحميل…</p>';
 let tk=null;try{tk=await token()}catch(_){}
 let r=null;try{r=await fetch('/api/video?id='+id+'&json=1',{headers:tk?{Authorization:'Bearer '+tk}:{}})}catch(_){}
 if(!r)return app.innerHTML='<div class="card">مفيش اتصال</div>';
 if(r.status===403)return app.innerHTML='<div class="card" style="border-color:var(--gold)">🔒 الفيديو ده ضمن مستوى مدفوع. افتح المستوى الأول عشان تشوفه.<br><a class="btn sm" style="margin-top:8px" href="#/levels">المستويات</a></div>';
 if(!r.ok)return app.innerHTML='<div class="card">الفيديو مش متاح دلوقتي.</div>';
 const j=await r.json();if(!j.url)return app.innerHTML='<div class="card">الفيديو مش متاح دلوقتي.</div>';
 app.innerHTML=`<a class="mut" href="javascript:history.back()">← رجوع</a><h1>🎬 درس</h1><div class="card" style="padding:8px"><video controls playsinline preload="metadata" style="width:100%;border-radius:12px;background:#000" src="${esc(j.url)}"></video></div>`;};
function words(c,n,L){return unlocked(c,n)?L:L.slice(0,10)}
let EX=null;const exLoad=()=>EX?Promise.resolve():fetch('ex.json').then(r=>r.json()).then(j=>EX=j).catch(()=>EX={});
const exH=(c,n,w)=>{const D=EX&&EX[c+':'+n],e=D&&(D[w.h+'#'+w.p]||D[w.h]);return e?`<div class="ex"><div class="ez" lang="zh" dir="ltr" data-say="${esc(e[0])}">${esc(e[0])} 🔊</div><div class="mut" dir="ltr">${esc(e[1])}</div><div>${esc(e[2])}</div><div class="mut" style="font-size:11px">مثال مكتوب بالذكاء الاصطناعي</div></div>`:''};
view.study=async([c,n,m,x])=>{n=+n;m=m||'cards';await exLoad();const d=await load(c),L=words(c,n,d[n]);const back=`<a class="mut" href="#/level/${c}/${n}">← ${LN(c,n)}</a>`;
 if(m==='lessons')return lessons(c,n,L,back,+x||0);
 if(m==='list')return app.innerHTML=`${back}<h1>قائمة الكلمات</h1><input id="q" placeholder="ابحث بالصيني أو العربي أو البينيين"><table id="t"></table>`,(()=>{const f=()=>{const q=$('#q').value.trim().toLowerCase();$('#t').innerHTML=L.filter(w=>!q||w.h.includes(q)||w.p.toLowerCase().includes(q)||(w.ar||'').includes(q)||(w.en||'').toLowerCase().includes(q)).slice(0,300).map(w=>`<tr><td class="h hz" data-say="${w.h}">${esc(w.h)}</td><td>${esc(w.p)}</td><td>${esc(w.ar)} ${tag(w)}<br><span class="mut" dir="ltr">${esc(w.en)}</span>${exH(c,n,w)}</td></tr>`).join('')};$('#q').oninput=f;f()})();
 const k=w=>key(c,n,w.h);
 if(m==='cards'){let i=0,q=shuf(L);const show=()=>{const w=q[i%q.length];app.innerHTML=`${back}<div class="row"><span class="chip">${i%q.length+1} / ${q.length}</span><span class="sp"></span><span class="mut">اضغط على البطاقة لتقلبها</span></div><div class="fc" id="fc"><div><section><div class="hz">${esc(w.h)}</div><div>${esc(w.p)}</div><button class="btn sm g" id="sp">🔊 استمع</button></section><section><div class="big">${esc(mean(w))}</div><div class="mut" dir="ltr">${esc(w.en)}</div>${tag(w)}${exH(c,n,w)}</section></div></div><div class="row"><button class="btn g sp" id="no" style="flex:1">❌ لسه</button><button class="btn" id="yes" style="flex:1">✅ عرفتها</button></div>`;$('#fc').onclick=e=>{if(e.target.id==='sp'){say(w.h);return}$('#fc').classList.toggle('f')};say(w.h);$('#yes').onclick=()=>{srsRate(k(w),1);addPts(2);i++;show()};$('#no').onclick=()=>{srsRate(k(w),0);i++;show()}};return show()}
 if(m==='learn'){let i=0;const q=L.slice(0,40);const show=()=>{if(i>=q.length)return app.innerHTML=`${back}<div class="card">🎉 خلصت المجموعة</div>`;const w=q[i];app.innerHTML=`${back}<div class="card" style="text-align:center"><div class="hz" style="font-size:70px">${esc(w.h)}</div><div>${esc(w.p)} <button class="btn sm g" data-say="${w.h}">🔊</button></div><div class="big" style="font-size:24px">${esc(mean(w))}</div></div><p class="mut">اكتب المعنى بالبينيين بدون نغمات (مثال: ni hao)</p><input id="a" dir="ltr" autocomplete="off" autofocus><div style="height:10px"></div><button class="btn" id="go">تحقق</button>`;const norm=s=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/\s+/g,'').replace(/ü/g,'v').toLowerCase();$('#go').onclick=()=>{const ok=norm($('#a').value)===norm(w.p);srsRate(k(w),ok);if(ok){addPts(3);toast('✅ صح')}else toast('❌ '+w.p);i++;setTimeout(show,700)}};return show()}
 if(m==='strokes')return strokes(L,back);
 if(m==='listen'||m==='write'||m==='quiz'||m==='exam'){return runQuiz(c,n,L,m,back)}
};
function hw(){return window.HanziWriter?Promise.resolve():new Promise((r,j)=>{const e=document.createElement('script');e.src='https://cdn.jsdelivr.net/npm/hanzi-writer@3.7.2/dist/hanzi-writer.min.js';e.integrity='sha384-4cRxvUqr4GOHwkg4ImHTfz/ui5g9iBzdXNLRmp+sFTsteWil2pQT2WZ7hQE66oYc';e.crossOrigin='anonymous';e.onload=r;e.onerror=j;document.head.appendChild(e)})}
async function strokes(L,back){let i=0;const sh=h=>h.split('｜')[0].replace(/（[^）]*）/g,'').replace('〇','零');const W=L.map(w=>({...w,h:sh(w.h)})).filter((w,k,a)=>/^[\u4e00-\u9fff]+$/.test(w.h)&&a.findIndex(x=>x.h===w.h)===k);app.innerHTML=back+'<p class="mut">جاري التحميل...</p>';try{await hw()}catch(e){app.innerHTML=back+'<div class="card">محتاج إنترنت لأول مرة عشان نحمّل ترتيب الخطوط.</div>';return}
 const show=()=>{const w=W[i%W.length];app.innerHTML=`${back}<div class="row"><span class="chip">${i%W.length+1}/${W.length}</span><span class="sp"></span><button class="btn sm g" id="sp">🔊</button></div><div class="card" style="text-align:center"><div class="hz" style="font-size:20px">${esc(w.p)} · ${esc(mean(w))}</div><div id="ws" class="row" style="justify-content:center;margin-top:8px"></div><div class="row" style="justify-content:center;margin-top:10px"><button class="btn sm g" id="an">▶ شاهد الخطوط</button><button class="btn sm" id="qz">✍️ جرّب بنفسك</button></div><div id="fb" class="mut" style="margin-top:10px;min-height:44px" aria-live="polite">اضغط "شاهد الخطوط" لتشوف ترتيب الكتابة، وبعدين "جرّب بنفسك" وارسم كل خط بصباعك.</div></div><details class="card"><summary>📐 قواعد ترتيب الخطوط</summary><ol class="mut" style="line-height:1.9"><li>من فوق لتحت، ومن الشمال لليمين.</li><li>الخط الأفقي الأول بعدين الرأسي اللي بيقطعه (十).</li><li>الخط المائل لليسار (撇) قبل المائل لليمين (捺): 人.</li><li>الإطار الخارجي الأول، وبعدين اللي جواه: 国 بنكتب 囗 الأول.</li><li>الوسط الأول وبعدين الجناحين: 小.</li><li>قفل الصندوق آخر حاجة: 日 و 国.</li><li>لو غلطت في خط، الموقع بيلوّن الغلط وبعد غلطتين بيظهر لك الخط الصح كتلميح.</li></ol></details><button class="btn" id="nx" style="margin-top:10px">التالي ←</button>`;
  const ws=[...w.h].map(ch=>{const d=document.createElement('div');d.style.cssText='background:#fff;border-radius:12px';$('#ws').appendChild(d);return HanziWriter.create(d,ch,{width:150,height:150,padding:8,strokeColor:'#222',outlineColor:'#ddd',radicalColor:'#c0392b',showCharacter:false,showOutline:true,strokeAnimationSpeed:1.2,delayBetweenStrokes:150})});
  const seq=async f=>{for(const x of ws)await new Promise(r=>f(x,r))};
  $('#an').onclick=()=>seq((x,r)=>x.animateCharacter({onComplete:r}));$('#qz').onclick=async()=>{const fb=$('#fb');let bad=0,ci=0;fb.textContent='ارسم الخط الأول على الخلفية الرمادية.';for(const x of ws){ci++;await new Promise(r=>x.quiz({showHintAfterMisses:2,onCorrectStroke:d=>{fb.textContent='✅ صح! خلصت الخط '+(d.strokeNum+1)+(d.strokesRemaining?'، فاضل '+d.strokesRemaining:'')+(ws.length>1?' (حرف '+ci+'/'+ws.length+')':'')},onMistake:d=>{bad++;fb.textContent='❌ الخط ده مش في مكانه أو اتجاهه. حاول تاني. الخط رقم '+(d.strokeNum+1)+' لازم يبدأ من النقطة الصح'+(d.mistakesOnStroke>=2?' (شوف التلميح الأحمر)':'')+'.'},onComplete:r}))}fb.textContent=bad?'أحسنت! خلصت الكلمة بـ '+bad+' غلطة. ارجع شوف ترتيب الخطوط وحاول تاني بدون غلط.':'🏆 ممتاز! كتبت الكلمة كلها صح من غير ولا غلطة.';addPts(bad?3:5);toast('أحسنت')};$('#sp').onclick=()=>say(w.h);$('#nx').onclick=()=>{i++;show()};say(w.h);$('#an').click()};show()}
function lessons(c,n,L,back,x){const per=25,tot=Math.ceil(L.length/per);
 if(!x&&!location.hash.endsWith('/0')){return app.innerHTML=`${back}<h1>الدروس</h1><div class="grid">${Array.from({length:Math.min(tot,60)},(_,i)=>`<a class="card" href="#/study/${c}/${n}/lessons/${i+1}"><div class="big">${i+1}</div>الدرس ${i+1}<div class="mut">${per} كلمة</div></a>`).join('')}</div>${tot>60?'<p class="mut">+ '+(tot-60)+' درس إضافي</p>':''}`}
 const part=L.slice((x-1)*per,x*per);warm(part);app.innerHTML=`<a class="mut" href="#/study/${c}/${n}/lessons">← الدروس</a><h1>الدرس ${x}</h1><table>${part.map(w=>`<tr><td class="h hz" data-say="${w.h}">${esc(w.h)}</td><td>${esc(w.p)}</td><td>${esc(w.ar)} ${tag(w)}</td></tr>`).join('')}</table><div class="row" style="margin-top:12px">${x>1?`<a class="btn g" href="#/study/${c}/${n}/lessons/${x-1}">السابق</a>`:''}${x<tot?`<a class="btn" href="#/study/${c}/${n}/lessons/${x+1}">التالي</a>`:''}</div>`}
function runQuiz(c,n,L,m,back){const cnt=m==='exam'?Math.min(30,L.length):10;const q=shuf(L).slice(0,cnt);let i=0,ok=0;
 const next=()=>{if(i>=q.length){const sc=Math.round(ok/q.length*100);S.hist.push({c,n,m,sc,t:Date.now()});S.hist=S.hist.slice(-60);addPts(ok*5);return app.innerHTML=`${back}<div class="card" style="text-align:center"><div class="big">${sc>=70?'🏆':'💪'} ${sc}%</div><p>${ok} من ${q.length}</p><a class="btn" href="#/study/${c}/${n}/${m}">أعد المحاولة</a></div>`}
  const w=q[i];let opts=shuf([w,...shuf(L.filter(x=>x!==w)).slice(0,3)]);const wr=m==='write';
  let head,optf;
  if(m==='listen'){head=`<div class="card" style="text-align:center"><button class="btn" id="pl">🔊 استمع</button><p class="mut">اختر المعنى الصحيح</p></div>`;optf=x=>mean(x)}
  else if(m==='write'){head=`<div class="card" style="text-align:center"><div class="big">${esc(mean(w))}</div><p class="mut">اختر الكلمة الصينية الصحيحة</p></div>`;optf=x=>`<span class="hz" style="font-size:26px">${esc(x.h)}</span> <small class="mut">${esc(x.p)}</small>`}
  else{head=`<div class="card" style="text-align:center"><div class="hz" style="font-size:56px">${esc(w.h)}</div><div class="mut">${esc(w.p)}</div></div>`;optf=x=>mean(x)}
  app.innerHTML=`${back}<div class="bar"><i style="width:${i/q.length*100}%"></i></div>${head}${opts.map((o,j)=>`<button class="opt" data-j="${j}">${optf(o)}</button>`).join('')}`;
  const pl=$('#pl');if(pl){pl.onclick=()=>say(w.h);say(w.h)}
  document.querySelectorAll('.opt').forEach(b=>b.onclick=()=>{const o=opts[b.dataset.j],good=o===w;document.querySelectorAll('.opt').forEach(x=>x.disabled=true);b.classList.add(good?'ok':'no');if(!good)document.querySelectorAll('.opt')[opts.indexOf(w)].classList.add('ok');if(good)ok++;srsRate(key(c,n,w.h),good);setTimeout(()=>{i++;next()},800)})};next()}
view.review=async()=>{const ks=dueKeys();if(!ks.length)return app.innerHTML=`<h1>المراجعة الذكية</h1><div class="card" style="text-align:center">🎉 مفيش كلمات للمراجعة دلوقتي.<br><span class="mut">كلّ ما تذاكر كلمات، بترجعلك في ميعادها بالتكرار المتباعد.</span></div>`;
 let i=0;const list=ks.slice(0,30);const show=async()=>{if(i>=list.length)return app.innerHTML=`<div class="card">✅ خلصت مراجعة اليوم</div>`;const[c,n,h]=list[i].split(':');const L=await load(c);const w=L[n].find(x=>x.h===h);if(!w){i++;return show()}
 app.innerHTML=`<h1>مراجعة (${i+1}/${list.length})</h1><div class="fc" id="fc"><div><section><div class="hz">${esc(w.h)}</div><div>${esc(w.p)}</div></section><section><div class="big">${esc(mean(w))}</div></section></div></div><div class="row"><button class="btn g" style="flex:1" id="no">❌ نسيتها</button><button class="btn" style="flex:1" id="yes">✅ فاكرها</button></div>`;say(w.h);$('#fc').onclick=()=>$('#fc').classList.toggle('f');$('#yes').onclick=()=>{srsRate(list[i],1);addPts(2);i++;show()};$('#no').onclick=()=>{srsRate(list[i],0);i++;show()}};show()};
view.games=()=>{app.innerHTML=`<h1>الألعاب</h1><div class="grid" style="grid-template-columns:repeat(auto-fill,minmax(240px,1fr))"><a class="card" href="#/match"><div class="big">🧩</div>لعبة المطابقة<div class="mut">وصّل الكلمة الصينية بمعناها</div></a><a class="card" href="#/snake"><div class="big">🎲</div>السلم والثعبان<div class="mut">جاوب صح وتقدّم</div></a><a class="card" href="#/quiz"><div class="big">📝</div>اختبار مخصص<div class="mut">اختر المستوى والعدد</div></a></div>`};
view.match=async()=>{const L=(await load('hsk2'))[1];let q=shuf(L).slice(0,6),a=null,done=0,t0=Date.now();const cards=shuf([...q.map(w=>({w,t:'h'})),...q.map(w=>({w,t:'m'}))]);
 app.innerHTML=`<a class="mut" href="#/games">← الألعاب</a><h1>المطابقة</h1><div class="m6">${cards.map((x,i)=>`<button class="opt" data-i="${i}">${x.t==='h'?`<span class="hz" style="font-size:26px">${esc(x.w.h)}</span>`:esc(x.w.ar)}</button>`).join('')}</div>`;
 const bs=[...document.querySelectorAll('.opt')];bs.forEach(b=>b.onclick=()=>{const i=+b.dataset.i;if(a===null){a=i;b.classList.add('ok');if(cards[i].t==='h')say(cards[i].w.h);return}if(a===i){b.classList.remove('ok');a=null;return}const x=cards[a],y=cards[i];if(x.w===y.w&&x.t!==y.t){bs[a].style.visibility=b.style.visibility='hidden';addPts(5);if(++done===6){toast('🏆 خلصت في '+Math.round((Date.now()-t0)/1000)+' ثانية');setTimeout(()=>view.match(),1200)}}else{bs[a].classList.remove('ok');b.classList.add('no');setTimeout(()=>b.classList.remove('no'),400)}a=null})};
view.snake=async()=>{const L=(await load('hsk2'))[1],SN={14:4,22:9,18:7},LD={3:11,6:15,12:20};let pos=1;
 const draw=()=>{const cells=Array.from({length:25},(_,i)=>i+1);app.innerHTML=`<a class="mut" href="#/games">← الألعاب</a><h1>السلم والثعبان</h1><div class="board">${cells.map(n=>`<div class="${n===pos?'me':SN[n]?'sn':LD[n]?'ld':''}">${n===pos?'●':n}${SN[n]?'🐍':LD[n]?'🪜':''}</div>`).join('')}</div><div style="height:12px"></div><button class="btn" id="d">🎲 ارمي النرد وجاوب</button>`;$('#d').onclick=ask};
 const ask=()=>{const w=L[Math.random()*L.length|0],o=shuf([w,...shuf(L.filter(x=>x!==w)).slice(0,3)]);app.innerHTML=`<div class="card" style="text-align:center"><div class="hz" style="font-size:56px">${w.h}</div><div class="mut">${w.p}</div></div>${o.map(x=>`<button class="opt">${esc(x.ar)}</button>`).join('')}`;say(w.h);document.querySelectorAll('.opt').forEach((b,j)=>b.onclick=()=>{if(o[j]===w){const r=1+Math.random()*6|0;pos=Math.min(25,pos+r);pos=LD[pos]||SN[pos]||pos;addPts(3);toast('✅ +'+r)}else toast('❌ '+w.ar);if(pos>=25){toast('🏆 وصلت!');pos=1}setTimeout(draw,700)})};draw()};
view.quiz=async()=>{app.innerHTML=`<h1>اختبار مخصص</h1><div class="card"><label>المنهج</label><select id="c">${Object.entries(CUR).map(([k,v])=>`<option value="${k}">${v.t}</option>`).join('')}</select><label>المستوى</label><select id="n"></select><label>نوع الاختبار</label><select id="m"><option value="quiz">حروف → معنى</option><option value="write">معنى → حروف</option><option value="listen">استماع</option></select><div style="height:12px"></div><button class="btn" id="go">ابدأ الاختبار</button></div>`;const f=()=>{$('#n').innerHTML=CUR[$('#c').value].lv.map(n=>`<option value="${n}">${LN($('#c').value,n)}</option>`).join('')};$('#c').onchange=f;f();$('#go').onclick=()=>location.hash=`#/study/${$('#c').value}/${$('#n').value}/${$('#m').value}`};
view.placement=async()=>{await baseLoad();const d=BASE.pool.hsk2;let q=[];for(let n=1;n<=6;n++){const c=n<=2?9:n===3?8:8;q.push(...shuf(d[n]).slice(0,[9,9,8,8,8,8][n-1]).map(w=>({w,n})))}q=q.slice(0,50);let i=0,sc={};
 const next=()=>{if(i>=q.length){let lvl=0;for(let n=1;n<=6;n++){const tot=q.filter(x=>x.n===n).length;if((sc[n]||0)/tot>=.6)lvl=n;else break}S.placed=lvl;save();return app.innerHTML=`<div class="card" style="text-align:center"><h1>مستواك: HSK ${lvl||'1 (مبتدئ)'}</h1><p class="mut">${lvl?'مستويات HSK 1 إلى '+lvl+' ناجحة':'ابدأ من المستوى الأول'}</p><a class="btn" href="#/levels/hsk2">ابدأ التعلم</a></div>`}
  const x=q[i],w=x.w,o=shuf([w,...shuf(d[x.n].filter(y=>y!==w)).slice(0,3)]);app.innerHTML=`<div class="bar"><i style="width:${i/q.length*100}%"></i></div><p class="mut">سؤال ${i+1} من ${q.length}</p><div class="card" style="text-align:center"><div class="hz" style="font-size:56px">${esc(w.h)}</div><div class="mut">${esc(w.p)}</div></div>${o.map(y=>`<button class="opt">${esc(y.ar)}</button>`).join('')}`;document.querySelectorAll('.opt').forEach((b,j)=>b.onclick=()=>{const g=o[j]===w;if(g)sc[x.n]=(sc[x.n]||0)+1;b.classList.add(g?'ok':'no');document.querySelectorAll('.opt').forEach(z=>z.disabled=true);setTimeout(()=>{i++;next()},500)})};
 app.innerHTML=`<h1>اختبار تحديد المستوى</h1><div class="card">50 سؤال متدرجة من HSK 1 إلى HSK 6. نتيجتك تحدد مستواك.</div><button class="btn" id="go" style="margin-top:12px">ابدأ</button>`;$('#go').onclick=next};
const GR=[['الفعل 是','الفاعل + 是 + الاسم','我是学生。','أنا طالب.',1],['الفعل 有','الفاعل + 有 + الشيء. النفي بـ 没有','我有一本书。','عندي كتاب.',1],['أداة الملكية 的','المالك + 的 + الشيء','我的朋友','صديقي',1],['السؤال بـ 吗','جملة + 吗؟','你好吗？','كيف حالك؟',1],['السؤال بـ 什么','ما + 什么','你吃什么？','ماذا تأكل؟',1],['كلمة العد 个','العدد + 个 + اسم','三个人','ثلاثة أشخاص',1],['也 و 都','الفاعل + 也/都 + الفعل','我们都是学生。','كلنا طلاب.',1],['在 للمكان','الفاعل + 在 + المكان + الفعل','我在学校学习。','أدرس في المدرسة.',1],['想 و 要','الفاعل + 想/要 + الفعل','我想喝水。','أريد أن أشرب ماء.',1],['会 و 能','会 مهارة، 能 قدرة أو إذن','我会说汉语。','أتكلم الصينية.',2],['了 للإنجاز','الفعل + 了','我吃了饭。','أكلت.',2],['النفي بـ 不 و 没','不 للحاضر/المستقبل، 没 للماضي','我没去。','لم أذهب.',2],['المقارنة بـ 比','A + 比 + B + صفة','他比我高。','هو أطول مني.',3],['被 المبني للمجهول','المفعول + 被 + الفاعل + الفعل','杯子被打破了。','انكسر الكوب.',4],['把 جملة','الفاعل + 把 + المفعول + الفعل + نتيجة','我把书放在桌子上。','وضعتُ الكتاب على الطاولة.',3],['虽然…但是…','رغم أنّ… لكن…','虽然很累，但是很高兴。','رغم التعب، أنا سعيد.',3],['因为…所以…','لأن… لذلك…','因为下雨，所以我没去。','لأنها تمطر لم أذهب.',3],['如果…就…','إذا… فـ…','如果你来，我就高兴。','إذا جئت سأفرح.',3],['一边…一边…','يفعل شيئين معاً','他一边吃一边看。','يأكل وهو يشاهد.',4],['越来越','أكثر فأكثر','天气越来越冷。','الطقس يزداد برودة.',4]];
view.grammar=()=>{app.innerHTML=`<h1>القواعد النحوية</h1><p class="mut">${GR.length} قاعدة أساسية مع أمثلة وترجمة.</p>${GR.map((g,i)=>`<div class="card" style="margin:8px 0"><b>${i+1}. ${g[0]}</b> <span class="pill">HSK ${g[4]}</span><div class="mut">${g[1]}</div><div class="hz" style="font-size:22px;margin:6px 0" data-say="${g[2]}">${g[2]} 🔊</div><div>${g[3]}</div></div>`).join('')}`};
view.videos=()=>{app.innerHTML=`<h1>فيديوهات القواعد</h1><div class="card">فيديوهات شرح القواعد على قناة عمر:<br><a class="btn sm" style="margin-top:8px" href="https://youtube.com/@omar-hsk-hub" target="_blank" rel="noopener">قناة اليوتيوب ▶</a></div>`};
const PH=[['你好！','Nǐ hǎo','أهلاً!'],['谢谢！','Xièxie','شكراً!'],['我叫……','Wǒ jiào…','اسمي...'],['你叫什么名字？','Nǐ jiào shénme míngzi?','ما اسمك؟'],['我喜欢学习汉语。','Wǒ xǐhuan xuéxí Hànyǔ','أحب تعلّم الصينية.'],['多少钱？','Duōshao qián?','بكم؟'],['再见！','Zàijiàn','مع السلامة!'],['我不明白。','Wǒ bù míngbai','لا أفهم.']];
view.speaking=()=>{const SR=window.SpeechRecognition||window.webkitSpeechRecognition;let i=0;const show=()=>{const p=PH[i%PH.length];app.innerHTML=`<h1>غرفة التحدث</h1><div class="card" style="text-align:center"><div class="hz" style="font-size:44px">${p[0]}</div><div>${p[1]}</div><div class="mut">${p[2]}</div><div class="row" style="justify-content:center;margin-top:10px"><button class="btn g" id="l">🔊 استمع</button><button class="btn" id="m">🎙️ تحدث</button></div><p id="r" class="mut"></p></div><button class="btn g" id="n">التالي ←</button>`;$('#l').onclick=()=>say(p[0]);$('#n').onclick=()=>{i++;show()};$('#m').onclick=()=>{if(!SR){$('#r').textContent='متصفحك لا يدعم التعرف على الصوت. جرّب Chrome.';return}const r=new SR();r.lang='zh-CN';r.onresult=e=>{const t=e.results[0][0].transcript;const ok=t.replace(/[。？！，\s]/g,'')===p[0].replace(/[。？！，…\s]/g,'');$('#r').textContent=(ok?'✅ ممتاز: ':'🔁 سمعت: ')+t;if(ok)addPts(5)};r.onerror=()=>$('#r').textContent='لم أسمع، حاول مجدداً';r.start();$('#r').textContent='🎙️ بسمعك...'}};show()};
const TP={'تعارف':[['你好！你叫什么名字？','أهلاً! ما اسمك؟'],['你是哪国人？','من أي بلد أنت؟'],['你会说汉语吗？','هل تتكلم الصينية؟']],'طقس':[['今天天气怎么样？','كيف الطقس اليوم؟'],['你喜欢下雨吗？','هل تحب المطر؟']],'أكل':[['你想吃什么？','ماذا تريد أن تأكل؟'],['你喜欢喝茶还是咖啡？','شاي أم قهوة؟']],'خطط':[['明天你有什么计划？','ما خطتك غداً؟'],['周末你想去哪儿？','أين تريد الذهاب في عطلة الأسبوع؟']]};
view.tutor=()=>{const T=S.tut=S.tut||{lang:'mix',lvl:'HSK 1',topic:'',m:[]};
 const SR=window.SpeechRecognition||window.webkitSpeechRecognition;let busy=false;
 const draw=()=>{app.innerHTML=`<h1>المعلم الذكي 🎙️</h1><div class="card"><div class="row"><select id="lg" style="flex:1"><option value="mix">صيني + عربي</option><option value="zh">صيني فقط</option><option value="ar">شرح بالعربي</option></select><select id="lv" style="flex:1">${['YCT 1','YCT 2','YCT 3','YCT 4','HSK 1','HSK 2','HSK 3','HSK 4','HSK 5','HSK 6'].map(x=>`<option>${x}</option>`).join('')}</select></div><input id="tp" placeholder="موضوع (اختياري): مطعم، سفر، عائلة..." value="${esc(T.topic)}" style="margin-top:8px"></div>
 <div id="log">${T.m.length?'':'<div class="card mut" style="margin-top:10px">اكتب أو تحدث بالصينية أو العربية. المعلم هيصحّح غلطاتك ويشرح القواعد. اضغط 👋 للبدء.</div>'}${T.m.map(bubble).join('')}</div>
 <div class="row" style="margin-top:10px;position:sticky;bottom:80px;background:var(--bg);padding:8px 0"><input id="tx" placeholder="اكتب هنا..." style="flex:1"><button class="btn g" id="mc" title="تحدث">🎙️</button><button class="btn" id="sd">إرسال</button></div>
 <div class="row"><button class="btn sm g" id="hi">👋 ابدأ محادثة</button><button class="btn sm g" id="cl">🗑️ مسح</button><select id="sl" class="sm" style="width:auto"><option value="zh-CN">أتحدث صيني</option><option value="ar-EG">أتحدث عربي</option><option value="en-US">English</option></select></div>`;
  $('#lg').value=T.lang;$('#lv').value=T.lvl;
  $('#lg').onchange=e=>{T.lang=e.target.value;save()};$('#lv').onchange=e=>{T.lvl=e.target.value;save()};$('#tp').onchange=e=>{T.topic=e.target.value;save()};
  $('#sd').onclick=()=>send($('#tx').value);$('#tx').onkeydown=e=>{if(e.key==='Enter')send($('#tx').value)};
  $('#hi').onclick=()=>send('你好！我想练习汉语。');$('#cl').onclick=()=>{T.m=[];save();draw()};
  $('#mc').onclick=()=>{if(!SR){toast('متصفحك لا يدعم التعرف على الصوت. استخدم Chrome.');return}const r=new SR();r.lang=$('#sl').value;r.onresult=e=>send(e.results[0][0].transcript);r.onerror=()=>toast('لم أسمعك');r.start();toast('🎙️ بسمعك...')};
  const L=$('#log');if(L)window.scrollTo(0,document.body.scrollHeight)};
 const bubble=m=>m.role==='user'?`<div class="card" style="margin:8px 0;margin-inline-start:40px;background:#1d2850">${esc(m.text)}</div>`:`<div class="card" style="margin:8px 0;margin-inline-end:20px"><div class="hz" style="font-size:20px">${esc(m.text)}</div>${m.pinyin?`<div class="mut">${esc(m.pinyin)}</div>`:''}<button class="btn sm g" data-say="${esc(m.text)}">🔊</button>${(m.corrections||[]).map(c=>`<div style="margin-top:8px;border-inline-start:3px solid var(--red);padding-inline-start:8px">❌ ${esc(c.wrong)} ← ✅ <b>${esc(c.right)}</b><div class="mut">${esc(c.why)}</div></div>`).join('')}${m.grammar?`<div style="margin-top:8px;border-inline-start:3px solid var(--gold);padding-inline-start:8px">📘 ${esc(m.grammar)}</div>`:''}${m.next?`<div class="mut" style="margin-top:8px">➡️ ${esc(m.next)}</div>`:''}</div>`;
 async function send(t){t=(t||'').trim();if(!t||busy)return;busy=true;T.m.push({role:'user',text:t});save();draw();
  const payload=JSON.stringify({messages:T.m.slice(-10).map(m=>({role:m.role==='user'?'user':'model',text:m.text})),lang:T.lang,level:T.lvl,topic:T.topic});
  const once=async()=>{const ac=new AbortController(),tm=setTimeout(()=>ac.abort(),40000);try{const r=await fetch('/api/tutor',{method:'POST',headers:{'content-type':'application/json'},body:payload,signal:ac.signal});const j=await r.json().catch(()=>({error:'upstream'}));if(!r.ok)throw j;return j}finally{clearTimeout(tm)}};
  try{let j;try{j=await once()}catch(e){if(e&&(e.error==='not_configured'||e.error==='quota'||e.error==='slow_down'))throw e;toast('ثانية، بحاول تاني...');await new Promise(x=>setTimeout(x,1200));j=await once()}
   T.m.push({role:'model',text:j.reply,pinyin:j.pinyin,corrections:j.corrections,grammar:j.grammar,next:j.next});save();draw();say(j.reply);addPts(2)}
  catch(e){T.m.pop();save();draw();const msg=e&&e.error==='not_configured'?'المعلم الذكي لسه مش متفعّل':e&&(e.error==='quota'||e.error==='slow_down')?'الضغط عالي دلوقتي':'المعلم مشغول شوية';const L=$('#log');if(L){L.insertAdjacentHTML('beforeend','<div class="card" style="text-align:center;margin-top:10px">'+msg+'<br><button class="btn" id="rt" style="margin-top:8px">🔄 حاول تاني</button></div>');$('#rt').onclick=()=>{busy=false;send(t)}}else toast(msg)}
  busy=false}
 draw()};
view.stats=async()=>{const tot=Object.keys(S.learned).length;const tt=11092+5000+600;const days=Object.keys(S.days).sort().slice(-7);
 app.innerHTML=`<h1>إحصائياتي</h1><div class="grid"><div class="card"><div class="big">${tot}</div>كلمات متعلمة</div><div class="card"><div class="big">${S.pts}</div>نقطة</div><div class="card"><div class="big">${streak()}</div>أيام متتالية</div><div class="card"><div class="big">${S.hist.length?Math.round(S.hist.reduce((a,b)=>a+b.sc,0)/S.hist.length):0}%</div>متوسط الاختبارات</div></div><h2>آخر 7 أيام</h2><div class="card">${days.length?days.map(d=>`<div class="row"><span style="width:90px" class="mut">${d.slice(5)}</span><div class="bar sp"><i style="width:${Math.min(100,S.days[d]*4)}%"></i></div></div>`).join(''):'<span class="mut">ابدأ المذاكرة لتظهر هنا</span>'}</div>`};
const SB={url:'',key:''};fetch('/api/config').then(r=>r.json()).then(c=>{if(c.url&&c.key){SB.url=c.url.replace(/\/$/,'');SB.key=c.key;if(location.hash=='#/leaderboard')route();if(S.lbOn)sbSubmit().catch(()=>{})}}).catch(()=>{});
const sbOn=()=>SB.url&&SB.key;
function rnd(){const a=new Uint8Array(24);crypto.getRandomValues(a);return [...a].map(x=>x.toString(16).padStart(2,'0')).join('')}
async function sbSubmit(){if(!sbOn()||!S.lbOn)return;if(!S.pid){S.pid=crypto.randomUUID();S.psec=rnd();save()}
 const w=Object.keys(S.learned).length;
 const r=await fetch(SB.url+'/rest/v1/rpc/hsk_submit',{method:'POST',headers:{apikey:SB.key,Authorization:'Bearer '+SB.key,'Content-Type':'application/json'},body:JSON.stringify({p_id:S.pid,p_secret:S.psec,p_name:S.name||'طالب',p_pts:S.pts|0,p_words:w,p_streak:streak()})});if(!r.ok)throw new Error('submit '+r.status)}
view.leaderboard=()=>{const me=`<div class="card"><div class="row"><b>${esc(S.name||'أنت')}</b><span class="sp"></span>⭐ ${S.pts}</div></div>`;
 if(!sbOn()){app.innerHTML=`<h1>قاعة الشرف 🏆</h1>${me}<p class="mut">الترتيب بين الطلاب لسه مش شغال. حالياً بتشوف نقاطك.</p>`;return}
 app.innerHTML=`<h1>قاعة الشرف 🏆</h1>${me}<div class="card"><label><input type="checkbox" id="lbon" ${S.lbOn?'checked':''}> انشر اسمي ونقاطي في الترتيب</label><div class="mut">بيظهر اسمك (من الإعدادات) ونقاطك وأيامك بس. تقدر توقف ده في أي وقت.</div></div><div id="lbl" class="mut">جاري التحميل…</div>`;
 $('#lbon').onchange=async e=>{S.lbOn=e.target.checked;save();try{await sbSubmit()}catch(_){toast('تعذّر الإرسال')}load()};
 const load=async()=>{const L=$('#lbl');try{if(S.lbOn)await sbSubmit().catch(()=>{});const r=await fetch(SB.url+'/rest/v1/rpc/hsk_top',{method:'POST',headers:{apikey:SB.key,Authorization:'Bearer '+SB.key,'Content-Type':'application/json'},body:'{}'});if(!r.ok)throw 0;const d=await r.json();
  L.className='';L.innerHTML=d.length?d.map((p,i)=>`<div class="card"><div class="row"><b>${i+1}. ${esc(p.name)}</b><span class="sp"></span>⭐ ${p.pts} · 🔥 ${p.streak}</div></div>`).join(''):'<p class="mut">لسه مفيش حد. كن الأول!</p>'}catch(_){L.textContent='مفيش اتصال. جرّب تاني.'}};load()};
view.share=()=>{const u=location.origin+location.pathname;app.innerHTML=`<h1>مشاركة المنصة</h1><div class="card"><p>شارك المنصة مع أصحابك:</p><a class="btn" href="https://wa.me/?text=${encodeURIComponent('تعلّم الصينية بالعربي مع HSK مع عمر: '+u)}">واتساب</a> <button class="btn g" id="c">نسخ الرابط</button></div>`;$('#c').onclick=()=>{navigator.clipboard&&navigator.clipboard.writeText(u);toast('تم النسخ')}};
view.pay=([c,n])=>{n=/^\d{1,2}$/.test(String(n))?+n:NaN;const MX={hsk2:6,hsk3:7,yct:4};if(!Object.prototype.hasOwnProperty.call(MX,String(c))||!(n>=1&&n<=MX[c])){location.hash='#/levels';return}const PU=10;
 app.innerHTML=`<div class="paywrap"><a class="mut" href="#/level/${c}/${n}">← رجوع</a><h1>فتح ${LN(c,n)}</h1>
 <p class="mut">${LN(c,n)} بيتفتح على حسابك للأبد، وترجع له من أي جهاز. المستوى الأول في كل منهج مجاني.</p>
 <div class="seg" role="tablist">
  <button class="segbtn on" data-side="eg" type="button" role="tab">🇪🇬 داخل مصر · ${PRICE} جنيه</button>
  <button class="segbtn" data-side="intl" type="button" role="tab">🌍 خارج مصر · ${PU} دولار</button>
 </div>
 <div class="card paypane" id="pane-eg">
  <div class="price">${PRICE} <small>جنيه</small></div>
  <p class="paynote">يفتح ${LN(c,n)} على حسابك للأبد.</p>
  <ol class="steps">
   <li>حوّل <b>${PRICE} جنيه</b> على فودافون كاش: <span class="vf" dir="ltr" style="user-select:all">01119436671</span> — اسم الحساب: عمر احمد فاروق</li>
   <li>ابعت صورة التحويل على واتساب مع رقمك، أو اطلب InstaPay من نفس المحادثة.</li>
   <li>هيوصلك كود تفعيل، اكتبه في آخر الصفحة.</li>
  </ol>
  <a class="btn wide" href="https://wa.me/${WA}?text=${encodeURIComponent('عايز أفتح '+LN(c,n)+' - هبعت صورة التحويل')}">ابعت صورة التحويل على واتساب</a>
  <details class="more"><summary>حوّلت بالفعل؟ ابعت الطلب</summary><div id="reqslot"></div></details>
 </div>
 <div class="card paypane" id="pane-intl" hidden>
  <div class="price">${PU} <small>دولار</small></div>
  <p class="paynote">الدفع بـ PayPal. السعر بالدولار ثابت، ومش بيتحوّل من سعر الجنيه.</p>
  <button class="btn wide" id="pp" type="button">ادفع ${PU} دولار بـ PayPal</button>
  <p class="paynote" id="ppn"></p>
 </div>
 <div id="codeslot"></div></div>`;
 app.querySelectorAll('.segbtn').forEach(b=>{b.onclick=()=>{app.querySelectorAll('.segbtn').forEach(x=>x.classList.toggle('on',x===b));const eg=b.dataset.side==='eg';$('#pane-eg').hidden=!eg;$('#pane-intl').hidden=eg}});
 $('#pp').onclick=async()=>{const b=$('#pp'),m=$('#ppn');b.disabled=true;m.textContent='جاري تحويلك لـ PayPal…';try{const t=await token();if(!t)throw new Error('auth');const r=await fetch('/api/paypal/create',{method:'POST',headers:{'content-type':'application/json',Authorization:'Bearer '+t},body:JSON.stringify({c,n})});if(r.status===503){m.textContent='الدفع بـ PayPal لسه مش مفعّل.';b.disabled=false;return}const d=await r.json().catch(()=>({}));if(!r.ok||!d.id){m.textContent='تعذّر بدء الدفع، جرّب تاني.';b.disabled=false;return}localStorage.setItem('hskpp',JSON.stringify({id:d.id,c,n}));let u='';try{const x=new URL(d.url);if(x.protocol==='https:'&&(x.hostname==='www.paypal.com'||x.hostname==='www.sandbox.paypal.com'))u=x.href}catch(_){}if(!u){localStorage.removeItem('hskpp');m.textContent='تعذّر بدء الدفع، جرّب تاني.';b.disabled=false;return}location.href=u}catch(e){m.textContent='مفيش اتصال، جرّب تاني.';b.disabled=false}}};
view.about=()=>{app.innerHTML='<h1>عن المنصة</h1><div class="card"><p>المعاني العربية مكتوبة بالذكاء الاصطناعي وبتتراجع، بلّغنا عن أي غلط.</p><p class="mut">لو لقيت كلمة معناها غلط كلّمنا على واتساب وهنصلحها.</p></div>'};
view.settings=()=>{app.innerHTML=`<h1>الإعدادات</h1><div class="card"><label for="nm">اسمك</label><input id="nm" value="${esc(S.name)}"><div style="height:10px"></div><label for="l">لغة المعاني</label><select id="l"><option value="ar">العربية</option><option value="en" ${S.en?'selected':''}>English</option></select><div style="height:10px"></div><button class="btn" id="s">حفظ</button></div>`;$('#s').onclick=()=>{S.name=$('#nm').value;S.en=$('#l').value==='en';save();toast('تم الحفظ')}};
view.more=()=>{const G=[['📘 تعلّم',[['#/levels/hsk2','📚','HSK 2.0 (القديم)'],['#/levels/hsk3','🆕','HSK 3.0 (الجديد)'],['#/levels/yct','🧒','YCT للناشئين'],['#/grammar','📘','القواعد النحوية'],['#/videos','🎬','فيديوهات القواعد'],]],['🧠 تدرّب',[['#/placement','🎯','تحديد المستوى'],['#/review','🧠','المراجعة الذكية'],['#/quiz','📝','اختبار مخصص']]],['🎮 العب',[['#/match','🧩','المطابقة'],['#/snake','🎲','السلم والثعبان']]],['🗣️ تحدّث',[['#/speaking','🗣️','غرفة التحدث'],['#/tutor','🎙️','المعلم الصوتي']]],['👤 حسابي',[['#/stats','📊','إحصائياتي'],['#/leaderboard','🏆','قاعة الشرف'],['#/cert','🎓','تقدّمي وشهادتي'],['#/reminders','🔔','تذكير المذاكرة'],['#/share','📣','مشاركة المنصة'],['#/about','ℹ️','عن المنصة'],['#/account','🔐','حسابي / الدخول'],['#/settings','⚙️','الإعدادات']]]];app.innerHTML=`<h1>خريطة المنصة</h1><p class="mut">كل أقسام المنصة في مكان واحد.</p>${G.map(g=>`<h2>${g[0]}</h2><div class="grid">${g[1].map(x=>`<a class="card" href="${x[0]}"><div class="big">${x[1]}</div>${x[2]}</a>`).join('')}</div>`).join('')}<p class="mut" style="margin-top:16px">تقدر تثبّت المنصة كتطبيق من قائمة المتصفح: "إضافة إلى الشاشة الرئيسية".</p>`};
if('serviceWorker' in navigator)addEventListener('load',()=>{const had=!!navigator.serviceWorker.controller;let rl=false;
 const banner=w=>{if($('#upd'))return;const d=document.createElement('div');d.id='upd';d.innerHTML='<span>🔄 فيه تحديث جديد للمنصة</span><button class="btn" id="updb">تحديث</button>';document.body.appendChild(d);$('#updb').onclick=()=>{$('#updb').disabled=true;w.postMessage('skip');setTimeout(()=>location.reload(),3000)}};
 navigator.serviceWorker.addEventListener('controllerchange',()=>{if(had&&!rl){rl=true;location.reload()}});
 navigator.serviceWorker.register('sw.js').then(r=>{const chk=w=>{if(w&&navigator.serviceWorker.controller)banner(w)};chk(r.waiting);r.addEventListener('updatefound',()=>{const n=r.installing;n&&n.addEventListener('statechange',()=>{if(n.state==='installed')chk(n)})});
  const up=()=>r.update().catch(()=>{});document.addEventListener('visibilitychange',()=>{if(!document.hidden)up()});setInterval(up,3600000)}).catch(()=>{})});
hdr();route();

document.addEventListener('click',e=>{const b=e.target.closest('[data-say]');if(b){e.preventDefault();say(b.dataset.say)}});

// v30: light/dark theme toggle (the choice is remembered on this device)
(function(){const b=$('#thm');if(!b)return;const set=t=>{document.documentElement.dataset.theme=t;b.textContent=t==='light'?'☀️':'🌙';const m=document.querySelector('meta[name=theme-color]');if(m)m.setAttribute('content',t==='light'?'#f6f7fb':'#0b1020');try{localStorage.setItem('hsk-theme',t)}catch(_){}};let saved=null;try{saved=window.__th||localStorage.getItem('hsk-theme')}catch(_){}set(saved||document.documentElement.dataset.theme||'dark');b.onclick=()=>set(document.documentElement.dataset.theme==='light'?'dark':'light')})();

// back from PayPal: capture the approved order once, then unlock the level locally.
// Runs after acct.js has defined token(). The pending record is kept until the server gives a final answer, so an
// ambiguous failure is retried on the next load instead of losing a purchase. A final 409 means nothing was taken.
addEventListener('load',()=>{let p=null;try{p=JSON.parse(localStorage.getItem('hskpp')||'null')}catch(_){}if(!p||!p.id||!p.c)return;
 p.a=(p.a||0)+1;try{localStorage.setItem('hskpp',JSON.stringify(p))}catch(_){}
 const loud=p.a<=2;
 const done=(c,n)=>{localStorage.removeItem('hskpp');S.unl[c+n]=1;save();delete D[c];delete FUL[c+n];toast('✅ اتفعّل المستوى');location.hash='#/level/'+c+'/'+n};
 const run=async(tries)=>{let t=null;try{t=await token()}catch(_){}if(!t)return;
  try{const r=await fetch('/api/paypal/capture',{method:'POST',headers:{'content-type':'application/json',Authorization:'Bearer '+t},body:JSON.stringify(p)});
   const d=await r.json().catch(()=>({}));
   if(r.ok){const c=d.c||p.c,n=d.n||p.n;if(c===p.c&&+n===+p.n)return done(c,n);localStorage.removeItem('hskpp');return toast('الدفع ما اتأكدش، كلّمنا على واتساب')}
   if(r.status===409&&d.final){localStorage.removeItem('hskpp');return toast('الدفع ما اكتملش أو اتلغى. لو اتخصم منك مبلغ كلّمنا على واتساب')}
   if(r.status===401||r.status===403||r.status===400){localStorage.removeItem('hskpp');return toast('الدفع ما اتأكدش، كلّمنا على واتساب')}
   if(tries>0){if(loud)toast('الدفع لسه بيتأكد…');return setTimeout(()=>run(tries-1),6000)}
   if(loud)toast('الدفع لسه ما اتممش. لو اتخصم منك مبلغ كلّمنا على واتساب')}catch(_){if(tries>0)return setTimeout(()=>run(tries-1),6000)}};
 run(1)});
