'use strict';
/* Ma Cinémathèque : extras.js (chargé après app.js, partage ses variables globales) */

/* ---------- Installer l'app ---------- */
let deferredInstall=null;
const isStandalone=()=>matchMedia('(display-mode: standalone)').matches||navigator.standalone;
const isIOS=()=>/iphone|ipad|ipod/i.test(navigator.userAgent);
addEventListener('beforeinstallprompt',e=>{e.preventDefault();deferredInstall=e;$('installBtn').hidden=false});
addEventListener('appinstalled',()=>{deferredInstall=null;$('installBtn').hidden=true;toast('Application installée ✓')});
if(isIOS()&&!isStandalone())$('installBtn').hidden=false;
async function installApp(){
  if(deferredInstall){deferredInstall.prompt();await deferredInstall.userChoice.catch(()=>{});deferredInstall=null;$('installBtn').hidden=true}
  else toast(isIOS()?'iPhone : bouton Partager, puis « Sur l’écran d’accueil »':'Menu du navigateur : « Installer l’application »','warn',{ms:6000});
}

/* ---------- Export calendrier (.ics) ---------- */
function exportICS(){
  const ups=series.filter(s=>s.nextAir?.date&&s.status!=='Abandonnée');
  if(!ups.length){toast('Aucun prochain épisode à exporter','warn');return}
  const esc2=s=>String(s).replace(/[\\;,]/g,'\\$&').replace(/\n/g,'\\n');
  const d8=s=>s.slice(0,10).replace(/-/g,'');
  const nxt=s=>toISO(fromISO(s)+864e5).replace(/-/g,'');
  const stamp=new Date().toISOString().replace(/[-:]/g,'').slice(0,15)+'Z';
  const ev=ups.flatMap(s=>['BEGIN:VEVENT',`UID:${s.id}-S${s.nextAir.s}E${s.nextAir.e}@cinematheque`,`DTSTAMP:${stamp}`,
    `DTSTART;VALUE=DATE:${d8(s.nextAir.date)}`,`DTEND;VALUE=DATE:${nxt(s.nextAir.date)}`,
    `SUMMARY:${esc2(`${s.title} S${s.nextAir.s} Ép.${s.nextAir.e}`)}`,
    'BEGIN:VALARM','ACTION:DISPLAY','DESCRIPTION:Nouvel épisode','TRIGGER:PT9H','END:VALARM','END:VEVENT']);
  const txt=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Ma Cinematheque//FR','CALSCALE:GREGORIAN',...ev,'END:VCALENDAR'].join('\r\n');
  const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([txt],{type:'text/calendar;charset=utf-8'}));
  a.download='prochains-episodes.ics';document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),4000);
  toast(`${ups.length} épisode${ups.length>1?'s':''} exporté${ups.length>1?'s':''} ✓`);
}

