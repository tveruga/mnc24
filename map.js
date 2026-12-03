/* DIR HELPER — Конструктор Яндекс Карт без API-ключа.
   Метки обновляются только после ручного импорта файла в новую карту. */
(() => {
  'use strict';
  const $=id=>document.getElementById(id);
  const state={orders:[],city:'',manual:{},old:{},selected:'',busy:false,partial:false,checkedAt:0};
  const text=x=>String(x??'').trim();
  const norm=x=>text(x).toLowerCase().replace(/ё/g,'е').replace(/[\s,]+/g,' ');
  const escape=x=>text(x).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;','"':'&quot;'}[c]));
  const note=x=>{$('notice').textContent=x;$('notice').classList.toggle('show',!!x);};
  const node=(tag,cls,label)=>{const a=document.createElement(tag);if(cls)a.className=cls;if(label!=null)a.textContent=label;return a;};
  const link=(box,url,label)=>{const a=node('a','',label);a.href=url;a.target='_blank';a.rel='noopener noreferrer';box.append(a);};
  const good=c=>c&&Number.isFinite(c.lat)&&Number.isFinite(c.lon)&&Math.abs(c.lat)<=85&&Math.abs(c.lon)<=180;
  const query=r=>{const city=text(r.city||state.city),addr=text(r.address);return [city&&!norm(addr).includes(norm(city))?city:'',addr,'Россия'].filter(Boolean).join(', ');};
  const key=r=>norm(query(r));
  const coords=r=>{const p=state.manual[key(r)]||state.old[key(r)];return good(p)?p:null;};
  const active=()=>{const map=new Map();for(const r of state.orders.filter(x=>x.kind==='master'&&text(x.master))){
    const id=norm(r.master),v=map.get(id);if(!v||(/^в работе/i.test(r.status)&&!/^в работе/i.test(v.status)))map.set(id,r);
  }return [...map.values()];};
  const dist=(a,b)=>{const rad=n=>n*Math.PI/180;
    const dLat=rad(b.lat-a.lat),dLon=rad(b.lon-a.lon);
    return 12742*Math.asin(Math.min(1,Math.sqrt(Math.sin(dLat/2)**2+Math.cos(rad(a.lat))*Math.cos(rad(b.lat))*Math.sin(dLon/2)**2)));
  };
  const nearest=job=>{const p=coords(job);return !p?[]:active().map(r=>({r,c:coords(r)})).filter(x=>x.c)
    .map(x=>({r:x.r,km:dist(p,x.c)})).sort((a,b)=>a.km-b.km);};
  const fmt=d=>d<1?Math.round(d*1000)+' м':d<10?d.toFixed(1)+' км':Math.round(d)+' км';
  function render(){
    const nw=state.orders.filter(r=>r.kind==='new'),work=active();
    $('nnew').textContent=nw.length;$('nmaster').textContent=work.length;
    $('counts').textContent='Ожидают сегодня: '+nw.length+' · активные мастера: '+work.length+
      ' · точки с координатами: '+state.orders.filter(r=>coords(r)).length+'/'+state.orders.length+
      (state.city?' · город: '+state.city:' · город из адресов');
    $('updated').textContent=state.checkedAt?'CRM проверена: '+new Date(state.checkedAt).toLocaleTimeString('ru-RU',{hour:'2-digit',minute:'2-digit'}):'';
    for(const [id,rows]of [['newList',nw],['masterList',work]]){
      const root=$(id);root.replaceChildren();
      for(const r of rows){
        const b=node('button','order'+(r.id===state.selected?' selected':''));
        b.type='button';
        b.innerHTML='<span class="line"><span>№'+escape(r.id)+'</span><span class="tag '+(r.kind==='master'?'master':'')+'">'+
          escape(r.status)+'</span></span><div class="addr">'+escape(r.kind==='master'?r.master+' · '+r.address:r.address||'Нет адреса')+
          '</div><div class="sub">'+escape(r.time)+' · '+(coords(r)?'✓ координаты есть':'⚠ нет координат')+'</div>';
        b.onclick=()=>select(r.id);root.append(b);
      }
      if(!root.children.length)root.append(node('div','empty-list',id==='newList'?'Сегодня ожидающих заявок нет.':'Нет активных заказов мастеров.'));
    }
  }
  function select(id){
    const r=state.orders.find(x=>x.id===String(id));if(!r)return;
    state.selected=r.id;render();const area=$('details');area.replaceChildren();
    area.append(node('h3','',(r.kind==='new'?'Ожидает №':'Заказ мастера №')+r.id),
      node('p','',r.address||'Адрес в CRM не указан'),node('p','',r.kind==='master'?r.master:''));
    const links=node('div');links.style.margin='7px 0';
    link(links,'https://yandex.ru/maps/?text='+encodeURIComponent(query(r)),'Открыть адрес в Яндекс Картах');
    links.append(node('span','',' · '));
    link(links,'https://mnc-lead-centre.ru/admin/domain/customer-request/update?id='+encodeURIComponent(r.id),'Открыть CRM');
    area.append(links);
    const c=coords(r);
    if(!c)area.append(node('div','warning','Нужно добавить координаты: открой адрес в Яндекс Картах и скопируй широту и долготу.'));
    else area.append(node('p','','Координаты: '+c.lat.toFixed(6)+', '+c.lon.toFixed(6)));
    if(r.kind==='new'&&c){
      const close=nearest(r);if(close.length){
        area.append(node('p','','Ближайшие мастера по прямой:'));
        for(const [i,t]of close.slice(0,5).entries()){
          const bar=node('div','near'),left=node('div');
          left.append(node('strong','',(i+1)+'. '+t.r.master),node('small','',t.r.address));
          bar.append(left,node('b','',fmt(t.km)));area.append(bar);
        }
      }
    }
    const form=node('form','coord'),lat=node('input'),lon=node('input');
    lat.placeholder='Широта 56.0';lon.placeholder='Долгота 92.8';
    lat.setAttribute('aria-label','Широта');lon.setAttribute('aria-label','Долгота');
    if(c){lat.value=c.lat;lon.value=c.lon;}
    const save=node('button','primary','✓ Сохранить координаты');save.type='submit';
    form.append(node('span','','Координаты:'),lat,lon,save);
    if(state.manual[key(r)]){
      const reset=node('button','','Сбросить');reset.type='button';
      reset.onclick=async()=>{delete state.manual[key(r)];await browser.storage.local.set({dhConstructorCoords:state.manual});render();select(r.id);};
      form.append(reset);
    }
    form.onsubmit=async e=>{
      e.preventDefault();
      const p=Number(lat.value.replace(',','.')),q=Number(lon.value.replace(',','.'));
      if(!lat.value.trim()||!lon.value.trim()||!Number.isFinite(p)||!Number.isFinite(q)||Math.abs(p)>85||Math.abs(q)>180){
        note('Координаты неверны: широта от −85 до 85, долгота от −180 до 180.');return;
      }
      state.manual[key(r)]={lat:p,lon:q,at:Date.now()};
      await browser.storage.local.set({dhConstructorCoords:state.manual});
      note('Координаты заявки №'+r.id+' сохранены.');render();select(r.id);
    };
    area.append(form);
  }
  async function refresh(){
    if(state.busy)return;state.busy=true;const btn=$('refresh');btn.disabled=true;btn.textContent='⏳ Загружаю…';
    try{
      const data=await browser.runtime.sendMessage({dhDispatchMap:'orders'});
      if(!data?.ok)throw new Error(data?.err||'Не удалось получить ответ от CRM');
      state.orders=(data.orders||[]).filter(r=>r&&/^\d+$/.test(String(r.id))&&['new','master'].includes(r.kind));
      state.city=text(data.city);state.checkedAt=data.checkedAt||Date.now();state.partial=!!data.partial;
      render();
      if(state.selected&&state.orders.some(r=>r.id===state.selected))select(state.selected);
      else if(state.selected){state.selected='';$('details').replaceChildren(node('h3','','Заявка исчезла из актуального списка'));}
      note(state.partial?'CRM проверена не полностью: отдельные активные заказы могут отсутствовать.':'');
    }catch(e){note('Ошибка CRM: '+e.message+'. Проверь авторизацию.');}
    finally{state.busy=false;btn.disabled=false;btn.textContent='↻ Обновить заявки';}
  }
  function download(name,content){
    const blob=new Blob(['\uFEFF',content],{type:'text/csv;charset=utf-8'}),url=URL.createObjectURL(blob);
    const a=node('a');a.href=url;a.download=name;document.body.append(a);a.click();a.remove();
    setTimeout(()=>URL.revokeObjectURL(url),2000);
  }
  function csvEscape(v){return '"'+String(v??'').replace(/"/g,'""')+'"';}
  function exportCSV(){
    const rows=[...state.orders.filter(r=>r.kind==='new'),...active()];
    const valid=rows.map(r=>({r,c:coords(r)})).filter(x=>x.c),missing=rows.length-valid.length;
    if(!valid.length){note('Нет координат для выгрузки. Выбери заявку слева, открой её адрес на Яндексе и укажи координаты.');return;}
    if(!confirm('Сохранить CSV с адресами заявок? При импорте данные передаются Яндексу. Не публикуй ссылку на карту с клиентскими адресами.\n\nИмена клиентов и телефоны не экспортируются.'+
      (missing?'\nЗаявок без координат (будут пропущены): '+missing:'')))return;
    const data=valid.map(({r,c})=>[
      c.lat.toFixed(7),c.lon.toFixed(7),
      csvEscape((r.kind==='new'?'Ожидает сегодня':'На заказе')+' · №'+r.id+' · '+r.address),
      csvEscape(r.kind==='new'?'Ожидает №'+r.id:'Мастер · заказ №'+r.id),''
    ].join(',')).join('\r\n')+'\r\n';
    download('DIR-HELPER-map-'+new Date().toISOString().slice(0,10)+'.csv',data);
    note('CSV готов: '+valid.length+' меток. В Конструкторе нажми «Импорт» и выбери файл. Каждая загрузка создаёт новую карту.'+
      (missing?' Пропущено без координат: '+missing+'.':''));
  }
  function validEmbed(raw){
    let input=text(raw);if(input.includes('<iframe')){
      const m=input.match(/\bsrc\s*=\s*["']([^"']+)["']/i);
      if(!m)throw Error('Не найдена ссылка src в коде iframe.');
      input=m[1].replace(/&amp;/g,'&');
    }
    let u;try{u=new URL(input);}catch(e){throw Error('Вставь код iframe из Конструктора или ссылку на готовую карту.');}
    if(u.protocol!=='https:'||!['yandex.ru','www.yandex.ru','yandex.com','www.yandex.com'].includes(u.hostname)||!u.pathname.startsWith('/map-widget/v1/'))
      throw Error('Разрешена только ссылка от Яндекса https://yandex.ru/map-widget/v1/…');
    if(!/^constructor:[\w-]+$/i.test(u.searchParams.get('um')||'')&&!/\/-\/[\w-]+\/?$/.test(u.pathname))
      throw Error('Вставь именно код iframe готовой карты Конструктора.');
    return u.href;
  }
  function showEmbed(url){
    $('constructorFrame').src=url||'about:blank';
    $('embed').value=url||'';$('empty').classList.toggle('hidden',!!url);
  }
  $('embedSave').onclick=async()=>{
    try{const u=validEmbed($('embed').value);await browser.storage.local.set({dhConstructorEmbed:u});
      showEmbed(u);note('Карта загружена. Важно: новые заявки в ней автоматически не появляются — экспортируй новый снимок.');}
    catch(e){note(e.message);}
  };
  $('embedClear').onclick=async()=>{await browser.storage.local.remove('dhConstructorEmbed');showEmbed('');note('Встроенная карта отключена.');};
  $('export').onclick=exportCSV;
  $('openConstructor').onclick=()=>browser.tabs.create({url:'https://yandex.ru/map-constructor/'}).catch(e=>note(e.message));
  $('refresh').onclick=refresh;
  let timer=null;
  $('auto').onchange=()=>{
    clearInterval(timer);if($('auto').checked)timer=setInterval(()=>{if(!document.hidden)refresh();},180000);
  };$('auto').onchange();
  (async()=>{
    const r=await browser.storage.local.get(['dhConstructorCoords','dhConstructorEmbed','dhYandexCache']);
    state.manual=r.dhConstructorCoords&&typeof r.dhConstructorCoords==='object'?r.dhConstructorCoords:{};
    state.old=r.dhYandexCache&&typeof r.dhYandexCache==='object'?r.dhYandexCache:{};
    if(r.dhConstructorEmbed){try{showEmbed(validEmbed(r.dhConstructorEmbed));}catch(e){showEmbed('');note('Сохранённая ссылка неверна, введи её заново.');}}
    await refresh();
  })().catch(e=>note('Ошибка запуска карты: '+e.message));
})();