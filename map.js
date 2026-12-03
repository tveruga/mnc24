/* DIR HELPER — карта диспетчера. Все данные заказов остаются локально.
   Координаты определяются Geoapify только после явного согласия пользователя. */
(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const scene=$('scene'), tiles=$('tiles'), pins=$('pins'), paths=$('paths');
  const state={
    city:'',key:'',consent:false,raw:[],mapped:[],cache:{},center:[56.0106,92.8526],
    zoom:12,selected:'',ready:false,busy:false,tileEls:new Map(),markerEls:new Map(),
    partial:false,checkedAt:0,scanned:0,misses:0,geocoded:0,error:''
  };
  const n=s=>String(s||'').trim();
  const esc=s=>n(s).replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;','"':'&quot;'}[ch]));
  const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));
  const EARTH=6371, PI=Math.PI, TILE=256;
  const deg=x=>x*PI/180, rad=x=>x*180/PI;
  const keyOf=s=>n(s).toLowerCase().replace(/ё/g,'е').replace(/[\s,]+/g,' ').trim();
  const validPoint=p=>p&&Number.isFinite(p.lat)&&Number.isFinite(p.lon)&&Math.abs(p.lat)<=85&&Math.abs(p.lon)<=180;
  const showNote=(text)=>{$('notice').textContent=text||'';$('notice').classList.toggle('show',!!text);};
  const webm=lat=>Math.log(Math.tan(PI/4+deg(clamp(lat,-85.05,85.05))/2));
  function project(lat,lon,z){const scale=TILE*2**z;return [(lon+180)/360*scale,(1-webm(lat)/PI)/2*scale];}
  function unproject(x,y,z){const scale=TILE*2**z;return [rad(2*Math.atan(Math.exp((1-2*y/scale)*PI))-PI/2),x/scale*360-180];}
  function distance(a,b){const dLat=deg(b.lat-a.lat),dLon=deg(b.lon-a.lon),la=deg(a.lat),lb=deg(b.lat);
    return 2*EARTH*Math.asin(Math.min(1,Math.sqrt(Math.sin(dLat/2)**2+Math.cos(la)*Math.cos(lb)*Math.sin(dLon/2)**2)));}
  function kind(s){const t=n(s).toLowerCase().replace(/ё/g,'е');return /^в (пути|работе)/.test(t)?'master':'new';}
  function activeOrder(row){return row.kind==='master'&&n(row.master);}
  function anchors(){
    const map=new Map();
    for(const r of state.mapped.filter(activeOrder)){
      const k=keyOf(r.master),old=map.get(k);
      const priority=x=>/^в работе/i.test(x.status)?2:1;
      if(!old||priority(r)>priority(old))map.set(k,r);
    }
    return [...map.values()];
  }
  function nearest(job){
    if(!validPoint(job))return [];
    return anchors().filter(validPoint).map(r=>({order:r,km:distance(job,r)})).sort((a,b)=>a.km-b.km);
  }
  function addrQuery(address){
    const a=n(address),city=n(state.city);
    return [city&&!keyOf(a).includes(keyOf(city))?city:'',a,'Россия'].filter(Boolean).join(', ');
  }
  function cacheKey(address){return keyOf(addrQuery(address));}
  function dataCoords(r){const c=state.cache[cacheKey(r.address)];return c&&validPoint(c)&&Date.now()-c.at<90*864e5?c:null;}
  function mapOrder(r){const c=dataCoords(r);return c?{...r,lat:c.lat,lon:c.lon,precision:c.precision||'approximate'}:{...r};}
  function title(r){return (r.kind==='new'?'Новая':'Мастер: '+r.master)+' — №'+r.id;}
  function crmUrl(id){return 'https://mnc-lead-centre.ru/admin/domain/customer-request/update?id='+encodeURIComponent(id);}
  function mapExtUrl(address){return 'https://yandex.ru/maps/?text='+encodeURIComponent(addrQuery(address));}
  function el(tag,cls,content){const x=document.createElement(tag);if(cls)x.className=cls;if(content!=null)x.textContent=content;return x;}
  function renderTileBase(){
    if(!state.key||!state.consent){tiles.replaceChildren();state.tileEls.clear();return;}
    const r=scene.getBoundingClientRect();if(!r.width||!r.height)return;
    const c=project(state.center[0],state.center[1],state.zoom);
    const left=Math.floor((c[0]-r.width/2)/TILE),right=Math.floor((c[0]+r.width/2)/TILE);
    const top=Math.floor((c[1]-r.height/2)/TILE),bottom=Math.floor((c[1]+r.height/2)/TILE);
    const count=2**state.zoom;
    const visible=new Set();
    for(let x=left-1;x<=right+1;x++)for(let y=top-1;y<=bottom+1;y++){
      if(y<0||y>=count)continue;
      const xx=((x%count)+count)%count;
      const k=state.zoom+'/'+xx+'/'+y;visible.add(k);
      let img=state.tileEls.get(k);
      if(!img){
        img=document.createElement('img');img.draggable=false;img.alt='';
        img.src='https://maps.geoapify.com/v1/tile/osm-carto/'+k+'.png?apiKey='+encodeURIComponent(state.key);
        tiles.appendChild(img);state.tileEls.set(k,img);
      }
      img.style.left=(x*TILE-(c[0]-r.width/2))+'px';
      img.style.top=(y*TILE-(c[1]-r.height/2))+'px';
    }
    for(const [k,img] of state.tileEls){if(!visible.has(k)){img.remove();state.tileEls.delete(k);}}
  }
  function pxOf(r){
    const rect=scene.getBoundingClientRect(),c=project(state.center[0],state.center[1],state.zoom);
    const p=project(r.lat,r.lon,state.zoom);return [p[0]-c[0]+rect.width/2,p[1]-c[1]+rect.height/2];
  }
  function markerStyle(b,r){
    const [x,y]=pxOf(r);
    b.style.left=x+'px';b.style.top=y+'px';
    b.style.display=(x < -40||y < -40||x > scene.clientWidth+40||y > scene.clientHeight+40)?'none':'flex';
    b.classList.toggle('selected',r.id===state.selected);
  }
  function markers(){
    const wanted=new Set(state.mapped.filter(validPoint).map(x=>x.id));
    for(const [id,p] of state.markerEls)if(!wanted.has(id)){p.remove();state.markerEls.delete(id);}
    for(const r of state.mapped.filter(validPoint)){
      let b=state.markerEls.get(r.id);
      if(!b){
        b=el('button','pin '+r.kind,r.kind==='new'?'📍':'🔧');b.title=title(r);
        b.dataset.id=r.id;b.type='button';
        b.onclick=ev=>{ev.stopPropagation();if(r.kind==='new')selectJob(r.id);else showMaster(r.id);};
        pins.appendChild(b);state.markerEls.set(r.id,b);
      }
      markerStyle(b,r);
    }
  }
  function renderLines(){
    paths.replaceChildren();
    const s=state.mapped.find(r=>r.id===state.selected);
    if(!s||!validPoint(s))return;
    const [x1,y1]=pxOf(s);
    for(const [i,item] of nearest(s).slice(0,3).entries()){
      const [x2,y2]=pxOf(item.order);
      const line=document.createElementNS('http://www.w3.org/2000/svg','line');
      for(const [name,v] of Object.entries({x1,y1,x2,y2,'stroke-width':i===0?3:2,stroke:i===0?'#b45309':'#64748b','stroke-dasharray':i===0?'':'6 5',opacity:.85}))line.setAttribute(name,String(v));
      paths.appendChild(line);
    }
  }
  function renderMap(){
    if(!state.key||!state.consent||!state.mapped.some(validPoint)){
      $('empty').classList.remove('hidden');
      $('empty').textContent=!state.key?'Укажи город и ключ Geoapify в настройках карты.':!state.consent?'Подтверди передачу адресов в настройках.':'Нет заявок с определёнными координатами.';
      tiles.replaceChildren();pins.replaceChildren();paths.replaceChildren();state.tileEls.clear();state.markerEls.clear();return;
    }
    $('empty').classList.add('hidden');
    renderTileBase();markers();renderLines();
  }
  function fit(){
    const points=state.mapped.filter(validPoint);if(!points.length){renderMap();return;}
    const minLat=Math.min(...points.map(x=>x.lat)),maxLat=Math.max(...points.map(x=>x.lat));
    const minLon=Math.min(...points.map(x=>x.lon)),maxLon=Math.max(...points.map(x=>x.lon));
    state.center=[(minLat+maxLat)/2,(minLon+maxLon)/2];
    for(let z=16;z>=4;z--){
      const a=project(maxLat,minLon,z),b=project(minLat,maxLon,z);
      if(Math.abs(a[0]-b[0])<scene.clientWidth*.83&&Math.abs(a[1]-b[1])<scene.clientHeight*.82){state.zoom=z;break;}
      if(z===4)state.zoom=4;
    }
    renderMap();
  }
  function focus(r){
    if(!validPoint(r))return;
    state.center=[r.lat,r.lon];state.zoom=Math.max(state.zoom,13);renderMap();
  }
  const formatKm=km=>km<1?Math.round(km*1000)+' м':(km<10?km.toFixed(1):Math.round(km))+' км';
  function renderLists(){
    const nw=state.raw.filter(r=>r.kind==='new'),mst=state.raw.filter(activeOrder);
    $('nnew').textContent=nw.length;$('nmaster').textContent=new Set(mst.map(x=>keyOf(x.master))).size;
    $('counts').textContent='Новых: '+nw.length+' · активных заявок мастеров: '+mst.length+' · с координатами: '+state.mapped.filter(validPoint).length;
    $('updated').textContent=state.checkedAt?'CRM проверена: '+new Date(state.checkedAt).toLocaleTimeString('ru-RU',{hour:'2-digit',minute:'2-digit'}):'';
    const listNew=$('newList');listNew.replaceChildren();
    for(const r of nw){
      const b=el('button','order'+(r.id===state.selected?' selected':''));b.type='button';
      b.innerHTML='<span class="line"><span>№'+esc(r.id)+'</span><span class="tag">'+esc(r.status)+'</span></span><div class="addr">'+esc(r.address||'Адрес не указан')+'</div><div class="sub">'+esc(r.type)+' · '+esc(r.time)+(validPoint(state.mapped.find(x=>x.id===r.id))?'':' · ⚠ нет точки')+'</div>';
      b.onclick=()=>selectJob(r.id);listNew.appendChild(b);
    }
    if(!nw.length)listNew.appendChild(el('div','empty-list','Новых заявок пока нет.'));
    const listMs=$('masterList');listMs.replaceChildren();
    for(const r of anchors()){
      const b=el('button','order');b.type='button';
      b.innerHTML='<span class="line"><span>'+esc(r.master)+'</span><span class="tag master">'+esc(r.status)+'</span></span><div class="addr">№'+esc(r.id)+' · '+esc(r.address||'Адрес не указан')+'</div>';
      b.onclick=()=>showMaster(r.id);listMs.appendChild(b);
    }
    if(!listMs.children.length)listMs.appendChild(el('div','empty-list','Нет назначенных заявок со статусами «В пути» и «В работе».'));
    if(state.partial)showNote('Проверено '+state.scanned+' заявок на '+12+' страницах. Старые активные заказы вне этих страниц могут не попасть на карту.');
  }
  function selectJob(id){
    state.selected=String(id);const job=state.mapped.find(r=>r.id===state.selected);
    renderLists();renderMap();
    if(!job)return;
    const panel=$('details');panel.replaceChildren();
    const header=el('h3','', 'Новая заявка №'+job.id);
    panel.append(header,el('div','',job.address||'Адрес не указан'));
    const actions=el('div','pc-actions');actions.style.margin='9px 0';
    const link=el('a','','Открыть заявку в CRM');link.href=crmUrl(job.id);link.target='_blank';link.rel='noopener noreferrer';actions.appendChild(link);
    const external=el('a','','  · Посмотреть в Яндекс.Картах');external.href=mapExtUrl(job.address);external.target='_blank';external.rel='noopener noreferrer';actions.appendChild(external);
    panel.append(actions);
    if(!validPoint(job)){panel.appendChild(el('div','', 'Не удалось определить точку заявки. Проверь адрес и геокодирование.'));return;}
    const nearby=nearest(job);
    if(!nearby.length){panel.appendChild(el('div','','Нет мастеров с определённым адресом активного заказа.'));focus(job);return;}
    panel.appendChild(el('div','', 'Ближайшие по прямой (не время в пути):'));
    for(const [i,item] of nearby.slice(0,6).entries()){
      const div=el('div','near');
      const left=el('div');
      const title=el('strong','', (i+1)+'. '+item.order.master);
      const sub=el('small','', '№'+item.order.id+' · '+item.order.status+' · '+item.order.address+(item.order.precision!=='exact'?' · адрес приблизительный':''));
      left.append(title,sub);div.append(left,el('b','',formatKm(item.km)));panel.append(div);
    }
    focus(job);
  }
  function showMaster(id){
    const job=state.mapped.find(r=>r.id===String(id));if(!job)return;
    state.selected='';renderLists();renderMap();focus(job);
    const panel=$('details');panel.replaceChildren();
    panel.append(el('h3','',job.master),el('div','',job.status+' · заявка №'+job.id),el('div','',job.address));
    const hint=el('div','', 'Это адрес заказа в CRM, а не текущая GPS-позиция мастера.');hint.style.marginTop='8px';panel.append(hint);
    const link=el('a','', 'Открыть заказ в CRM');link.href=crmUrl(job.id);link.target='_blank';link.rel='noopener noreferrer';panel.append(link);
  }
  async function geocode(address){
    const query=addrQuery(address);
    const params=new URLSearchParams({text:query,format:'json',limit:'1',lang:'ru',filter:'countrycode:ru',apiKey:state.key});
    const response=await fetch('https://api.geoapify.com/v1/geocode/search?'+params.toString());
    if(!response.ok)throw new Error('Геокодер Geoapify ответил '+response.status+'. Проверь ключ и лимиты.');
    const data=await response.json(),r=(data.results||[])[0];
    if(!r||!Number.isFinite(r.lat)||!Number.isFinite(r.lon))return {miss:true};
    // Центры регионов и городов не выдаём за точку на улице.
    if(/^(country|state|county|city|suburb|postcode)$/i.test(r.result_type||''))return {miss:true};
    const confidence=r.rank&&Number(r.rank.confidence);
    if(Number.isFinite(confidence)&&confidence<.55)return {miss:true};
    return {lat:r.lat,lon:r.lon,precision:r.result_type==='building'?'exact':'approximate'};
  }
  async function updatePoints(){
    if(!state.key||!state.consent){
      state.mapped=state.raw.map(mapOrder);renderLists();renderMap();return;
    }
    const raw=state.raw.filter(r=>n(r.address));const toGeo=[...new Set(raw.map(r=>cacheKey(r.address)))];
    let made=0, failed=0, limit=30;
    for(const k of toGeo){
      const cached=state.cache[k];
      if(cached && (Date.now()-cached.at < (cached.miss?24*3600e3:90*864e5)))continue;
      if(made>=limit)break;
      const order=raw.find(r=>cacheKey(r.address)===k);
      try{
        const res=await geocode(order.address);
        state.cache[k]={...res,at:Date.now()};made++;
      }catch(e){failed++;state.error=e.message;break;}
    }
    const entries=Object.entries(state.cache).sort((a,b)=>b[1].at-a[1].at).slice(0,550);
    state.cache=Object.fromEntries(entries);
    await browser.storage.local.set({dhMapGeoCache:state.cache});
    state.mapped=state.raw.map(mapOrder);
    state.geocoded=state.mapped.filter(validPoint).length;
    state.misses=state.raw.filter(x=>x.address&&!validPoint(state.mapped.find(y=>y.id===x.id))).length;
    renderLists();fit();
    const extra=toGeo.length>limit&&made>=limit?' Необработанные адреса будут проверены при следующем обновлении.':'';
    if(state.error)showNote(state.error+'.'+extra);
    else if(state.misses)showNote('Без координат: '+state.misses+' заявок (нет адреса или геокодер не определил дом).'+extra);
    else if(!state.partial)showNote('');
  }
  async function fetchOrders(){
    if(state.busy)return;state.busy=true;state.error='';const btn=$('refresh');btn.disabled=true;btn.textContent='⏳ Загружаю…';
    try{
      const data=await browser.runtime.sendMessage({dhDispatchMap:'orders'});
      if(!data||!data.ok)throw new Error(data&&data.err||'Нет ответа расширения');
      state.raw=(data.orders||[]).filter(r=>r.id&&(/^\d+$/.test(r.id))&&['new','master'].includes(r.kind));
      state.checkedAt=data.checkedAt||Date.now();state.partial=!!data.partial;state.scanned=data.scanned||0;
      state.mapped=state.raw.map(mapOrder);renderLists();
      await updatePoints();
    }catch(e){showNote('Не удалось получить заявки из CRM: '+(e.message||e)+'. Проверь авторизацию на сайте.');}
    finally{state.busy=false;btn.disabled=false;btn.textContent='↻ Обновить заявки';}
  }
  async function settings(){
    const data=await browser.storage.local.get(['dhMapCity','dhMapKey','dhMapConsent','dhMapGeoCache']);
    state.city=n(data.dhMapCity);state.key=n(data.dhMapKey);state.consent=data.dhMapConsent===true;
    state.cache=data.dhMapGeoCache&&typeof data.dhMapGeoCache==='object'?data.dhMapGeoCache:{};
    $('city').value=state.city;$('apiKey').value=state.key;$('consent').checked=state.consent;
    $('config').classList.toggle('open',!state.key||!state.city||!state.consent);
    renderMap();
  }
  $('save').onclick=async()=>{
    const city=n($('city').value),key=n($('apiKey').value),consent=$('consent').checked;
    if(!city||!key){showNote('Заполни город и API-ключ Geoapify.');return;}
    if(!consent){showNote('Для определения координат нужно согласие на передачу адресов.');return;}
    const oldCity=state.city,oldKey=state.key;state.city=city;state.key=key;state.consent=true;
    if(oldCity!==city||oldKey!==key)state.cache={};
    await browser.storage.local.set({dhMapCity:city,dhMapKey:key,dhMapConsent:true,dhMapGeoCache:state.cache});
    $('config').classList.remove('open');showNote('');await fetchOrders();
  };
  $('settings').onclick=()=>$('config').classList.toggle('open');
  $('refresh').onclick=fetchOrders;
  $('fit').onclick=fit;
  const zoomBy=dir=>{
    const z=clamp(state.zoom+dir,4,18);if(z!==state.zoom){state.zoom=z;renderMap();}
  };
  $('zoomIn').onclick=()=>zoomBy(1);$('zoomOut').onclick=()=>zoomBy(-1);
  scene.addEventListener('wheel',e=>{
    if(!state.key)return;e.preventDefault();
    const z=clamp(state.zoom+(e.deltaY<0?1:-1),4,18);if(z===state.zoom)return;
    const rect=scene.getBoundingClientRect(),rx=e.clientX-rect.left-rect.width/2,ry=e.clientY-rect.top-rect.height/2;
    const c=project(...state.center,state.zoom),geo=unproject(c[0]+rx,c[1]+ry,state.zoom);
    const atNew=project(...geo,z);state.zoom=z;state.center=unproject(atNew[0]-rx,atNew[1]-ry,z);renderMap();
  },{passive:false});
  let drag=null;
  scene.addEventListener('pointerdown',e=>{
    if(e.button!==0||e.target.closest('button,a'))return;
    drag={x:e.clientX,y:e.clientY,center:[...state.center]};scene.setPointerCapture(e.pointerId);scene.classList.add('dragging');
  });
  scene.addEventListener('pointermove',e=>{
    if(!drag)return;
    const original=project(...drag.center,state.zoom);
    state.center=unproject(original[0]-(e.clientX-drag.x),original[1]-(e.clientY-drag.y),state.zoom);
    renderMap();
  });
  const dragEnd=()=>{drag=null;scene.classList.remove('dragging');};
  scene.addEventListener('pointerup',dragEnd);scene.addEventListener('pointercancel',dragEnd);
  scene.addEventListener('dblclick',e=>{if(!e.target.closest('button'))zoomBy(1);});
  scene.addEventListener('keydown',e=>{if(e.key==='+'||e.key==='=')zoomBy(1);if(e.key==='-')zoomBy(-1);});
  const ro=new ResizeObserver(()=>renderMap());ro.observe(scene);
  let autoTicker=null;
  function auto(){clearInterval(autoTicker);if($('auto').checked)autoTicker=setInterval(()=>{if(!document.hidden)fetchOrders();},180000);}
  $('auto').onchange=auto;auto();
  settings().then(fetchOrders).catch(e=>showNote('Ошибка настройки карты: '+e.message));
})();