/* ---------- Sélection multiple ---------- */
let selMode=false;const selSet=new Set();
const selOn=()=>selMode,selHas=id=>selSet.has(id);
function selToggle(el){
  const id=el.dataset.id;
  if(selSet.has(id)){selSet.delete(id);el.removeAttribute('data-sel')}else{selSet.add(id);el.setAttribute('data-sel','1')}
  selBar();
}
function selStop(){selMode=false;selSet.clear();document.body.classList.remove('selmode');selBar();render()}
function selBar(){
  let b=$('selBar');
  if(!selMode){b?.remove();return}
  if(!b){
    b=document.createElement('div');b.id='selBar';b.className='selbar';b.setAttribute('role','toolbar');b.setAttribute('aria-label','Actions sur la sélection');
    b.innerHTML='<span id="selN"></span><button type="button" class="bsm" data-act="sel-all">Tout</button><button type="button" class="bsm g" data-act="sel-vu">✔ Vu</button><input id="selTag" class="gi" placeholder="Liste…" maxlength="40" aria-label="Nom de la liste"><button type="button" class="bsm e" data-act="sel-tag" aria-label="Ajouter à la liste">🏷</button><button type="button" class="bsm d" data-act="sel-del" aria-label="Supprimer">🗑</button><button type="button" class="bsm" data-act="sel-off" aria-label="Terminer">✕</button>';
    document.body.appendChild(b);
  }
  $('selN').textContent=selSet.size+' sélectionné'+(selSet.size>1?'s':'');
}
function selApply(fn,msg){
  const ids=[...selSet];if(!ids.length){toast('Sélectionne d’abord des titres','warn');return}
  ids.forEach(id=>{const f=find(id);if(f){fn(f.it,f.type);touch(f.it)}});
  save();toast(msg.replace('{n}',ids.length));selBar();
}
function selDelete(){
  const ids=[...selSet];if(!ids.length)return;
  customCF(`Supprimer ${ids.length} titre${ids.length>1?'s':''} ?`,()=>{
    const gone=[];
    ids.forEach(id=>{const f=find(id);if(!f)return;const list=f.type==='films'?films:series;list.splice(list.indexOf(f.it),1);deleted[id]=nowT();gone.push({list,it:f.it})});
    selSet.clear();save();selBar();
    toast(`${gone.length} supprimé${gone.length>1?'s':''}`,'ok',{label:'Annuler',ms:6500,fn:()=>{gone.forEach(({list,it})=>{delete deleted[it.id];it.updatedAt=nowT();list.push(it)});save()}});
  },'Supprimer');
}

/* ---------- Onboarding (clé TMDB + premier lancement) ---------- */
function obRender(){
  const box=$('ob');if(!box)return;
  const empty=!films.length&&!series.length;
  const needKey=!hasKey()&&pref('obKey')!=='1',welcome=empty&&pref('obWelcome')!=='1';
  if(ro||!['films','series'].includes(tab)||!(needKey||welcome)){box.innerHTML='';return}
  box.innerHTML=`<div class="onb">
    ${welcome?`<h2>Bienvenue 👋</h2><p>Ta bibliothèque est vide. Commence par l’une de ces options :</p>
      <div class="onb-row"><button type="button" class="bpr" data-act="add">➕ Ajouter un titre</button>
      <button type="button" class="bsm" data-act="paste">📋 Coller une liste</button>
      <button type="button" class="bsm" data-act="ob-import">⇪ Importer Letterboxd / IMDb</button>
      <button type="button" class="bsm" data-act="ob-cloud">☁ Récupérer depuis GitHub</button></div>`:''}
    ${needKey?`<h3>🎬 Active les affiches et les fiches (gratuit)</h3>
      <ol><li>Crée un compte sur <a href="https://www.themoviedb.org/signup" target="_blank" rel="noopener">themoviedb.org</a>.</li>
      <li>Ouvre <a href="https://www.themoviedb.org/settings/api" target="_blank" rel="noopener">Paramètres › API</a> et demande une clé (usage personnel).</li>
      <li>Colle-la ici :</li></ol>
      <div class="onb-row"><input id="obKey" class="gi" type="password" placeholder="Clé API TMDB (v3) ou jeton v4" autocomplete="off" aria-label="Clé API TMDB"><button type="button" class="bpr" data-act="ob-key">Activer</button></div>`:''}
    <button type="button" class="bsm onb-skip" data-act="ob-skip">Plus tard</button></div>`;
}
async function obKey(){
  const el=$('obKey'),v=(el?.value||'').trim();if(!v){shk('obKey');return}
  setPref('tmdbKey',v);tmCache.clear();disc.recs=null;disc.upcoming=null;
  toast('Vérification de la clé…','warn',{ms:15000});
  const j=await tm('/configuration',{},true);
  if(!j){setPref('tmdbKey','');toast('Clé refusée ou réseau indisponible','err');return}
  setPref('obKey','1');obRender();
  toast('Clé TMDB activée ✓',...(films.length||series.length?[ 'ok',{label:'Compléter',ms:9000,fn:()=>{openSettings();enrichAll()}}]:['ok']));
  render();
}

