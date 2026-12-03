/* DIR HELPER — automatic map with OpenFreeMap and Photon.
   No key, manual import or manual coordinates. Addresses are sent to Photon
   only after the user explicitly consents. No customer names or phone numbers. */
(() => {
  'use strict';
  const $=id=>document.getElementById(id);
  const HOST='https://tveruga.github.io';
  const MAP_URL=HOST+'/mnc24/auto-map.html?v=2';
  const frame=$('autoFrame');
  const state={
    orders:[],city:'',selected:'',consent:false,ready:false,hello:false,
    busy:false,geoBusy:false,cache:{},manual:{},checkedAt:0,partial:false,
    markerCount:0,attempted:0,progress:'',geocodeError:'',viewCity:''
  };
  const n=s=>String(s??'').trim();
  const norm=s=>n(s).toLowerCase().replace(/ё/g,'е').replace(/[\s,]+/g,' ');
  const esc=s=>n(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;','"':'&quot;'}[c]));
  const keyOf=r=>norm(addressQuery(r));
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
    return n(value).replace(/[★*]+/g,' ').replace(/\s*,\s*,+/g,', ').replace(/\s+/g,' ').replace(/[,\s]+$/,'');
  }
  function streetAndHouse(value){
    const address=cleanAddress(value);
    const m=address.match(/(?:,\s*|\s+)(\d{1,4}[а-яa-z]?(?:\/\d+[а-яa-z]?)?)(?:\s*к(?:орп)?\.?\s*\d+)?$/i);
    return {street:m?address.slice(0,m.index).replace(/[,\s]+$/,''):address,house:m?m[1]:''};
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
    if(good(cached)&&Date.now()-cached.at<90*864e5)return cached;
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
    return c?rowsOfMasters().map(r=>({r,c:coords(r)})).filter(x=>good(x.c)).map(x=>({r:x.r,km:distance(c,x.c)})).sort((a,b)=>a.km-b.km):[];
  }
  function send(type,data={}){
    if(state.ready&&frame.contentWindow)frame.contentWindow.postMessage({dhAutoMap:true,type,...data},HOST);
  }
  function draw({fit=false,center='',focus=true}={}){
    if(!state.ready)return;
    const pts=state.orders.filter(r=>good(coords(r))).slice(0,250).map(r=>{
      const c=coords(r);return {id:String(r.id),coords:[c.lat,c.lon],kind:r.kind};
    });
    state.markerCount=pts.length;
    const selected=state.orders.find(r=>r.id===state.selected);
    send('draw',{points:pts,selected:state.selected,
      nearest:selected?nearest(selected).slice(0,3).map(x=>x.r.id):[],
      fit,center,focus});
  }
  function render(){
    const waiting=state.orders.filter(r=>r.kind==='new'),work=rowsOfMasters();
    const known=state.orders.filter(r=>good(coords(r))).length;
    $('counts').textContent='Ожидают сегодня: '+waiting.length+' · мастеров на заказах: '+work.length+
      ' · меток: '+known+'/'+state.orders.length+(state.city?' · город: '+state.city:' · город из адресов')+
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
          '<div class="sub">'+esc(row.time||'')+' · '+(coords(row)?'✓ на карте':!n(row.address)?'⚠ нет адреса':state.cache[keyOf(row)]?.miss?'⚠ не найдено':state.geoBusy?'⌕ определяю':'⌕ ожидает поиска')+'</div>';
        b.onclick=()=>select(row.id);
        root.append(b);
      }
      if(!rows.length)root.append(make('div','empty-list',id==='newList'?'Сегодня ожидающих заявок нет.':'Нет активных заказов мастеров.'));
    }
  }
  function select(id){
    const r=state.orders.find(x=>x.id===String(id));if(!r)return;
    state.selected=String(id);render();draw({center:r.id});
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
    if(!pos)area.append(make('div','warning','Точка ещё не найдена. Если адрес есть, нажми «Обновить заявки» — поиск повторится для новых адресов.'));
    else if(pos.approximate)area.append(make('div','warning','Положение приблизительное: сервис нашёл улицу или объект, но не подтвердил точный дом.'));
    else area.append(make('p','','Координаты найдены автоматически.'));
    if(r.kind==='new'&&pos){
      const close=nearest(r);
      if(close.length){
        area.append(make('p','','Ближайшие мастера по адресам их заказов (по прямой):'));
        for(const [i,t]of close.slice(0,6).entries()){
          const bar=make('div','near'),left=make('div');
          left.append(make('strong','',(i+1)+'. '+t.r.master),make('small','',t.r.address+' · '+t.r.status));
          bar.append(left,make('b','',fmtKm(t.km)));area.append(bar);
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
        if(state.orders.some(x=>x.id===state.selected))select(state.selected);
        else{state.selected='';$('details').replaceChildren(make('h3','','Заявка исчезла из актуального списка'));}
      }
      if(state.partial)note('Не все страницы CRM были прочитаны. Некоторые занятые мастера могут отсутствовать.');
      else note('');
      if(state.consent)geocodeMissing().catch(e=>note('Ошибка поиска адресов: '+e.message));
    }catch(e){note('Ошибка загрузки заявок: '+e.message+'. Проверь авторизацию в CRM.');}
    finally{state.busy=false;b.disabled=false;b.textContent='↻ Обновить заявки';}
  }
  async function geocodeOne(r){
    const q=addressQuery(r);
    const params=new URLSearchParams({q,limit:'5',lang:'ru'});
    const controller=new AbortController();
    const timer=setTimeout(()=>controller.abort(),10000);
    try{
      const response=await fetch('https://photon.komoot.io/api/?'+params.toString(),{
        method:'GET',mode:'cors',cache:'no-store',signal:controller.signal
      });
      if(!response.ok)throw Error('Сервис поиска адресов ответил '+response.status);
      const data=await response.json();
      const city=norm(r.city||state.city);
      const options=(Array.isArray(data.features)?data.features:[]).filter(f=>{
        const c=f?.geometry?.coordinates,p=f?.properties;
        if(!Array.isArray(c)||!Number.isFinite(c[0])||!Number.isFinite(c[1])||!p)return false;
        const country=norm(p.countrycode||'');
        return !country||country==='ru';
      });
      const scored=options.map(f=>{
        const p=f.properties;
        const resultCity=norm(p.city||p.locality||p.county||'');
        const street=norm(p.street||p.name||'');
        const whole=norm([p.name,p.street,p.city,p.county,p.district,p.housenumber].filter(Boolean).join(' '));
        let score=0;
        if(city && resultCity===city)score+=5;
        else if(city&&resultCity.includes(city))score+=3;
        else if(city&&!whole.includes(city))score-=8;
        if(p.housenumber)score+=4;
        if(p.street)score+=2;
        if(p.osm_key==='highway')score+=1;
        if(!p.street&&!p.housenumber)score-=4;
        if(street && norm(r.address).includes(street))score+=2;
        return {f,score};
      }).sort((a,b)=>b.score-a.score);
      const best=scored[0];
      // Never pin ambiguous city centres as if they were a street address.
      if(!best||best.score<1)return {miss:true};
      const f=best.f,p=f.properties;
      return {lat:f.geometry.coordinates[1],lon:f.geometry.coordinates[0],
        approximate:!p.housenumber,at:Date.now()};
    }finally{clearTimeout(timer);}
  }
  let geocodePromise=null;
  async function geocodeMissing(){
    if(!state.consent||geocodePromise)return geocodePromise;
    geocodePromise=(async()=>{
      state.geoBusy=true;state.geocodeError='';render();
      // Fair-use public Photon: max eight new distinct addresses per refresh, no more
      // than one request every two seconds, with a persistent local address cache.
      const jobs=new Map();
      for(const r of state.orders)if(n(r.address)&&!jobs.has(keyOf(r)))jobs.set(keyOf(r),r);
      let count=0,failed=0;
      for(const [k,r] of jobs){
        const old=state.cache[k];
        if(good(state.manual[k])||(old&&Date.now()-old.at < (old.miss?24*3600e3:90*864e5)))continue;
        if(count>=8)break;
        try{
          const found=await geocodeOne(r);
          state.cache[k]={...found,at:Date.now()};
          count++;
        }catch(e){
          failed++;state.geocodeError=e.name==='AbortError'?'Сервис координат не ответил вовремя.':e.message;
          break;
        }
        // Persist after each request to avoid losing work if user closes panel.
        state.cache=Object.fromEntries(Object.entries(state.cache).filter(([,v])=>v&&Number.isFinite(v.at)&&Date.now()-v.at<90*864e5).sort((a,b)=>b[1].at-a[1].at).slice(0,650));
        await browser.storage.local.set({dhAutoMapCache:state.cache});
        render();draw({fit:!state.selected});
        if(state.selected)select(state.selected);
        if(count<8)await new Promise(resolve=>setTimeout(resolve,2000));
      }
      if(failed)note('Поиск координат временно недоступен: '+state.geocodeError);
      else if(count===8 && jobs.size>8)note('Часть адресов ещё определяется: сервис ограничен по нагрузке. Следующая партия — при обновлении через 3 минуты.');
      else if(!state.partial)note('');
      state.geoBusy=false;render();draw({fit:!state.selected});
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
    if(msg.type==='error')mapMsg(msg.message||'Не удалось открыть карту');
    if(msg.type==='click'&&/^\d+$/.test(String(msg.id)))select(String(msg.id));
  });
  async function enable(){
    state.consent=true;
    await browser.storage.local.set({dhAutoMapConsent:true});
    $('consentPanel').classList.add('hidden');
    frame.src=MAP_URL;
    mapMsg('Загружаю карту…');
  }
  $('enable').onclick=enable;
  $('refresh').onclick=refresh;
  $('fit').onclick=()=>{if(state.markerCount)send('fit');else{state.viewCity='';setCityView();}};
  let timer=null;
  $('auto').onchange=()=>{
    clearInterval(timer);if($('auto').checked)timer=setInterval(()=>{if(!document.hidden)refresh();},180000);
  };$('auto').onchange();
  (async()=>{
    const r=await browser.storage.local.get(['dhAutoMapConsent','dhAutoMapCache','dhAutoMapCacheV2','dhConstructorCoords']);
    state.consent=r.dhAutoMapConsent===true;
    state.cache={...Object.fromEntries(Object.entries(r.dhAutoMapCache||{}).filter(([,v])=>good(v))),...(r.dhAutoMapCacheV2&&typeof r.dhAutoMapCacheV2==='object'?r.dhAutoMapCacheV2:{})};
    state.manual=r.dhConstructorCoords&&typeof r.dhConstructorCoords==='object'?r.dhConstructorCoords:{};
    if(state.consent)await enable();
    await refresh();
  })().catch(e=>note('Ошибка запуска: '+e.message));
})();
