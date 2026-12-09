'use strict';
/* =====================================================================
   MA CINÉMATHÈQUE : v2
   ===================================================================== */

/* ---------- Utilitaires ---------- */
const $=id=>document.getElementById(id);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const safeUrl=u=>/^https?:\/\/[^\s'"()<>\\]+$/i.test(u||'')?u:'';
const uid=()=>(crypto.randomUUID?crypto.randomUUID():'id'+Date.now().toString(36)+Math.random().toString(36).slice(2,10));
const cleanId=s=>String(s||'').replace(/[^\w-]/g,'').slice(0,64);
const norm=s=>String(s||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');
const cl=v=>Math.min(Math.max(v,0),100);
const rc=r=>r>=70?'hi':r>=40?'md':'lo';
const em=r=>r>=100?'🐐':r>=95?'⭐':r>=80?'🤩':r>=60?'😀':r>=40?'😐':r>=20?'😴':'🤢';
const debounce=(fn,ms)=>{let t;return(...a)=>{clearTimeout(t);t=setTimeout(()=>fn(...a),ms)}};
const pad=n=>String(n).padStart(2,'0');
const toISO=ts=>{const d=new Date(ts);return d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate())};
const fromISO=s=>/^\d{4}-\d{2}-\d{2}/.test(s||'')?new Date(s.slice(0,10)+'T12:00:00').getTime():0;
const fmtDate=ts=>ts?new Date(ts).toLocaleDateString('fr-FR',{day:'numeric',month:'long',year:'numeric'}):'';
const fmtDay=s=>{const t=fromISO(s);return t?new Date(t).toLocaleDateString('fr-FR',{day:'numeric',month:'long'}):''};
const fmtDur=m=>m>=60?Math.floor(m/60)+' h'+(m%60?' '+pad(m%60):''):m+' min';
const daysUntil=s=>{const t=new Date();t.setHours(12,0,0,0);return Math.round((fromISO(s)-t)/864e5)};
const big=u=>(u||'').replace('/w300/','/w500/');
const pref=(k,d='')=>{try{const v=localStorage.getItem(k);return v===null?d:v}catch{return d}};
const setPref=(k,v)=>{try{localStorage.setItem(k,v)}catch{}};
const sleep=ms=>new Promise(r=>setTimeout(r,ms));

/* ---------- Constantes ---------- */
const SCHEMA=4;
const STMAP={'En cours':'en-cours','À commencer':'a-comm','Terminée':'terminee','Abandonnée':'abandonnee'};
const STATUSES=Object.keys(STMAP);
const STICON={'En cours':'🍿','À commencer':'⏳','Terminée':'✅','Abandonnée':'❌'};
const GENRES={28:'Action',12:'Aventure',16:'Animation',35:'Comédie',80:'Crime',99:'Documentaire',18:'Drame',10751:'Famille',14:'Fantaisie',27:'Horreur',9648:'Mystère',10749:'Romance',878:'Sci-Fi',53:'Thriller',10752:'Guerre',37:'Western',10765:'Sci-Fi',10759:'Action',36:'Histoire',10402:'Musique',10762:'Enfants',10763:'Actualités',10764:'Réalité',10766:'Soap',10767:'Talk-show',10768:'Guerre & Politique',10770:'Téléfilm'};
const PBASE='https://image.tmdb.org/t/p/w300';
const PCOLS=[['#0A082A','#1C1868'],['#08102A','#0C2048'],['#0A0828','#180830'],['#0E0A08','#201408'],['#080C08','#0A1C0A'],['#060614','#100628']];
const ACC=[['Cyan','#00D4FF','#0B7A99'],['Violet','#A78BFA','#6D3FD6'],['Vert','#00F260','#0B8F43'],['Rose','#FF5CA8','#C21E6E'],['Ambre','#FFB020','#A86500']];
const REGIONS=[['FR','France'],['SN','Sénégal'],['CI',"Côte d'Ivoire"],['BE','Belgique'],['CH','Suisse'],['CA','Canada'],['MA','Maroc'],['US','États-Unis'],['GB','Royaume-Uni']];

/* ---------- État ---------- */
const LS={getItem:k=>pref(k,null),setItem:(k,v)=>setPref(k,v)};
let films=[],series=[],deleted={};
let tab=pref('tab','films');if(!['films','series','stats','disc'].includes(tab))tab='films';
let view=pref('view','grid');if(!['grid','list','posters'].includes(view))view='grid';
let ro=false;
const FDEF={cat:'',sta:'',w:'',yf:'',yt:'',rf:'',rt:'',tag:'',sort:'yr_d'};
let FL=(()=>{try{const o=JSON.parse(pref('filtersV1','{}'));return{films:{...FDEF,...(o.films||{})},series:{...FDEF,...(o.series||{})}}}catch{return{films:{...FDEF},series:{...FDEF}}}})();

/* ---------- IndexedDB ---------- */
const IDB={db:null,
  open(){return new Promise(res=>{try{if(!window.indexedDB)return res(null);const r=indexedDB.open('cinematheque',1);r.onupgradeneeded=()=>r.result.createObjectStore('kv');r.onsuccess=()=>{IDB.db=r.result;res(r.result)};r.onerror=()=>res(null);r.onblocked=()=>res(null)}catch{res(null)}})},
  get(k){return new Promise(res=>{if(!IDB.db)return res(undefined);try{const q=IDB.db.transaction('kv').objectStore('kv').get(k);q.onsuccess=()=>res(q.result);q.onerror=()=>res(undefined)}catch{res(undefined)}})},
  set(k,v){return new Promise(res=>{if(!IDB.db)return res(false);try{const t=IDB.db.transaction('kv','readwrite');t.objectStore('kv').put(v,k);t.oncomplete=()=>res(true);t.onerror=()=>res(false);t.onabort=()=>res(false)}catch{res(false)}})}
};

/* ---------- Normalisation & migrations ---------- */
function normItem(o,type,i=0,n=0){
  if(!o||typeof o!=='object')return null;
  const title=String(o.title||'').trim();if(!title)return null;
  const it={
    id:cleanId(o.id)||uid(),title:title.slice(0,200),category:String(o.category||'').trim().slice(0,40),
    year:parseInt(o.year)||0,rating:cl(parseInt(o.rating)||0),comment:String(o.comment||'').slice(0,140),
    posterUrl:safeUrl(o.posterUrl)||null,tmdbId:+o.tmdbId>0?+o.tmdbId:null,
    tags:Array.isArray(o.tags)?[...new Set(o.tags.map(x=>String(x).trim().slice(0,30)).filter(Boolean))].slice(0,12):[],
    genres:Array.isArray(o.genres)?o.genres.map(x=>String(x).slice(0,30)).slice(0,6):[],
    runtime:+o.runtime>0?Math.round(+o.runtime):0,tmdbRating:+o.tmdbRating>0?Math.round(+o.tmdbRating):0,
    addedAt:+o.addedAt||(Date.now()-(n-i)*1000),updatedAt:+o.updatedAt||0
  };
  if(type==='films'){it.watched=!!o.watched;it.watchedAt=+o.watchedAt||0;it.rewatch=Math.max(0,parseInt(o.rewatch)||0)}
  else{
    it.status=STATUSES.includes(o.status)?o.status:'À commencer';
    it.season=Math.max(1,parseInt(o.season)||1);it.episode=Math.max(0,parseInt(o.episode)||0);
    it.seasonsInfo=Array.isArray(o.seasonsInfo)?o.seasonsInfo.map(x=>Math.max(0,parseInt(x)||0)).slice(0,80):[];
    it.nextAir=o.nextAir&&/^\d{4}-\d{2}-\d{2}/.test(o.nextAir.date||'')?{date:String(o.nextAir.date).slice(0,10),s:+o.nextAir.s||0,e:+o.nextAir.e||0}:null;
  }
  return it;
}
const sameItem=(a,b)=>(a.tmdbId&&b.tmdbId&&a.tmdbId===b.tmdbId)||(norm(a.title).trim()===norm(b.title).trim()&&(!a.year||!b.year||a.year===b.year));
function normList(arr,type,matchAgainst=[]){
  if(!Array.isArray(arr))return[];
  const seen=new Set();const out=[];
  arr.forEach((o,i)=>{
    const it=normItem(o,type,i,arr.length);if(!it)return;
    if(!o.id||!cleanId(o.id)){const m=matchAgainst.find(x=>sameItem(x,it));if(m)it.id=m.id}
    if(seen.has(it.id))it.id=uid();
    seen.add(it.id);out.push(it);
  });
  return out;
}
function applyDB(d){films=normList(d.films,'films');series=normList(d.series,'series');deleted=d.deleted&&typeof d.deleted==='object'?d.deleted:{}}
function pruneDeleted(){const lim=Date.now()-180*864e5;Object.keys(deleted).forEach(k=>{if(!(deleted[k]>lim))delete deleted[k]})}

/* ---------- Fusion (sync / import) ---------- */
function mergeInto(local,remote){
  const map=new Map(local.map(x=>[x.id,x])),ls=new Set(local),lim=nowT()+3e5;let n=0;
  remote.forEach(r=>{
    r.updatedAt=Math.min(+r.updatedAt||0,lim);   // horloge distante en avance : plafonnée
    if(deleted[r.id]&&deleted[r.id]>=r.updatedAt)return;
    const l=map.get(r.id);
    if(!l||r.updatedAt>l.updatedAt){map.set(r.id,r);n++}
  });
  const list=[...map.values()].filter(x=>{
    const gone=deleted[x.id]&&deleted[x.id]>=x.updatedAt;
    if(gone&&ls.has(x))n++;                       // suppression reçue : comptée (avant : ignorée, donc ni sauvegardée ni affichée)
    return!gone;
  }).sort((a,b)=>a.addedAt-b.addedAt);
  return{list,n};
}
function mergeRemote(c){
  if(!c||typeof c!=='object')return 0;
  const rd=c.deleted&&typeof c.deleted==='object'?c.deleted:{};
  Object.keys(rd).forEach(k=>{const v=Math.min(+rd[k]||0,nowT()+3e5);if(!(deleted[k]>=v))deleted[k]=v});
  const rf=normList(c.films,'films',films),rs=normList(c.series,'series',series);
  const a=mergeInto(films,rf),b=mergeInto(series,rs);
  films=a.list;series=b.list;return a.n+b.n;
}

/* ---------- Persistance ---------- */
async function persist(){
  if(ro)return;
  pruneDeleted();
  const snap={v:SCHEMA,films,series,deleted};
  let ok=false;
  if(IDB.db)ok=await IDB.set('db',snap);
  if(!ok){try{localStorage.setItem('cineDbV4',JSON.stringify(snap));ok=true}catch{toast('Stockage local indisponible : exporte une sauvegarde JSON','err')}}
}
async function loadDB(){
  await IDB.open();
  let d=await IDB.get('db');
  if(!d){try{d=JSON.parse(pref('cineDbV4','null'))}catch{d=null}}
  let migrated=false;
  if(!d){
    let f=[],s=[];
    try{f=JSON.parse(pref('myMoviesV5','[]'))||[]}catch{}
    try{s=JSON.parse(pref('mySeriesV1','[]'))||[]}catch{}
    d={films:f,series:s,deleted:{},v:0};migrated=f.length+s.length>0;
  }
  applyDB(d);
  if((d.v||0)<SCHEMA)await persist();
  if(migrated)setTimeout(()=>toast('Données migrées vers la nouvelle base ✓'),600);
  try{navigator.storage?.persist?.()}catch{}
}
let syncTimer=null;
let dirty=false;
function scheduleSync(){
  if(ro||pref('autosync')!=='1'||!pref('ghToken'))return;
  dirty=true;clearTimeout(syncTimer);syncTimer=setTimeout(()=>syncNow(true),5000);
}
function save({sync=true,rerender=true}={}){
  if(ro)return;
  persist();
  if(rerender)render();
  if(sync)scheduleSync();
}
let skew=+pref('skew','0')||0;
const nowT=()=>Date.now()+skew;
const touch=it=>{it.updatedAt=nowT()};
function find(id){
  let it=films.find(x=>x.id===id);if(it)return{it,type:'films'};
  it=series.find(x=>x.id===id);return it?{it,type:'series'}:null;
}

/* ---------- Thème ---------- */
function effTheme(){const t=pref('theme','dark');return t==='auto'?(matchMedia('(prefers-color-scheme: light)').matches?'light':'dark'):t}
function applyTheme(){
  const eff=effTheme(),a=ACC[+pref('accent',0)]||ACC[0],col=eff==='light'?a[2]:a[1];
  const h=document.documentElement;h.dataset.theme=eff;
  h.style.setProperty('--c',col);h.style.setProperty('--cd',col+'40');
  const m=document.querySelector('meta[name=theme-color]');if(m)m.content=eff==='light'?'#F3F4FA':'#05050F';
}

/* ---------- Toast ---------- */
function toast(msg,type='ok',opt){
  $('__t')?.remove();
  const d=document.createElement('div');d.id='__t';d.className='toast '+type;d.setAttribute('role','status');
  const s=document.createElement('span');s.textContent=msg;d.appendChild(s);
  if(opt?.fn){const b=document.createElement('button');b.className='tbtn';b.textContent=opt.label||'Annuler';b.onclick=()=>{d.remove();opt.fn()};d.appendChild(b);d.classList.add('act')}
  document.body.appendChild(d);clearTimeout(toast.t);toast.t=setTimeout(()=>d.remove(),opt?.ms||2800);
}
function shk(id){const el=$(id);el.classList.remove('shk');void el.offsetWidth;el.classList.add('shk');el.focus();setTimeout(()=>el.classList.remove('shk'),380)}

/* ---------- Modales ---------- */
let lastFocus=null,pendAct=null,eId=null,dtId=null;
function lockScroll(){document.body.style.overflow=document.querySelector('.mo.open')?'hidden':''}
function openM(id){
  const m=$(id);if(!m)return;
  lastFocus=document.activeElement;m.classList.add('open');lockScroll();
  setTimeout(()=>{if(m.contains(document.activeElement)&&document.activeElement!==m)return;if(matchMedia('(hover:hover)').matches){const f=m.querySelector('input:not([type=hidden]):not([type=file]):not([type=checkbox]),select');f?.focus()}},60);
}
function closeM(id){
  const m=$(id);if(!m)return;
  m.classList.remove('open');lockScroll();
  if(id==='mAE'){eId=null;$('tmdd').className='tmdd'}
  if(id==='mCF')pendAct=null;
  if(id==='mDT')dtId=null;
  try{lastFocus?.focus?.()}catch{}
}
function closeAll(){document.querySelectorAll('.mo.open,.sco.open').forEach(m=>m.classList.remove('open'));eId=null;dtId=null;pendAct=null;lockScroll()}
function customCF(msg,fn,label='Confirmer'){pendAct=fn;$('cfMsg').textContent=msg;document.querySelector('[data-act="confirm"]').textContent=label;openM('mCF')}
function doConfirm(){const f=pendAct;closeM('mCF');if(f)f()}

/* =====================================================================
   TMDB
   ===================================================================== */
const tmCache=new Map();
const hasKey=()=>!!pref('tmdbKey','').trim();
async function tm(path,params={},fresh=false){
  const key=pref('tmdbKey','').trim();if(!key)return null;
  const u=new URL('https://api.themoviedb.org/3'+path);
  const v4=key.length>60;
  if(!v4)u.searchParams.set('api_key',key);
  u.searchParams.set('language','fr-FR');
  Object.entries(params).forEach(([k,v])=>u.searchParams.set(k,v));
  const k=u.toString()+(v4?'#v4':'');
  if(!fresh&&tmCache.has(k))return tmCache.get(k);
  try{
    const r=await fetch(u.toString(),v4?{headers:{Authorization:'Bearer '+key}}:undefined);
    if(!r.ok)return null;
    const j=await r.json();tmCache.set(k,j);return j;
  }catch{return null}
}
const tmType=type=>type==='films'?'movie':'tv';
const resYear=x=>parseInt((x.release_date||x.first_air_date||'').slice(0,4))||0;
function metaFrom(j,type){
  if(!j)return{};
  const m={};
  if(type==='films'){if(j.runtime)m.runtime=j.runtime}
  else{
    const r=j.episode_run_time?.[0]||j.last_episode_to_air?.runtime;if(r)m.runtime=r;
    const si=(j.seasons||[]).filter(s=>s.season_number>0&&s.episode_count>0).sort((a,b)=>a.season_number-b.season_number).map(s=>s.episode_count);
    if(si.length)m.seasonsInfo=si;
    const n=j.next_episode_to_air;
    m.nextAir=n&&n.air_date?{date:n.air_date,s:n.season_number,e:n.episode_number}:null;
  }
  if(j.vote_average)m.tmdbRating=Math.round(j.vote_average*10);
  if(j.genres?.length)m.genres=j.genres.map(g=>g.name).slice(0,6);
  if(j.poster_path)m._poster=PBASE+j.poster_path;
  return m;
}
function applyMeta(it,m){
  Object.keys(m).forEach(k=>{if(k==='_poster'){if(!it.posterUrl)it.posterUrl=m._poster}else it[k]=m[k]});
}
async function refreshMeta(it,type,fresh=false){
  if(!it.tmdbId)return false;
  const j=await tm(`/${tmType(type)}/${it.tmdbId}`,{},fresh);
  if(!j)return false;
  applyMeta(it,metaFrom(j,type));return true;
}
async function findTmdb(it,type){
  const isF=type==='films',ep=isF?'/search/movie':'/search/tv';
  const yp=it.year?(isF?{year:it.year}:{first_air_date_year:it.year}):{};
  let r=(await tm(ep,{query:it.title,...yp}))?.results||[];
  if(!r.length&&it.year)r=(await tm(ep,{query:it.title}))?.results||[];
  const t=norm(it.title).trim();
  const exact=r.filter(x=>norm(x.title||x.name||'').trim()===t||norm(x.original_title||x.original_name||'').trim()===t);
  if(!it.year)return exact[0]||null;
  const pool=exact.length?exact:r;
  return pool.find(x=>Math.abs(resYear(x)-it.year)<=1)||null;
}
function applyTmdbResult(it,r){
  it.tmdbId=r.id;
  if(!it.posterUrl&&r.poster_path)it.posterUrl=PBASE+r.poster_path;
  if(!it.year)it.year=resYear(r);
  if(!it.category&&r.genre_ids?.length)it.category=GENRES[r.genre_ids[0]]||'';
  if(r.vote_average)it.tmdbRating=Math.round(r.vote_average*10);
}

/* =====================================================================
   FILTRES
   ===================================================================== */
function readFilters(){
  const f=FL[tab];if(!f)return;
  f.cat=$('catf').value;f.sta=$('staf').value;f.w=$('wf').value;
  f.yf=$('yf').value;f.yt=$('yt').value;f.rf=$('rf').value;f.rt=$('rt').value;f.tag=$('tagf').value;f.sort=$('srt').value;
  setPref('filtersV1',JSON.stringify(FL));
}
function writeFilters(){
  const f=FL[tab];if(!f)return;
  $('staf').value=f.sta;$('wf').value=f.w;$('yf').value=f.yf;$('yt').value=f.yt;$('rf').value=f.rf;$('rt').value=f.rt;$('srt').value=f.sort;
}
function advCount(f){return['yf','yt','rf','rt','tag'].filter(k=>f[k]!=='').length}
function resetFilters(){
  const f=FL[tab];if(!f)return;
  Object.assign(f,{...FDEF,sort:f.sort});$('srch').value='';writeFilters();setPref('filtersV1',JSON.stringify(FL));render();
}
function refreshSelects(data){
  const f=FL[tab];
  const cats=[...new Set(data.map(i=>i.category).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'fr'));
  const cs=$('catf');cs.innerHTML='<option value="">Toutes catégories</option>'+cats.map(c=>`<option value="${esc(c)}">${esc(c)}</option>`).join('');
  if(!cats.includes(f.cat))f.cat='';cs.value=f.cat;
  const tags=[...new Set(data.flatMap(i=>i.tags))].sort((a,b)=>a.localeCompare(b,'fr'));
  const ts=$('tagf');ts.innerHTML='<option value="">Toutes les listes</option>'+tags.map(c=>`<option value="${esc(c)}">${esc(c)}</option>`).join('');
  if(!tags.includes(f.tag))f.tag='';ts.value=f.tag;
  $('catdl').innerHTML=[...new Set([...films,...series].map(i=>i.category).filter(Boolean))].map(c=>`<option value="${esc(c)}">`).join('');
  const n=advCount(f);$('advBtn').textContent='⚙ Filtres'+(n?` (${n})`:'');
}
const SORTS={
  yr_d:(a,b)=>b.year-a.year,yr_a:(a,b)=>(a.year||9999)-(b.year||9999),
  rat:(a,b)=>b.rating-a.rating,az:(a,b)=>a.title.localeCompare(b.title,'fr'),
  add:(a,b)=>b.addedAt-a.addedAt,
  seen:(a,b)=>(b.watchedAt||b.updatedAt)-(a.watchedAt||a.updatedAt),
  dur:(a,b)=>(a.runtime||9999)-(b.runtime||9999)
};
function getItems(data){
  const f=FL[tab],q=norm($('srch').value.trim());
  const yf=+f.yf||0,yt=+f.yt||0,rf=f.rf===''?null:+f.rf,rt=f.rt===''?null:+f.rt;
  const items=data.filter(it=>{
    if(q&&!norm([it.title,it.category,it.comment,it.tags.join(' ')].join(' ')).includes(q))return false;
    if(f.cat&&it.category!==f.cat)return false;
    if(f.tag&&!it.tags.includes(f.tag))return false;
    if(yf&&it.year<yf)return false;
    if(yt&&(!it.year||it.year>yt))return false;
    if(rf!==null&&it.rating<rf)return false;
    if(rt!==null&&it.rating>rt)return false;
    if(tab==='series'&&f.sta&&it.status!==f.sta)return false;
    if(tab==='films'&&f.w==='vu'&&!it.watched)return false;
    if(tab==='films'&&f.w==='avoir'&&it.watched)return false;
    return true;
  });
  const s=SORTS[f.sort]||SORTS.yr_d;
  const tie=(a,b)=>s(a,b)||b.rating-a.rating||a.title.localeCompare(b.title,'fr');
  if(view==='list')items.sort((a,b)=>(a.category?0:1)-(b.category?0:1)||(a.category||'').localeCompare(b.category||'','fr')||tie(a,b));
  else items.sort(tie);
  return items;
}

/* =====================================================================
   RENDU
   ===================================================================== */
function render(){
  if(tab==='stats')renderStatsTab();
  else if(tab==='disc')renderDisc();
  else renderLibrary();
  if(typeof xrender==='function')xrender();
}
function renderSbar(data){
  const b=$('sbar'),rt=data.filter(m=>m.rating>0),avg=rt.length?Math.round(rt.reduce((s,m)=>s+m.rating,0)/rt.length):0;
  const tot=data.length;
  if(tab==='films'){
    const vu=data.filter(m=>m.watched).length;
    b.innerHTML=`<span>🎬 <strong>${tot}</strong> film${tot>1?'s':''}</span><span class=sdiv>·</span><span>✔ <strong>${vu}</strong> vu${vu>1?'s':''}</span><span class=sdiv>·</span><span>⏳ <strong>${tot-vu}</strong> à voir</span><span class=sdiv>·</span><span>Note moy. <strong class=sacc>${avg?avg+'%':'—'}</strong></span>`;
  }else{
    const ec=data.filter(s=>s.status==='En cours').length,fi=data.filter(s=>s.status==='Terminée').length;
    b.innerHTML=`<span>📺 <strong>${tot}</strong> série${tot>1?'s':''}</span><span class=sdiv>·</span><span>🍿 <strong>${ec}</strong> en cours</span><span class=sdiv>·</span><span>✅ <strong>${fi}</strong> terminée${fi>1?'s':''}</span><span class=sdiv>·</span><span>Note moy. <strong class=sacc>${avg?avg+'%':'—'}</strong></span>`;
  }
}
function pGrad(it){
  let h=0;for(let i=0;i<it.title.length;i++){h=((h<<5)-h)+it.title.charCodeAt(i);h=h&h}
  const p=PCOLS[Math.abs(h)%PCOLS.length];return`background:linear-gradient(160deg,${p[0]},${p[1]})`;
}
const pimg=it=>{const u=safeUrl(it.posterUrl);return u?`<img class="pimg" crossorigin="anonymous" loading="lazy" decoding="async" src="${esc(u)}" alt="">`:''};
function progress(it){
  const info=it.seasonsInfo||[];if(!info.length)return null;
  const total=info.reduce((a,b)=>a+b,0);if(!total)return null;
  const done=it.status==='Terminée'?total:Math.min(total,epsWatched(it));
  return{done,total,pct:Math.round(done/total*100)};
}
function epsWatched(it){
  const info=it.seasonsInfo||[];
  if(!info.length)return it.episode;
  if(it.status==='Terminée')return info.reduce((a,b)=>a+b,0);
  let n=0;for(let s=0;s<it.season-1&&s<info.length;s++)n+=info[s];
  return n+it.episode;
}
function airBadge(it){
  if(it.nextAir?.date){const d=daysUntil(it.nextAir.date);if(d<=0&&d>=-14)return'Nouvel épisode';if(d>0&&d<=30)return`Ép. dans ${d} j`}
  if(it.status==='Terminée'&&(it.seasonsInfo||[]).length>it.season)return`S${it.seasonsInfo.length} dispo`;
  return'';
}
function trackerHTML(it){
  return`<span class="tchip"><button type="button" class="td" data-act="sm" aria-label="Saison précédente" ${it.season<=1?'disabled':''}>−</button>S<b style="margin:0 2px">${it.season}</b><button type="button" class="ti" data-act="sp" aria-label="Saison suivante">+</button></span><span class="tchip"><button type="button" class="td" data-act="em" aria-label="Épisode précédent" ${it.episode<=0?'disabled':''}>−</button>Ép.<b style="margin:0 2px">${it.episode}</b><button type="button" class="ti" data-act="ep" aria-label="Épisode suivant">+</button></span>`;
}
function statusSel(it,cls){
  return`<select class="${cls}" data-act="status" aria-label="Statut">${STATUSES.map(s=>`<option value="${s}" ${it.status===s?'selected':''}>${STICON[s]} ${s}</option>`).join('')}</select>`;
}
function itemAttr(it,type){return(type==='films'?`data-w="${it.watched?1:0}"`:`data-st="${STMAP[it.status]||'a-comm'}"`)+(typeof selHas==='function'&&selHas(it.id)?' data-sel="1"':'')}
function cardHTML(it,type){
  const isF=type==='films',rk=rc(it.rating),icon=isF?'🎬':'📺';
  const prog=!isF?progress(it):null,bd=!isF?airBadge(it):'';
  const acts=`<button type="button" class="cab e" data-act="edit" aria-label="Modifier" title="Modifier">✏</button>`+
    (isF?`<button type="button" class="cab g" data-act="watch" aria-label="${it.watched?'Marquer non vu':'Marquer vu'}" title="${it.watched?'Non vu':'Vu'}">${it.watched?'↩':'✔'}</button>`:`<button type="button" class="cab g" data-act="ep" aria-label="Épisode suivant" title="Épisode suivant">▶</button>`)+
    `<button type="button" class="cab d" data-act="del" aria-label="Supprimer" title="Supprimer">🗑</button>`;
  return`<article class="card" data-id="${it.id}" ${itemAttr(it,type)} tabindex="0" role="group" aria-label="${esc(it.title)}, ouvrir le détail"><div class="cp" style="${pGrad(it)}">${pimg(it)}${safeUrl(it.posterUrl)?'':`<span class="cpico">${icon}</span>`}${it.category?`<span class="ctag">${esc(it.category)}</span>`:''}<span class="rpill ${rk}">${em(it.rating)} ${it.rating}%</span>${bd?`<span class="nbadge">${esc(bd)}</span>`:''}<div class="cact">${acts}</div></div><div class="cb"><div class="ct" title="${esc(it.title)}">${esc(it.title)}</div><div class="cm">${it.year>0?`<span class="ytag">${it.year}</span>`:''}${isF&&it.watched?`<span style="color:var(--g);font-size:10px">✔ Vu${it.rewatch?` ×${it.rewatch+1}`:''}</span>`:''}${it.runtime&&isF?`<span class="ytag">${fmtDur(it.runtime)}</span>`:''}</div>${isF?'':`<div class="trk">${trackerHTML(it)}</div>${prog?`<div class="prg" title="${prog.done}/${prog.total} épisodes"><i style="width:${prog.pct}%"></i></div>`:''}${statusSel(it,'sst')}`}${it.comment?`<div class="cco">${esc(it.comment)}</div>`:''}</div></article>`;
}
function posterCardHTML(it,type){
  const icon=type==='films'?'🎬':'📺',rk=rc(it.rating);
  return`<div class="pc" data-id="${it.id}" ${itemAttr(it,type)} tabindex="0" role="button" aria-label="${esc(it.title)}, ouvrir le détail"><div class="cp" style="${pGrad(it)}">${pimg(it)}${safeUrl(it.posterUrl)?'':`<span class="cpico">${icon}</span>`}<span class="rpill ${rk}">${it.rating}%</span></div><div class="pct">${esc(it.title)}</div></div>`;
}
function rowHTML(it,type){
  const isF=type==='films',rk=rc(it.rating),u=safeUrl(it.posterUrl);
  const po=u?`<div class="lp"><img crossorigin="anonymous" loading="lazy" decoding="async" src="${esc(u)}" alt=""></div>`:`<div class="lp">${isF?'🎬':'📺'}</div>`;
  const sub=[it.category,it.year>0?it.year:'',it.runtime&&isF?fmtDur(it.runtime):''].filter(Boolean).map(esc).join(' · ')||'—';
  const acts=`<button type="button" class="lab e" data-act="edit" aria-label="Modifier" title="Modifier">✏</button>`+(isF?`<button type="button" class="lab g" data-act="watch" aria-label="${it.watched?'Marquer non vu':'Marquer vu'}" title="${it.watched?'Non vu':'Vu'}">${it.watched?'↩':'✔'}</button>`:'')+`<button type="button" class="lab d" data-act="del" aria-label="Supprimer" title="Supprimer">🗑</button>`;
  const bd=!isF?airBadge(it):'';
  return`<div class="li" data-id="${it.id}" ${itemAttr(it,type)} tabindex="0" role="group" aria-label="${esc(it.title)}, ouvrir le détail">${po}<div class="lin"><div class="ltt">${esc(it.title)}</div><div class="ls">${sub}${it.tags.length?' · '+it.tags.map(esc).join(', '):''}</div>${it.comment?`<div class="lco">${esc(it.comment)}</div>`:''}</div><div class="lm">${bd?`<span class="ytag rw2">${esc(bd)}</span>`:''}<span class="rp ${rk}">${em(it.rating)} ${it.rating}%</span>${isF&&it.watched?`<span style="color:var(--g);font-size:12px" title="Vu">✔${it.rewatch?`×${it.rewatch+1}`:''}</span>`:''}${isF?'':`<div class="ltk"><button type="button" class="td" data-act="sm" aria-label="Saison précédente" ${it.season<=1?'disabled':''}>−</button>S${it.season}<button type="button" class="ti" data-act="sp" aria-label="Saison suivante">+</button><span style="color:var(--bb);margin:0 2px">|</span><button type="button" class="td" data-act="em" aria-label="Épisode précédent" ${it.episode<=0?'disabled':''}>−</button>Ép.${it.episode}<button type="button" class="ti" data-act="ep" aria-label="Épisode suivant">+</button></div>${statusSel(it,'gi').replace('class="gi"','class="gi" style="padding:3px 7px;font-size:11px;max-width:128px"')}`}<div class="lact">${acts}</div></div></div>`;
}
const itemHTML=(it,type)=>view==='list'?rowHTML(it,type):view==='posters'?posterCardHTML(it,type):cardHTML(it,type);

const CH=48;let cur={items:[],shown:0,lastCat:undefined,el:null,type:'films'};
const obs=new IntersectionObserver(es=>{if(es[0].isIntersecting&&cur.shown<cur.items.length){moreItems();obs.disconnect();const s=$('sent');if(s)obs.observe(s)}},{rootMargin:'700px'});
function moreItems(){
  const slice=cur.items.slice(cur.shown,cur.shown+CH);let html='';
  slice.forEach(it=>{
    if(view==='list'){const c=it.category||'—';if(c!==cur.lastCat){cur.lastCat=c;const n=cur.items.filter(x=>(x.category||'—')===c).length;html+=`<div class="lcat"><span class="lcdot"></span>${esc(c)} <span style="color:var(--tm);font-weight:400">(${n})</span></div>`}}
    html+=itemHTML(it,cur.type);
  });
  cur.el.insertAdjacentHTML('beforeend',html);cur.shown+=slice.length;
}
function renderLibrary(){
  const lib=$('lib'),data=tab==='films'?films:series;
  const prevShown=cur.shown,hh=lib.offsetHeight;lib.style.minHeight=hh+'px';
  renderSbar(data);refreshSelects(data);
  const items=getItems(data);
  const f=FL[tab],filtered=!!($('srch').value.trim()||f.cat||f.tag||f.sta||f.w||advCount(f));
  $('cnt').textContent=filtered?`${items.length} résultat${items.length>1?'s':''} sur ${data.length}`:'';
  obs.disconnect();lib.innerHTML='';
  if(!items.length){
    const ico=tab==='films'?'🎬':'📺';
    lib.innerHTML=`<div class="empty"><div class="empty-ico">${ico}</div><p>${data.length?'Aucun résultat avec ces filtres.':`Ta liste de ${tab==='films'?'films':'séries'} est vide.`}</p>${data.length?`<button type="button" class="bsm" data-act="reset-filters">Réinitialiser les filtres</button>`:`<button type="button" class="bpr rw" data-act="add">Ajouter ${tab==='films'?'un film':'une série'}</button>`}</div>`;
    lib.style.minHeight='';cur={items:[],shown:0,el:null,type:tab};return;
  }
  const wrap=document.createElement('div');
  wrap.className=view==='list'?'lst':'grid'+(view==='posters'?' posters':'');
  lib.appendChild(wrap);
  const sent=document.createElement('div');sent.id='sent';sent.style.height='1px';lib.appendChild(sent);
  cur={items,shown:0,lastCat:undefined,el:wrap,type:tab};
  const want=Math.max(CH,Math.ceil(prevShown/CH)*CH);
  while(cur.shown<items.length&&cur.shown<want)moreItems();
  lib.style.minHeight='';obs.observe(sent);
}

/* ---------- Navigation ---------- */
function vt(fn){
  if(document.startViewTransition&&!matchMedia('(prefers-reduced-motion: reduce)').matches){try{document.startViewTransition(fn);return}catch{}}
  fn();
}
function switchTab(t){
  if(!['films','series','stats','disc'].includes(t))return;
  tab=t;setPref('tab',t);document.body.dataset.tab=t;
  document.querySelectorAll('.tab').forEach(b=>{const on=b.dataset.tab===t;b.classList.toggle('on',on);b.setAttribute('aria-selected',on)});
  $('staf').hidden=t!=='series';$('wf').hidden=t!=='films';
  $('srch').value='';
  if(FL[t])writeFilters();
  vt(()=>{render();window.scrollTo(0,0)});
}
function setView(v){
  view=v;setPref('view',v);
  document.querySelectorAll('.vb').forEach(b=>b.classList.toggle('on',b.dataset.view===v));
  if(tab==='films'||tab==='series')vt(()=>render());
}

/* =====================================================================
   ACTIONS
   ===================================================================== */
function toggleW(id){
  const f=find(id);if(!f||f.type!=='films')return;const it=f.it;
  if(!it.watched){it.watched=true;it.watchedAt=Date.now()}else{it.watched=false;it.watchedAt=0}
  touch(it);save();refreshDetail(id);
}
function addRewatch(id){
  const f=find(id);if(!f||f.type!=='films')return;const it=f.it;
  it.rewatch++;it.watched=true;it.watchedAt=Date.now();touch(it);save();refreshDetail(id);toast('Revisionnage ajouté 🔁');
}
function nextEp(id){
  const f=find(id);if(!f||f.type!=='series')return;const it=f.it,info=it.seasonsInfo||[],cnt=info[it.season-1];
  if(cnt&&it.episode>=cnt){
    if(it.season<info.length){it.season++;it.episode=1;it.status='En cours'}
    else{it.status='Terminée';touch(it);save();refreshDetail(id);toast('Série terminée 🎉');return}
  }else{it.episode++;it.status='En cours'}
  touch(it);save();refreshDetail(id);
}
function chEp(id,d){const f=find(id);if(!f||f.type!=='series')return;f.it.episode=Math.max(0,f.it.episode+d);touch(f.it);save();refreshDetail(id)}
function chSeason(id,d){
  const f=find(id);if(!f||f.type!=='series')return;const it=f.it;
  const n=Math.max(1,it.season+d);if(n===it.season)return;
  it.season=n;it.episode=0;touch(it);save();refreshDetail(id);
}
function chSt(id,v){const f=find(id);if(!f||f.type!=='series'||!STATUSES.includes(v))return;f.it.status=v;touch(f.it);save();refreshDetail(id)}
function delItem(id){
  const f=find(id);if(!f)return;
  const list=f.type==='films'?films:series,idx=list.indexOf(f.it),it=f.it;
  list.splice(idx,1);deleted[id]=nowT();
  if(dtId===id)closeM('mDT');
  save();
  toast(`« ${it.title} » supprimé`,'ok',{label:'Annuler',ms:6500,fn:()=>{
    delete deleted[id];it.updatedAt=nowT();list.splice(Math.min(idx,list.length),0,it);save();
  }});
}
function swipeRight(id){const f=find(id);if(!f)return;f.type==='films'?toggleW(id):nextEp(id)}

/* =====================================================================
   AJOUT / ÉDITION
   ===================================================================== */
let mType='films',pm={},dupAck=false,tmTimer=null,tmRes=[];
const parseTags=s=>[...new Set(String(s||'').split(/[,;]/).map(x=>x.trim().slice(0,30)).filter(Boolean))].slice(0,12);
function setRating(v){
  v=cl(parseInt(v)||0);$('mRat').value=v;$('mRatR').value=v;$('mRatV').textContent=v+'%';$('mRatE').textContent=em(v);
}
function refreshTagSug(){
  const all=[...new Set([...films,...series].flatMap(i=>i.tags))].sort((a,b)=>a.localeCompare(b,'fr')).slice(0,24);
  const cur=parseTags($('mTags').value);
  $('tagsug').innerHTML=all.map(t=>`<button type="button" class="tgc ${cur.includes(t)?'on':''}" data-act="tagtoggle" data-v="${esc(t)}">${esc(t)}</button>`).join('');
}
function toggleTag(t){
  const cur=parseTags($('mTags').value);const i=cur.indexOf(t);
  if(i>=0)cur.splice(i,1);else cur.push(t);
  $('mTags').value=cur.join(', ');refreshTagSug();
}
function syncWatchedUI(){$('wrow').style.display=$('mW').checked&&mType==='films'?'grid':'none'}
function setMType(t,upd=true){
  mType=t;$('sflds').style.display=t==='series'?'block':'none';$('fflds').style.display=t==='films'?'block':'none';
  if(upd){$('tbF').className='typb f'+(t==='films'?' on':'');$('tbS').className='typb s'+(t==='series'?' on':'')}
  syncWatchedUI();
}
function openAdd(){
  if(ro)return;
  eId=null;pm={};dupAck=false;
  $('mAEtit').textContent='Ajouter';$('typSel').style.display='flex';$('ppw').className='ppw';$('tmdd').className='tmdd';$('dupWarn').hidden=true;
  ['mTit','mCat','mYr','mTags','mCom'].forEach(i=>$(i).value='');
  setRating(0);$('mRatT').textContent='';$('mW').checked=false;$('mWd').value='';$('mRw').value=0;
  $('mSa').value=1;$('mEp').value=0;$('mSt').value='En cours';
  $('mSave').textContent='Enregistrer';
  setMType(tab==='series'?'series':'films');refreshTagSug();openM('mAE');
}
function openEdit(id){
  if(ro)return;
  const f=find(id);if(!f)return;const it=f.it;
  closeM('mDT');
  eId=id;dupAck=false;mType=f.type;pm={posterUrl:it.posterUrl,tmdbId:it.tmdbId};
  $('mAEtit').textContent='Modifier';$('typSel').style.display='none';$('dupWarn').hidden=true;$('mSave').textContent='Enregistrer';
  $('mTit').value=it.title;$('mCat').value=it.category||'';$('mYr').value=it.year||'';$('mCom').value=it.comment||'';$('mTags').value=it.tags.join(', ');
  setRating(it.rating);$('mRatT').textContent=it.tmdbRating?`· TMDB ${it.tmdbRating}%`:'';
  if(it.posterUrl){$('ppi').src=it.posterUrl;$('ppinf').textContent=it.title;$('ppw').className='ppw show'}else $('ppw').className='ppw';
  if(f.type==='films'){$('mW').checked=it.watched;$('mWd').value=it.watchedAt?toISO(it.watchedAt):'';$('mRw').value=it.rewatch||0}
  else{$('mSt').value=it.status;$('mSa').value=it.season;$('mEp').value=it.episode}
  setMType(f.type,false);refreshTagSug();openM('mAE');
}
function findDup(title,year,tmdbId){
  const t=norm(title).trim();if(!t)return null;
  const list=mType==='films'?films:series;
  return list.find(x=>x.id!==eId&&((tmdbId&&x.tmdbId===tmdbId)||(norm(x.title).trim()===t&&(!year||!x.year||x.year===year))))||null;
}
function checkDup(){
  const d=findDup($('mTit').value,parseInt($('mYr').value)||0,pm.tmdbId);
  const w=$('dupWarn');
  if(d&&!eId){w.hidden=false;w.textContent=`Déjà dans ta bibliothèque : « ${d.title} »${d.year?` (${d.year})`:''}.`}
  else{w.hidden=true;dupAck=false;$('mSave').textContent='Enregistrer'}
}
function onTitleInput(val){
  clearTimeout(tmTimer);const dd=$('tmdd');
  dupAck=false;$('mSave').textContent='Enregistrer';
  if(!eId)checkDup();
  if(val.length<2||!hasKey()){dd.className='tmdd';return}
  tmTimer=setTimeout(async()=>{
    const d=await tm(`/search/${tmType(mType)}`,{query:val});
    tmRes=(d?.results||[]).slice(0,6);
    if(!tmRes.length){dd.className='tmdd';return}
    dd.innerHTML=tmRes.map((it,i)=>{
      const ti=it.title||it.name||'',yr=(it.release_date||it.first_air_date||'').slice(0,4);
      const po=it.poster_path?`<img class="tmsp" src="${PBASE}${esc(it.poster_path)}" alt="" loading="lazy">`:`<div class="tmsp">🎬</div>`;
      return`<div class="tms" role="option" tabindex="0" data-act="pick" data-i="${i}">${po}<div class="tmsi"><div class="tmt">${esc(ti)}</div><div class="tmy">${esc(yr||'—')}</div></div></div>`;
    }).join('');
    dd.className='tmdd show';
  },300);
}
function pickTmdb(i){
  const it=tmRes[i];if(!it)return;
  const ti=it.title||it.name||'',yr=resYear(it);
  pm.posterUrl=it.poster_path?PBASE+it.poster_path:null;pm.tmdbId=it.id;pm.tmdbRating=Math.round((it.vote_average||0)*10);
  $('mTit').value=ti;$('mYr').value=yr||'';
  if(!$('mCat').value&&it.genre_ids?.length)$('mCat').value=GENRES[it.genre_ids[0]]||'';
  $('mRatT').textContent=pm.tmdbRating?`· TMDB ${pm.tmdbRating}%`:'';
  $('tmdd').className='tmdd';
  if(pm.posterUrl){$('ppi').src=pm.posterUrl;$('ppinf').textContent=`${ti}${yr?' ('+yr+')':''}`;$('ppw').className='ppw show'}
  if(!eId)checkDup();
  const idn=it.id,ty=mType;
  tm(`/${tmType(ty)}/${idn}`).then(j=>{if(pm.tmdbId===idn&&j){const m=metaFrom(j,ty);delete m._poster;Object.assign(pm,m)}});
}
function clearPoster(){pm.posterUrl=null;pm.tmdbId=null;delete pm.tmdbRating;$('ppw').className='ppw';$('mRatT').textContent=''}
function saveItem(){
  const title=$('mTit').value.trim();if(!title){shk('mTit');return}
  const year=parseInt($('mYr').value)||0;
  if(!eId){
    const d=findDup(title,year,pm.tmdbId);
    if(d&&!dupAck){dupAck=true;$('dupWarn').hidden=false;$('dupWarn').textContent=`Déjà dans ta bibliothèque : « ${d.title} »${d.year?` (${d.year})`:''}.`;$('mSave').textContent='Ajouter quand même';return}
  }
  const fields={title,category:$('mCat').value.trim(),year,rating:cl(parseInt($('mRat').value)||0),comment:$('mCom').value.trim(),tags:parseTags($('mTags').value)};
  const type=eId?find(eId).type:mType;
  const extra={};
  if(type==='films'){
    extra.watched=$('mW').checked;
    extra.watchedAt=extra.watched?(fromISO($('mWd').value)||Date.now()):0;
    extra.rewatch=Math.max(0,parseInt($('mRw').value)||0);
  }else{
    extra.status=$('mSt').value;extra.season=Math.max(1,parseInt($('mSa').value)||1);extra.episode=Math.max(0,parseInt($('mEp').value)||0);
  }
  const list=type==='films'?films:series;
  if(eId){
    const it=list.find(x=>x.id===eId);
    const prev={watched:it.watched,watchedAt:it.watchedAt};
    Object.assign(it,fields,pm,extra);
    if(type==='films'&&extra.watched&&prev.watched&&!$('mWd').value)it.watchedAt=prev.watchedAt||it.watchedAt;
    if(!it.category&&it.genres?.length)it.category=it.genres[0];
    touch(it);
  }else{
    const it=normItem({...fields,...pm,...extra,id:uid(),addedAt:Date.now(),updatedAt:Date.now()},type);
    if(it){if(!it.category&&it.genres?.length)it.category=it.genres[0];list.push(it)}
  }
  closeM('mAE');save();
}

/* =====================================================================
   FICHE DÉTAIL
   ===================================================================== */
async function openDetail(id){
  const f=find(id);if(!f)return;
  dtId=id;renderDetail(f,null);openM('mDT');
  if(!f.it.tmdbId||!hasKey())return;
  const j=await tm(`/${tmType(f.type)}/${f.it.tmdbId}`,{append_to_response:'credits,videos,watch/providers',include_video_language:'fr,en,null'});
  if(!j||dtId!==id)return;
  const g=find(id);if(!g)return;
  const m=metaFrom(j,g.type);
  const before=JSON.stringify([g.it.runtime,g.it.seasonsInfo,g.it.nextAir,g.it.tmdbRating,g.it.genres,g.it.posterUrl]);
  if(!ro)applyMeta(g.it,m);
  if(!ro&&before!==JSON.stringify([g.it.runtime,g.it.seasonsInfo,g.it.nextAir,g.it.tmdbRating,g.it.genres,g.it.posterUrl])){persist();if(tab!=='stats')render()}
  renderDetail(g,j);
}
function refreshDetail(id){
  if(dtId!==id)return;const f=find(id);if(!f)return;
  const j=tmCache.get([...tmCache.keys()].find(k=>k.includes(`/${tmType(f.type)}/${f.it.tmdbId}?`)&&k.includes('append_to_response'))||'');
  renderDetail(f,j||null);
}
function provHTML(j){
  const reg=pref('region','FR'),r=j?.['watch/providers']?.results?.[reg];
  if(!j)return'';
  if(!r)return`<p class="dt-note">Aucune plateforme référencée pour ${esc(reg)}. Change de pays dans ⚙ Paramètres.</p>`;
  const grp=(label,arr)=>arr?.length?`<div class="prv"><span class="prl">${label}</span>${arr.map(p=>`<img src="https://image.tmdb.org/t/p/w92${esc(p.logo_path)}" alt="${esc(p.provider_name)}" title="${esc(p.provider_name)}" loading="lazy">`).join('')}</div>`:'';
  const html=grp('Streaming',r.flatrate)+grp('Location',r.rent)+grp('Achat',r.buy);
  const lk=safeUrl(r.link);
  return(html||`<p class="dt-note">Aucune offre pour ${esc(reg)}.</p>`)+(lk?`<p class="dt-note"><a href="${esc(lk)}" target="_blank" rel="noopener" style="color:var(--c)">Voir sur JustWatch</a> · données JustWatch</p>`:'');
}
function renderDetail(f,j){
  if(!f)return;const{it,type}=f,isF=type==='films';
  const poster=big(safeUrl(it.posterUrl)||(j?.poster_path?PBASE+j.poster_path:''));
  const genres=(j?.genres?.map(g=>g.name)||it.genres||[]).slice(0,4);
  const rt=isF?(j?.runtime||it.runtime):(j?.episode_run_time?.[0]||it.runtime);
  const meta=[it.year>0?it.year:'',rt?fmtDur(rt)+(isF?'':' / ép.'):'',genres.length?genres.join(', '):it.category].filter(Boolean).map(esc).join(' · ');
  let crew='';
  if(j){
    const dir=isF?(j.credits?.crew||[]).filter(c=>c.job==='Director').map(c=>c.name).slice(0,2).join(', '):(j.created_by||[]).map(c=>c.name).slice(0,3).join(', ');
    const cast=(j.credits?.cast||[]).slice(0,6).map(c=>c.name).join(', ');
    crew=(dir?`<div><b>${isF?'Réalisation':'Créée par'}</b> ${esc(dir)}</div>`:'')+(cast?`<div><b>Avec</b> ${esc(cast)}</div>`:'');
  }
  const vids=j?.videos?.results||[];
  const trailer=vids.find(v=>v.site==='YouTube'&&v.type==='Trailer')||vids.find(v=>v.site==='YouTube');
  const prog=!isF?progress(it):null;
  const next=!isF&&it.nextAir?`<div class="dt-note" style="margin-top:8px">📅 Prochain épisode : S${it.nextAir.s} Ép.${it.nextAir.e}, ${esc(fmtDay(it.nextAir.date))}${daysUntil(it.nextAir.date)>=0?` (${daysUntil(it.nextAir.date)===0?"aujourd'hui":'dans '+daysUntil(it.nextAir.date)+' j'})`:''}</div>`:'';
  const pills=`<span class="pill rp ${rc(it.rating)}" style="padding:3px 10px">${em(it.rating)} ${it.rating}%</span>`+(it.tmdbRating?`<span class="pill" title="Note TMDB">TMDB ${it.tmdbRating}%</span>`:'')+(isF?(it.watched?`<span class="pill" style="color:var(--g)">✔ Vu${it.watchedAt?' le '+esc(fmtDate(it.watchedAt)):''}${it.rewatch?` · revu ${it.rewatch}×`:''}</span>`:`<span class="pill">⏳ À voir</span>`):`<span class="pill">${STICON[it.status]} ${esc(it.status)}</span>`);
  const overview=j?.overview||'';
  const noKey=!hasKey()?'Ajoute une clé TMDB dans ⚙ Paramètres pour voir synopsis, casting, bande-annonce et plateformes.':(!it.tmdbId?'Ce titre n\'est pas encore lié à TMDB.':'');
  const rw=ro?'':`
    <div class="dt-sec"><div class="dt-acts">
      <button type="button" class="bsm e" data-act="edit">✏ Modifier</button>
      ${isF?`<button type="button" class="bsm g ${it.watched?'on':''}" data-act="watch">${it.watched?'↩ Marquer non vu':'✔ Marquer comme vu'}</button>${it.watched?`<button type="button" class="bsm" data-act="rewatch">🔁 Revu (+1)</button>`:''}`:''}
      ${!it.tmdbId&&hasKey()?`<button type="button" class="bsm" data-act="linkopen">🔗 Lier à TMDB</button>`:''}
      <button type="button" class="bsm d" data-act="del">🗑 Supprimer</button>
    </div><div id="dtlink"></div></div>`;
  $('dtBody').dataset.id=it.id;
  $('dtBody').innerHTML=`
    <button type="button" class="mcls dtx" data-close="mDT" aria-label="Fermer">×</button>
    <div class="dt-hero">
      <div class="dt-poster">${poster?`<img crossorigin="anonymous" src="${esc(poster)}" alt="Affiche de ${esc(it.title)}">`:(isF?'🎬':'📺')}</div>
      <div class="dt-info">
        <h2>${esc(it.title)}</h2>
        ${j?.tagline?`<div class="dt-tag">${esc(j.tagline)}</div>`:''}
        <div class="dt-meta">${meta||'—'}</div>
        <div class="dt-pills">${pills}</div>
        <div class="dt-crew">${crew}</div>
      </div>
    </div>
    ${overview?`<div class="dt-sec"><h3>Synopsis</h3><p>${esc(overview)}</p></div>`:(noKey?`<div class="dt-sec"><p class="dt-note">${esc(noKey)}</p></div>`:'')}
    ${!isF?`<div class="dt-sec"><h3>Progression</h3><div class="dt-trk">${trackerHTML(it)}<button type="button" class="bsm g" data-act="ep">▶ Épisode suivant</button>${statusSel(it,'gi')}</div>${prog?`<div class="prg" style="height:5px"><i style="width:${prog.pct}%"></i></div><div class="dt-note" style="margin-top:5px">${prog.done}/${prog.total} épisodes (${prog.pct} %)</div>`:''}${next}</div>`:''}
    ${it.comment||it.tags.length?`<div class="dt-sec"><h3>Mon avis</h3>${it.comment?`<p>${esc(it.comment)}</p>`:''}${it.tags.length?`<div class="tagsug">${it.tags.map(t=>`<span class="tgc">${esc(t)}</span>`).join('')}</div>`:''}</div>`:''}
    ${j?`<div class="dt-sec"><h3>Où regarder (${esc(pref('region','FR'))})</h3>${provHTML(j)}</div>`:''}
    ${trailer?`<div class="dt-sec"><a class="bsm e" style="text-decoration:none;display:inline-block" href="https://www.youtube.com/watch?v=${encodeURIComponent(trailer.key)}" target="_blank" rel="noopener">▶ Bande-annonce</a></div>`:''}
    ${rw}`;
}
async function linkOpen(id){
  const f=find(id);if(!f)return;const box=$('dtlink');if(!box)return;
  box.innerHTML='<p class="dt-note" style="margin-top:10px">Recherche…</p>';
  const isF=f.type==='films';
  const r=(await tm(isF?'/search/movie':'/search/tv',{query:f.it.title}))?.results?.slice(0,6)||[];
  if(!r.length){box.innerHTML='<p class="dt-note" style="margin-top:10px">Aucun résultat sur TMDB.</p>';return}
  box.innerHTML=`<div class="lnkres">${r.map(x=>`<button type="button" data-act="linkpick" data-tid="${x.id}">${x.poster_path?`<img src="${PBASE}${esc(x.poster_path)}" alt="">`:'<span class="nopo"></span>'}<span>${esc(x.title||x.name||'')}<small>${resYear(x)||'—'}</small></span></button>`).join('')}</div>`;
  box._res=r;
}
async function linkPick(id,tid){
  const f=find(id);if(!f)return;const r=($('dtlink')._res||[]).find(x=>x.id===+tid);if(!r)return;
  applyTmdbResult(f.it,r);await refreshMeta(f.it,f.type);touch(f.it);save();
  toast('Lié à TMDB ✓');dtId=null;openDetail(id);
}

/* =====================================================================
   HASARD
   ===================================================================== */
let rd={type:'films',last:null,cur:null};
function rdPool(){
  const dur=+$('rdDur').value,cat=$('rdCat').value;
  let p=rd.type==='films'?films.filter(x=>!x.watched):series.filter(x=>x.status==='À commencer');
  if(cat)p=p.filter(x=>x.category===cat||x.genres.includes(cat));
  if(dur)p=p.filter(x=>x.runtime&&x.runtime<=dur);
  return p;
}
function rdFillCats(){
  const base=rd.type==='films'?films.filter(x=>!x.watched):series.filter(x=>x.status==='À commencer');
  const cats=[...new Set(base.flatMap(x=>x.category?[x.category]:[]))].sort((a,b)=>a.localeCompare(b,'fr'));
  const sel=$('rdCat'),v=sel.value;
  sel.innerHTML='<option value="">🎭 Tous les genres</option>'+cats.map(c=>`<option value="${esc(c)}">${esc(c)}</option>`).join('');
  sel.value=cats.includes(v)?v:'';
}
function openRandom(){
  rd.type=tab==='series'?'series':'films';rd.cur=null;
  document.querySelectorAll('#rdType button').forEach(b=>b.classList.toggle('on',b.dataset.v===rd.type));
  rdFillCats();$('rdRes').innerHTML=`<div class="rd-empty">Appuie sur « Tirer au sort » : on pioche parmi tes ${rd.type==='films'?'films à voir':'séries à commencer'}.</div>`;
  openM('mRD');
}
function drawRandom(){
  const pool=rdPool(),box=$('rdRes');
  if(!pool.length){
    box.innerHTML=`<div class="rd-empty">Rien à proposer avec ces critères.${+$('rdDur').value?'<br>Les titres sans durée connue sont exclus du filtre de durée : lance « Compléter via TMDB » dans ⚙ Paramètres.':''}</div>`;return;
  }
  let p=pool.length>1?pool.filter(x=>x.id!==rd.last):pool;
  const it=p[Math.floor(Math.random()*p.length)];rd.last=it.id;rd.cur=it.id;
  const isF=rd.type==='films';
  box.innerHTML=`<div class="rd-card"><div class="dt-poster">${safeUrl(it.posterUrl)?`<img crossorigin="anonymous" src="${esc(it.posterUrl)}" alt="">`:(isF?'🎬':'📺')}</div><div style="flex:1;min-width:0"><h3>${esc(it.title)}</h3><p>${[it.year||'',it.runtime?fmtDur(it.runtime):'',it.category].filter(Boolean).map(esc).join(' · ')}</p>${it.rating?`<p style="margin-top:4px">${em(it.rating)} ${it.rating}%</p>`:''}${it.comment?`<p style="margin-top:6px;font-style:italic">${esc(it.comment)}</p>`:''}<div class="dt-acts" style="margin-top:10px"><button type="button" class="bsm e" data-act="detail" data-did="${it.id}">Détails</button>${isF&&!ro?`<button type="button" class="bsm g" data-act="rd-seen" data-did="${it.id}">✔ On le regarde</button>`:''}</div></div></div><p class="dt-note" style="text-align:center">${pool.length} possibilité${pool.length>1?'s':''} dans la liste</p>`;
}

/* =====================================================================
   SOIRÉE CINÉ
   ===================================================================== */
let so={step:'setup',names:['Moi','Invité'],size:5,series:false,list:[],cur:0,picks:[],votes:{}};
const soItem=id=>find(id)?.it;
function soPool(){
  const f=films.filter(x=>!x.watched).map(x=>x.id);
  const s=so.series?series.filter(x=>x.status==='À commencer'||x.status==='En cours').map(x=>x.id):[];
  return[...f,...s];
}
function soDraw(){
  const pool=soPool(),out=[];
  while(out.length<so.size&&pool.length){out.push(pool.splice(Math.floor(Math.random()*pool.length),1)[0])}
  so.list=out;
}
function soTile(id,tag='div',extra=''){
  const it=soItem(id);if(!it)return'';
  const u=safeUrl(it.posterUrl);
  return`<${tag} class="so-item ${extra}" ${tag==='button'?`type="button" data-act="so-pick" data-sid="${id}" aria-pressed="${extra.includes('on')}"`:''}><div class="lp">${u?`<img crossorigin="anonymous" src="${esc(u)}" alt="">`:'🎬'}</div><div class="si-t">${esc(it.title)}<small>${[it.year||'',it.runtime?fmtDur(it.runtime):'',it.category].filter(Boolean).map(esc).join(' · ')}</small></div>${tag==='div'&&so.step==='setup'?`<button type="button" class="so-x" data-act="so-del" data-sid="${id}" aria-label="Retirer">✕</button>`:''}</${tag}>`;
}
function renderSoiree(){
  const b=$('soBody');
  if(so.step==='setup'){
    b.innerHTML=`<p class="so-step">Tire une sélection au hasard dans tes titres à voir, puis chacun vote à tour de rôle sur le même écran.</p>
      <div class="mf"><label for="soNames">Participants (séparés par des virgules)</label><input id="soNames" class="gi" type="text" value="${esc(so.names.join(', '))}" maxlength="120"></div>
      <div class="mrow2"><div class="mf"><label for="soSize">Nombre de propositions</label><select id="soSize" class="gi">${[3,4,5,6,8].map(n=>`<option ${n===so.size?'selected':''}>${n}</option>`).join('')}</select></div></div>
      <label class="chk2" style="margin-top:0"><input type="checkbox" id="soSer" ${so.series?'checked':''}> Inclure mes séries à commencer ou en cours</label>
      <div class="so-list">${so.list.length?so.list.map(id=>soTile(id)).join(''):`<div class="rd-empty">${soPool().length?'Appuie sur « Tirer la sélection ».':'Ta liste à voir est vide : ajoute des films non vus.'}</div>`}</div>
      <div class="mact"><button type="button" class="bcl" data-act="so-draw">🎲 Tirer la sélection</button><button type="button" class="bpr" data-act="so-start" ${so.list.length<2?'disabled':''}>Lancer le vote</button></div>`;
  }else if(so.step==='vote'){
    const max=so.list.length<=3?1:2,name=so.names[so.cur];
    b.innerHTML=`<p class="so-step"><strong style="color:var(--t);font-size:15px">Au tour de ${esc(name)}</strong> (${so.cur+1}/${so.names.length})<br>Choisis jusqu'à ${max} titre${max>1?'s':''}. Les autres ne regardent pas l'écran.</p>
      <div class="so-list">${so.list.map(id=>soTile(id,'button',so.picks.includes(id)?'on':'')).join('')}</div>
      <div class="mact"><button type="button" class="bpr" data-act="so-next">${so.cur+1<so.names.length?'Valider et passer au suivant':'Valider et voir le résultat'}</button></div>`;
  }else{
    const tally=so.list.map(id=>({id,n:so.votes[id]||0})).sort((a,b)=>b.n-a.n);
    const top=tally[0].n,ties=tally.filter(x=>x.n===top);
    if(!so.winner||!ties.some(x=>x.id===so.winner))so.winner=ties[Math.floor(Math.random()*ties.length)].id;
    const w=soItem(so.winner);
    b.innerHTML=`<p class="so-step" style="text-align:center">Le verdict de la soirée</p>
      <div class="so-big">${esc(w?.title||'')}</div>
      <div class="so-list">${soTile(so.winner,'div','so-win')}</div>
      ${ties.length>1?`<p class="dt-note" style="text-align:center">Égalité entre ${ties.length} titres : départagée au hasard.</p>`:''}
      <div class="so-list" style="margin-top:14px">${tally.map(x=>{const it=soItem(x.id);return`<div class="so-item"><div class="si-t">${esc(it?.title||'')}</div><div class="so-bar"><i style="width:${top?Math.round(x.n/top*100):0}%"></i></div><b>${x.n}</b></div>`}).join('')}</div>
      <div class="mact"><button type="button" class="bcl" data-act="so-redo">Revoter</button>${ro?'':`<button type="button" class="bpr" data-act="so-seen">${w&&find(so.winner)?.type==='series'?'▶ On regarde ce soir':'✔ On le regarde ce soir'}</button>`}</div>`;
  }
}
function openSoiree(){so.step='setup';so.winner=null;if(!so.list.length)soDraw();renderSoiree();openM('mSO')}
function soReadSetup(){
  const n=$('soNames');if(!n)return;
  so.names=n.value.split(',').map(x=>x.trim()).filter(Boolean).slice(0,8);if(!so.names.length)so.names=['Moi'];
  so.size=+$('soSize').value||5;so.series=$('soSer').checked;
}
function soAct(a,el){
  if(a==='so-draw'){soReadSetup();soDraw();renderSoiree()}
  else if(a==='so-del'){so.list=so.list.filter(x=>x!==el.dataset.sid);soReadSetup();renderSoiree()}
  else if(a==='so-start'){soReadSetup();so.step='vote';so.cur=0;so.picks=[];so.votes={};so.winner=null;renderSoiree()}
  else if(a==='so-pick'){
    const id=el.dataset.sid,max=so.list.length<=3?1:2,i=so.picks.indexOf(id);
    if(i>=0)so.picks.splice(i,1);else{if(so.picks.length>=max)so.picks.shift();so.picks.push(id)}
    renderSoiree();
  }
  else if(a==='so-next'){
    so.picks.forEach(id=>so.votes[id]=(so.votes[id]||0)+1);so.picks=[];so.cur++;
    if(so.cur>=so.names.length)so.step='result';
    renderSoiree();
  }
  else if(a==='so-redo'){so.step='setup';so.winner=null;renderSoiree()}
  else if(a==='so-seen'){
    const f=find(so.winner);if(!f)return;
    if(f.type==='films'){f.it.watched=true;f.it.watchedAt=Date.now()}else{f.it.status='En cours'}
    touch(f.it);save();closeM('mSO');toast('Bonne séance ! 🍿');
  }
}

/* =====================================================================
   STATS
   ===================================================================== */
function barRows(entries,max,fmt=v=>v){
  return entries.map(([l,v])=>`<div class="br"><span class="bl" title="${esc(l)}">${esc(l)}</span><span class="bt"><i style="width:${max?Math.max(2,Math.round(v/max*100)):0}%"></i></span><span class="bv">${esc(fmt(v))}</span></div>`).join('');
}
function renderStatsTab(){
  const lib=$('lib');obs.disconnect();
  if(!films.length&&!series.length){lib.innerHTML=`<div class="empty"><div class="empty-ico">📊</div><p>Ajoute quelques titres pour voir tes statistiques.</p></div>`;return}
  const fv=films.filter(f=>f.watched);
  const yr=new Date().getFullYear();
  const thisYear=fv.filter(f=>f.watchedAt&&new Date(f.watchedAt).getFullYear()===yr).length;
  let min=0,missing=0;
  fv.forEach(f=>{if(f.runtime)min+=f.runtime*(1+f.rewatch);else missing++});
  series.forEach(s=>{const e=epsWatched(s);if(e>0){if(s.runtime)min+=e*s.runtime;else missing++}});
  const hrs=Math.round(min/60);
  const rated=a=>{const r=a.filter(x=>x.rating>0);return r.length?Math.round(r.reduce((s,x)=>s+x.rating,0)/r.length):0};
  const sf=series.filter(s=>s.status==='Terminée').length,sc=series.filter(s=>s.status==='En cours').length;

  const gc={},gr={};
  [...films,...series].forEach(it=>{
    const gs=it.genres.length?it.genres:(it.category?[it.category]:[]);
    gs.forEach(g=>{gc[g]=(gc[g]||0)+1;if(it.rating>0){(gr[g]=gr[g]||[]).push(it.rating)}});
  });
  const gTop=Object.entries(gc).sort((a,b)=>b[1]-a[1]).slice(0,8);
  const gAvg=Object.entries(gr).filter(([,v])=>v.length>=2).map(([k,v])=>[k,Math.round(v.reduce((a,b)=>a+b,0)/v.length)]).sort((a,b)=>b[1]-a[1]).slice(0,8);

  const now=new Date(),months=[];
  for(let i=11;i>=0;i--){const d=new Date(now.getFullYear(),now.getMonth()-i,1);months.push({k:d.getFullYear()+'-'+d.getMonth(),l:d.toLocaleDateString('fr-FR',{month:'short'}).replace('.','').slice(0,3),n:0})}
  fv.forEach(f=>{if(!f.watchedAt)return;const d=new Date(f.watchedAt),m=months.find(x=>x.k===d.getFullYear()+'-'+d.getMonth());if(m)m.n++});
  const mm=Math.max(1,...months.map(m=>m.n)),mTot=months.reduce((a,m)=>a+m.n,0);
  const bw=360/12;
  const svg=`<svg class="mchart" viewBox="0 0 360 130" role="img" aria-label="Films vus par mois sur les 12 derniers mois">${months.map((m,i)=>{const h=Math.round(m.n/mm*80);return`<rect x="${i*bw+5}" y="${100-h}" width="${bw-10}" height="${Math.max(h,m.n?3:1)}" rx="3" style="fill:${m.n?'var(--c)':'var(--s3)'}"/>${m.n?`<text class="vtx" x="${i*bw+bw/2}" y="${95-h}" text-anchor="middle">${m.n}</text>`:''}<text x="${i*bw+bw/2}" y="116" text-anchor="middle">${esc(m.l)}</text>`}).join('')}</svg>`;

  const dec={};[...films,...series].forEach(it=>{if(it.year>=1900){const d=Math.floor(it.year/10)*10;dec[d]=(dec[d]||0)+1}});
  const dEntries=Object.entries(dec).sort((a,b)=>b[0]-a[0]).slice(0,8).map(([d,n])=>[d+'s',n]);

  const buckets=[0,0,0,0,0];[...films,...series].forEach(it=>{if(it.rating>0)buckets[Math.min(4,Math.floor(it.rating/20))]++});
  const bl=['1–19 %','20–39 %','40–59 %','60–79 %','80–100 %'];
  const bEntries=bl.map((l,i)=>[l,buckets[i]]);

  const top=[...films.map(x=>({...x,_t:'films'})),...series.map(x=>({...x,_t:'series'}))].filter(x=>x.rating>0).sort((a,b)=>b.rating-a.rating||b.tmdbRating-a.tmdbRating).slice(0,10);
  const topHTML=top.length?top.map((it,i)=>`<div class="tr" data-id="${it.id}" tabindex="0" role="button" aria-label="${esc(it.title)}"><span class="rk">${i+1}</span><div class="lp">${safeUrl(it.posterUrl)?`<img crossorigin="anonymous" loading="lazy" src="${esc(it.posterUrl)}" alt="">`:(it._t==='films'?'🎬':'📺')}</div><div class="tn">${esc(it.title)}<small>${it.year||''}${it.category?' · '+esc(it.category):''}</small></div><span class="rp ${rc(it.rating)}">${em(it.rating)} ${it.rating}%</span></div>`).join(''):`<p class="dt-note">Note tes titres pour construire ton Top 10.</p>`;

  lib.innerHTML=`
  <div class="kpis">
    <div class="kpi"><b>${fv.length}<span style="font-size:14px;font-weight:400;color:var(--tm)"> / ${films.length}</span></b><span>films vus</span><small>${thisYear?`${thisYear} en ${yr}`:`Aucun film daté en ${yr}`}</small></div>
    <div class="kpi"><b>${sf}<span style="font-size:14px;font-weight:400;color:var(--tm)"> / ${series.length}</span></b><span>séries terminées</span><small>${sc} en cours</small></div>
    <div class="kpi"><b>${hrs?hrs+' h':'—'}</b><span>temps devant l'écran</span><small>${hrs?`≈ ${Math.round(hrs/24*10)/10} jours. `:''}${missing?`${missing} titre${missing>1?'s':''} sans durée : « Compléter via TMDB » dans ⚙ affine ce total.`:'Durées connues pour tous les titres vus.'}</small></div>
    <div class="kpi"><b>${rated(films)?rated(films)+' %':'—'}</b><span>note moyenne films</span><small>Séries : ${rated(series)?rated(series)+' %':'—'}</small></div>
  </div>
  <div class="sgrid">
    <div class="panel"><h3>Genres les plus présents</h3>${gTop.length?barRows(gTop,gTop[0][1]):'<p class="dt-note">Pas encore de catégories.</p>'}</div>
    <div class="panel"><h3>Mieux notés par genre</h3>${gAvg.length?barRows(gAvg,100,v=>v+'%'):'<p class="dt-note">Il faut au moins 2 titres notés dans un genre.</p>'}</div>
    <div class="panel"><h3>Films vus par mois</h3>${mTot?svg:'<p class="dt-note">Marque des films comme vus (avec une date) pour voir ton rythme.</p>'}</div>
    <div class="panel"><h3>Répartition des notes</h3>${barRows(bEntries,Math.max(1,...buckets))}</div>
    <div class="panel"><h3>Par décennie</h3>${dEntries.length?barRows(dEntries,Math.max(...dEntries.map(e=>e[1]))):'<p class="dt-note">Renseigne les années pour voir la répartition.</p>'}</div>
    <div class="panel"><div class="pnl-h"><h3>Mon Top 10</h3><button type="button" class="bsm e" data-act="share">↗ Partager</button></div><div class="top10">${topHTML}</div></div>
  </div>`;
}

/* =====================================================================
   DÉCOUVRIR
   ===================================================================== */
let disc={recs:null,recsAt:0,loading:false,upcoming:null};
const libHas=(title,year,tmdbId,type)=>(type==='films'?films:series).some(x=>(tmdbId&&x.tmdbId===tmdbId)||(norm(x.title)===norm(title)&&(!year||!x.year||x.year===year)));
function renderDisc(){
  const lib=$('lib');obs.disconnect();
  const ups=series.filter(s=>s.nextAir?.date&&s.status!=='Abandonnée').sort((a,b)=>a.nextAir.date.localeCompare(b.nextAir.date));
  const upHTML=ups.length?`<div class="upl">${ups.map(s=>{const d=daysUntil(s.nextAir.date);return`<div class="upr" data-id="${s.id}" tabindex="0" role="button" aria-label="${esc(s.title)}"><div class="lp">${safeUrl(s.posterUrl)?`<img crossorigin="anonymous" loading="lazy" src="${esc(s.posterUrl)}" alt="">`:'📺'}</div><div class="ut">${esc(s.title)}<small>S${s.nextAir.s} Ép.${s.nextAir.e} · ${esc(fmtDay(s.nextAir.date))}</small></div><span class="ud">${d<0?'Sorti':d===0?"Aujourd'hui":'dans '+d+' j'}</span></div>`}).join('')}</div>`:`<p class="dt-note">Aucun épisode à venir connu. ${hasKey()?'Appuie sur « Actualiser » pour interroger TMDB.':'Ajoute une clé TMDB dans ⚙ Paramètres.'}</p>`;
  lib.innerHTML=`
  <section class="dsec"><div class="dh"><div><h2>Prochains épisodes</h2><p class="dsub">Tes séries suivies avec une date de sortie connue.</p></div>${hasKey()&&!ro?`<button type="button" class="bsm" data-act="ics">📅 Exporter (.ics)</button> <button type="button" class="bsm" data-act="refresh-series">🔄 Actualiser mes séries</button>`:''}</div>${upHTML}</section>
  <section class="dsec"><div class="dh"><div><h2>Recommandé pour toi</h2><p class="dsub">Basé sur tes titres notés 80 % et plus.</p></div>${hasKey()?`<button type="button" class="bsm" data-act="refresh-recs">🔄 Autres idées</button>`:''}</div><div id="recBox"><p class="loading">Chargement…</p></div></section>
  <section class="dsec"><div><h2>Films à venir</h2><p class="dsub">Prochaines sorties au cinéma (${esc(pref('region','FR'))}).</p></div><div id="upBox"><p class="loading">Chargement…</p></div></section>`;
  if(!hasKey()){
    const msg=`<p class="dt-note">Cette section a besoin d'une clé TMDB gratuite. <button type="button" class="bsm" data-act="settings">Ouvrir les paramètres</button></p>`;
    $('recBox').innerHTML=msg;$('upBox').innerHTML=msg;return;
  }
  loadRecs(false);loadUpcoming();
}
async function loadRecs(force){
  const box=$('recBox');if(!box)return;
  if(!force&&disc.recs&&Date.now()-disc.recsAt<30*60*1000){paintRecs();return}
  const seeds=[...films.map(x=>({...x,_t:'films'})),...series.map(x=>({...x,_t:'series'}))].filter(x=>x.rating>=80&&x.tmdbId);
  if(!seeds.length){disc.recs=[];disc.recsAt=Date.now();box.innerHTML=`<p class="dt-note">Note au moins un titre à 80 % ou plus, lié à TMDB, pour obtenir des recommandations. « Compléter via TMDB » dans ⚙ lie tes titres existants.</p>`;return}
  const pick=seeds.sort(()=>Math.random()-.5).slice(0,8);
  const res=await Promise.all(pick.map(async s=>({s,j:await tm(`/${tmType(s._t)}/${s.tmdbId}/recommendations`,{},force)})));
  const agg=new Map();
  res.forEach(({s,j})=>(j?.results||[]).forEach(r=>{
    if(!r.poster_path)return;
    const type=s._t,key=type+r.id;
    const e=agg.get(key)||{r,type,from:[],score:0};
    e.from.push(s.title);e.score+=1+(r.vote_average||0)/10;agg.set(key,e);
  }));
  disc.recs=[...agg.values()].filter(e=>!libHas(e.r.title||e.r.name,resYear(e.r),e.r.id,e.type)).sort((a,b)=>b.score-a.score).slice(0,12);
  disc.recsAt=Date.now();paintRecs();
}
function paintRecs(){
  const box=$('recBox');if(!box)return;
  if(disc.recs)disc.recs=disc.recs.filter(e=>!libHas(e.r.title||e.r.name,resYear(e.r),e.r.id,e.type));
  if(!disc.recs?.length){box.innerHTML='<p class="dt-note">Pas de suggestion pour le moment.</p>';return}
  box.innerHTML=`<div class="rgrid">${disc.recs.map((e,i)=>{const r=e.r,t=r.title||r.name||'';return`<div class="rc"><div class="cp" style="${pGrad({title:t})}"><img class="pimg" crossorigin="anonymous" loading="lazy" src="${PBASE}${esc(r.poster_path)}" alt=""><span class="rpill ${rc(Math.round((r.vote_average||0)*10))}">${Math.round((r.vote_average||0)*10)}%</span></div><div class="rb"><div class="rt">${esc(t)}</div><div class="rs">${e.type==='films'?'Film':'Série'} · ${resYear(r)||'—'}<br>Parce que tu as aimé ${esc(e.from.slice(0,2).join(', '))}</div>${ro?'':`<button type="button" class="bsm g" data-act="recadd" data-i="${i}">+ Ajouter</button>`}</div></div>`}).join('')}</div>`;
}
async function loadUpcoming(){
  const box=$('upBox');if(!box)return;
  if(!disc.upcoming){
    const j=await tm('/movie/upcoming',{region:pref('region','FR')});
    disc.upcoming=(j?.results||[]).filter(r=>r.poster_path&&r.release_date).sort((a,b)=>a.release_date.localeCompare(b.release_date)).slice(0,10);
  }
  if(!$('upBox'))return;
  if(!disc.upcoming.length){$('upBox').innerHTML='<p class="dt-note">Aucune sortie trouvée.</p>';return}
  $('upBox').innerHTML=`<div class="rgrid">${disc.upcoming.map((r,i)=>`<div class="rc"><div class="cp" style="${pGrad({title:r.title})}"><img class="pimg" crossorigin="anonymous" loading="lazy" src="${PBASE}${esc(r.poster_path)}" alt=""></div><div class="rb"><div class="rt">${esc(r.title)}</div><div class="rs">Sortie le ${esc(fmtDay(r.release_date))}</div>${ro||libHas(r.title,resYear(r),r.id,'films')?'':`<button type="button" class="bsm g" data-act="upadd" data-i="${i}">+ À voir</button>`}</div></div>`).join('')}</div>`;
}
async function addFromTmdb(r,type){
  const it=normItem({title:r.title||r.name,year:resYear(r),category:GENRES[r.genre_ids?.[0]]||'',posterUrl:r.poster_path?PBASE+r.poster_path:null,tmdbId:r.id,tmdbRating:Math.round((r.vote_average||0)*10),status:'À commencer',addedAt:Date.now(),updatedAt:Date.now()},type);
  if(!it)return;
  (type==='films'?films:series).push(it);
  await refreshMeta(it,type);
  if(!it.category&&it.genres?.length)it.category=it.genres[0];
  save();
}
async function refreshSeries(){
  const list=series.filter(s=>s.tmdbId&&s.status!=='Abandonnée');
  if(!list.length){toast('Aucune série liée à TMDB. Lance « Compléter via TMDB » dans ⚙.','warn');return}
  toast(`Actualisation de ${list.length} série${list.length>1?'s':''}…`,'warn',{ms:60000});
  let ch=0;
  for(const s of list){const b=JSON.stringify([s.seasonsInfo,s.nextAir]);await refreshMeta(s,'series',true);if(b!==JSON.stringify([s.seasonsInfo,s.nextAir]))ch++;await sleep(80)}
  await persist();render();toast(ch?`${ch} série${ch>1?'s':''} mise${ch>1?'s':''} à jour ✓`:'Tout est à jour ✓');
}

/* =====================================================================
   COMPLÉTER VIA TMDB
   ===================================================================== */
let enriching=false;
async function enrichAll(){
  if(!hasKey()){toast('Ajoute d\'abord ta clé TMDB.','warn');return}
  if(enriching)return;enriching=true;
  const todo=[...films.map(x=>({it:x,t:'films'})),...series.map(x=>({it:x,t:'series'}))].filter(({it,t})=>!it.tmdbId||!it.runtime||!it.posterUrl||(t==='series'&&!it.seasonsInfo.length));
  const bar=$('enrBar'),fill=$('enrI'),txt=$('enrTxt');
  if(!todo.length){txt.textContent='Tout est déjà complet ✓';enriching=false;return}
  bar.hidden=false;let linked=0,ok=0;
  for(let i=0;i<todo.length;i++){
    const{it,t}=todo[i];
    try{
      if(!it.tmdbId){const r=await findTmdb(it,t);if(r){applyTmdbResult(it,r);linked++}}
      if(it.tmdbId&&await refreshMeta(it,t)){ok++;if(!it.category&&it.genres?.length)it.category=it.genres[0];touch(it)}
    }catch{}
    fill.style.width=Math.round((i+1)/todo.length*100)+'%';txt.textContent=`${i+1} / ${todo.length} · ${linked} lié${linked>1?'s':''} à TMDB`;
    if(i%10===9){await persist()}
    await sleep(90);
  }
  txt.textContent=`Terminé : ${linked} nouveau${linked>1?'x':''} lien${linked>1?'s':''} TMDB, ${ok} fiche${ok>1?'s':''} complétée${ok>1?'s':''} ✓`;
  enriching=false;save();
}

/* =====================================================================
   PARTAGE
   ===================================================================== */
let shScope='films',shUrl=null;
function openShare(){
  if(ro)document.querySelector('#mSH .rw')?.setAttribute('hidden','');
  $('shImgBox').innerHTML='';$('shLinkBox').innerHTML=pref('shareGistId')?`<p class="snote">Un lien existe déjà : appuie sur le bouton pour le mettre à jour et le copier.</p>`:'';
  openM('mSH');
}
const loadImg=u=>new Promise(res=>{if(!u)return res(null);const i=new Image();i.crossOrigin='anonymous';i.onload=()=>res(i);i.onerror=()=>res(null);setTimeout(()=>res(null),9000);i.src=u});
async function makeTopImage(){
  const src=(shScope==='films'?films:shScope==='series'?series:[...films,...series]).filter(x=>x.rating>0).sort((a,b)=>b.rating-a.rating||a.title.localeCompare(b.title,'fr')).slice(0,10);
  if(!src.length){toast('Note quelques titres pour créer ton Top 10.','warn');return null}
  try{await document.fonts.ready}catch{}
  const imgs=await Promise.all(src.map(x=>loadImg(x.posterUrl)));
  const W=1080,H=1350,cv=document.createElement('canvas');cv.width=W;cv.height=H;const c=cv.getContext('2d');
  const accent=getComputedStyle(document.documentElement).getPropertyValue('--c').trim()||'#00D4FF';
  let g=c.createLinearGradient(0,0,W,H);g.addColorStop(0,'#05050F');g.addColorStop(1,'#14143A');c.fillStyle=g;c.fillRect(0,0,W,H);
  g=c.createLinearGradient(0,0,W,0);g.addColorStop(0,accent);g.addColorStop(1,'#8B5CF6');c.fillStyle=g;c.fillRect(0,0,W,10);
  c.fillStyle='#E2E2FF';c.textBaseline='alphabetic';
  c.font='800 66px Syne, Inter, sans-serif';c.fillText('Mon Top 10',70,130);
  c.font='500 28px Inter, sans-serif';c.fillStyle='#9A9ACB';c.fillText(shScope==='films'?'Films':shScope==='series'?'Séries':'Films et séries',72,178);
  const rowH=105,y0=215;
  src.forEach((it,i)=>{
    const y=y0+i*rowH;
    c.fillStyle='rgba(255,255,255,.05)';c.beginPath();c.roundRect?c.roundRect(60,y,W-120,rowH-12,16):c.rect(60,y,W-120,rowH-12);c.fill();
    c.fillStyle=i<3?'#FFD700':'#7878A8';c.font='800 44px Syne, sans-serif';c.textAlign='center';c.fillText(String(i+1),112,y+60);c.textAlign='left';
    const px=160,py=y+6,pw=58,ph=87;
    if(imgs[i]){c.save();c.beginPath();c.roundRect?c.roundRect(px,py,pw,ph,6):c.rect(px,py,pw,ph);c.clip();c.drawImage(imgs[i],px,py,pw,ph);c.restore()}
    else{c.fillStyle='#1C1C48';c.fillRect(px,py,pw,ph)}
    c.fillStyle='#E2E2FF';c.font='700 32px Syne, sans-serif';
    let t=it.title;while(c.measureText(t).width>560&&t.length>3)t=t.slice(0,-2);if(t!==it.title)t=t.trimEnd()+'…';
    c.fillText(t,240,y+44);
    c.fillStyle='#9A9ACB';c.font='500 22px Inter, sans-serif';c.fillText([it.year||'',it.category].filter(Boolean).join(' · '),240,y+76);
    c.textAlign='right';c.fillStyle=it.rating>=70?accent:it.rating>=40?'#FFD700':'#FF5546';c.font='800 38px Syne, sans-serif';c.fillText(it.rating+'%',W-90,y+62);c.textAlign='left';
  });
  c.fillStyle='#7878A8';c.font='500 22px Inter, sans-serif';c.textAlign='center';c.fillText('✦ Ma Cinémathèque',W/2,H-34);
  return new Promise(res=>cv.toBlob(b=>res(b),'image/png'));
}
async function shareImage(){
  const box=$('shImgBox');box.innerHTML='<p class="loading">Création de l\'image…</p>';
  const blob=await makeTopImage();if(!blob){box.innerHTML='';return}
  if(shUrl)URL.revokeObjectURL(shUrl);shUrl=URL.createObjectURL(blob);
  const file=new File([blob],'mon-top-10.png',{type:'image/png'});
  const canShare=navigator.canShare&&navigator.canShare({files:[file]});
  box.innerHTML=`<img class="shprev" src="${shUrl}" alt="Aperçu de ton Top 10"><div class="dt-acts"><a class="bsm e" style="text-decoration:none" href="${shUrl}" download="mon-top-10.png">↓ Télécharger</a>${canShare?`<button type="button" class="bsm g" id="shNative">↗ Partager…</button>`:''}</div>`;
  $('shNative')?.addEventListener('click',()=>navigator.share({files:[file],title:'Mon Top 10'}).catch(()=>{}));
}
async function shareLink(){
  const tok=pref('ghToken');if(!tok){closeM('mSH');openSettings();toast('Configure ton token GitHub pour créer un lien.','warn');return}
  const box=$('shLinkBox');box.innerHTML='<p class="loading">Création du lien…</p>';
  const withCom=$('shCom').checked,strip=x=>({...x,comment:withCom?x.comment:''});
  const content=JSON.stringify({v:SCHEMA,films:films.map(strip),series:series.map(strip)});
  const body={description:'Ma Cinémathèque : partage en lecture seule',public:false,files:{'cinematheque.json':{content}}};
  const gid=pref('shareGistId');
  try{
    let r=await fetch(gid?`https://api.github.com/gists/${gid}`:'https://api.github.com/gists',{method:gid?'PATCH':'POST',headers:ghHeaders(tok),body:JSON.stringify(body)});
    if(gid&&r.status===404)r=await fetch('https://api.github.com/gists',{method:'POST',headers:ghHeaders(tok),body:JSON.stringify(body)});
    const d=await r.json();if(!d.id)throw new Error(d.message||'Erreur GitHub');
    setPref('shareGistId',d.id);
    const url=location.href.split(/[?#]/)[0]+'?g='+d.id;
    box.innerHTML=`<div class="cpin" style="margin-top:12px"><input class="gi" id="shUrlIn" readonly value="${esc(url)}" aria-label="Lien de partage"><button type="button" class="bsm e" id="shCopy">Copier</button></div><p class="snote">Seules les personnes qui ont ce lien peuvent voir ta bibliothèque. Pour arrêter le partage, supprime le Gist depuis GitHub.</p>`;
    $('shCopy').onclick=async()=>{try{await navigator.clipboard.writeText(url);toast('Lien copié ✓')}catch{$('shUrlIn').select();toast('Sélectionné : copie-le manuellement','warn')}};
  }catch(e){box.innerHTML='';toast(e.message||'Création du lien échouée','err')}
}
async function loadShared(id){
  try{
    const r=await fetch(`https://api.github.com/gists/${id}`);if(!r.ok)throw new Error();
    const d=await r.json();const f=d.files?.['cinematheque.json'];
    let txt=f?.content;if(f?.truncated&&f.raw_url)txt=await(await fetch(f.raw_url)).text();
    applyDB(JSON.parse(txt||'{}'));
  }catch{toast('Impossible de charger cette bibliothèque partagée','err');films=[];series=[]}
  $('roBar').hidden=false;$('roLink').href=location.href.split(/[?#]/)[0];
}

/* =====================================================================
   IMPORT / EXPORT
   ===================================================================== */
function exportData(){
  const blob=new Blob([JSON.stringify({v:SCHEMA,exportedAt:new Date().toISOString(),films,series,deleted},null,2)],{type:'application/json'});
  const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='cinematheque_backup_'+toISO(Date.now())+'.json';document.body.appendChild(a);a.click();a.remove();
  setTimeout(()=>URL.revokeObjectURL(a.href),4000);
}
function importData(inp){
  const f=inp.files[0];if(!f)return;const r=new FileReader();
  r.onload=e=>{
    try{
      const d=JSON.parse(e.target.result);
      const c=Array.isArray(d)?{films:d}:d;
      const n=mergeRemote(c);persist();render();toast(n?`${n} élément${n>1?'s':''} importé${n>1?'s':''} ou mis à jour ✓`:'Rien de nouveau à importer');
    }catch{toast('Fichier JSON invalide','err')}
  };
  r.readAsText(f);inp.value='';
}
function parseCSV(text){
  const rows=[];let row=[],f='',q=false;text=text.replace(/^\uFEFF/,'');
  for(let i=0;i<text.length;i++){
    const c=text[i];
    if(q){if(c==='"'){if(text[i+1]==='"'){f+='"';i++}else q=false}else f+=c}
    else if(c==='"')q=true;
    else if(c===','){row.push(f);f=''}
    else if(c==='\n'||c==='\r'){if(c==='\r'&&text[i+1]==='\n')i++;row.push(f);f='';if(row.length>1||row[0]!=='')rows.push(row);row=[]}
    else f+=c;
  }
  if(f!==''||row.length){row.push(f);rows.push(row)}
  return rows;
}
const GEN_EN={Action:'Action',Adventure:'Aventure',Animation:'Animation',Comedy:'Comédie',Crime:'Crime',Documentary:'Documentaire',Drama:'Drame',Family:'Famille',Fantasy:'Fantaisie',Horror:'Horreur',Mystery:'Mystère',Romance:'Romance','Sci-Fi':'Sci-Fi','Science Fiction':'Sci-Fi',Thriller:'Thriller',War:'Guerre',Western:'Western',History:'Histoire',Music:'Musique',Musical:'Musique',Biography:'Biographie',Sport:'Sport'};
function importCSV(inp){
  const file=inp.files[0];if(!file)return;const rd2=new FileReader();
  rd2.onload=e=>{
    try{
      const rows=parseCSV(String(e.target.result));if(rows.length<2)throw new Error('vide');
      const hdr=rows[0].map(h=>h.trim().toLowerCase()),col=n=>hdr.indexOf(n);
      const isLB=col('name')>=0&&col('year')>=0,isIMDb=col('title')>=0&&(col('const')>=0||col('title type')>=0||col('your rating')>=0);
      if(!isLB&&!isIMDb)throw new Error('format');
      const watchlist=/watchlist/i.test(file.name);
      let add=0,skip=0,upd=0;
      rows.slice(1).forEach(r=>{
        let type='films',title,year,rating=0,watchedAt=0,cat='',runtime=0,watched;
        if(isLB){
          title=r[col('name')];year=parseInt(r[col('year')])||0;
          const rt=parseFloat(r[col('rating')]);if(rt>0)rating=Math.round(rt*20);
          watchedAt=fromISO(r[col('watched date')]||r[col('date')]);watched=!watchlist;
        }else{
          const tt=(r[col('title type')]||'').toLowerCase();
          if(/episode|video game|podcast/.test(tt))return;
          type=/series|tvminiseries/.test(tt)?'series':'films';
          title=r[col('title')];year=parseInt(r[col('year')])||0;
          const rt=parseFloat(r[col('your rating')]);if(rt>0)rating=Math.round(rt*10);
          watchedAt=fromISO(r[col('date rated')]);watched=col('your rating')>=0&&rt>0;
          runtime=parseInt(r[col('runtime (mins)')])||0;
          cat=GEN_EN[(r[col('genres')]||'').split(',')[0].trim()]||'';
        }
        title=(title||'').trim();if(!title)return;
        const list=type==='films'?films:series,probe={title,year,tmdbId:null};
        const ex=list.find(x=>sameItem(x,probe));
        if(ex){if(!ex.rating&&rating){ex.rating=rating;touch(ex);upd++}else skip++;return}
        const base={id:uid(),title,year,category:cat,rating,runtime,addedAt:Date.now()+add,updatedAt:Date.now()};
        const it=normItem(type==='films'?{...base,watched,watchedAt:watched?watchedAt:0}:{...base,status:watched?'Terminée':'À commencer'},type);
        if(it){list.push(it);add++}
      });
      persist();render();
      const msg=`${add} ajouté${add>1?'s':''}, ${upd} noté${upd>1?'s':''}, ${skip} doublon${skip>1?'s':''} ignoré${skip>1?'s':''}`;
      if(add&&hasKey())toast(msg,'ok',{label:'Compléter',ms:9000,fn:()=>{openSettings();enrichAll()}});else toast(msg+(add?' · ajoute une clé TMDB pour les affiches':''));
    }catch(err){toast(err.message==='format'?'Format non reconnu : utilise un export Letterboxd ou IMDb':'Fichier CSV invalide','err')}
  };
  rd2.readAsText(file);inp.value='';
}

/* =====================================================================
   SYNCHRO GITHUB GIST
   ===================================================================== */
const ghHeaders=tok=>({'Authorization':`Bearer ${tok}`,'Accept':'application/vnd.github+json','Content-Type':'application/json'});
function setSyncDot(st){$('sdot').className='sdot'+(st?' '+st:'')}
const snapshot=()=>({v:SCHEMA,films,series,deleted});
const hashS=s=>{let h=5381;for(let i=0;i<s.length;i++)h=(h*33^s.charCodeAt(i))>>>0;return h+':'+s.length};
async function pushRaw(force=true){
  const tok=pref('ghToken'),gid=pref('ghGistId');
  const content=JSON.stringify(snapshot(),null,2),h=hashS(content);
  if(!force&&gid&&h===pref('lastPushHash'))return false;   // rien de changé depuis le dernier envoi : pas d'appel inutile
  const body=JSON.stringify({description:'Ma Cinémathèque : backup',public:false,files:{'cinematheque.json':{content}}});
  const r=await fetch(gid?`https://api.github.com/gists/${gid}`:'https://api.github.com/gists',{method:gid?'PATCH':'POST',headers:ghHeaders(tok),body});
  const d=await r.json();
  if(!d.id)throw new Error(d.message||'Erreur GitHub');
  const dt=Date.parse(r.headers.get('date')||'');            // décalage d'horloge appareil / serveur
  if(dt){const off=dt-Date.now();skew=Math.abs(off)>3000?Math.max(-864e5,Math.min(864e5,off)):0;setPref('skew',String(skew))}
  setPref('ghGistId',d.id);if($('ghGist'))$('ghGist').value=d.id;setPref('lastPushHash',h);return true;
}
async function fetchRemote(){
  const tok=pref('ghToken'),gid=pref('ghGistId');
  const r=await fetch(`https://api.github.com/gists/${gid}`,{headers:ghHeaders(tok)});
  if(!r.ok)throw new Error(r.status===404?'Gist introuvable':r.status===401?'Token GitHub refusé':'Erreur GitHub '+r.status);
  const d=await r.json(),f=d.files?.['cinematheque.json'];
  let txt=f?.content;if(f?.truncated&&f.raw_url)txt=await(await fetch(f.raw_url)).text();
  return JSON.parse(txt||'{}');
}
let syncing=false;
function needToken(silent){if(!pref('ghToken')){if(!silent){openSettings();toast('Configure ton token GitHub dans les paramètres.','warn')}return true}return false}
async function syncNow(silent=false){
  if(ro||syncing||needToken(silent))return;
  syncing=true;dirty=false;setSyncDot('syncing');
  try{
    let n=0;
    if(pref('ghGistId')){n=mergeRemote(await fetchRemote());if(n){await persist();render()}}
    await pushRaw(false);
    setSyncDot('ok');setPref('lastSync',String(Date.now()));paintLastSync();
    if(!silent)toast(n?`Synchronisé ✓ (${n} changement${n>1?'s':''} reçu${n>1?'s':''})`:'Synchronisé ✓');
    setTimeout(()=>setSyncDot(''),4000);
  }catch(e){dirty=true;setSyncDot('err');if(!silent||!navigator.onLine===false)toast(e.message||'Synchronisation échouée','err')}
  finally{syncing=false;if(dirty&&!document.hidden&&pref('autosync')==='1')scheduleSync()}
}
async function pullGist(){
  if(ro||needToken(false))return;
  if(!pref('ghGistId')){toast('Aucun Gist ID : fais d\'abord une synchronisation.','warn');return}
  setSyncDot('syncing');
  try{const n=mergeRemote(await fetchRemote());await persist();render();setSyncDot('ok');toast(n?`${n} changement${n>1?'s':''} récupéré${n>1?'s':''} ✓`:'Déjà à jour ✓');setTimeout(()=>setSyncDot(''),4000)}
  catch(e){setSyncDot('err');toast(e.message||'Connexion échouée','err')}
}
function pushGist(){
  if(ro||needToken(false))return;
  customCF('Écraser la sauvegarde cloud avec les données de cet appareil ? Les changements faits ailleurs et non synchronisés seront perdus.',async()=>{
    setSyncDot('syncing');
    try{await pushRaw();setSyncDot('ok');setPref('lastSync',String(Date.now()));paintLastSync();toast('Cloud mis à jour ✓');setTimeout(()=>setSyncDot(''),4000)}
    catch(e){setSyncDot('err');toast(e.message||'Connexion échouée','err')}
  },'Écraser');
}
function paintLastSync(){
  const t=+pref('lastSync','0'),el=$('lastSync');if(!el)return;
  el.textContent=t?`Dernière synchronisation : ${new Date(t).toLocaleString('fr-FR',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'})}`:'Jamais synchronisé sur cet appareil.';
}

/* =====================================================================
   PARAMÈTRES
   ===================================================================== */
function paintSettings(){
  const th=pref('theme','dark');
  document.querySelectorAll('#themeSeg button').forEach(b=>b.classList.toggle('on',b.dataset.v===th));
  const ai=+pref('accent',0),eff=effTheme();
  $('swatches').innerHTML=ACC.map((a,i)=>`<button type="button" data-act="accent" data-v="${i}" class="${i===ai?'on':''}" style="background:${eff==='light'?a[2]:a[1]}" title="${a[0]}" aria-label="Accent ${a[0]}" aria-pressed="${i===ai}"></button>`).join('');
}
function openSettings(){
  $('tmKey').value=pref('tmdbKey');$('ghTok').value=pref('ghToken');$('ghGist').value=pref('ghGistId');
  $('region').value=pref('region','FR');$('autoSync').checked=pref('autosync')==='1';
  paintSettings();paintLastSync();openM('mST');
}
function toggleEye(id,btn){const el=$(id);el.type=el.type==='password'?'text':'password';btn.textContent=el.type==='password'?'👁':'🙈'}

/* =====================================================================
   DISPATCHER D'ACTIONS
   ===================================================================== */
const MUTATING=new Set(['edit','watch','rewatch','ep','em','sp','sm','del','linkopen','linkpick','recadd','upadd','refresh-series','enrich','so-seen','rd-seen','add','save']);
function act(a,id,el){
  if(ro&&MUTATING.has(a))return;
  switch(a){
    case'add':openAdd();break;
    case'edit':openEdit(id);break;
    case'watch':toggleW(id);break;
    case'rewatch':addRewatch(id);break;
    case'ep':nextEp(id);break;
    case'em':chEp(id,-1);break;
    case'sp':chSeason(id,1);break;
    case'sm':chSeason(id,-1);break;
    case'del':delItem(id);break;
    case'status':break;
    case'mtype':setMType(el.dataset.v);break;
    case'clearposter':clearPoster();break;
    case'tagtoggle':toggleTag(el.dataset.v);break;
    case'pick':pickTmdb(+el.dataset.i);break;
    case'save':saveItem();break;
    case'detail':openDetail(el.dataset.did);break;
    case'linkopen':linkOpen(id);break;
    case'linkpick':linkPick(id,el.dataset.tid);break;
    case'random':openRandom();break;
    case'rd-go':drawRandom();break;
    case'rd-type':rd.type=el.dataset.v;document.querySelectorAll('#rdType button').forEach(b=>b.classList.toggle('on',b===el));rdFillCats();$('rdRes').innerHTML=`<div class="rd-empty">Appuie sur « Tirer au sort ».</div>`;break;
    case'rd-seen':{const f=find(el.dataset.did);if(!f)break;if(f.type==='films'){f.it.watched=true;f.it.watchedAt=Date.now()}else f.it.status='En cours';touch(f.it);save();closeM('mRD');toast('Bonne séance ! 🍿');break}
    case'soiree':openSoiree();break;
    case'so-draw':case'so-del':case'so-start':case'so-pick':case'so-next':case'so-redo':case'so-seen':soAct(a,el);break;
    case'share':openShare();break;
    case'sh-scope':shScope=el.dataset.v;document.querySelectorAll('#shScope button').forEach(b=>b.classList.toggle('on',b===el));break;
    case'sh-img':shareImage();break;
    case'sh-link':shareLink();break;
    case'settings':openSettings();break;
    case'shortcuts':$('mSC').classList.toggle('open');break;
    case'theme':setPref('theme',el.dataset.v);applyTheme();paintSettings();break;
    case'accent':setPref('accent',el.dataset.v);applyTheme();paintSettings();break;
    case'eye':toggleEye(el.dataset.v,el);break;
    case'enrich':enrichAll();break;
    case'sync':syncNow(false);break;
    case'cloud':pref('ghToken')?syncNow(false):openSettings();break;
    case'pull':pullGist();break;
    case'push':pushGist();break;
    case'export':exportData();break;
    case'confirm':doConfirm();break;
    case'reset-filters':resetFilters();break;
    case'refresh-series':refreshSeries();break;
    default:if(typeof xact==='function')xact(a,id,el);
    case'refresh-recs':disc.recs=null;if($('recBox'))$('recBox').innerHTML='<p class="loading">Chargement…</p>';loadRecs(true);break;
    case'recadd':{const e=disc.recs?.[+el.dataset.i];if(!e)break;addFromTmdb(e.r,e.type).then(()=>toast(`« ${e.r.title||e.r.name} » ajouté ✓`));disc.recs.splice(+el.dataset.i,1);paintRecs();break}
    case'upadd':{const r=disc.upcoming?.[+el.dataset.i];if(!r)break;addFromTmdb(r,'films').then(()=>toast(`« ${r.title} » ajouté à ta liste ✓`));loadUpcoming();break}
  }
}

/* =====================================================================
   ÉVÉNEMENTS
   ===================================================================== */
let swiped=false;
document.addEventListener('click',e=>{
  const t=e.target;
  if(!(t instanceof Element))return;
  if(t.classList.contains('mo')){closeM(t.id);return}
  if(t.classList.contains('sco')){t.classList.remove('open');return}
  const c=t.closest('[data-close]');if(c){closeM(c.dataset.close);return}
  const tb=t.closest('.tab[data-tab]');if(tb){switchTab(tb.dataset.tab);return}
  const vb=t.closest('.vb[data-view]');if(vb){setView(vb.dataset.view);return}
  if(!t.closest('.acw'))$('tmdd').className='tmdd';
  const a=t.closest('[data-act]');
  if(a){if(swiped)return;const h=a.closest('[data-id]');act(a.dataset.act,h?.dataset.id,a);return}
  if(swiped)return;
  const card=t.closest('#lib [data-id]');
  if(card&&!t.closest('button,select,a,input,label')){if(typeof selOn==='function'&&selOn()){selToggle(card);return}openDetail(card.dataset.id)}
});
document.addEventListener('change',e=>{
  const s=e.target.closest?.('select[data-act="status"]');
  if(s){const h=s.closest('[data-id]');if(h&&!ro)chSt(h.dataset.id,s.value)}
});
document.addEventListener('error',e=>{
  const i=e.target;
  if(i&&i.tagName==='IMG'&&i.hasAttribute('crossorigin')){
    if(!i.dataset.rt){i.dataset.rt='1';i.removeAttribute('crossorigin');const s=i.src;i.src='';i.src=s}
    else i.remove();
  }
},true);
document.addEventListener('load',e=>{if(e.target?.classList?.contains('pimg'))e.target.classList.add('ld')},true);

/* filtres & champs */
$('srch').addEventListener('input',debounce(()=>render(),150));
['catf','staf','wf','tagf','srt'].forEach(id=>$(id).addEventListener('change',()=>{readFilters();render()}));
['yf','yt','rf','rt'].forEach(id=>$(id).addEventListener('input',debounce(()=>{readFilters();render()},300)));
$('advBtn').addEventListener('click',()=>{const h=$('adv').hidden;$('adv').hidden=!h;$('advBtn').setAttribute('aria-expanded',h)});
$('mTit').addEventListener('input',e=>onTitleInput(e.target.value));
$('mYr').addEventListener('input',()=>{if(!eId)checkDup()});
$('mRatR').addEventListener('input',e=>setRating(e.target.value));
$('mRat').addEventListener('input',e=>{const v=cl(parseInt(e.target.value)||0);$('mRatR').value=v;$('mRatV').textContent=v+'%';$('mRatE').textContent=em(v)});
$('mTags').addEventListener('input',refreshTagSug);
$('mW').addEventListener('change',()=>{if($('mW').checked&&!$('mWd').value)$('mWd').value=toISO(Date.now());syncWatchedUI()});
$('tmKey').addEventListener('input',e=>{setPref('tmdbKey',e.target.value.trim());tmCache.clear();disc.recs=null;disc.upcoming=null});
$('ghTok').addEventListener('input',e=>setPref('ghToken',e.target.value.trim()));
$('ghGist').addEventListener('input',e=>setPref('ghGistId',cleanId(e.target.value.trim())));
$('region').addEventListener('change',e=>{setPref('region',e.target.value);disc.upcoming=null;tmCache.clear()});
$('autoSync').addEventListener('change',e=>{setPref('autosync',e.target.checked?'1':'0');if(e.target.checked)syncNow(true)});
$('imp2').addEventListener('change',e=>importData(e.target));
$('impCsv').addEventListener('change',e=>importCSV(e.target));

/* clavier */
document.addEventListener('keydown',e=>{
  const tg=e.target,typing=['INPUT','TEXTAREA','SELECT'].includes(tg.tagName);
  if(typing){
    if(e.key==='Escape'){tg.blur();closeAll()}
    if(e.key==='Enter'&&tg.tagName==='INPUT'&&$('mAE').classList.contains('open')&&tg.type!=='checkbox'){e.preventDefault();saveItem()}
    return;
  }
  if((e.key==='Enter'||e.key===' ')&&tg.matches?.('[tabindex="0"]')&&!tg.matches('button,a')){e.preventDefault();tg.click();return}
  if(e.key==='Escape'){closeAll();return}
  if(e.ctrlKey||e.metaKey||e.altKey)return;
  if(document.querySelector('.mo.open,.sco.open'))return;
  switch(e.key.toLowerCase()){
    case'k':e.preventDefault();if(tab==='films'||tab==='series')$('srch').focus();break;
    case't':switchTab(tab==='films'?'series':'films');break;
    case'g':setView(view==='grid'?'list':view==='list'?'posters':'grid');break;
    case'n':openAdd();break;
    case'r':openRandom();break;
    case's':openSettings();break;
    case'?':act('shortcuts');break;
    case'1':switchTab('films');break;
    case'2':switchTab('series');break;
    case'3':switchTab('stats');break;
    case'4':switchTab('disc');break;
  }
});
document.addEventListener('keydown',e=>{
  if(e.key!=='Tab')return;
  const m=document.querySelector('.mo.open');if(!m)return;
  const f=[...m.querySelectorAll('button,input,select,a[href],[tabindex="0"]')].filter(x=>!x.disabled&&x.offsetParent!==null);
  if(!f.length)return;
  const a=f[0],z=f[f.length-1];
  if(e.shiftKey&&document.activeElement===a){e.preventDefault();z.focus()}
  else if(!e.shiftKey&&document.activeElement===z){e.preventDefault();a.focus()}
});

/* =====================================================================
   GESTES TACTILES : swipe + tirer pour synchroniser
   ===================================================================== */
(function(){
  const lib=$('lib');let sx=0,sy=0,el=null,dx=0,lock=null;
  lib.addEventListener('touchstart',e=>{
    if(ro||e.touches.length>1||!['films','series'].includes(tab)){el=null;return}
    const t=e.target;if(t.closest('select,input,button')){el=null;return}
    el=t.closest('.card,.li,.pc');if(!el)return;
    sx=e.touches[0].clientX;sy=e.touches[0].clientY;dx=0;lock=null;
  },{passive:true});
  lib.addEventListener('touchmove',e=>{
    if(!el)return;
    const x=e.touches[0].clientX-sx,y=e.touches[0].clientY-sy;
    if(lock===null&&(Math.abs(x)>10||Math.abs(y)>10))lock=Math.abs(x)>Math.abs(y)*1.4?'h':'v';
    if(lock==='v'){el=null;return}
    if(lock!=='h')return;
    dx=x;el.style.transition='none';el.style.transform=`translateX(${Math.max(-140,Math.min(140,x))}px)`;
    el.classList.toggle('sw-r',x>40);el.classList.toggle('sw-l',x<-40);
  },{passive:true});
  const end=()=>{
    if(!el)return;const n=el,id=n.dataset.id;
    n.style.transition='transform .2s';n.style.transform='';n.classList.remove('sw-r','sw-l');
    if(lock==='h'){
      swiped=true;setTimeout(()=>swiped=false,350);
      if(dx>90)swipeRight(id);else if(dx<-90)delItem(id);
    }
    el=null;lock=null;
  };
  lib.addEventListener('touchend',end,{passive:true});
  lib.addEventListener('touchcancel',()=>{if(el){el.style.transform='';el.classList.remove('sw-r','sw-l');el=null}},{passive:true});

  const ptr=$('ptr');let py=null,rdy=false;
  document.addEventListener('touchstart',e=>{py=(window.scrollY<=0&&!document.querySelector('.mo.open')&&e.touches.length===1)?e.touches[0].clientY:null;rdy=false},{passive:true});
  document.addEventListener('touchmove',e=>{
    if(py===null||lock==='h')return;
    const d=e.touches[0].clientY-py;
    if(d>12&&window.scrollY<=0){ptr.classList.add('show');ptr.style.transform=`translate(-50%,${Math.min(d,110)-40}px)`;rdy=d>85;ptr.classList.toggle('rdy',rdy);ptr.textContent=rdy?'↑ Relâcher pour synchroniser':'↓ Tirer pour synchroniser'}
    else{ptr.classList.remove('show')}
  },{passive:true});
  document.addEventListener('touchend',()=>{
    if(py!==null&&rdy){
      if(pref('ghToken'))syncNow(false);else{render();toast('Actualisé. Configure ☁ pour synchroniser entre appareils.','warn')}
    }
    ptr.classList.remove('show','rdy');ptr.style.transform='translate(-50%,-60px)';py=null;rdy=false;
  },{passive:true});
})();

/* =====================================================================
   PWA
   ===================================================================== */

function setupPWA(){
  if(/^https?:$/.test(location.protocol)&&'serviceWorker'in navigator)navigator.serviceWorker.register('./sw.js').catch(()=>{});
}

/* =====================================================================
   INIT
   ===================================================================== */
function autoSyncCheck(){
  if(ro||pref('autosync')!=='1'||!pref('ghToken'))return;
  if(Date.now()-(+pref('lastSync','0'))>5*60*1000)syncNow(true);
}
const flushSync=()=>{if(dirty&&!ro&&pref('autosync')==='1'&&pref('ghToken')){clearTimeout(syncTimer);syncNow(true)}};
document.addEventListener('visibilitychange',()=>{document.visibilityState==='visible'?autoSyncCheck():flushSync()});
addEventListener('pagehide',flushSync);
window.addEventListener('online',autoSyncCheck);
try{matchMedia('(prefers-color-scheme: light)').addEventListener('change',()=>{if(pref('theme','dark')==='auto')applyTheme()})}catch{}

(async function init(){
  applyTheme();
  $('region').innerHTML=REGIONS.map(([c,n])=>`<option value="${c}">${esc(n)}</option>`).join('');
  const sg=cleanId(new URLSearchParams(location.search).get('g')||'');
  if(sg){ro=true;document.body.classList.add('ro');await loadShared(sg)}
  else await loadDB();
  setupPWA();
  document.querySelectorAll('.vb').forEach(b=>b.classList.toggle('on',b.dataset.view===view));
  document.body.dataset.tab=tab;
  document.querySelectorAll('.tab').forEach(b=>{const on=b.dataset.tab===tab;b.classList.toggle('on',on);b.setAttribute('aria-selected',on)});
  $('staf').hidden=tab!=='series';$('wf').hidden=tab!=='films';
  if(FL[tab])writeFilters();
  render();
  autoSyncCheck();
})();

