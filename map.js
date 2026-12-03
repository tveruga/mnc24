/* DIR HELPER — диспетчерская карта на Яндекс Картах.
   Браузерное расширение не выполняет удалённый код. Яндекс JS API загружается
   только внутри изолированного iframe проекта на GitHub Pages с явного согласия. */
(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const HOST = 'https://tveruga.github.io';
  const frame = $('yandexFrame');
  const state = {
    city:'',key:'',consent:false,raw:[],mapped:[],cache:{},selected:'',
    checkedAt:0,scanned:0,partial:false,busy:false,frameHello:false,mapReady:false,
    geoRunning:false,geoPromise:null,mapDrawRequested:false
  };
  const n=s=>String(s||'').trim();
  const esc=s=>n(s).replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;','"':'&quot;'}[ch]));
  const keyOf=s=>n(s).toLowerCase().replace(/ё/g,'е').replace(/[\s,]+/g,' ').trim();
  const isPoint=p=>p&&Number.isFinite(p.lat)&&Number.isFinite(p.lon)&&Math.abs(p.lat)<=85&&Math.abs(p.lon)<=180;
  const EARTH=6371;
  let seq=0, pending=new Map(), readyTimer=null;
  const deg=x=>x*Math.PI/180;
  const dist=(a,b)=>{const aLat=deg(a.lat),bLat=deg(b.lat),dLat=deg(b.lat-a.lat),dLon=deg(b.lon-a.lon);
    return 2*EARTH*Math.asin(Math.min(1,Math.sqrt(Math.sin(dLat/2)**2+Math.cos(aLat)*Math.cos(bLat)*Math.sin(dLon/2)**2)));
  };
  const fmtKm=x=>x<1?Math.round(x*1000)+' м':(x<10?x.toFixed(1):Math.round(x))+' км';
  const showNote=t=>{$('notice').textContent=t||'';$('notice').classList.toggle('show',!!t);};
  const empty=t=>{const el=$('empty');el.textContent=t;el.classList.remove('hidden');};
  const post=(type,p={})=>{
    if(!frame.contentWindow)return;
    frame.contentWindow.postMessage({dhYandexMap:true,type,...p},HOST);
  };
  const queryAddress=(address,city=state.city)=>{
    const a=n(address),c=n(city);
    // В адресе может уже быть город: не добавляем его повторно.
    return [c&&!keyOf(a).includes(keyOf(c))?c:'',a,'Россия'].filter(Boolean).join(', ');
  };
  const cacheKey=(address,city=state.city)=>keyOf(queryAddress(address,city));
  function statusKind(s){return /^в (работе|пути)(\s|$)/i.test(n(s))?'master':'new';}
  function coordinates(r){
    const c=state.cache[cacheKey(r.address,r.city||state.city)];
    if(c && !c.miss && isPoint(c) && Date.now()-c.at < 30*864e5)return c;
    return null;
  }
  const mapRow=r=>{const c=coordinates(r);return c?{...r,lat:c.lat,lon:c.lon,precision:c.precision}:{...r};};
  function masters(){
    const map=new Map();
    for(const row of state.mapped.filter(r=>r.kind==='master'&&n(r.master))){
      const id=keyOf(row.master),old=map.get(id);
      const priority=x=>/^в работе/i.test(x.status)?2:1;
      if(!old||priority(row)>priority(old))map.set(id,row);
    }
    return [...map.values()];
  }
  const nearest=job=>isPoint(job)?masters().filter(isPoint).map(row=>({row,km:dist(job,row)})).sort((a,b)=>a.km-b.km):[];
  function draw({fit=false,center='',focus=true}={}){
    if(!state.mapReady)return;
    const job=state.mapped.find(r=>r.id===state.selected);
    post('draw',{
      points:state.mapped.filter(isPoint).map(r=>({
        id:String(r.id),coords:[r.lat,r.lon],kind:r.kind,
        // CRM master label only. Client name and phone are intentionally excluded.
        master:r.kind==='master'?String(r.master||'').slice(0,100):'',
        address:String(r.address||'').slice(0,240)
      })),
      selected:state.selected,
      nearest:job?nearest(job).slice(0,3).map(x=>x.row.id):[],
      fit,center,focus
    });
  }
  function renderLists(){
    const nw=state.raw.filter(r=>r.kind==='new');
    $('nnew').textContent=nw.length;
    const active=state.raw.filter(r=>r.kind==='master'&&n(r.master));
    $('nmaster').textContent=new Set(active.map(r=>keyOf(r.master))).size;
    $('counts').textContent='Ожидают сегодня: '+nw.length+' · активные заказы: '+active.length+' · на карте: '+state.mapped.filter(isPoint).length;
    $('updated').textContent=state.checkedAt?'CRM проверена: '+new Date(state.checkedAt).toLocaleTimeString('ru-RU',{hour:'2-digit',minute:'2-digit'}):'';
    const news=$('newList');news.replaceChildren();
    for(const r of nw){
      const b=document.createElement('button');b.type='button';b.className='order'+(r.id===state.selected?' selected':'');
      b.innerHTML='<span class="line"><span>№'+esc(r.id)+'</span><span class="tag">'+esc(r.status)+'</span></span><div class="addr">'+esc(r.address||'Адрес не указан')+'</div><div class="sub">'+esc(r.type)+' · '+esc(r.time)+(isPoint(state.mapped.find(x=>x.id===r.id))?'':' · ⚠ нет точки')+'</div>';
      b.onclick=()=>select(r.id);news.append(b);
    }
    if(!nw.length){const el=document.createElement('div');el.className='empty-list';el.textContent='Ожидающих заявок за сегодня нет.';news.append(el);}
    const list=$('masterList');list.replaceChildren();
    for(const r of masters()){
      const b=document.createElement('button');b.type='button';b.className='order';
      b.innerHTML='<span class="line"><span>'+esc(r.master)+'</span><span class="tag master">'+esc(r.status)+'</span></span><div class="addr">№'+esc(r.id)+' · '+esc(r.address||'Адрес не указан')+'</div>';
      b.onclick=()=>showMaster(r.id);list.append(b);
    }
    if(!list.children.length){const el=document.createElement('div');el.className='empty-list';el.textContent='Нет заявок мастеров в статусах «В пути» и «В работе».';list.append(el);}
  }
  function link(parent,href,title){
    const a=document.createElement('a');a.textContent=title;a.href=href;a.target='_blank';a.rel='noopener noreferrer';parent.append(a);
  }
  function select(id){
    state.selected=String(id);const job=state.mapped.find(r=>r.id===state.selected);renderLists();draw();
    const d=$('details');d.replaceChildren();if(!job)return;
    const h=document.createElement('h3');h.textContent='Ожидающая заявка №'+job.id;d.append(h,document.createTextNode(job.address||'Адрес не указан'));
    const a=document.createElement('div');a.style.margin='9px 0';
    link(a,'https://mnc-lead-centre.ru/admin/domain/customer-request/update?id='+encodeURIComponent(job.id),'Открыть в CRM');
    a.append(document.createTextNode('  ·  '));
    link(a,'https://yandex.ru/maps/?text='+encodeURIComponent(queryAddress(job.address,job.city||state.city)),'Посмотреть в Яндекс Картах');d.append(a);
    if(!isPoint(job)){d.append(document.createTextNode('Адрес ещё не определён на карте.'));return;}
    const close=nearest(job);
    if(!close.length){d.append(document.createTextNode('Нет мастеров с определёнными адресами активных заявок.'));return;}
    const note=document.createElement('div');note.textContent='Ближайшие по прямой (не время по дорогам):';d.append(note);
    for(const [i,item] of close.slice(0,6).entries()){
      const row=document.createElement('div');row.className='near';
      const left=document.createElement('div'),b=document.createElement('strong');
      b.textContent=(i+1)+'. '+item.row.master;
      const small=document.createElement('small');small.textContent='№'+item.row.id+' · '+item.row.status+' · '+item.row.address+(item.row.precision==='exact'?'':' · точка приблизительная');
      left.append(b,small);const distNode=document.createElement('b');distNode.textContent=fmtKm(item.km);
      row.append(left,distNode);d.append(row);
    }
  }
  function showMaster(id){
    const row=state.mapped.find(r=>r.id===String(id));if(!row)return;
    state.selected='';renderLists();draw({center:row.id});
    const d=$('details');d.replaceChildren();
    const h=document.createElement('h3');h.textContent=row.master;d.append(h);
    const line=document.createElement('div');line.textContent=row.status+' · заявка №'+row.id+' · '+row.address;d.append(line);
    const hint=document.createElement('div');hint.textContent='Адрес заявки, а не GPS мастера.';hint.style.margin='8px 0';d.append(hint);
    link(d,'https://mnc-lead-centre.ru/admin/domain/customer-request/update?id='+encodeURIComponent(row.id),'Открыть в CRM');
  }
  window.addEventListener('message',e=>{
    if(e.origin!==HOST || e.source!==frame.contentWindow || !e.data || e.data.dhYandexMap!==true)return;
    const m=e.data;
    if(m.type==='hello'){
      state.frameHello=true;clearTimeout(readyTimer);
      if(state.key&&state.consent){empty('Яндекс Карты загружаются…');post('init',{key:state.key});}
      return;
    }
    if(m.type==='ready'){
      state.mapReady=true;$('empty').classList.add('hidden');
      draw({fit:true});updatePoints().catch(e=>showNote(e.message));return;
    }
    if(m.type==='error'){empty(m.message||'Ошибка Яндекс Карт');showNote(m.message||'Не удалось запустить карту');return;}
    if(m.type==='geocode' && pending.has(m.requestId)){
      const p=pending.get(m.requestId);pending.delete(m.requestId);clearTimeout(p.timer);
      if(m.error)p.reject(new Error(m.error));else p.resolve(m);
      return;
    }
    if(m.type==='click'){
      const id=String(m.id||'');if(!/^\d+$/.test(id))return;
      if(m.kind==='new')select(id);else showMaster(id);
    }
  });
  async function geocode(address){
    if(!state.mapReady)throw new Error('Яндекс Карты ещё загружаются');
    const requestId=++seq;
    return new Promise((resolve,reject)=>{
      const timer=setTimeout(()=>{pending.delete(requestId);reject(new Error('Яндекс не ответил на запрос координат'));},17000);
      pending.set(requestId,{resolve,reject,timer});
      post('geocode',{requestId,address});
    });
  }
  async function updatePoints(){
    if(state.geoPromise)return state.geoPromise;
    state.geoPromise=(async()=>{
      state.mapped=state.raw.map(mapRow);renderLists();
      if(!state.mapReady||!state.consent)return;
      const tasks=[...new Map(state.raw.filter(r=>n(r.address)).map(r=>[cacheKey(r.address,r.city||state.city),r])).entries()];
      let made=0,failed=0,limit=30;
      for(const [key,order]of tasks){
        const c=state.cache[key],live=c&&Date.now()-c.at < (c.miss?24*3600e3:30*864e5);
        if(live)continue;
        if(made>=limit)break;
        try{
          const g=await geocode(queryAddress(order.address,order.city||state.city));
          const arr=Array.isArray(g.coords)?g.coords:null;
          if(arr && arr.length===2 && Number.isFinite(arr[0])&&Number.isFinite(arr[1]))
            state.cache[key]={lat:arr[0],lon:arr[1],precision:g.precision==='exact'?'exact':'approximate',at:Date.now()};
          else state.cache[key]={miss:true,at:Date.now()};
          made++;
        }catch(e){failed++;showNote('Геокодирование: '+e.message);break;}
      }
      state.cache=Object.fromEntries(Object.entries(state.cache).filter(([,v])=>v&&Number.isFinite(v.at)&&Date.now()-v.at<30*864e5).sort((a,b)=>b[1].at-a[1].at).slice(0,500));
      await browser.storage.local.set({dhYandexCache:state.cache});
      state.mapped=state.raw.map(mapRow);
      renderLists();draw({fit:true});
      const misses=state.raw.filter(r=>r.address&&!isPoint(state.mapped.find(x=>x.id===r.id))).length;
      if(!failed){
        if(state.partial)showNote('Часть страниц CRM не проверена. Некоторые активные заказы могут отсутствовать.');
        else if(misses)showNote('Не определены на карте: '+misses+' адресов. Уточните дома и улицы в CRM.');
        else showNote('');
      }
    })().finally(()=>{state.geoPromise=null;});
    return state.geoPromise;
  }
  async function refresh(){
    if(state.busy)return;state.busy=true;
    const b=$('refresh');b.disabled=true;b.textContent='⏳ Загружаю…';
    try{
      const data=await browser.runtime.sendMessage({dhDispatchMap:'orders'});
      if(!data||!data.ok)throw new Error(data&&data.err||'Нет ответа расширения');
      state.raw=(data.orders||[]).filter(r=>r&&/^\d+$/.test(String(r.id))&&['new','master'].includes(r.kind));
      state.city=n(data.city);
      const cities=[...new Set(state.raw.map(r=>n(r.city)).filter(Boolean))];
      $('cityDetected').textContent=state.city
        ? state.city+' · '+(data.citySource||'CRM')
        : cities.length>1 ? 'Несколько городов в заявках · берём город из каждой строки'
        : cities.length===1 ? cities[0]+' · адреса заявок'
        : 'Не указан в CRM · используем адрес заявки целиком';
      state.checkedAt=data.checkedAt||Date.now();state.scanned=data.scanned||0;state.partial=!!data.partial;
      state.mapped=state.raw.map(mapRow);renderLists();draw({fit:true});
      await updatePoints();
    }catch(e){showNote('Не удалось получить заявки из CRM: '+(e.message||e)+'. Проверь авторизацию.');}
    finally{state.busy=false;b.disabled=false;b.textContent='↻ Обновить заявки';}
  }
  async function settings(){
    const d=await browser.storage.local.get(['dhYandexKey','dhYandexConsent','dhYandexCache']);
    state.key=n(d.dhYandexKey);state.consent=d.dhYandexConsent===true;
    state.cache=d.dhYandexCache && typeof d.dhYandexCache==='object'?d.dhYandexCache:{};
    $('apiKey').value=state.key;$('consent').checked=state.consent;
    $('config').classList.toggle('open',!state.key||!state.consent);
    if(!state.key||!state.consent)empty('Сначала введи API-ключ Яндекс Карт и разреши геокодирование.');
    // iframe мог прислать hello, пока настройки из storage.local ещё загружались.
    else if(state.frameHello&&!state.mapReady){empty('Яндекс Карты загружаются…');post('init',{key:state.key});}
  }
  $('save').onclick=async()=>{
    const key=n($('apiKey').value),consent=$('consent').checked;
    if(!key){showNote('Укажи API-ключ Яндекс Карт.');return;}
    if(!consent){showNote('Разреши использование адресов Яндекс Картами.');return;}
    const keyChanged=key!==state.key;
    state.key=key;state.consent=true;
    if(keyChanged)state.cache={};
    await browser.storage.local.set({dhYandexKey:key,dhYandexConsent:true,dhYandexCache:state.cache});
    $('config').classList.remove('open');showNote('');
    if(keyChanged&&state.frameHello){
      state.mapReady=false;state.frameHello=false;frame.src='https://tveruga.github.io/mnc24/dispatch-map.html';
      empty('Переподключаю Яндекс Карты…');
    } else if(state.frameHello&&!state.mapReady){post('init',{key:state.key});}
    else if(state.mapReady)await updatePoints();
    await refresh();
  };
  $('settings').onclick=()=>$('config').classList.toggle('open');
  $('refresh').onclick=refresh;
  $('fit').onclick=()=>post('fit');
  $('zoomIn').onclick=()=>post('zoom',{dir:1});
  $('zoomOut').onclick=()=>post('zoom',{dir:-1});
  $('auto').onchange=()=>{
    clearInterval(window._dhMapTimer);
    if($('auto').checked)window._dhMapTimer=setInterval(()=>{if(!document.hidden)refresh();},180000);
  };
  $('auto').onchange();
  readyTimer=setTimeout(()=>{if(!state.frameHello)empty('Страница Яндекс Карт недоступна. Проверь подключение к интернету и адрес tveruga.github.io.');},15000);
  settings().then(refresh).catch(e=>showNote('Ошибка настройки карты: '+e.message));
})();