/* ---------- Mon année (Wrapped) ---------- */
function wrData(y){
  const fy=films.filter(f=>f.watched&&f.watchedAt&&new Date(f.watchedAt).getFullYear()===y);
  const min=fy.reduce((s,f)=>s+(f.runtime||0),0),rated=fy.filter(f=>f.rating>0);
  const gc={},mc=Array(12).fill(0);
  fy.forEach(f=>{const g=f.genres?.[0]||f.category;if(g)gc[g]=(gc[g]||0)+1;mc[new Date(f.watchedAt).getMonth()]++});
  const g1=Object.entries(gc).sort((a,b)=>b[1]-a[1])[0],mi=mc.indexOf(Math.max(...mc));
  return{n:fy.length,h:Math.round(min/60),avg:rated.length?Math.round(rated.reduce((s,f)=>s+f.rating,0)/rated.length):0,
    sf:series.filter(s=>s.status==='Terminée'&&new Date(s.updatedAt).getFullYear()===y).length,
    genre:g1?g1[0]:'',month:fy.length?new Date(y,mi,1).toLocaleDateString('fr-FR',{month:'long'}):'',
    top:[...rated].sort((a,b)=>b.rating-a.rating||a.title.localeCompare(b.title,'fr')).slice(0,5)};
}
function openWrapped(){
  const yrs=new Set([new Date().getFullYear()]);
  films.forEach(f=>{if(f.watched&&f.watchedAt)yrs.add(new Date(f.watchedAt).getFullYear())});
  $('wrYear').innerHTML=[...yrs].sort((a,b)=>b-a).map(y=>`<option>${y}</option>`).join('');
  paintWrapped();openM('mWR');
}
function paintWrapped(){
  const y=+$('wrYear').value,d=wrData(y);$('wrImg').innerHTML='';
  if(!d.n&&!d.sf){$('wrBody').innerHTML=`<p class="rd-empty">Aucun film vu en ${y}. Marque des films comme vus (avec une date) pour voir ton année.</p>`;return}
  $('wrBody').innerHTML=`<div class="kpis">
    <div class="kpi"><b>${d.n}</b><span>films vus</span></div>
    <div class="kpi"><b>${d.h?d.h+' h':'—'}</b><span>devant l’écran</span><small>films avec durée connue</small></div>
    <div class="kpi"><b>${d.sf}</b><span>séries terminées</span><small>d’après la dernière modification</small></div>
    <div class="kpi"><b>${d.avg?d.avg+' %':'—'}</b><span>note moyenne</span></div>
    <div class="kpi"><b style="font-size:18px">${esc(d.genre||'—')}</b><span>genre n°1</span></div>
    <div class="kpi"><b style="font-size:18px;text-transform:capitalize">${esc(d.month||'—')}</b><span>mois le plus actif</span></div></div>
    ${d.top.length?`<div class="panel"><h3>Mes meilleurs films</h3>${d.top.map((f,i)=>`<div class="br" style="grid-template-columns:20px 1fr 46px"><span class="bl">${i+1}</span><span class="bl" title="${esc(f.title)}">${esc(f.title)}</span><span class="bv">${f.rating}%</span></div>`).join('')}</div>`:''}`;
}
async function wrImage(){
  const y=+$('wrYear').value,d=wrData(y);if(!d.n){toast('Aucun film vu cette année','warn');return}
  try{await document.fonts.ready}catch{}
  const W=1080,H=1350,cv=document.createElement('canvas');cv.width=W;cv.height=H;const c=cv.getContext('2d');
  const acc=getComputedStyle(document.documentElement).getPropertyValue('--c').trim()||'#00D4FF';
  let g=c.createLinearGradient(0,0,W,H);g.addColorStop(0,'#05050F');g.addColorStop(1,'#1C1C48');c.fillStyle=g;c.fillRect(0,0,W,H);
  g=c.createLinearGradient(0,0,W,0);g.addColorStop(0,acc);g.addColorStop(1,'#8B5CF6');c.fillStyle=g;c.fillRect(0,0,W,12);
  c.fillStyle='#E2E2FF';c.font='800 120px Syne, Inter, sans-serif';c.fillText('Mon '+y,70,190);
  c.fillStyle='#9A9ACB';c.font='500 34px Inter, sans-serif';c.fillText('en films et séries',74,242);
  [[d.n,'films vus'],[d.h?d.h+' h':'—','devant l’écran'],[d.sf,'séries terminées'],[d.avg?d.avg+' %':'—','note moyenne']].forEach(([v,l],i)=>{
    const x=70+(i%2)*470,yy=300+Math.floor(i/2)*190;c.fillStyle='rgba(255,255,255,.06)';c.fillRect(x,yy,470-30,160);
    c.fillStyle=acc;c.font='800 72px Syne, sans-serif';c.fillText(String(v),x+30,yy+88);
    c.fillStyle='#9A9ACB';c.font='500 28px Inter, sans-serif';c.fillText(l,x+30,yy+130);
  });
  c.fillStyle='#E2E2FF';c.font='700 32px Syne, sans-serif';
  c.fillText([d.genre&&'Genre n°1 : '+d.genre,d.month&&'Mois n°1 : '+d.month].filter(Boolean).join('   ·   '),70,740);
  c.font='800 40px Syne, sans-serif';c.fillText('Mes meilleurs films',70,820);
  d.top.forEach((f,i)=>{
    const yy=870+i*84;c.fillStyle=i<3?'#FFD700':'#7878A8';c.font='800 40px Syne, sans-serif';c.fillText(String(i+1),70,yy+40);
    c.fillStyle='#E2E2FF';c.font='700 32px Syne, sans-serif';let t=f.title;while(c.measureText(t).width>720&&t.length>3)t=t.slice(0,-2);if(t!==f.title)t=t.trimEnd()+'…';
    c.fillText(t,130,yy+40);c.textAlign='right';c.fillStyle=acc;c.fillText(f.rating+'%',W-70,yy+40);c.textAlign='left';
  });
  c.fillStyle='#7878A8';c.font='500 22px Inter, sans-serif';c.textAlign='center';c.fillText('✦ Ma Cinémathèque',W/2,H-34);
  const blob=await new Promise(r=>cv.toBlob(r,'image/png'));if(!blob)return;
  const u=URL.createObjectURL(blob);
  $('wrImg').innerHTML=`<img class="shprev" src="${u}" alt="Aperçu de Mon année"><div class="dt-acts"><a class="bsm e" style="text-decoration:none" href="${u}" download="mon-annee-${y}.png">↓ Télécharger</a></div>`;
}

