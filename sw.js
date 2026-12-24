const C='hsk-v337',AC='hsk-audio-v6',AMAX=20*1024*1024,A=['./','index.html','style.css','app.js','video-practice.js','engine.js','practice-nihao.wav','acct.js','admin.js','vids.js','extra.js','manifest.json','icon.svg','audio.json','ex.json','base.json'];
const AUDIO=/\/audio\/(?:\d+|[0-9a-f]{12})\.mp3$/;
self.addEventListener('install',e=>{self.skipWaiting();e.waitUntil(caches.open(C).then(async c=>{await Promise.all(A.map(async u=>{try{const r=await fetch(new Request(u,{cache:'reload'}));if(r.ok)await c.put(u,r)}catch(_){}}))}));});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==C&&x!=='hsk-paid'&&x!==AC).map(x=>caches.delete(x)))));self.clients.claim()});
// word audio: a separate, bounded cache. Only lessons the student actually opened go in, and the
// oldest lesson is evicted once the cache passes 20 MB. Name: hsk-audio-v2
function akey(f){return new URL('/audio/'+f,self.location.origin).href}
async function meta(c){const r=await c.match('/__audio-meta');try{return r?await r.json():{order:[],size:{}}}catch(_){return{order:[],size:{}}}}
async function saveMeta(c,m){await c.put('/__audio-meta',new Response(JSON.stringify(m),{headers:{'content-type':'application/json'}}))}
async function cacheLesson(ids){
  const c=await caches.open(AC),m=await meta(c);
  for(const id of ids.slice(0,40)){
    const k=akey(id);
    let sz=m.size[id]||0;
    const hit=await c.match(k);
    if(!hit){
      try{
        const n=await fetch(k,{cache:'force-cache'});
        if(!n.ok)continue;
        const buf=await n.arrayBuffer();sz=buf.byteLength;
        await c.put(k,new Response(buf,{headers:{'content-type':'audio/mpeg','content-length':String(sz)}}));
      }catch(_){continue}
    }else if(!sz){try{sz=(await hit.blob()).size}catch(_){sz=0}}
    m.size[id]=sz;
    m.order=m.order.filter(x=>x!==id);m.order.push(id);
  }
  let total=Object.values(m.size).reduce((a,b)=>a+b,0);
  while(total>AMAX&&m.order.length){const old=m.order.shift();total-=m.size[old]||0;delete m.size[old];await c.delete(akey(old))}
  await saveMeta(c,m);
}
self.addEventListener('message',e=>{const d=e.data;
  if(d==='skip'){self.skipWaiting();return}
  if(d&&d.type==='cache-audio'&&Array.isArray(d.ids)){e.waitUntil(cacheLesson(d.ids).then(()=>{if(e.source&&e.source.postMessage)e.source.postMessage({type:'audio-cached',n:d.ids.length})}))}
});
self.addEventListener('fetch',e=>{
  const u=new URL(e.request.url);
  if(e.request.method==='GET'&&u.origin===location.origin&&AUDIO.test(u.pathname)){
    e.respondWith(caches.open(AC).then(c=>c.match(u.href).then(r=>r||fetch(e.request))));
    return;
  }
  if(/^\/(learn-chinese|hsk-1|hsk-1-words|pinyin|hsk-exam)(\/|$)|^\/(guides\.css|sitemap\.xml|robots\.txt)$/.test(u.pathname))return;
  if(e.request.method!=='GET'||u.origin!==location.origin||u.pathname.startsWith('/api/'))return;
  e.respondWith(caches.match(e.request).then(r=>r||fetch(e.request).then(n=>{const cp=n.clone();caches.open(C).then(c=>c.put(e.request,cp));return n}).catch(()=>caches.match('index.html'))));
});
self.addEventListener('push',e=>{let d={};try{d=e.data.json()}catch(_){}e.waitUntil(self.registration.showNotification(d.t||'HSK مع عمر',{body:d.b||'وقت المذاكرة!',icon:'icon-192.png',badge:'icon-192.png',tag:'daily',lang:'ar',dir:'rtl'}))});
self.addEventListener('notificationclick',e=>{e.notification.close();e.waitUntil(clients.matchAll({type:'window',includeUncontrolled:true}).then(l=>{for(const c of l){if(c.focus){if(c.navigate)c.navigate('./#/review');return c.focus()}}return clients.openWindow('./#/review')}))});
