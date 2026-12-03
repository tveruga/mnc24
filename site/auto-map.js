/* MapLibre + OpenFreeMap: public, keyless map visualisation.
   Only coordinates / anonymous order IDs are received via postMessage.
   CRM addresses, clients and phone numbers never enter this web page. */
(() => {
  'use strict';
  const ORIGIN_RE=/^moz-extension:\/\/[a-z0-9-]+$/i;
  let parentOrigin='',map=null,markers=[],orders=[],ready=false;
  // Initial working area: Krasnoyarsk with nearby suburbs; CRM can override via 'view'.
  const DEFAULT_VIEW={center:[92.89,56.025],zoom:10.7};
  const status=document.getElementById('status');
  const setStatus=t=>{status.textContent=t||'';status.classList.toggle('hidden',!t);};
  const send=(type,data={})=>{if(parentOrigin)parent.postMessage({dhAutoMap:true,type,...data},parentOrigin);};
  const valid=p=>p&&/^\d+$/.test(String(p.id))&&Array.isArray(p.coords)&&p.coords.length===2&&Number.isFinite(p.coords[0])&&Number.isFinite(p.coords[1])&&Math.abs(p.coords[0])<=85&&Math.abs(p.coords[1])<=180;
  const boundsFit=()=>{
    if(!map||!orders.length)return;
    if(orders.length===1){map.easeTo({center:[orders[0].coords[1],orders[0].coords[0]],zoom:14,duration:400});return;}
    const b=new maplibregl.LngLatBounds();
    for(const p of orders)b.extend([p.coords[1],p.coords[0]]);
    map.fitBounds(b,{padding:{left:55,right:55,top:65,bottom:55},maxZoom:14,duration:400});
  };
  function updateLines(selected,nearest){
    if(!map||!map.isStyleLoaded())return;
    if(!map.getSource('dh-nearest')){
      map.addSource('dh-nearest',{type:'geojson',data:{type:'FeatureCollection',features:[]}});
      map.addLayer({id:'dh-nearest-lines',type:'line',source:'dh-nearest',layout:{'line-join':'round','line-cap':'round'},paint:{'line-color':'#bd6b14','line-width':3,'line-opacity':.78,'line-dasharray':[2,1.5]}});
    }
    const start=orders.find(p=>p.id===selected);
    const features=start?(nearest||[]).slice(0,3).map((id,i)=>{
      const dest=orders.find(p=>p.id===String(id));if(!dest)return null;
      return {type:'Feature',properties:{priority:i},geometry:{type:'LineString',coordinates:[[start.coords[1],start.coords[0]],[dest.coords[1],dest.coords[0]]]}};
    }).filter(Boolean):[];
    map.getSource('dh-nearest').setData({type:'FeatureCollection',features});
  }
  function draw(data){
    if(!ready)return;
    for(const m of markers)m.remove();
    markers=[];
    orders=(Array.isArray(data.points)?data.points:[]).filter(valid).slice(0,250).map(x=>({id:String(x.id),kind:x.kind==='master'?'master':'new',coords:x.coords}));
    const selected=String(data.selected||'');
    for(const p of orders){
      const btn=document.createElement('button');
      btn.type='button';btn.className='pin '+p.kind+(p.id===selected?' selected':'');
      btn.textContent=p.kind==='new'?'!':'🔧';
      btn.title=(p.kind==='new'?'Ожидает':'На заказе')+' · №'+p.id;
      btn.addEventListener('click',()=>send('click',{id:p.id,kind:p.kind}));
      markers.push(new maplibregl.Marker({element:btn,anchor:'center'}).setLngLat([p.coords[1],p.coords[0]]).addTo(map));
    }
    updateLines(selected,data.nearest);
    if(data.fit)boundsFit();
    else if(data.center){
      const p=orders.find(x=>x.id===String(data.center));
      if(p)map.easeTo({center:[p.coords[1],p.coords[0]],zoom:Math.max(map.getZoom(),13),duration:250});
    }else if(selected && data.focus!==false){
      const p=orders.find(x=>x.id===selected);
      if(p)map.easeTo({center:[p.coords[1],p.coords[0]],zoom:Math.max(map.getZoom(),13),duration:250});
    }
  }
  try{
    if(!window.maplibregl)throw Error('Не удалось загрузить библиотеку карты');
    map=new maplibregl.Map({container:'map',style:'https://tiles.openfreemap.org/styles/liberty',center:DEFAULT_VIEW.center,zoom:DEFAULT_VIEW.zoom,attributionControl:false});
    map.addControl(new maplibregl.NavigationControl({showCompass:false}),'top-right');
    map.on('load',()=>{ready=true;setStatus('');send('ready');});
    map.on('error',e=>{if(!ready){setStatus('Сервис карты недоступен. Проверь интернет.');send('error',{message:'Ошибка загрузки OpenFreeMap'});}});
  }catch(e){setStatus('Ошибка запуска карты: '+(e.message||e));}
  window.addEventListener('message',e=>{
    if(e.source!==window.parent||!ORIGIN_RE.test(e.origin)||!e.data||e.data.dhAutoMap!==true)return;
    parentOrigin=e.origin;
    if(e.data.type==='ping'){send(ready?'ready':'loading');return;}
    if(!ready)return;
    if(e.data.type==='view'){
      const c=e.data.center,z=Number(e.data.zoom);
      if(Array.isArray(c)&&c.length===2&&Number.isFinite(c[0])&&Number.isFinite(c[1])&&Math.abs(c[0])<=85&&Math.abs(c[1])<=180)
        map.jumpTo({center:[c[1],c[0]],zoom:Number.isFinite(z)?Math.max(5,Math.min(16,z)):10.7});
      return;
    }
    if(e.data.type==='draw'){draw(e.data);return;}
    if(e.data.type==='fit')boundsFit();
  });
  parent.postMessage({dhAutoMap:true,type:'hello'},'*');
})();