/* ---------- Actions déléguées depuis act() ---------- */
function xact(a,id,el){
  switch(a){
    case'install':installApp();break;
    case'paste':openPaste();break;
    case'pl-go':plGo();break;
    case'ics':exportICS();break;
    case'wrapped':openWrapped();break;
    case'wr-img':wrImage();break;
    case'rd-group':closeM('mRD');openSoiree();break;
    case'ob-key':obKey();break;
    case'ob-skip':setPref('obKey','1');setPref('obWelcome','1');obRender();break;
    case'ob-import':$('impCsv').click();break;
    case'ob-cloud':openSettings();break;
    case'sel-toggle':selMode=!selMode;if(!selMode)selSet.clear();document.body.classList.toggle('selmode',selMode);selBar();render();break;
    case'sel-off':selStop();break;
    case'sel-all':document.querySelectorAll('#lib [data-id]').forEach(n=>{if(!selSet.has(n.dataset.id))selToggle(n)});break;
    case'sel-vu':selApply((it,t)=>{if(t==='films'){if(!it.watched){it.watched=true;it.watchedAt=Date.now()}}else it.status='Terminée'},'{n} titre(s) marqué(s) comme vu(s) ✓');break;
    case'sel-tag':{const v=($('selTag').value||'').trim().slice(0,40);if(!v){shk('selTag');break}selApply(it=>{if(!it.tags.includes(v))it.tags.push(v)},`Ajouté à « ${v} » ✓`);break}
    case'sel-del':selDelete();break;
  }
}
function xrender(){obRender();if(selMode)selBar()}

