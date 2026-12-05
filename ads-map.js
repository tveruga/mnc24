/* DIR HELPER — advertising geography (own leads only).
   CRM partner filter is enforced in background. External map receives only
   numeric IDs, coordinates and marker colors (no campaign names). Addresses are sent to Photon only with consent. */
(() => {
'use strict';
const $=id=>document.getElementById(id);
const HOST='https://tveruga.github.io',MAP_URL=HOST+'/mnc24/auto-map.html?v=ads5';
const frame=$('viewer');
const state={offset:0,orders:[],city:'',period:'',partial:false,unknown:0,consent:false,
  cache:{},manual:{},ready:false,loading:false,geoBusy:false,attempted:0,found:0,
  campaignFilter:null,campaignProgress:'',campaignCacheHits:0,generation:0,selected:'',heat:true,cacheDirty:false,scanned:0,complete:false,matched:0,unknown:0,undated:0,partners:0,pages:0,totalInCRM:0,
  dateFallback:0,fromLocal:0,missingLocal:0,missingLocalForPeriod:0,noAddress:0,sourceMismatch:0,finishReason:'',sorted:false,
  filterApplied:false,defaultTotal:0,filteredTotal:0,filterCandidates:0,filterAttempted:0,
  lastScan:null,expected:{0:null,'-1':null},history:null,historyReq:'',historyLoading:false,geoRetry:0,geoRetryTimer:null};
const n=s=>String(s??'').trim();
const norm=s=>n(s).toLowerCase().replace(/ё/g,'е').replace(/[\s,]+/g,' ');
const esc=s=>n(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;','"':'&quot;'}[c]));
const campaignLabel=r=>n(r.campaign).replace(/\s+/g,' ')||'РК не определена';
const campaignKey=r=>n(r.campaign)?'rk:'+campaignLabel(r).toLowerCase().replace(/ё/g,'е'):'unknown';
function campaignColor(key){
  if(key==='unknown')return '#64748b';
  let hash=2166136261;
  for(const c of key){hash=Math.imul(hash^c.charCodeAt(0),16777619);}
  const value=hash>>>0,h=value%360,s=.65+((value>>>9)%20)/100,l=.40+((value>>>16)%15)/100;
  const f=k=>{const a=s*Math.min(l,1-l),v=(k+h/30)%12;
    return Math.round(255*(l-a*Math.max(-1,Math.min(v-3,9-v,1)))).toString(16).padStart(2,'0');};
  return '#'+f(0)+f(8)+f(4);
}
const matchesCampaign=r=>state.campaignFilter===null||campaignKey(r)===state.campaignFilter;
const good=p=>p&&Number.isFinite(p.lat)&&Number.isFinite(p.lon)&&Math.abs(p.lat)<=85&&Math.abs(p.lon)<=180;
const geocoded=r=>{const key=addressKey(r),man=state.manual[key],p=state.cache[key];return good(man)?man:good(p)&&p.verified===true&&Date.now()-p.at<90*864e5?p:null;};
const addressQuery=r=>{const addr=n(r.address),city=n(r.city||state.city);return [city&&!norm(addr).includes(norm(city))?city:'',addr,'Россия'].filter(Boolean).join(', ');};
const addressKey=r=>norm(addressQuery(r));
const cityZones=[
  {re:/красноярск/i,center:[56.012,92.872],bbox:[92.15,55.55,94.08,56.6]},
  {re:/ачинск/i,center:[56.269,90.495],bbox:[90.2,56.10,90.83,56.48]},
  {re:/тверь/i,center:[56.859,35.917],bbox:[35.42,56.60,36.42,57.08]}
];
const zoneFor=c=>cityZones.find(x=>x.re.test(n(c)))||null;
const translit={а:'a',б:'b',в:'v',г:'g',д:'d',е:'e',ё:'e',ж:'zh',з:'z',и:'i',й:'y',к:'k',л:'l',м:'m',н:'n',о:'o',п:'p',р:'r',с:'s',т:'t',у:'u',ф:'f',х:'kh',ц:'ts',ч:'ch',ш:'sh',щ:'shch',ъ:'',ы:'y',ь:'',э:'e',ю:'yu',я:'ya'};
const latin=s=>norm(s).replace(/[а-яё]/g,c=>translit[c]??c);
const clean=s=>n(s).replace(/[★*]+/g,' ').replace(/(?:,\s*|\s+)(?:квартира|кв\.)\s*№?\s*\d+[а-яa-z]?\s*$/i,'').replace(/\s*,\s*,+/g,', ').replace(/\s+/g,' ').replace(/[,\s]+$/,'');
const streetHouse=s=>{const value=clean(s),m=value.match(/(?:,\s*|\s+)(\d{1,4}[а-яa-z]?(?:\/\d+[а-яa-z]?)?(?:\s*(?:к(?:орп)?\.?|корпус|стр(?:оение)?\.?)\s*\d+[а-яa-z]?)?)$/i);return{street:m?value.slice(0,m.index).replace(/[,\s]+$/,''):value,house:m?m[1]:''};};
const stop=new Set(['ulitsa','ul','prospekt','pr','proezd','pereulok','per','bulvar','shosse','naberezhnaya','mikrorayon','mk','doroga','tupik','street','st','ave','avenue','road','lane','drive','blvd']);
const tokens=s=>latin(s).replace(/[^a-z0-9]+/g,' ').split(/\s+/).filter(w=>w.length>1&&!stop.has(w));
const streetType=s=>{const a=' '+latin(s).replace(/[^a-z0-9]+/g,' ')+' ';for(const [re,type]of [[/\s(?:prospekt|avenue|ave)\s/,'avenue'],[/\s(?:ulitsa|street|st)\s/,'street'],[/\s(?:proezd|drive)\s/,'drive'],[/\s(?:pereulok|lane)\s/,'lane'],[/\s(?:shosse|road)\s/,'road'],[/\s(?:bulvar|blvd)\s/,'boulevard']])if(re.test(a))return type;return '';};
const houseKey=s=>latin(s).replace(/[^a-z0-9/]/g,'').replace(/korpus|korp|k(?=\d)/g,'k').replace(/stroenie|str/g,'s');
function evaluate(feature,row,street,house) {
  const p=feature?.properties||{},c=feature?.geometry?.coordinates;
  if(!Array.isArray(c)||!Number.isFinite(c[0])||!Number.isFinite(c[1]))return null;
  if(p.countrycode && norm(p.countrycode)!=='ru')return null;
  const [lon,lat]=c,zone=zoneFor(row.city||state.city);
  if(zone&&(lon<zone.bbox[0]||lon>zone.bbox[2]||lat<zone.bbox[1]||lat>zone.bbox[3]))return null;
  const expected=tokens(street),actual=tokens(p.street||p.name||'');
  if(!expected.length||!expected.every(x=>actual.includes(x)))return null;
  const a=streetType(street),b=streetType(p.street||p.name||'');
  if(a&&b&&a!==b)return null;
  const city=norm(row.city||state.city),place=norm(p.city||p.locality||'');
  if(place&&city&&latin(place)!==latin(city)&&!latin(place).includes(latin(city))&&!latin(row.address).includes(latin(place)))return null;
  const expectedHouse=houseKey(house),actualHouse=houseKey(p.housenumber);
  if(p.housenumber){
    if(!expectedHouse||!actualHouse||expectedHouse!==actualHouse)return null;
    return {lat,lon,verified:true,approximate:false,quality:'house',score:40};
  }
  if(!place || !house)return null;
  return {lat,lon,verified:true,approximate:true,quality:'street',score:p.osm_key==='highway'?15:10};
}
// Limit outbound Photon calls (including structured/free-text fallback) to one
// at a time; faster than the old separate 1.7s + 1.9s pauses. Do not fan out
// requests: Photon is a shared public geocoder, not our own API.
const PHOTON_MIN_INTERVAL_MS=1150;
const waitMs=ms=>new Promise(resolve=>setTimeout(resolve,ms));
let nextPhotonAt=0;
async function requestPhoton(endpoint,params){
  for(let attempt=0;attempt<3;attempt++){
    const pause=Math.max(0,nextPhotonAt-Date.now());
    if(pause)await waitMs(pause);
    nextPhotonAt=Date.now()+PHOTON_MIN_INTERVAL_MS;
    state.attempted++;
    let r;
    try{r=await browser.runtime.sendMessage({dhMapGeocode:{endpoint,params}});}
    catch(e){r={ok:false,error:String(e?.message||e)};}
    if(r?.ok)return Array.isArray(r.features)?r.features:[];
    const message=n(r?.error)||'Нет ответа геокодера';
    const transient=/HTTP 429|HTTP 50[0-9]|не ответил|network|fetch|timeout/i.test(message);
    if(!transient||attempt===2)throw Error(message);
    // Respect throttling responses and retry with a bounded delay.
    nextPhotonAt=Math.max(nextPhotonAt,Date.now()+(/HTTP 429/.test(message)?10000:2500)*(attempt+1));
  }
  throw Error('Геокодер временно недоступен');
}
async function geocodeOne(row){
  const city=n(row.city||state.city),parsed=streetHouse(row.address),zone=zoneFor(city),
    focus=zone?{lat:String(zone.center[0]),lon:String(zone.center[1]),zoom:'12'}:{};
  const requests=[];
  if(city&&parsed.street&&parsed.house)requests.push({endpoint:'structured',params:{
    city,street:parsed.street,housenumber:parsed.house,countrycode:'RU',limit:'8',...focus}});
  requests.push({endpoint:'api',params:{q:[parsed.street,parsed.house,city,'Россия'].filter(Boolean).join(' '),
    countrycode:'RU',limit:'10',...focus}});
  let bestStreet=null;
  for(let i=0;i<requests.length;i++){
    const req=requests[i];
    let features;
    try{features=await requestPhoton(req.endpoint,req.params);}
    catch(e){
      if(i===0&&requests.length>1&&/HTTP 400|HTTP 404|HTTP 405/i.test(String(e.message)))continue;
      throw e;
    }
    const results=features.map(f=>evaluate(f,row,parsed.street,parsed.house)).filter(Boolean);
    const exact=results.find(x=>!x.approximate);
    if(exact)return {...exact,at:Date.now()};
    const street=results.filter(x=>x.approximate).sort((a,b)=>b.score-a.score)[0];
    if(street&&(!bestStreet||street.score>bestStreet.score))bestStreet=street;
  }
  return bestStreet?{...bestStreet,at:Date.now()}:{miss:true,at:Date.now()};
}
const status=(s,error=false)=>{$('status').textContent=s;$('status').classList.toggle('error',error);};
const reportParam=new URL(location.href).searchParams;
for(const [offset,key] of [[0,'rkCurrent'],[-1,'rkPrevious']]){
  const raw=reportParam.get(key),value=raw===null?NaN:Number(raw);
  if(Number.isInteger(value)&&value>=0&&value<=1000000)state.expected[offset]=value;
}
function audit(){
  const root=$('audit'),line=$('auditText'),data=state.lastScan;
  if(!data){
    line.textContent='Проверяю полноту выгрузки CRM…';
    root.classList.remove('warn');return;
  }
  const expected=state.expected[state.offset],gap=expected!==null&&expected!==data.own;
  const incomplete=!data.complete||gap;
  const details=[
    'Скан CRM: '+(data.complete?'завершён':'НЕ ЗАВЕРШЁН'),
    'проверено '+(data.scanned||0)+' строк / '+(data.pages||0)+' стр.',
    'в архиве CRM: '+(data.total??'неизвестно'),
    'фильтр месяца: '+(data.filterApplied?'ПРИМЕНЁН':'НЕ ПОДТВЕРЖДЁН')+
      ' · диапазон открытия со временем',
    'пагинация '+(data.pagingDetected?('CRM '+(data.pagingKey||'')):'стандартная'),
    'завершено: '+(data.finishReason==='default-list-limited'?'CRM вернула ограниченный список':(data.finishReason||'нет')),
    'своих из списка '+data.own,
    'подтверждённых своих адресов на карте '+state.orders.length,
    'по нужному месяцу '+(data.matched||0),
    'пусто «Создано (лок)» за месяц '+(data.missingLocalForPeriod||0),
    'запасная дата '+(data.dateFallback||0),
    'без даты '+(data.undated||0),
    'источник не определён '+(data.unknown||0),
    expected!==null?'отчёт по РК «Свои» '+expected:'',
    gap?'РАСХОЖДЕНИЕ с отчётом по РК — итог не подтверждён':'',
    data.error?'ОШИБКА ИСТОЧНИКА: '+data.error:'',
    state.history?.ok ? (
      'архив заявок CRM: '+state.history.rows+' строк'+
      (state.history.declaredTotal?' из '+state.history.declaredTotal:'')+
      ', адрес '+(state.history.hasAddress?'есть':'НЕТ')+
      ', «П» '+(state.history.hasPartner?'есть':'НЕТ')+
      ', своих адресов '+state.history.confirmedOwnAddresses
    ) : state.history?.error ? 'исторический отчёт: '+state.history.error :
      state.historyLoading?'запрашиваю исторический отчёт…':''
  ].filter(Boolean);
  line.textContent=details.join(' · ');
  root.classList.toggle('warn',incomplete);
  // A mismatch is never silently presented as confirmed geography, even
  // if page count claims to be complete.
  $('total').textContent=(incomplete?'≥ ':'')+Math.max(data.own||0,state.orders.length).toLocaleString('ru-RU');
}
$('diagToggle').onclick=()=>{
  const box=$('audit'),opened=box.hidden;
  box.hidden=!opened;
  $('diagToggle').setAttribute('aria-expanded',String(opened));
  $('diagToggle').textContent=opened?'Диагностика ▴':'Диагностика ▾';
};
$('copyDiag').onclick=async()=>{
  const d=state.lastScan;
  const payload={
    version:'ADS-GEO-SCAN-v8-VERIFIED-ARCHIVE',period:state.period,reportOwn:state.expected[state.offset],
    sourceError:d?.error||null,duplicates:d?.duplicates??null,
    scanComplete:d?.complete??null,finishReason:d?.finishReason??null,
    pages:d?.pages??null,scanned:d?.scanned??null,
    declaredTotal:d?.total??null,own:d?.own??null,matched:d?.matched??null,
    partners:d?.partners??null,unknown:d?.unknown??null,undated:d?.undated??null,
    dateFallback:d?.dateFallback??null,sourceMismatch:d?.sourceMismatch??null,
    noAddress:d?.noAddress??null,pagingKey:d?.pagingKey??null,
    filterApplied:d?.filterApplied??null,filterCandidates:d?.filterCandidates??null,
    filterAttempted:d?.filterAttempted??null,filterFields:d?.filterFields??[],
    defaultTotal:d?.defaultTotal??null,filteredTotal:d?.filteredTotal??null,
    pagingDetected:d?.pagingDetected??null,missingLocal:d?.missingLocal??null,
    missingLocalForPeriod:d?.missingLocalForPeriod??null,dateField:d?.source??null,sorted:d?.sorted??null,
    geolocated:state.orders.filter(r=>good(geocoded(r))).length,
    campaignCacheHits:state.campaignCacheHits,
    campaignKnown:state.orders.filter(r=>n(r.campaign)).length,
    campaignUnknown:state.orders.filter(r=>!n(r.campaign)).length,
    history:state.history?{
      ok:state.history.ok??false,rows:state.history.rows??null,
      declaredTotal:state.history.declaredTotal??null,
      partial:state.history.partial??null,
      hasAddress:state.history.hasAddress??null,
      hasPartner:state.history.hasPartner??null,
      hasId:state.history.hasId??null,
      confirmedOwnAddresses:state.history.confirmedOwnAddresses??null,
      unclassified:state.history.unclassified??null,
      heads:state.history.heads??[],error:state.history.error??null
    }:null
  };
  const clean=JSON.stringify(payload,null,2);
  try{await navigator.clipboard.writeText(clean);
    status('Диагностика скопирована — в ней нет адресов, имён и номеров заявок.');}
  catch(e){prompt('Скопируй диагностику:',clean);}
};

const send=(type,props={})=>{
  if(state.ready&&frame.contentWindow)frame.contentWindow.postMessage({dhAutoMap:true,type,...props},HOST);
};
function drawn({fit=false,center=''}={}){
  if(!state.ready)return;
  // No master names or customer addresses leave the add-on in this view.
  const points=state.orders.filter(r=>matchesCampaign(r)&&good(geocoded(r))).slice(0,1500).map(r=>{
    const p=geocoded(r);return{id:r.id,coords:[p.lat,p.lon],kind:'new',approximate:p.approximate===true,color:campaignColor(campaignKey(r))};
  });
  send('draw',{mode:'ads',heat:state.heat,points,selected:'',nearest:[],fit,center});
}
function labelMonth(offset){
  const now=new Date(),date=new Date(now.getFullYear(),now.getMonth()+offset,1);
  return date.toLocaleDateString('ru-RU',{month:'long',year:'numeric'});
}
function selectCampaign(key){
  state.campaignFilter=key;closeOrder();render();drawn({fit:true});
}
$('allCampaigns').onclick=()=>selectCampaign(null);
function render(){
  const orders=state.orders,campaignGroup=new Map();
  for(const row of orders){
    const label=campaignLabel(row),key=campaignKey(row);
    const g=campaignGroup.get(key)||{key,label,count:0,located:0};
    g.count++;if(good(geocoded(row)))g.located++;campaignGroup.set(key,g);
  }
  if(state.campaignFilter!==null&&!campaignGroup.has(state.campaignFilter))state.campaignFilter=null;
  if(!popup.hidden&&popupGroup.some(r=>!matchesCampaign(r)))closeOrder();
  const selected=campaignGroup.get(state.campaignFilter);
  const done=orders.filter(r=>good(geocoded(r))).length;
  const known=state.lastScan!==null;
  const gap=state.expected[state.offset]!==null&&state.expected[state.offset]!==orders.length;
  $('total').textContent=known?((state.complete&&!gap?'':'≥ ')+orders.length.toLocaleString('ru-RU')):'—';
  $('located').textContent=known?done.toLocaleString('ru-RU')+' / '+orders.length.toLocaleString('ru-RU'):'—';
  $('campaigns').textContent=known?(campaignGroup.size-(campaignGroup.has('unknown')?1:0)).toLocaleString('ru-RU'):'—';
  $('month').textContent=labelMonth(state.offset);
  $('allCampaigns').classList.toggle('selected',!selected);
  $('allCampaigns').setAttribute('aria-pressed',String(!selected));
  $('campaignProgress').textContent=[state.campaignCacheHits?'РК из памяти: '+state.campaignCacheHits:'',state.campaignProgress,
    selected?'На карте: '+selected.located+' / '+selected.count+' · '+selected.label:''].filter(Boolean).join(' · ');
  const groups=[...campaignGroup.values()].sort((a,b)=>b.count-a.count||a.label.localeCompare(b.label,'ru'));
  const max=groups[0]?.count||1;
  $('ranking').replaceChildren();
  if(!groups.length)$('ranking').textContent=known&&state.complete?'За этот месяц своих заявок не найдено.':'Полные данные CRM ещё не получены.';
  for(const g of groups){
    const color=campaignColor(g.key);
    const btn=document.createElement('button');btn.className='rank';btn.type='button';
    btn.classList.toggle('active',state.campaignFilter===g.key);
    btn.setAttribute('aria-pressed',String(state.campaignFilter===g.key));
    const swatch=document.createElement('span');swatch.className='rk-dot';swatch.style.backgroundColor=color;
    const name=document.createElement('span');name.className='name';name.textContent=g.label;
    const count=document.createElement('b');count.className='count';count.textContent=g.count;
    btn.append(swatch,name,count);
    btn.title='Заявок: '+g.count+' · на карте: '+g.located;
    btn.onclick=()=>selectCampaign(state.campaignFilter===g.key?null:g.key);
    $('ranking').append(btn);
    const bar=document.createElement('div');bar.className='track';
    const fill=document.createElement('span');fill.style.width=Math.max(2,g.count/max*100)+'%';fill.style.backgroundColor=color;
    bar.append(fill);$('ranking').append(bar);
  }
  const errors=[];
  if(state.partial)errors.push('не все страницы CRM проверены');
  if(state.unknown)errors.push('источник не определён у '+state.unknown+' заявок');
  const unresolved=orders.filter(r=>!n(r.campaign)).length;
  if(unresolved)errors.push('РК не определена: '+unresolved);
  const approximate=orders.filter(r=>geocoded(r)?.approximate).length;
  if(approximate)errors.push('примерных точек: '+approximate);
  $('quality').textContent=errors.length?' · '+errors.join(' · '):'';
}
const popupCache=new Map(),detailTasks=new Map();
const campaignMemory=new Map(),campaignStorageKey=id=>'dhAdsCampaignV1:'+String(id);
function rememberCampaign(id,value){
  const campaign=n(value);
  if(!campaign)return;
  const key=String(id);
  campaignMemory.set(key,campaign);
  // Background also saves the result of the CRM request before responding.
  // Per-ID keys avoid losing writes from other map windows.
  browser.storage.local.set({[campaignStorageKey(key)]:campaign}).catch(()=>{});
}
async function hydrateCampaigns(orders){
  const keys=orders.filter(r=>!n(r.campaign)&&!campaignMemory.has(String(r.id))).map(r=>campaignStorageKey(r.id));
  const saved=keys.length?await browser.storage.local.get(keys).catch(()=>({})):{};
  const updates={};let hits=0;
  for(const row of orders){
    const id=String(row.id),key=campaignStorageKey(id),explicit=n(row.campaign);
    if(explicit){
      if(campaignMemory.get(id)!==explicit){campaignMemory.set(id,explicit);updates[key]=explicit;}
      continue;
    }
    const campaign=campaignMemory.get(id)||n(saved[key]);
    if(campaign){row.campaign=campaign;campaignMemory.set(id,campaign);hits++;}
  }
  if(Object.keys(updates).length)await browser.storage.local.set(updates).catch(()=>{});
  return hits;
}
function getDetail(id){
  id=String(id);
  if(popupCache.has(id))return Promise.resolve(popupCache.get(id));
  if(!detailTasks.has(id)){
    const task=browser.runtime.sendMessage({dhAdsMapDetail:id}).then(d=>{
      if(d&&!d.error){popupCache.set(id,d);if(n(d.campaign))rememberCampaign(id,d.campaign);}return d||{error:true};
    }).catch(()=>({error:true})).finally(()=>detailTasks.delete(id));
    detailTasks.set(id,task);
  }
  return detailTasks.get(id);
}
// Only unresolved IDs are fetched. Two paced workers speed up the first
// ever lookup; each result is stored independently even during month switches.
async function resolveCampaigns(generation){
  const pending=state.orders.filter(r=>!n(r.campaign));
  if(!pending.length)return;
  let checked=0,errors=0,cursor=0,stopped=false;
  state.campaignProgress='Проверяю новые РК: 0 / '+pending.length;
  render();
  const worker=async()=>{
    while(generation===state.generation&&!stopped&&cursor<pending.length){
      const row=pending[cursor++];
      const detail=await getDetail(row.id);
      if(generation!==state.generation)return;
      if(n(detail.campaign))row.campaign=detail.campaign;
      errors=detail.error?errors+1:0;checked++;
      state.campaignProgress='Проверяю новые РК: '+checked+' / '+pending.length;
      if(checked===1||checked%5===0){render();drawn();}
      if(errors>=3){stopped=true;return;}
      await waitMs(350);
    }
  };
  await Promise.all([worker(),(async()=>{await waitMs(175);await worker();})()]);
  if(generation!==state.generation)return;
  state.campaignProgress=checked<pending.length?'Часть РК недоступна · обнови данные для повтора':'';
  render();drawn();
}
let popupGroup=[],popupIndex=0,popupSerial=0;
const popup=document.createElement('section');popup.className='order-popup';popup.hidden=true;popup.setAttribute('aria-label','Карточка заявки');$('map').append(popup);
function closeOrder(){popup.hidden=true;popupSerial++;popupGroup=[];}
function showOrder(id,point){
  const row=state.orders.find(r=>String(r.id)===String(id));if(!row)return;
  if(!matchesCampaign(row))return;
  popupGroup=state.orders.filter(r=>matchesCampaign(r)&&addressKey(r)===addressKey(row));
  popupIndex=popupGroup.findIndex(r=>String(r.id)===String(id));if(popupIndex<0)popupIndex=0;
  popup.hidden=false;popup.style.left='8px';popup.style.top='8px';
  renderOrder();
  const map=$('map'),w=popup.offsetWidth,h=popup.offsetHeight;
  if(point&&Number.isFinite(point.x)&&Number.isFinite(point.y)){
    popup.style.left=Math.max(8,Math.min(map.clientWidth-w-8,point.x-w/2))+'px';
    popup.style.top=Math.max(8,Math.min(map.clientHeight-h-8,point.y-h-18>=8?point.y-h-18:point.y+18))+'px';
  }
}
function renderOrder(){
  const row=popupGroup[popupIndex];if(!row)return;
  const serial=++popupSerial;
  popup.replaceChildren();
  const el=(tag,cls,value,parent=popup)=>{const e=document.createElement(tag);e.className=cls;e.textContent=value;parent.append(e);return e;};
  const head=el('div','order-head','');el('b','','№'+row.id,head);
  const badge=el('span','order-badge',row.status||'Статус неизвестен',head);
  const close=el('button','order-close','×',head);close.type='button';close.setAttribute('aria-label','Закрыть');close.onclick=closeOrder;
  el('b','order-address',row.address);el('div','order-muted',row.date||'Дата неизвестна');
  const campaign=el('div','order-muted','РК: '+campaignLabel(row));
  const description=el('div','order-description',row.description||'Загружаю описание…');
  const master=el('div','order-muted','Мастер: '+(row.master||'—'));
  const money=el('div','order-money','');
  const fmt=v=>typeof v==='number'&&Number.isFinite(v)?v.toLocaleString('ru-RU')+' ₽':'—';
  const line=(label,value,cls='')=>{const r=el('div','order-line '+cls,'',money);el('span','',label,r);el('b','',value,r);};
  const renderMoney=d=>{money.replaceChildren();line('Оплата клиента',fmt(d.paid),'order-total');line('Запчасти',fmt(d.parts));line('Чистый чек',fmt(d.paid!=null&&d.parts!=null?d.paid-d.parts:null));};
  renderMoney({});
  const note=el('div','order-muted',geocoded(row)?.approximate?'≈ Точка определена только по улице':'');
  const nav=el('div','order-nav','');
  if(popupGroup.length>1){
    const prev=el('button','','‹',nav);prev.type='button';prev.disabled=popupIndex===0;prev.setAttribute('aria-label','Предыдущая заявка');prev.onclick=()=>{popupIndex--;renderOrder();};
    el('span','', (popupIndex+1)+' / '+popupGroup.length,nav);
    const next=el('button','','›',nav);next.type='button';next.disabled=popupIndex===popupGroup.length-1;next.setAttribute('aria-label','Следующая заявка');next.onclick=()=>{popupIndex++;renderOrder();};
  }
  const link=el('a','','Открыть CRM',nav);link.href='https://mnc-lead-centre.ru/admin/domain/customer-request/update?id='+encodeURIComponent(row.id);link.target='_blank';link.rel='noopener noreferrer';
  const apply=d=>{if(serial!==popupSerial||popup.hidden)return;
    campaign.textContent='РК: '+campaignLabel(row);
    description.textContent=d.description||row.description||'Описание отсутствует в доступных полях CRM';
    master.textContent='Мастер: '+(d.master||row.master||'—');badge.textContent=d.status||row.status||'Статус неизвестен';
    renderMoney(d);if(d.error)note.textContent=(note.textContent?note.textContent+' · ':'')+'Детали CRM недоступны';
  };
  getDetail(row.id).then(d=>{
    if(n(d.campaign)&&n(row.campaign)!==n(d.campaign)&&state.orders.includes(row)){row.campaign=d.campaign;render();drawn();}
    apply(d);
  });
}
window.addEventListener('keydown',e=>{if(e.key==='Escape'&&!popup.hidden)closeOrder();});
// Process the ENTIRE unique-address list automatically. No batch-of-15 stop.
// Periodically flush cache/paint the map; no full re-render for every point.
async function geocodeMore(){
  if(!state.consent||state.geoBusy||!state.orders.length)return;
  const generation=state.generation;
  state.geoBusy=true;$('locate').hidden=true;
  const unique=new Map();
  for(const row of state.orders)if(n(row.address))unique.set(addressKey(row),row);
  const pending=[];
  for(const [key,row]of unique){
    const cached=state.cache[key];
    const verified=good(cached)&&cached.verified===true;
    const missing=cached?.miss===true;
    const ttl=missing?3*3600e3:90*864e5;
    if(good(state.manual[key])||((verified||missing)&&Number.isFinite(cached.at)&&Date.now()-cached.at<ttl))continue;
    pending.push([key,row]);
  }
  const total=unique.size,already=total-pending.length;
  let processed=0,misses=0,dirty=false,failed=null;
  const paint=async()=>{
    if(dirty){await browser.storage.local.set({dhAdsGeoCache:state.cache});dirty=false;}
    if(generation===state.generation){render();drawn();}
  };
  try{
    for(const [key,row]of pending){
      if(generation!==state.generation)break;
      status('Проверяю адреса: '+(already+processed+1)+'/'+total+
        ' · точек на карте '+state.orders.filter(r=>good(geocoded(r))).length);
      let candidate;
      try{candidate=await geocodeOne(row);}
      catch(e){failed=e;break;}
      if(generation!==state.generation)break;
      state.cache[key]=candidate;dirty=true;
      processed++;
      if(candidate.miss)misses++;
      // Make first result visible immediately. Following points stream in groups
      // to avoid heavy map redraw and Firefox storage writes for every address.
      if(processed===1||processed%4===0)await paint();
    }
  }finally{
    try{if(dirty)await browser.storage.local.set({dhAdsGeoCache:state.cache});}
    catch(e){if(!failed)failed=e;}
    if(generation===state.generation){
      render();drawn();
      const found=state.orders.filter(r=>good(geocoded(r))).length;
      if(failed){
        const reason=n(failed.message||failed).slice(0,160);
        if(state.geoRetry<2){
          const wait=[12000,30000][state.geoRetry++];
          status('Геокодер временно недоступен ('+reason+'). Проверено '+(already+processed)+
            '/'+total+' адресов; автоматическая повторная попытка.',true);
          state.geoRetryTimer=setTimeout(()=>{
            state.geoRetryTimer=null;
            if(generation===state.generation&&state.consent)geocodeMore().catch(e=>status(e.message,true));
          },wait);
        }else{
          status('Поиск координат остановлен: '+reason+'. Проверено '+(already+processed)+
            '/'+total+' адресов; уже найденные точки сохранены.',true);
          $('locate').hidden=false;
        }
      }else if(already+processed===total){
        state.geoRetry=0;
        status('Адреса проверены: '+total+'/'+total+' · заявок на карте '+found+
          (misses?' · не определено в этой загрузке: '+misses:'')+'.');
      }
    }
    state.geoBusy=false;
    if(generation!==state.generation&&state.consent&&state.ready)
      Promise.resolve().then(()=>geocodeMore()).catch(e=>status(e.message,true));
  }
}
// Read the report for the *same* month, not the live 37-row queue.
// Parent runs the existing authenticated CRM report loader. The iframe can
// only receive rows explicitly marked as own and containing valid addresses.
// Customer phones/names are never included in the report bridge.
const CRM_ORIGIN='https://mnc-lead-centre.ru';
async function probeHistory(){
  if(state.historyLoading||state.loading||state.lastScan?.complete)return;
  state.historyLoading=true;
  const generation=state.generation,offset=state.offset;
  audit();
  try{
    // The report is a separate CRM data source, not a second pass of the 37-row queue.
    // Explicit outer deadline ensures a stale response cannot lock the UI.
    let timeout;
    const result=await Promise.race([
      browser.runtime.sendMessage({dhAdsHistoryBridge:'inspect',offset}),
      new Promise(resolve=>{timeout=setTimeout(()=>resolve({ok:false,error:'Отчёт CRM не вернул данные за 115 секунд. Карта остаётся неполной.'}),115000);})
    ]).finally(()=>clearTimeout(timeout));
    if(generation!==state.generation||offset!==state.offset)return;
    const m=result||{ok:false,error:'Нет ответа от CRM'};
    state.history={
      ok:m.ok===true,rows:m.rows||0,declaredTotal:m.declaredTotal||null,
      partial:m.partial!==false,hasAddress:m.hasAddress===true,
      hasPartner:m.hasPartner===true,hasId:m.hasId===true,
      confirmedOwnAddresses:m.confirmedOwnAddresses||0,
      unclassified:m.unclassified||0,heads:Array.isArray(m.heads)?m.heads:[],
      error:m.error||''
    };
    if(m.ok && m.hasAddress && m.hasPartner && Array.isArray(m.orders)){
      const map=new Map(state.orders.map(r=>[String(r.id),r]));
      for(const row of m.orders){
        if(!row||!/^\d{5,}$/.test(String(row.id))||!n(row.address))continue;
        if(!map.has(String(row.id)))map.set(String(row.id),{
          id:String(row.id),address:n(row.address).slice(0,240),
          city:n(row.city||state.city),date:'Отчёт CRM за '+state.period,status:''
        });
      }
      const before=state.orders.length;
      const orders=[...map.values()];
      const hits=await hydrateCampaigns(orders);
      if(generation!==state.generation)return;
      state.campaignCacheHits+=hits;state.orders=orders;
      render();drawn({fit:false});
      if(state.consent && state.ready && !state.geoBusy && state.orders.length>before)
        geocodeMore().catch(err=>status(err.message,true));
    }
  }catch(e){if(generation===state.generation)
    state.history={ok:false,error:String(e?.message||e).slice(0,180)};
  }finally{if(generation===state.generation){
    state.historyLoading=false;audit();
    if(state.history?.error)status('Исторический отчёт: '+state.history.error,true);
    else if(state.history?.ok && !state.history.hasAddress)
      status('Исторический отчёт не содержит адресов. Доступны только подтверждённые точки из списка CRM.',true);
  }}
}
async function load(offset=state.offset){
  state.offset=offset;state.generation++;const generation=state.generation;
  const moment=new Date(),date=new Date(moment.getFullYear(),moment.getMonth()+offset,1);
  state.period=date.getFullYear()+'-'+String(date.getMonth()+1).padStart(2,'0');
  $('now').classList.toggle('selected',offset===0);
  $('prev').classList.toggle('selected',offset===-1);
  const b=$('refresh');b.disabled=true;state.loading=true;
  closeOrder();popupCache.clear();state.campaignFilter=null;state.campaignProgress='';state.campaignCacheHits=0;state.orders=[];state.selected='';state.complete=false;state.lastScan=null;
  if(state.geoRetryTimer){clearTimeout(state.geoRetryTimer);state.geoRetryTimer=null;}
  state.geoRetry=0;$('locate').hidden=true;
  state.history=null;state.historyReq='';state.historyLoading=false;
  render();audit();drawn({fit:false});
  status('Собираю СВОИ заявки за '+labelMonth(offset)+' из CRM. Проверяю страницы…');
  try{
    const data=await browser.runtime.sendMessage({dhAdsMap:'orders',offset});
    if(generation!==state.generation)return;
    if(!data?.ok)throw Error(data?.err||'Не удалось получить заявки CRM');
    const orders=(data.orders||[]).filter(r=>r&&/^\d+$/.test(String(r.id)));
    // Hydrate before publishing any rows to the map, so known marks never flash grey.
    const cacheHits=await hydrateCampaigns(orders);
    if(generation!==state.generation)return;
    state.campaignCacheHits=cacheHits;state.orders=orders;
    state.city=n(data.city);state.period=data.period;state.partial=!!data.partial;
    state.unknown=data.unknown||0;state.scanned=data.scanned||0;
    state.complete=data.complete===true;state.partial=!!data.partial;
    state.matched=data.matched||0;state.partners=data.partners||0;
    state.undated=data.undated||0;state.pages=data.pages||0;state.totalInCRM=data.total||0;
    state.dateFallback=data.dateFallback||0;state.fromLocal=data.fromLocal||0;
    state.noAddress=data.noAddress||0;state.missingLocal=data.missingLocal||0;
    state.missingLocalForPeriod=data.missingLocalForPeriod||0;
    state.sourceMismatch=data.sourceMismatch||0;
    state.finishReason=data.finishReason||'';state.sorted=!!data.sorted;
    state.filterApplied=!!data.filterApplied;state.defaultTotal=data.defaultTotal||0;
    state.filteredTotal=data.filteredTotal||0;state.filterCandidates=data.filterCandidates||0;
    state.filterAttempted=data.filterAttempted||0;
    state.lastScan=data;
    state.history={ok:true,rows:data.scanned,declaredTotal:data.total??null,
      partial:!data.complete,hasAddress:true,hasPartner:true,hasId:true,
      confirmedOwnAddresses:state.orders.filter(r=>n(r.address)).length,
      unclassified:data.unknown??null,error:data.error||'',heads:[]};
    render();audit();
    const found=state.orders.filter(r=>good(geocoded(r))).length;
    drawn({fit:found>0});
    status((data.complete?'Своих заявок: ':'НЕПОЛНАЯ ВЫГРУЗКА · найдено своих: ')+state.orders.length+
      ' · меток: '+found+' · проверено '+data.pages+' страниц ('+data.scanned+' заявок)'+
      (data.total?' из '+data.total:'')+
      ' · по дате '+data.matched+
      ' · партнёрских '+data.partners+
      ' · неопределённых '+data.unknown+
      ' · без даты '+data.undated+
      ' · по запасной дате '+data.dateFallback+
      (data.partial?' · НЕЛЬЗЯ СРАВНИВАТЬ С ИТОГОМ CRM':'')+
      (!data.filterApplied?' · ФИЛЬТР МЕСЯЦА НЕ ПОДТВЕРЖДЁН':''),
      data.partial);
    resolveCampaigns(generation).catch(()=>{if(generation===state.generation){state.campaignProgress='Не удалось проверить часть РК';render();}});
    if(state.consent && state.ready)geocodeMore().catch(e=>status(e.message,true));

  }catch(e){if(generation===state.generation)status('Ошибка CRM: '+(e.message||e),true);}
  finally{if(generation===state.generation){b.disabled=false;state.loading=false;
    if(state.lastScan?.error)status('Неполная история CRM: '+state.lastScan.error,true);}}
}
// Show the *scan*, not an accidental early '8 leads' as the month total.
browser.runtime.onMessage.addListener(message=>{
  const p=message?.dhAdsMapProgress;
  if(!p||p.period!==state.period||!state.loading)return;
  status('Сканирую CRM: '+p.pages+' стр. · проверено '+p.scanned+' заявок'+
    (p.total?' из '+p.total:'')+
    ' · своих найдено '+p.own+
    ' · по нужному месяцу '+p.matched+
    ' · ещё не итог');
});
window.addEventListener('message',e=>{
  if(e.origin!==HOST || e.source!==frame.contentWindow || !e.data?.dhAutoMap)return;
  const m=e.data;
  if(m.type==='hello')frame.contentWindow.postMessage({dhAutoMap:true,type:'ping'},HOST);
  if(m.type==='ready'){
    state.ready=true;$('mapEmpty').classList.add('hidden');
    const z=zoneFor(state.city);
    if(z)send('view',{center:z.center,zoom:10.7});
    drawn({fit:state.orders.some(r=>good(geocoded(r)))});
    if(state.consent)geocodeMore().catch(e=>status(e.message,true));
  }
  if(m.type==='error'){$('mapEmpty').textContent=m.message||'Ошибка загрузки карты';$('mapEmpty').classList.remove('hidden');}
  if(m.type==='click'&&/^\d+$/.test(String(m.id)))showOrder(String(m.id),m.point);
  if(m.type==='clear'||m.type==='mapMove')closeOrder();
});
$('now').onclick=()=>{if(state.offset!==0)load(0);};
$('prev').onclick=()=>{if(state.offset!==-1)load(-1);};
$('refresh').onclick=()=>{
  if(state.loading)return;
  load(state.offset);
};
$('history').onclick=()=>load();
$('locate').onclick=()=>{
  if(state.loading||state.geoBusy){status('Поиск адресов уже выполняется автоматически.');return;}
  state.geoRetry=0;$('locate').hidden=true;
  geocodeMore().catch(e=>status(e.message,true));
};
$('heat').onchange=()=>{
  state.heat=$('heat').checked;
  drawn();
};
$('allow').onclick=async()=>{
  state.consent=true;
  await browser.storage.local.set({dhAutoMapConsent:true});
  $('consent').classList.add('hidden');
  if(!state.ready)frame.src=MAP_URL;
  else geocodeMore();
};
(async()=>{
  const data=await browser.storage.local.get(['dhAutoMapConsent','dhAdsGeoCache','dhAutoMapCacheV4','dhConstructorCoords']);
  state.consent=data.dhAutoMapConsent===true;
  // Current dispatcher map confirmed geocodes are reusable; legacy inaccurate
  // geocodes are deliberately not imported.
  state.cache={...Object.fromEntries(Object.entries(data.dhAutoMapCacheV4||{}).filter(([,v])=>good(v)&&v.verified===true)),
    ...(data.dhAdsGeoCache&&typeof data.dhAdsGeoCache==='object'?data.dhAdsGeoCache:{})};
  state.manual=data.dhConstructorCoords&&typeof data.dhConstructorCoords==='object'?data.dhConstructorCoords:{};
  $('consent').classList.toggle('hidden',state.consent);
  if(state.consent)frame.src=MAP_URL;
  else $('mapEmpty').textContent='Разреши определение координат, чтобы видеть свои заявки на карте.';
  await load(0);
})().catch(e=>status('Ошибка запуска: '+e.message,true));
})();
