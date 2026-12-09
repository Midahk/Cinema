/* Ma Cinémathèque : Service Worker (à placer à côté de index.html) */
const SHELL='cine-shell-v3',IMG='cine-img-v3',FONT='cine-font-v2';
const KEEP=[SHELL,IMG,FONT];
const PRECACHE=['./','./index.html','./app.css','./app.js','./extras.js','./manifest.webmanifest','./icons/icon-192.png','./icons/icon-512.png'];

self.addEventListener('install',e=>{
  e.waitUntil((async()=>{
    const c=await caches.open(SHELL);
    await Promise.all(PRECACHE.map(u=>c.add(u).catch(()=>{})));
    await self.skipWaiting();
  })());
});
self.addEventListener('activate',e=>{
  e.waitUntil((async()=>{
    const ks=await caches.keys();
    await Promise.all(ks.filter(k=>!KEEP.includes(k)).map(k=>caches.delete(k)));
    await self.clients.claim();
  })());
});

async function trim(cache,max){
  const ks=await cache.keys();
  if(ks.length>max)await Promise.all(ks.slice(0,ks.length-max).map(k=>cache.delete(k)));
}
async function cacheFirst(req,name,max){
  const c=await caches.open(name),hit=await c.match(req);
  if(hit)return hit;
  try{
    const res=await fetch(req);
    if(res&&(res.ok||res.type==='opaque')){c.put(req,res.clone());if(max)trim(c,max)}
    return res;
  }catch{return Response.error()}
}
async function staleWhileRevalidate(req,name){
  const c=await caches.open(name),hit=await c.match(req);
  const net=fetch(req).then(res=>{if(res&&(res.ok||res.type==='opaque'))c.put(req,res.clone());return res}).catch(()=>null);
  return hit||(await net)||Response.error();
}
async function networkFirst(req){
  const c=await caches.open(SHELL),nav=req.mode==='navigate';
  try{
    const res=await fetch(req);
    // Les navigations (y compris ?g=...) sont stockées sous une seule clé : pas de pollution du cache
    if(res&&res.ok)c.put(nav?'./index.html':req,res.clone());
    return res;
  }catch{
    const hit=await c.match(req,{ignoreSearch:true})||(nav?await c.match('./index.html')||await c.match('./'):null);
    return hit||Response.error();
  }
}

self.addEventListener('fetch',e=>{
  const req=e.request;
  if(req.method!=='GET')return;
  const u=new URL(req.url);
  // Jamais de cache pour les API (données toujours fraîches)
  if(u.hostname==='api.themoviedb.org'||u.hostname==='api.github.com'||u.hostname==='gist.githubusercontent.com')return;
  if(u.hostname==='image.tmdb.org'){e.respondWith(cacheFirst(req,IMG,700));return}
  if(u.hostname==='fonts.googleapis.com'||u.hostname==='fonts.gstatic.com'){e.respondWith(staleWhileRevalidate(req,FONT));return}
  if(u.origin===location.origin)e.respondWith(networkFirst(req));
});
