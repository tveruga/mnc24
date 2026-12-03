/* DIR HELPER — automatic map with OpenFreeMap and Photon.
   No key, manual import or manual coordinates. Addresses are sent to Photon
   only after the user explicitly consents. No customer names or phone numbers. */
(() => {
  'use strict';
  const $=id=>document.getElementById(id);
  const HOST='https://tveruga.github.io';
  const MAP_URL=HOST+'/mnc24/auto-map.html?v=6';
  const frame=$('autoFrame');
  const state={
    orders:[],city:'',selected:'',consent:false,ready:false,hello:false,
    busy:false,geoBusy:false,cache:{},manual:{},checkedAt:0,partial:false,
    markerCount:0,attempted:0,progress:'',geocodeError:'',viewCity:'',picking:''
  };
  const n=s=>String(s??'').trim();
  const norm=s=>n(s).toLowerCase().replace(/ё/g,'е').replace(/[\s,]+/g,' ');
  const esc=s=>n(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;','"':'&quot;'}[c]));
  const keyOf=r=>norm(addressQuery(r));
  const CACHE_KEY='dhAutoMapCacheV4';
  const CITY_ZONES=[
    {re:/красноярск/i,center:[56.012,92.872],zoom:10.65,bbox:[92.15,55.55,94.08,56.6]},
    {re:/ачинск/i,center:[56.269,90.495],zoom:11,bbox:[90.2,56.10,90.83,56.48]},
    {re:/тверь/i,center:[56.859,35.917],zoom:11,bbox:[35.42,56.60,36.42,57.08]}
  ];
  const zoneFor=city=>CITY_ZONES.find(z=>z.re.test(n(city)))||null;
  const toLatin=v=>norm(v).replace(/[а-яё]/g,c=>({
    а:'a',б:'b',в:'v',г:'g',д:'d',е:'e',ё:'e',ж:'zh',з:'z',и:'i',й:'y',
    к:'k',л:'l',м:'m',н:'n',о:'o',п:'p',р:'r',с:'s',т:'t',у:'u',ф:'f',
    х:'kh',ц:'ts',ч:'ch',ш:'sh',щ:'shch',ъ:'',ы:'y',ь:'',э:'e',ю:'yu',я:'ya'
  })[c]||c);
  function cleanAddress(value){
    return n(value).replace(/[★*]+/g,' ')
      .replace(/(?:,\s*|\s+)(?:квартира|кв\.)\s*№?\s*\d+[а-яa-z]?\s*$/i,'')
      .replace(/\s*,\s*,+/g,', ').replace(/\s+/g,' ').replace(/[,\s]+$/,'');
  }
  function streetAndHouse(value){
    const address=cleanAddress(value);
    const m=address.match(/(?:,\s*|\s+)(\d{1,4}[а-яa-z]?(?:\/\d+[а-яa-z]?)?(?:\s*(?:к(?:орп)?\.?|корпус|стр(?:оение)?\.?)\s*\d+[а-яa-z]?)?)$/i);
    return {street:m?address.slice(0,m.index).replace(/[,\s]+$/,''):address,house:m?m[1]:''};
  }
  const STREET_STOP=new Set([
    'ulitsa','ul','prospekt','pr','proezd','pereulok','per','bulvar','shosse',
    'naberezhnaya','mikrorayon','mk','doroga','tupik','street','st','ave',
    'avenue','road','lane','drive','blvd'
  ]);
  function streetTokens(value){
    return toLatin(value).replace(/[^a-z0-9]+/g,' ').split(/\s+/)
      .filter(x=>x&&x.length>1&&!STREET_STOP.has(x));
  }
  function streetType(value){
    const v=' '+toLatin(value).replace(/[^a-z0-9]+/g,' ')+' ';
    if(/\s(?:prospekt|avenue|ave)\s/.test(v))return 'avenue';
    if(/\s(?:ulitsa|street|st)\s/.test(v))return 'street';
    if(/\s(?:proezd|drive)\s/.test(v))return 'drive';
    if(/\s(?:pereulok|lane)\s/.test(v))return 'lane';
    if(/\s(?:shosse|road)\s/.test(v))return 'road';
    if(/\s(?:bulvar|blvd)\s/.test(v))return 'boulevard';
    return '';
  }
  function houseKey(value){
    return toLatin(value).replace(/[^a-z0-9/]/g,'')
      .replace(/korpus|korp|k(?=\d)/g,'k')
      .replace(/stroenie|str/g,'s');
  }
  function setCityView(){
    if(!state.ready||!n(state.city))return;
    const cityKey=norm(state.city);
    if(state.viewCity===cityKey)return;
    const z=zoneFor(state.city);
    if(z){send('view',{center:z.center,zoom:z.zoom});state.viewCity=cityKey;}
  }
  const good=p=>p&&Number.isFinite(p.lat)&&Number.isFinite(p.lon)&&Math.abs(p.lat)<=85&&Math.abs(p.lon)<=180;
  const note=s=>{$('notice').textContent=s;$('notice').classList.toggle('show',!!s);};
  const mapMsg=s=>{$('mapMsg').textContent=s||'';$('mapMsg').classList.toggle('hidden',!s);};
  const make=(tag,cls,label)=>{const a=document.createElement(tag);if(cls)a.className=cls;if(label!=null)a.textContent=label;return a;};
  const link=(box,url,label)=>{const a=make('a','',label);a.href=url;a.rel='noopener noreferrer';a.target='_blank';box.append(a);};
  function addressQuery(r){
    const address=n(r.address),city=n(r.city||state.city);
    return [city&&!norm(address).includes(norm(city))?city:'',address,'Россия'].filter(Boolean).join(', ');
  }
  function coords(r){
    if(!r)return null;
    const k=keyOf(r),manual=state.manual[k],cached=state.cache[k];
    if(good(manual))return manual;
    if(good(cached)&&cached.verified===true&&Date.now()-cached.at<90*864e5)return cached;
    return null;
  }
  function rowsOfMasters(){
    const m=new Map();
    for(const r of state.orders.filter(x=>x.kind==='master'&&n(x.master))){
      const id=norm(r.master),prev=m.get(id);
      if(!prev||(/^в работе/i.test(r.status)&&!/^в работе/i.test(prev.status)))m.set(id,r);
    }
    return [...m.values()];
  }
  const radians=x=>x*Math.PI/180;
  const distance=(a,b)=>{
    const x=radians(b.lat-a.lat),y=radians(b.lon-a.lon);
    return 12742*Math.asin(Math.min(1,Math.sqrt(Math.sin(x/2)**2+Math.cos(radians(a.lat))*Math.cos(radians(b.lat))*Math.sin(y/2)**2)));
  };
  const fmtKm=x=>x<1?Math.round(x*1000)+' м':x<10?x.toFixed(1)+' км':Math.round(x)+' км';
  function nearest(job){
    const c=coords(job);
    return c?rowsOfMasters().map(r=>({r,c:coords(r)})).filter(x=>good(x.c)).map(x=>({...x,km:distance(c,x.c)})).sort((a,b)=>a.km-b.km):[];
  }
  function send(type,data={}){
    if(state.ready&&frame.contentWindow)frame.contentWindow.postMessage({dhAutoMap:true,type,...data},HOST);
  }
  function draw({fit=false,center='',focus=true}={}){
    if(!state.ready)return;
    const pts=state.orders.filter(r=>good(coords(r))).slice(0,250).map(r=>{
      const c=coords(r);return {
        id:String(r.id),coords:[c.lat,c.lon],kind:r.kind,approximate:c.approximate===true,
        // Only the assigned master's name goes to the map frame for a label.
        // Never send the client's name, phone or job address to map viewer.
        name:r.kind==='master'?n(r.master).replace(/[\u0000-\u001f\u007f]+/g,' ').slice(0,64):''
      };
    });
    state.markerCount=pts.length;
    const selected=state.orders.find(r=>r.id===state.selected);
    send('draw',{points:pts,selected:state.selected,
      // Only a manually selected NEW job connects to nearby master orders.
      nearest:selected?.kind==='new'?nearest(selected).slice(0,3).map(x=>x.r.id):[],
      fit,center,focus});
  }
  function render(){
    const waiting=state.orders.filter(r=>r.kind==='new'),work=rowsOfMasters();
    const known=state.orders.filter(r=>good(coords(r))).length;
    const approx=state.orders.filter(r=>coords(r)?.approximate===true).length;
    $('counts').textContent='Ожидают сегодня: '+waiting.length+' · мастеров на заказах: '+work.length+
      ' · меток: '+known+'/'+state.orders.length+(approx?' (≈ улица: '+approx+')':'')+
      (state.city?' · город: '+state.city:' · город из адресов')+
      (state.geoBusy?' · '+(state.progress||'определяю адреса…'):'');
    $('nnew').textContent=String(waiting.length);$('nmaster').textContent=String(work.length);
    $('updated').textContent=state.checkedAt?'CRM проверена: '+new Date(state.checkedAt).toLocaleTimeString('ru-RU',{hour:'2-digit',minute:'2-digit'}):'';
    for(const [id,rows]of [['newList',waiting],['masterList',work]]){
      const root=$(id);root.replaceChildren();
      for(const row of rows){
        const b=make('button','order'+(row.id===state.selected?' selected':''));
        b.type='button';
        b.innerHTML='<span class="line"><span>№'+esc(row.id)+'</span><span class="tag '+(row.kind==='master'?'master':'')+'">'+esc(row.status)+'</span></span>'+
          '<div class="addr">'+esc(row.kind==='master'?row.master+' · '+row.address:row.address||'Адрес не указан')+'</div>'+
          '<div class="sub">'+esc(row.time||'')+' · '+(good(state.manual[keyOf(row)])?'✓ вручную':coords(row)?(coords(row).approximate?'≈ улица':'✓ дом'):!n(row.address)?'⚠ нет адреса':state.cache[keyOf(row)]?.miss?'⚠ не найдено':state.geoBusy?'⌕ определяю':'⌕ ожидает поиска')+'</div>';
        b.onclick=()=>row.id===state.selected?clearSelection():select(row.id);
        root.append(b);
      }
      if(!rows.length)root.append(make('div','empty-list',id==='newList'?'Сегодня ожидающих заявок нет.':'Нет активных заказов мастеров.'));
    }
  }
  function clearSelection(){
    if(!state.selected)return;
    state.selected='';
    render();
    draw({focus:false});
    const area=$('details');area.replaceChildren();
    area.append(make('h3','','Выбери новую заявку'));
    area.append(make('p','','Пунктир к ближайшим мастерам появится после нажатия на ожидающую заявку.'));
  }
  function select(id,focus=true){
    const r=state.orders.find(x=>x.id===String(id));if(!r)return;
    if(state.picking&&state.picking!==String(id)){
      state.picking='';send('pick',{enabled:false});
    }
    state.selected=String(id);render();draw(focus?{center:r.id}:{});
    const area=$('details');area.replaceChildren();
    area.append(make('h3','',(r.kind==='new'?'Ожидающая заявка №':'Заказ мастера №')+r.id));
    area.append(make('p','',r.address||'Адрес не указан'));
    if(r.kind==='master')area.append(make('p','',r.master+' · '+r.status));
    const links=make('div');links.style.margin='7px 0';
    link(links,'https://mnc-lead-centre.ru/admin/domain/customer-request/update?id='+encodeURIComponent(r.id),'Открыть заявку в CRM');
    links.append(make('span','',' · '));
    link(links,'https://yandex.ru/maps/?text='+encodeURIComponent(addressQuery(r)),'Открыть адрес в Яндекс Картах');
    area.append(links);
    const pos=coords(r);
    if(!pos){
      area.append(make('div','warning','Координаты не найдены. Проверь адрес заявки — сервис может не знать этот дом.'));
      const retry=make('button','','↻ Повторить поиск адреса');retry.type='button';
      retry.style.margin='7px 0';
      retry.onclick=async()=>{
        delete state.cache[keyOf(r)];
        await browser.storage.local.set({[CACHE_KEY]:state.cache});
        if(state.geoBusy)note('Поиск уже выполняется, повтори после завершения.');
        else geocodeMissing().catch(e=>note('Ошибка геокодирования: '+e.message));
      };
      area.append(retry);
    }
    else if(pos.approximate)area.append(make('div','warning','ПРИБЛИЗИТЕЛЬНАЯ ТОЧКА: найдена только улица, не дом. Расстояние до мастера может быть неточным. Уточни точку кнопкой «Исправить точку».'));
    else area.append(make('p','',good(state.manual[keyOf(r)])?'Точка сохранена вручную.':'Координаты дома подтверждены автоматически.'));
    const positionRow=make('div');positionRow.style.cssText='display:flex;flex-wrap:wrap;gap:8px;margin:9px 0;';
    const correction=make('button','','🎯 Исправить точку');correction.type='button';
    correction.disabled=!state.ready;
    correction.title='Выбрать точное место кликом на карте';
    correction.onclick=()=>{
      if(!state.ready){note('Карта ещё загружается.');return;}
      state.picking=r.id;send('pick',{enabled:true});
      note('Нажми на правильный дом на карте — точка для заявки №'+r.id+' будет сохранена локально.');
    };
    positionRow.append(correction);
    if(good(state.manual[keyOf(r)])){
      const reset=make('button','','Сбросить исправление');reset.type='button';
      reset.onclick=async()=>{
        delete state.manual[keyOf(r)];
        await browser.storage.local.set({dhConstructorCoords:state.manual});
        render();select(r.id,false);
        note('Ручная поправка сброшена. Можно повторить автоматический поиск.');
      };
      positionRow.append(reset);
    }
    area.append(positionRow);
    if(r.kind==='new'&&pos){
      const close=nearest(r);
      if(close.length){
        area.append(make('p','','Ближайшие мастера по адресам заказов (≈ если точка определена лишь по улице):'));
        for(const [i,t]of close.slice(0,6).entries()){
          const bar=make('div','near'),left=make('div');
          left.append(make('strong','',(i+1)+'. '+t.r.master),make('small','',t.r.address+' · '+t.r.status));
          bar.append(left,make('b','',((pos.approximate||t.c.approximate)?'≈ ':'')+fmtKm(t.km)));area.append(bar);
        }
      } else area.append(make('p','','Пока нет координат активных заказов мастеров.'));
    }
  }
  async function refresh(){
    if(state.busy)return;state.busy=true;
    const b=$('refresh');b.disabled=true;b.textContent='⏳ Загружаю…';
    try{
      const data=await browser.runtime.sendMessage({dhDispatchMap:'orders'});
      if(!data?.ok)throw Error(data?.err||'Не удалось получить ответ от CRM');
      state.orders=(data.orders||[]).filter(r=>r&&/^\d+$/.test(String(r.id))&&['new','master'].includes(r.kind));
      state.city=n(data.city);state.partial=!!data.partial;state.checkedAt=data.checkedAt||Date.now();
      render();setCityView();draw();
      if(state.selected){
        if(state.orders.some(x=>x.id===state.selected))select(state.selected,false);
        else{clearSelection();$('details').replaceChildren(make('h3','','Заявка исчезла из актуального списка'));}
      }
      if(state.partial)note('Не все страницы CRM были прочитаны. Некоторые занятые мастера могут отсутствовать.');
      else note('');
      if(state.consent)geocodeMissing().catch(e=>note('Ошибка поиска адресов: '+e.message));
    }catch(e){note('Ошибка загрузки заявок: '+e.message+'. Проверь авторизацию в CRM.');}
    finally{state.busy=false;b.disabled=false;b.textContent='↻ Обновить заявки';}
  }
  // Photon can return transliterated city names. Prefer geographic area and
  // correct street/house instead of rejecting a valid Russian-language address.
  function scoreResult(feature,row,street,house){
    const p=feature?.properties||{},c=feature?.geometry?.coordinates;
    if(!Array.isArray(c)||!Number.isFinite(c[0])||!Number.isFinite(c[1]))return null;
    if(p.countrycode && norm(p.countrycode)!=='ru')return null;
    const zone=zoneFor(row.city||state.city),[lon,lat]=c;
    if(zone && (lon<zone.bbox[0]||lon>zone.bbox[2]||lat<zone.bbox[1]||lat>zone.bbox[3]))return null;
    const requestedHouse=houseKey(house),resultHouse=houseKey(p.housenumber||'');
    // No street centroids, no missing house number, no wrong building.
    if(!requestedHouse||!resultHouse||requestedHouse!==resultHouse)return null;
    const expected=streetTokens(street),actual=streetTokens(p.street||p.name||'');
    // Require EVERY meaningful token: one common word is not enough.
    if(!expected.length||!expected.every(word=>actual.includes(word)))return null;
    const requestedType=streetType(street),resultType=streetType(p.street||p.name||'');
    if(requestedType&&resultType&&requestedType!==resultType)return null;
    const branch=norm(row.city||state.city),place=norm(p.city||p.locality||'');
    const address=norm(row.address||'');
    if(branch&&place&&toLatin(place)!==toLatin(branch) &&
       !toLatin(place).includes(toLatin(branch)) &&
       !toLatin(address).includes(toLatin(place)))return null;
    let score=20+(zone?2:0)+(requestedType&&resultType?1:0);
    if(branch&&place&&toLatin(place)===toLatin(branch))score+=3;
    return {score,lat,lon,approximate:false,verified:true};
  }
  // When OSM does not know a building, show the matching street only
  // as an explicitly APPROXIMATE point. Never substitute the city centre,
  // a similarly named street in another settlement, or a different house.
  function scoreStreet(feature,row,street){
    const p=feature?.properties||{},c=feature?.geometry?.coordinates;
    if(!Array.isArray(c)||!Number.isFinite(c[0])||!Number.isFinite(c[1]))return null;
    if(p.countrycode && norm(p.countrycode)!=='ru')return null;
    if(p.housenumber)return null; // a different building is not street evidence
    const zone=zoneFor(row.city||state.city),[lon,lat]=c;
    if(zone && (lon<zone.bbox[0]||lon>zone.bbox[2]||lat<zone.bbox[1]||lat>zone.bbox[3]))return null;
    const expected=streetTokens(street),actual=streetTokens(p.street||p.name||'');
    if(!expected.length||!expected.every(word=>actual.includes(word)))return null;
    const requestedType=streetType(street),resultType=streetType(p.street||p.name||'');
    if(requestedType&&resultType&&requestedType!==resultType)return null;
    // Do not mistake Lenin Street in a nearby village for Lenin Street
    // in the selected Krasnoyarsk branch.
    const city=norm(row.city||state.city),place=norm(p.city||p.locality||'');
    const address=norm(row.address||'');
    if(!place || (city && toLatin(place)!==toLatin(city) &&
        !toLatin(place).includes(toLatin(city)) &&
        !toLatin(address).includes(toLatin(place))))return null;
    const isRoad=p.osm_key==='highway'||p.type==='street';
    return {score:8+(isRoad?4:0),lat,lon,approximate:true,
      verified:true,quality:'street'};
  }
  async function photonRequest(endpoint,params,controller){
    state.attempted++;
    // Browser extension background has explicit Photon host permission and can
    // fetch even if the public geocoder returns no Access-Control-Allow-Origin.
    const result=await browser.runtime.sendMessage({dhMapGeocode:{endpoint,params}});
    if(!result || !result.ok)throw Error((result&&result.error)||'Нет ответа от геокодера Firefox');
    return Array.isArray(result.features)?result.features:[];
  }
  async function geocodeOne(r){
    const city=n(r.city||state.city),zone=zoneFor(city),
      parsed=streetAndHouse(r.address),controller=new AbortController();
    const timer=setTimeout(()=>controller.abort(),14500);
    try{
      const focus=zone?{lat:String(zone.center[0]),lon:String(zone.center[1]),zoom:'12'}:{};
      const requests=[];
      if(city&&parsed.street&&parsed.house){
        requests.push({endpoint:'structured',params:{
          city,street:parsed.street,housenumber:parsed.house,countrycode:'RU',
          limit:'7',...focus
        }});
      }
      requests.push({endpoint:'api',params:{
        q:[parsed.street,parsed.house,city,'Россия'].filter(Boolean).join(' '),
        countrycode:'RU',limit:'10',...focus
      }});
      let fallback=null;
      for(let i=0;i<requests.length;i++){
        const req=requests[i];
        let features=[];
        try{features=await photonRequest(req.endpoint,req.params,controller);}
        catch(e){
          if(e.name==='AbortError')throw e;
          if(i===0&&requests.length>1&&/HTTP 400|HTTP 404|HTTP 405/.test(e.message))continue;
          throw e;
        }
        // Exact house match always wins. Carry the verification bit all the
        // way to local cache: otherwise coords() silently drops every result.
        const best=features.map(f=>scoreResult(f,r,parsed.street,parsed.house))
          .filter(Boolean).sort((a,b)=>b.score-a.score)[0];
        if(best&&best.score>=6)return {lat:best.lat,lon:best.lon,
          approximate:false,verified:true,quality:'house',at:Date.now()};
        const street=features.map(f=>scoreStreet(f,r,parsed.street))
          .filter(Boolean).sort((a,b)=>b.score-a.score)[0];
        if(street&&(!fallback||street.score>fallback.score))fallback=street;
        if(i+1<requests.length)await new Promise(ok=>setTimeout(ok,1600));
      }
      if(fallback)return {lat:fallback.lat,lon:fallback.lon,
        approximate:true,verified:true,quality:'street',at:Date.now()};
      return {miss:true,at:Date.now()};
    }finally{clearTimeout(timer);}
  }
  let geocodePromise=null;
  async function geocodeMissing(){
    if(!state.consent||geocodePromise)return geocodePromise;
    geocodePromise=(async()=>{
      state.geoBusy=true;state.geocodeError='';state.progress='';render();
      // Fair-use public Photon: max eight new distinct addresses per refresh, no more
      // than one request every two seconds, with a persistent local address cache.
      const jobs=new Map();
      for(const r of state.orders)if(n(r.address)&&!jobs.has(keyOf(r)))jobs.set(keyOf(r),r);
      let count=0,failed=0,misses=0;const pending=[...jobs].filter(([k])=>!good(state.cache[k])&&!good(state.manual[k])).length;
      for(const [k,r] of jobs){
        const old=state.cache[k];
        if(good(state.manual[k])||(old&&Date.now()-old.at < (old.miss?3*3600e3:90*864e5)))continue;
        if(count>=10)break;
        state.progress='адрес '+(count+1)+'/'+Math.min(10,pending);render();
        try{
          const found=await geocodeOne(r);
          state.cache[k]={...found,at:Date.now()};
          if(found.miss)misses++;
          count++;
        }catch(e){
          failed++;state.geocodeError=e.name==='AbortError'?'Сервис координат не ответил вовремя.':e.message;
          break;
        }
        // Persist after each request to avoid losing work if user closes panel.
        state.cache=Object.fromEntries(Object.entries(state.cache).filter(([,v])=>v&&Number.isFinite(v.at)&&Date.now()-v.at<90*864e5).sort((a,b)=>b[1].at-a[1].at).slice(0,650));
        await browser.storage.local.set({[CACHE_KEY]:state.cache});
        render();draw();
        if(state.selected)select(state.selected,false);
        if(count<10)await new Promise(resolve=>setTimeout(resolve,1800));
      }
      if(failed)note('Поиск координат временно недоступен: '+state.geocodeError);
      else if(count===10 && jobs.size>10)note('Найденные точки уже на карте. Остальные адреса проверю при следующем обновлении.');
      else if(misses&&state.orders.every(r=>!good(coords(r))))
        note('Координаты пока не найдены ни для одной заявки. Проверь город филиала и корректность адресов; поиск можно повторить вручную.');
      else if(!state.partial)note('');
      state.geoBusy=false;state.progress='';render();draw();
    })().finally(()=>{state.geoBusy=false;geocodePromise=null;render();});
    return geocodePromise;
  }
  window.addEventListener('message',e=>{
    if(e.origin!==HOST || e.source!==frame.contentWindow || !e.data || e.data.dhAutoMap!==true)return;
    const msg=e.data;
    if(msg.type==='hello'){
      state.hello=true;
      frame.contentWindow.postMessage({dhAutoMap:true,type:'ping'},HOST);
    }
    if(msg.type==='ready'){
      state.ready=true;mapMsg('');setCityView();draw();
      if(state.consent)geocodeMissing().catch(er=>note('Ошибка поиска адресов: '+er.message));
    }
    if(msg.type==='picked'&&state.picking){
      const id=state.picking;
      state.picking='';
      const r=state.orders.find(x=>x.id===id);
      const lat=Number(msg.lat),lon=Number(msg.lon);
      if(!r||!Number.isFinite(lat)||!Number.isFinite(lon)||Math.abs(lat)>85||Math.abs(lon)>180)return;
      if(!confirm('Сохранить новую точку для заявки №'+r.id+'?'))return;
      state.manual[keyOf(r)]={lat,lon,at:Date.now(),approximate:false};
      browser.storage.local.set({dhConstructorCoords:state.manual}).then(()=>{
        render();select(r.id,false);
        note('Исправленная точка №'+r.id+' сохранена на этом компьютере.');
      }).catch(e=>note('Не удалось сохранить точку: '+e.message));
    }
    if(msg.type==='error')mapMsg(msg.message||'Не удалось открыть карту');
    if(msg.type==='click'&&/^\d+$/.test(String(msg.id))){
      const id=String(msg.id);
      if(id===state.selected)clearSelection();
      else select(id);
    }
    if(msg.type==='clear')clearSelection();
  });
  async function enable(){
    state.consent=true;
    await browser.storage.local.set({dhAutoMapConsent:true});
    $('consentPanel').classList.add('hidden');
    frame.src=MAP_URL;
    mapMsg('Загружаю карту…');
  }
  $('diag').onclick=async()=>{
    const known=state.orders.filter(r=>good(coords(r))).length;
    const misses=state.orders.filter(r=>state.cache[keyOf(r)]?.miss).length;
    const details=[
      'DIR HELPER 15.17 · Автокарта · диагностика (без адресов)',
      'Город CRM: '+(state.city||'не определён'),
      'Заявок: '+state.orders.length,
      'На карте: '+known,
      'Не найдено: '+misses,
      'Геокодирование: '+(state.geoBusy?'идёт':'завершено'),
      'Запросов Photon с открытия: '+state.attempted,
      'Последняя ошибка: '+(state.geocodeError||'нет'),
      'Карта готова: '+state.ready,
      'Согласие на поиск: '+state.consent
    ].join('\n');
    try{await navigator.clipboard.writeText(details);note('Диагностика скопирована без личных данных — пришли её мне.');}
    catch(e){window.prompt('Скопируй диагностику:',details);}
  };
  $('enable').onclick=enable;
  $('refresh').onclick=refresh;
  $('fit').onclick=()=>{if(state.markerCount)send('fit');else{state.viewCity='';setCityView();}};
  let timer=null;
  $('auto').onchange=()=>{
    clearInterval(timer);if($('auto').checked)timer=setInterval(()=>{if(!document.hidden)refresh();},180000);
  };$('auto').onchange();
  (async()=>{
    const r=await browser.storage.local.get(['dhAutoMapConsent',CACHE_KEY,'dhConstructorCoords']);
    state.consent=r.dhAutoMapConsent===true;
    // Old geocoder allowed street centroids and wrong houses; do not reuse it.
    state.cache=r[CACHE_KEY]&&typeof r[CACHE_KEY]==='object'?r[CACHE_KEY]:{};
    state.manual=r.dhConstructorCoords&&typeof r.dhConstructorCoords==='object'?r.dhConstructorCoords:{};
    if(state.consent)await enable();
    await refresh();
  })().catch(e=>note('Ошибка запуска: '+e.message));
})();
