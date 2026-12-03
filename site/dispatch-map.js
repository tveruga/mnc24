/* Yandex JS API runs on the project site, not in the Firefox extension page.
   No browser storage, analytics, customer names or server-side persistence. */
(() => {
  'use strict';
  const notice=document.getElementById('notice');
  const SOURCE_RE=/^moz-extension:\/\/[a-z0-9-]+$/i;
  let parentOrigin='', key='', map=null, points=[], objects=[], lines=[], busy=false;
  const setNotice=(str)=>{notice.textContent=str;notice.classList.toggle('hidden',!str);};
  const safeHtml=v=>String(v||'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const validPoint=(p)=>p&&Array.isArray(p.coords)&&p.coords.length===2&&Number.isFinite(p.coords[0])&&Number.isFinite(p.coords[1])&&Math.abs(p.coords[0])<=85&&Math.abs(p.coords[1])<=180;
  const send=(type,payload={})=>{
    if(!parentOrigin)return;
    window.parent.postMessage({dhYandexMap:true,type,...payload},parentOrigin);
  };
  function loadApi(v) {
    if(window.ymaps)return Promise.resolve(window.ymaps);
    return new Promise((ok,fail)=>{
      const s=document.createElement('script');
      s.src='https://api-maps.yandex.ru/2.1/?apikey='+encodeURIComponent(v)+'&lang=ru_RU';
      s.async=true;s.referrerPolicy='strict-origin-when-cross-origin';
      const timer=setTimeout(()=>{s.remove();fail(new Error('Яндекс Карты не загрузились: превышено время ожидания'));},20000);
      s.onload=()=>{clearTimeout(timer); if(window.ymaps)window.ymaps.ready(()=>ok(window.ymaps),err=>fail(err));else fail(new Error('Нет объекта ymaps'));};
      s.onerror=()=>{clearTimeout(timer);fail(new Error('Не удалось загрузить API Яндекс Карт'));};
      document.head.appendChild(s);
    });
  }
  async function init(token) {
    if(busy)return;
    if(!token || typeof token!=='string' || token.length>300){setNotice('Нужен API-ключ Яндекс Карт');return;}
    if(key && key!==token){setNotice('Ключ изменён: открой карту заново для повторного подключения');return;}
    if(map){send('ready');return;}
    busy=true;key=token;
    setNotice('Загружаю Яндекс Карты…');
    try{
      const api=await loadApi(token);
      map=new api.Map('map',{center:[56.0106,92.8526],zoom:11,controls:['zoomControl','typeSelector','fullscreenControl']},{
        searchControlProvider:'yandex#search'
      });
      setNotice('');send('ready');
    }catch(e){setNotice((e&&e.message)||'Ошибка загрузки Яндекс Карт');send('error',{message:notice.textContent});}
    finally{busy=false;}
  }
  function draw(payload) {
    if(!map)return;
    const api=window.ymaps;
    for(const obj of objects)map.geoObjects.remove(obj);
    for(const obj of lines)map.geoObjects.remove(obj);
    objects=[];lines=[];
    points=(Array.isArray(payload.points)?payload.points:[]).filter(validPoint).slice(0,200);
    const selected=String(payload.selected||'');
    for(const p of points){
      const master=p.kind==='master';
      const obj=new api.Placemark(p.coords,{
        hintContent:String(master?'Мастер: '+(p.master||''):'Новая заявка')+' · №'+String(p.id),
        balloonContentHeader:String(master?'Заказ мастера':'Новая заявка')+' №'+String(p.id),
        balloonContentBody:safeHtml(p.address||'')
      },{
        preset:p.id===selected?'islands#redCircleDotIcon':master?'islands#blueCircleDotIcon':'islands#orangeCircleDotIcon',
        iconCaption:p.id===selected?'№'+p.id:master?String(p.master||'').slice(0,18):undefined
      });
      obj.events.add('click',()=>send('click',{id:String(p.id),kind:master?'master':'new'}));
      map.geoObjects.add(obj);objects.push(obj);
    }
    const sel=points.find(p=>p.id===selected);
    const close=(Array.isArray(payload.nearest)?payload.nearest:[]).slice(0,3);
    if(sel){
      for(const [i,id] of close.entries()){
        const dest=points.find(p=>String(p.id)===String(id));if(!dest)continue;
        const line=new api.Polyline([sel.coords,dest.coords],{hintContent:'Расстояние по прямой'},{strokeColor:i===0?'#b45309':'#64748b',strokeWidth:i===0?4:2,strokeOpacity:.85,strokeStyle:i===0?'solid':'shortdash'});
        map.geoObjects.add(line);lines.push(line);
      }
    }
    if(payload.fit)fit();
    else if(sel && payload.focus!==false)map.setCenter(sel.coords,Math.max(13,map.getZoom()),{duration:160});
    else if(payload.center){
      const p=points.find(p=>p.id===String(payload.center));
      if(p)map.setCenter(p.coords,Math.max(13,map.getZoom()),{duration:160});
    }
  }
  function fit(){
    if(!map||!points.length)return;
    if(points.length===1){map.setCenter(points[0].coords,14);return;}
    const lat=points.map(p=>p.coords[0]),lon=points.map(p=>p.coords[1]);
    map.setBounds([[Math.min(...lat),Math.min(...lon)],[Math.max(...lat),Math.max(...lon)]],{checkZoomRange:true,zoomMargin:[55,40,45,40]});
  }
  async function geocode(payload) {
    if(!map){send('geocode',{requestId:payload.requestId,error:'Карта ещё загружается'});return;}
    try{
      const input=String(payload.address||'').slice(0,290);
      if(!input){send('geocode',{requestId:payload.requestId,coords:null});return;}
      const result=await window.ymaps.geocode(input,{results:1});
      const obj=result.geoObjects.get(0);
      if(!obj){send('geocode',{requestId:payload.requestId,coords:null});return;}
      const coords=obj.geometry.getCoordinates();
      const metadata=obj.properties.get('metaDataProperty') || {};
      const precision=(metadata.GeocoderMetaData && metadata.GeocoderMetaData.precision) || 'other';
      // Нельзя считать центр города точным адресом.
      const good=['exact','number','near','range','street'].includes(precision);
      send('geocode',{requestId:payload.requestId,coords:good&&Array.isArray(coords)?coords:null,precision});
    }catch(e){send('geocode',{requestId:payload.requestId,error:'Не удалось определить адрес через Яндекс'});}
  }
  window.addEventListener('message',ev=>{
    if(ev.source!==window.parent || !SOURCE_RE.test(ev.origin))return;
    if(!ev.data || ev.data.dhYandexMap!==true)return;
    parentOrigin=ev.origin;
    const m=ev.data;
    if(m.type==='init'){init(m.key);return;}
    if(!map)return;
    if(m.type==='draw'){draw(m);return;}
    if(m.type==='geocode'){geocode(m);return;}
    if(m.type==='fit')fit();
    if(m.type==='zoom'){map.setZoom(Math.max(4,Math.min(18,map.getZoom()+Math.sign(m.dir||0))));}
  });
  // Parent must expressly initialize; nothing happens when this public page opens on its own.
  window.parent.postMessage({dhYandexMap:true,type:'hello'},'*');
})();