/* ---------- Init ---------- */
(function(){
  // Paramètres en sections repliables
  document.querySelectorAll('#mST .ss').forEach(ss=>{
    const t=ss.querySelector('.sstit');if(!t)return;
    const d=document.createElement('details');d.className='ss';
    const s=document.createElement('summary');s.textContent=t.textContent;t.remove();
    d.open=/TMDB/.test(s.textContent)&&!hasKey();
    d.append(s,...Array.from(ss.childNodes));ss.replaceWith(d);
  });
  // Modale « Mon année »
  const m=document.createElement('div');m.id='mWR';m.className='mo';m.setAttribute('role','dialog');m.setAttribute('aria-modal','true');m.setAttribute('aria-label','Mon année');
  m.innerHTML='<div class="mb lg"><div class="mhd"><span class="mtit">✨ Mon année</span><button class="mcls" data-close="mWR" aria-label="Fermer">×</button></div><div class="mf"><label for="wrYear">Année</label><select id="wrYear" class="gi"></select></div><div id="wrBody"></div><div id="wrImg"></div><div class="mact"><button type="button" class="bcl" data-close="mWR">Fermer</button><button type="button" class="bpr" data-act="wr-img">Générer l’image</button></div></div>';
  document.body.appendChild(m);$('wrYear').addEventListener('change',paintWrapped);
  document.addEventListener('keydown',e=>{
    if(e.key==='Enter'&&e.target.id==='obKey'){e.preventDefault();obKey()}
    if(e.key==='Escape'&&selMode&&!document.querySelector('.mo.open,.sco.open')&&!['INPUT','SELECT'].includes(e.target.tagName))selStop();
  });
})();

