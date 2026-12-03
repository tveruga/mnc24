/* DIR HELPER — advertising geography (own leads only).
   CRM partner filter is enforced in background. External map receives only
   numeric IDs and coordinates. Addresses are sent to Photon only with consent. */
(() => {
'use strict';
const $=id=>document.getElementById(id);
const HOST='https://tveruga.github.io',MAP_URL=HOST+'/mnc24/auto-map.html?v=ads2';
const frame=$('viewer');
const state={offset:0,orders:[],city:'',period:'',partial:false,unknown:0,consent:false,
  cache:{},manual:{},ready:false,loading:false,geoBusy:false,attempted:0,found:0,
  generation:0,selected:'',heat:true,cacheDirty:false,scanned:0,complete:false,matched:0,unknown:0,undated:0,partners:0,pages:0,totalInCRM:0,
  dateFallback:0,fromLocal:0,missingLocal:0,missingLocalForPeriod:0,noAddress:0,sourceMismatch:0,finishReason:'',sorted:false,
  filterApplied:false,defaultTotal:0,filteredTotal:0,filterCandidates:0,filterAttempted:0,
  lastScan:null,expected:{0:null,'-1':null},history:null,historyReq:'',historyLoading:false};
const n=s=>String(s??'').trim();
const norm=s=>n(s).toLowerCase().replace(/ё/g,'е').replace(/[\s,]+/g,' ');
const esc=s=>n(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;','"':'&quot;'}[c]));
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
async function requestPhoton(endpoint,params){
  state.attempted++;
  const r=await browser.runtime.sendMessage({dhMapGeocode:{endpoint,params}});
  if(!r?.ok)throw Error(r?.error||'Нет ответа геокодера');
  return Array.isArray(r.features)?r.features:[];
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
    if(i+1<requests.length)await new Promise(ok=>setTimeout(ok,1700));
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
  const root=$('audit'),data=state.lastScan;
  if(!data){
    root.firstChild?.remove();
    const span=document.createElement('span');span.textContent='Проверяю полноту выгрузки CRM…';
    root.insertBefore(span,$('copyDiag'));root.classList.remove('warn');return;
  }
  const expected=state.expected[state.offset],gap=expected!==null&&expected!==data.own;
  const incomplete=!data.complete||gap;
  const details=[
    'Скан CRM: '+(data.complete?'завершён':'НЕ ЗАВЕРШЁН'),
    'проверено '+(data.scanned||0)+' строк / '+(data.pages||0)+' стр.',
    'список по умолчанию: '+(data.defaultTotal||data.total||'?'),
    'фильтр месяца: '+(data.filterApplied?'ПРИМЕНЁН':'НЕ ПОДТВЕРЖДЁН')+
      ' (вариантов '+(data.filterCandidates||0)+')',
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
    gap?'РАСХОЖДЕНИЕ — карта неполная':'',
    state.history?.ok ? (
      'исторический отчёт CRM: '+state.history.rows+' строк'+
      (state.history.declaredTotal?' из '+state.history.declaredTotal:'')+
      ', адрес '+(state.history.hasAddress?'есть':'НЕТ')+
      ', «П» '+(state.history.hasPartner?'есть':'НЕТ')+
      ', своих адресов '+state.history.confirmedOwnAddresses
    ) : state.history?.error ? 'исторический отчёт: '+state.history.error :
      state.historyLoading?'запрашиваю исторический отчёт…':''
  ].filter(Boolean);
  for(const node of [...root.childNodes])if(node!==$('copyDiag'))node.remove();
  const span=document.createElement('span');span.textContent=details.join(' · ');
  root.insertBefore(span,$('copyDiag'));
  root.classList.toggle('warn',incomplete);
  // A mismatch is never silently presented as confirmed geography, even
  // if page count claims to be complete.
  $('total').textContent=(incomplete?'≥ ':'')+Math.max(data.own||0,state.orders.length).toLocaleString('ru-RU');
}
$('copyDiag').onclick=async()=>{
  const d=state.lastScan;
  const payload={
    version:'ADS-GEO-SCAN-v5',period:state.period,reportOwn:state.expected[state.offset],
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
  const points=state.orders.filter(r=>good(geocoded(r))).slice(0,1500).map(r=>{
    const p=geocoded(r);return{id:r.id,coords:[p.lat,p.lon],kind:'new',approximate:p.approximate===true};
  });
  send('draw',{mode:'ads',heat:state.heat,points,selected:'',nearest:[],fit,center});
}
function labelMonth(offset){
  const now=new Date(),date=new Date(now.getFullYear(),now.getMonth()+offset,1);
  return date.toLocaleDateString('ru-RU',{month:'long',year:'numeric'});
}
function streetName(row){
  return clean(streetHouse(row.address).street).replace(/^((?:г\.?\s*)?(?:красноярск|тверь|ачинск)\s*,?\s*)/i,'').trim()||'Адрес не указан';
}
function render(){
  const orders=state.orders,streetGroup=new Map();
  for(const row of orders){
    const street=streetName(row),key=norm(street);
    const g=streetGroup.get(key)||{label:street,count:0,orders:[]};
    g.count++;g.orders.push(row);streetGroup.set(key,g);
  }
  const done=orders.filter(r=>good(geocoded(r))).length;
  $('total').textContent=(state.complete?'':'≥ ')+orders.length.toLocaleString('ru-RU');
  $('located').textContent=done.toLocaleString('ru-RU')+' / '+orders.length.toLocaleString('ru-RU');
  $('streets').textContent=streetGroup.size.toLocaleString('ru-RU');
  $('month').textContent=labelMonth(state.offset);
  const groups=[...streetGroup.values()].sort((a,b)=>b.count-a.count).slice(0,12);
  const max=groups[0]?.count||1;
  $('ranking').replaceChildren();
  if(!groups.length)$('ranking').textContent='За этот месяц своих заявок не найдено.';
  for(const [i,g]of groups.entries()){
    const btn=document.createElement('button');btn.className='rank';btn.type='button';
    const name=document.createElement('span');name.className='name';name.textContent=(i+1)+'. '+g.label;
    const count=document.createElement('b');count.className='count';count.textContent=g.count;
    btn.append(name,count);
    btn.title='Заявок: '+g.count;
    btn.onclick=()=>{
      const point=g.orders.find(x=>good(geocoded(x)));
      if(point){
        showOrder(point.id);
        drawn({center:point.id});
      }else status('Адресов на этой улице пока нет на карте — продолжается поиск координат.',true);
    };
    $('ranking').append(btn);
    const bar=document.createElement('div');bar.className='track';
    const fill=document.createElement('span');fill.style.width=Math.max(2,g.count/max*100)+'%';
    bar.append(fill);$('ranking').append(bar);
  }
  const errors=[];
  if(state.partial)errors.push('не все страницы CRM проверены');
  if(state.unknown)errors.push('источник не определён у '+state.unknown+' заявок');
  const approximate=orders.filter(r=>geocoded(r)?.approximate).length;
  if(approximate)errors.push('примерных точек: '+approximate);
  $('quality').textContent=errors.length?' · '+errors.join(' · '):'';
}
function showOrder(id){
  const row=state.orders.find(r=>r.id===String(id));if(!row)return;
  const root=$('details');root.replaceChildren();
  const strong=document.createElement('b');strong.textContent='Своя заявка №'+row.id;root.append(strong);
  const para=document.createElement('div');para.textContent=row.address;root.append(para);
  const date=document.createElement('div');date.textContent=row.date+' · '+row.status;root.append(date);
  const pos=geocoded(row);
  if(pos?.approximate){const w=document.createElement('p');w.textContent='≈ Точка определена только по улице';root.append(w);}
  const url=document.createElement('a');url.href='https://mnc-lead-centre.ru/admin/domain/customer-request/update?id='+encodeURIComponent(row.id);
  url.textContent='Открыть заявку в CRM';url.rel='noopener noreferrer';url.target='_blank';root.append(url);
}
async function geocodeMore(){
  if(!state.consent||state.geoBusy||!state.orders.length)return;
  const generation=state.generation;state.geoBusy=true;
  const unique=new Map();
  for(const row of state.orders)if(n(row.address))unique.set(addressKey(row),row);
  let count=0,misses=0;
  try{
    for(const [key,row]of unique){
      if(generation!==state.generation)break;
      const cached=state.cache[key];
      if(good(state.manual[key])||(cached&&Date.now()-cached.at<(cached.miss?3*3600e3:90*864e5)))continue;
      if(count>=15)break;
      status('Определяю адреса: '+(count+1)+'/15 · уже на карте '+state.orders.filter(x=>good(geocoded(x))).length+' заявок');
      try{
        const candidate=await geocodeOne(row);
        if(generation!==state.generation)break;
        state.cache[key]=candidate;
        if(candidate.miss)misses++;
        count++;
        await browser.storage.local.set({dhAdsGeoCache:state.cache});
        render();drawn();
      }catch(e){status('Поиск координат приостановлен: '+(e.message||e)+'. Можно повторить кнопкой «Обновить».',true);break;}
      if(count<15)await new Promise(ok=>setTimeout(ok,1900));
    }
    if(generation===state.generation){
      const found=state.orders.filter(x=>good(geocoded(x))).length;
      if(!count)status('Заявок на карте: '+found+'. Все доступные адреса уже проверены.');
      else status('Заявок на карте: '+found+'. Добавлено/проверено адресов: '+count+(misses?' · не определено: '+misses:'')+'.');
    }
  }finally{
    state.geoBusy=false;
    if(generation!==state.generation && state.consent && state.ready)
      Promise.resolve().then(()=>geocodeMore()).catch(e=>status(e.message,true));
  }
}
// Read the report for the *same* month, not the live 37-row queue.
// Parent runs the existing authenticated CRM report loader. The iframe can
// only receive rows explicitly marked as own and containing valid addresses.
// Customer phones/names are never included in the report bridge.
const CRM_ORIGIN='https://mnc-lead-centre.ru';
function probeHistory(){
  if(state.historyLoading||state.loading||state.lastScan?.complete)return;
  state.historyLoading=true;
  const requestId=String(Date.now())+'-'+String(state.generation);
  state.historyReq=requestId;
  audit();
  try{
    window.parent.postMessage({
      dhAdsHistoryProbe:'inspect',offset:state.offset,
      period:state.period,requestId
    },CRM_ORIGIN);
  }catch(e){state.historyLoading=false;state.history={ok:false,error:'Не удалось открыть месячный отчёт'};audit();}
}
window.addEventListener('message',e=>{
  if(e.source!==window.parent||e.origin!==CRM_ORIGIN||
     e.data?.dhAdsHistoryProbe!=='result')return;
  const m=e.data;
  if(m.requestId!==state.historyReq||m.period!==state.period||
     m.offset!==state.offset)return;
  state.historyLoading=false;
  state.history={
    ok:m.ok===true,rows:m.rows||0,declaredTotal:m.declaredTotal||null,
    partial:m.partial===true,hasAddress:m.hasAddress===true,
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
        city:state.city,date:'Отчёт CRM за '+state.period,status:''
      });
    }
    const before=state.orders.length;
    state.orders=[...map.values()];
    render();drawn({fit:false});
    if(state.consent && state.ready && !state.geoBusy && state.orders.length>before)
      geocodeMore().catch(err=>status(err.message,true));
  }
  audit();
});
async function load(offset=state.offset){
  state.offset=offset;state.generation++;const generation=state.generation;
  const moment=new Date(),date=new Date(moment.getFullYear(),moment.getMonth()+offset,1);
  state.period=date.getFullYear()+'-'+String(date.getMonth()+1).padStart(2,'0');
  $('now').classList.toggle('selected',offset===0);
  $('prev').classList.toggle('selected',offset===-1);
  const b=$('refresh');b.disabled=true;state.loading=true;
  state.orders=[];state.selected='';state.complete=false;state.lastScan=null;
  state.history=null;state.historyReq='';state.historyLoading=false;
  render();audit();drawn({fit:false});
  status('Собираю СВОИ заявки за '+labelMonth(offset)+' из CRM. Проверяю страницы…');
  try{
    const data=await browser.runtime.sendMessage({dhAdsMap:'orders',offset});
    if(generation!==state.generation)return;
    if(!data?.ok)throw Error(data?.err||'Не удалось получить заявки CRM');
    state.orders=(data.orders||[]).filter(r=>r&&/^\d+$/.test(String(r.id)));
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
    if(state.consent && state.ready)geocodeMore().catch(e=>status(e.message,true));

  }catch(e){if(generation===state.generation)status('Ошибка CRM: '+(e.message||e),true);}
  finally{if(generation===state.generation){b.disabled=false;state.loading=false;
    if(state.lastScan&&!state.lastScan.complete)probeHistory();}}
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
  if(m.type==='click'&&/^\d+$/.test(String(m.id)))showOrder(String(m.id));
});
$('now').onclick=()=>{if(state.offset!==0)load(0);};
$('prev').onclick=()=>{if(state.offset!==-1)load(-1);};
$('refresh').onclick=()=>{
  if(state.loading)return;
  load(state.offset);
};
$('history').onclick=()=>probeHistory();
$('locate').onclick=()=>{
  if(state.loading||state.geoBusy){status('Поиск уже выполняется — дождись завершения текущей партии.');return;}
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