/* ---------- Coller une liste ---------- */
const PL_SKIP=/^(STANDALONES?|FRANCHISES?|MOVIES|FILMS|S[ÉE]RIES)$/;
function plParse(text,useCat){
  const rows=[];let cat='',sect='';
  text.split(/\r?\n/).forEach(raw=>{
    let s=raw.replace(/\u00a0/g,' ').trim();if(!s)return;
    let done=false;const m=s.match(/^\[\s*([^\]\s]?)\s*\]\s*/);
    if(m){done=/^[vVxX✓✔]$/.test(m[1]);s=s.slice(m[0].length)}
    s=s.replace(/^(?:[-•*]|\d+[.)])\s+/,'');
    const head=s.replace(/^[^\p{L}\p{N}]+/u,'').trim();
    if(!m&&head&&!/\d{4}/.test(head)&&head===head.toUpperCase()&&/\p{L}{2}/u.test(head)){          // ligne de section
      const h=head.replace(/:$/,'');
      if(!/:$/.test(head)&&!PL_SKIP.test(h)){cat=h.length<=3?h:h[0]+h.slice(1).toLowerCase();sect=h}
      return;
    }
    let year=0;const y=s.match(/\(+\s*(\d{4})[^)]*\)+\s*$/);
    if(y){year=+y[1];s=s.slice(0,y.index)}else s=s.replace(/\((?:TBD|\?+)\)\s*$/i,'');
    s=s.replace(/\(\d+x\)/gi,'').replace(/\s+(?:season|saison)\s+\d+\s*$/i,'').replace(/\s+/g,' ').replace(/[:\s]+$/,'').trim();
    if(s)rows.push({title:s.slice(0,200),year,done,sect,category:useCat?cat:''});
  });
  return rows;
}
/* Franchises : [nom, motif sur le titre normalisé]. Une franchise de 3 films (années distinctes) ou plus devient une catégorie, le reste va dans « Standalone » */
const PL_FR=[['James Bond','james bond|casino royale|goldfinger|espion qui m|goldeneye|skyfall|spectre|no time to die'],['Le Parrain','parrain'],['Rocky','^rocky'],
['Star Wars','^episode [ivx]+|rogue one|solo ?: a star wars'],['Mad Max','mad max|furiosa'],['Alien','^aliens?\\b(?!\\s+vs)|prometheus'],['Indiana Jones','indiana jones|aventuriers de l.arche'],
['Rambo','first blood|rambo'],['Terminator','terminator'],['Retour vers le futur','retour vers le futur'],['Die Hard','die hard'],['Predator','^predators?\\b|^the predator|^prey'],
['Jurassic Park / World','jurassic|lost world'],['Jumanji','jumanji|zathura'],['Bad Boys','bad boys'],['Mortal Kombat','mortal kombat'],['Mission: Impossible','mission.? ?impossible'],
['Men in Black','men in black'],['Rush Hour','rush hour'],['Matrix','matrix'],['La Momie','^la momie|retour de la momie'],['Astérix','asterix'],['Le Seigneur des anneaux','seigneur des anneaux'],
['Le Hobbit','hobbit'],['Harry Potter','harry potter'],['Fast & Furious','fast and furious|2 fast 2 furious|fast & furious'],['Le Transporteur','transporteur'],['Kill Bill','kill bill'],
['Pirates des Caraïbes','pirates des caraibes'],['Godzilla & Kong','godzilla|kong'],['Transformers','transformers|bumblebee'],['Ip Man','ip man'],['Star Trek','star trek'],['Avatar','^avatar'],
['La Planète des singes','planete des singes'],['Kingsman','kingsman|argylle'],['John Wick','john wick|ballerina'],['Creed','creed'],['Le Roi Lion','roi lion|mufasa'],['Toy Story','toy story|lightyear'],
['Shrek','shrek'],['L’Âge de glace','age de glace'],['Madagascar','madagascar'],['Cars','^cars\\b'],['Kung Fu Panda','kung fu panda'],['Dragons','^dragons'],['Moi, Moche et Méchant','moche et mechant'],
['Les Minions','minions'],['Hôtel Transylvanie','transylvanie'],['Les Trolls','trolls'],['Dune','^dune'],['Sonic','^sonic'],['Angry Birds','^angry birds'],['Aladdin','aladdin|retour de jafar']].map(([n,p])=>[n,new RegExp(p)]);
/* Studios d'animation (motifs sur le titre normalisé). Appliqués hors section « LIVE ACTION » ; GHIBLI et DC sont reconnus par leur section. Premier motif gagnant. */
const PL_ST=[['DreamWorks','monstres contre aliens|route d.eldorado|cinq legendes|^turbo|croods|chat potte|robot sauvage|shrek|madagascar|kung fu panda|^dragons|megamind|trolls|baby boss|bad guys'],
['Pixar','toy story|lightyear|monstres|monsters academy|nemo|dory|indestructibles|ratatouille|wall.e|la.haut|rebelle|vice.versa|arlo|^coco|^en avant|^soul|^luca|^elio|elementaire|hoppers|1001 pattes|^cars\\b'],
['Disney','blanche.neige|pinocchio|fantasia|dumbo|bambi|cendrillon|alice au pays|peter pan|belle au bois|livre de la jungle|aristochats|robin des bois|bernard et bianca|rox et rouky|taram|^basil|petite sirene|belle et la bete|aladdin|retour de jafar|roi lion|pocahontas|bossu de notre|hercule|mulan|kuzco|^lilo|^volt|princesse et la grenouille|raiponce|nouveaux heros|zootop|raya|encanto|^wish|reine des neiges|mondes de ralph|ralph 2|^moana'],
['Illumination','moche et mechant|minions|tous en scene|super mario'],['Sony Pictures Animation','mitchell contre|hotel transylvanie|angry birds|kpop demon|spider.verse|new generation'],
['Blue Sky','age de glace'],['Studios Idéfix','asterix'],['Ashi Productions','^vampire hunter d$'],['Madhouse','bloodlust|perfect blue'],['Mushi Production','astro boy'],['TMS Entertainment','^akira'],
['Production I.G','ghost in the shell'],['Industrial Light & Magic','^rango'],['Locus Creative Studios','red shoes'],['Skydance Animation','^luck'],['Netflix Animation','monstre des mers'],
['DNEG Animation','nimona'],['Laika','wildwood'],['CoMix Wave Films','your name'],['Kyoto Animation','silent voice']].map(([n,p])=>[n,new RegExp(p)]);
function plFranchises(rows){
  const g=new Map(),sc=new Map();
  rows.forEach(r=>{
    const t=norm(r.title);r.studio='';r.fr='';
    if(r.sect==='GHIBLI')r.studio='Studio Ghibli';else if(r.sect==='DC')r.studio='Warner Bros. Animation';
    else if(r.sect!=='LIVE ACTION'){const s=PL_ST.find(([,re])=>re.test(t));if(s)r.studio=s[0]}
    if(r.studio){sc.set(r.studio,(sc.get(r.studio)||0)+1);return}    // animation : catégorie = studio
    const h=PL_FR.find(([,re])=>re.test(t));r.fr=h?h[0]:'';
    if(r.fr){if(!g.has(r.fr))g.set(r.fr,new Set());const m=t.match(/\b(\d+|ii|iii|iv)\s*$/);g.get(r.fr).add((r.year||t)+'|'+(m?({ii:'2',iii:'3',iv:'4'}[m[1]]||m[1]):''))}
  });
  // un studio représenté par un seul film (dans la liste et dans la bibliothèque, hors titres déjà dans la liste) reste en « Standalone »
  const inRows=f=>rows.some(r=>sameItem(f,{title:r.title,year:r.year,tmdbId:null})),have={};
  [...sc.keys()].forEach(s=>{have[s]=sc.get(s)+films.filter(f=>f.category===s&&!inRows(f)).length});
  rows.forEach(r=>{r.category=r.studio?(have[r.studio]>=2?r.studio:'Standalone'):(r.fr&&g.get(r.fr).size>=3?r.fr:'Standalone')});
}
function plPlan(){
  const type=$('plType').value,list=type==='films'?films:series,rows=plParse($('plText').value,$('plCat').checked),add=[],upd=[];let dup=0;
  rows.forEach(r=>{
    const probe={title:r.title,year:r.year,tmdbId:null};
    if(add.some(x=>sameItem(x,probe))||upd.some(u=>sameItem(u.row,probe))){dup++;return}   // doublon dans la liste collée
    const ex=list.find(x=>sameItem(x,probe));
    if(ex){dup++;upd.push({it:ex,row:r})}else add.push(r);                                  // déjà dans la bibliothèque
  });
  if(type==='films'&&$('plFr').checked)plFranchises([...add,...upd.map(u=>u.row)]);
  return{type,rows,add,upd,dup};
}
function plPreview(){
  const p=plPlan(),vus=p.add.filter(r=>r.done).length,nu=$('plUp').checked?p.upd.filter(u=>u.row.category&&u.it.category!==u.row.category).length:0;
  const gs=new Map();p.add.forEach(r=>{if(r.category)gs.set(r.category,(gs.get(r.category)||0)+1)});
  const grp=p.type==='films'&&$('plFr').checked&&gs.size?` · ${gs.size} catégories : `+[...gs].sort((a,b)=>b[1]-a[1]).slice(0,8).map(([k,v])=>`${k} ${v}`).join(', ')+(gs.size>8?'…':''):'';
  $('plInfo').textContent=p.rows.length?`${p.rows.length} titre${p.rows.length>1?'s':''} détecté${p.rows.length>1?'s':''} · ${p.add.length} à ajouter · ${p.dup} déjà présent${p.dup>1?'s':''} ou en double`+grp+(nu?` · ${nu} existant${nu>1?'s':''} à reclasser`:'')+(vus?` · ${vus} marqué${vus>1?'s':''} comme ${p.type==='films'?'vu':'terminé'}${vus>1?'s':''} ([v])`:''):'Colle une liste : un titre par ligne, année facultative, par exemple « Inception (2010) ».';
}
function openPaste(){
  $('plType').value=tab==='series'?'series':'films';$('plFr').checked=$('plType').value==='films';$('plText').value='';plPreview();openM('mPL');setTimeout(()=>$('plText').focus(),50);
}
function plGo(){
  const p=plPlan(),ups=$('plUp').checked?p.upd.filter(u=>u.row.category&&u.it.category!==u.row.category):[];
  if(!p.add.length&&!ups.length){toast(p.rows.length?'Rien à ajouter ni à mettre à jour':'Rien à ajouter','warn');return}
  const list=p.type==='films'?films:series,t0=Date.now();
  p.add.forEach((r,i)=>{
    const base={id:uid(),title:r.title,year:r.year,category:r.category,addedAt:t0+i,updatedAt:nowT()};
    const it=normItem(p.type==='films'?{...base,watched:r.done,watchedAt:0}:{...base,status:r.done?'Terminée':'À commencer'},p.type);
    if(it)list.push(it);
  });
  ups.forEach(u=>{u.it.category=u.row.category.slice(0,40);touch(u.it)});   // seule la catégorie change
  save();closeM('mPL');
  const s=n=>n>1?'s':'',rest=p.dup-ups.length;
  const msg=[p.add.length&&`${p.add.length} ajouté${s(p.add.length)}`,ups.length&&`${ups.length} reclassé${s(ups.length)}`,rest>0&&`${rest} doublon${s(rest)} ignoré${s(rest)}`].filter(Boolean).join(', ');
  if(p.add.length&&hasKey())toast(msg,'ok',{label:'Compléter via TMDB',ms:12000,fn:()=>{openSettings();enrichAll()}});else toast(msg+(p.add.length&&!hasKey()?' · ajoute une clé TMDB pour les affiches':''));
}
(function(){
  const m=document.createElement('div');m.id='mPL';m.className='mo';m.setAttribute('role','dialog');m.setAttribute('aria-modal','true');m.setAttribute('aria-label','Coller une liste');
  m.innerHTML='<div class="mb lg"><div class="mhd"><span class="mtit">📋 Coller une liste</span><button class="mcls" data-close="mPL" aria-label="Fermer">×</button></div>'
   +'<div class="mf"><label for="plType">Type</label><select id="plType" class="gi"><option value="films">Films</option><option value="series">Séries</option></select></div>'
   +'<div class="mf"><label for="plText">Ta liste</label><textarea id="plText" class="gi pl-ta" placeholder="Inception (2010)&#10;[v] Loki (2021 - 2023)&#10;Dune"></textarea></div>'
   +'<label class="pl-chk"><input type="checkbox" id="plCat" checked> Utiliser les titres de section (LIVE ACTION, DRAME…) comme catégorie</label>'
   +'<label class="pl-chk"><input type="checkbox" id="plFr" checked> Films : animation classée par studio (2 films ou plus), les autres par franchise (3 films ou plus), le reste en « Standalone »</label>'
   +'<label class="pl-chk"><input type="checkbox" id="plUp"> Mettre à jour la catégorie des titres déjà présents (notes, statut et commentaires intacts)</label>'
   +'<p id="plInfo" class="rd-empty" aria-live="polite"></p>'
   +'<div class="mact"><button type="button" class="bcl" data-close="mPL">Fermer</button><button type="button" class="bpr" data-act="pl-go">Ajouter à ma bibliothèque</button></div></div>';
  document.body.appendChild(m);
  $('plType').addEventListener('change',()=>{$('plFr').checked=$('plType').value==='films'});
  const d=debounce(plPreview,150);['plText','plType','plCat','plFr','plUp'].forEach(i=>$(i).addEventListener(i==='plText'?'input':'change',d));
})();
