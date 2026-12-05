/* DIR HELPER auto-map — MapLibre native GeoJSON layers.
   Public page receives anonymous numeric IDs, coordinates and assigned master
   names solely for labels. Customer names, phones and addresses are NOT sent. */
(() => {
  'use strict';
  const ORIGIN_RE=/^moz-extension:\/\/[a-z0-9-]+$/i;
  const DEFAULT_VIEW={center:[92.872,56.012],zoom:10.65};
  const EMPTY={type:'FeatureCollection',features:[]};
  const status=document.getElementById('status');
  let parentOrigin='',map=null,ready=false,orders=[],selected='',currentNearest=[],pickMode=false,adsMode=false;
  const setStatus=t=>{status.textContent=t||'';status.classList.toggle('hidden',!t);};
  const send=(type,props={})=>{if(parentOrigin)parent.postMessage({dhAutoMap:true,type,...props},parentOrigin);};
  const valid=p=>p&&/^\d+$/.test(String(p.id))&&Array.isArray(p.coords)&&p.coords.length===2&&
    Number.isFinite(p.coords[0])&&Number.isFinite(p.coords[1])&&Math.abs(p.coords[0])<=85&&Math.abs(p.coords[1])<=180;
  const collection=features=>({type:'FeatureCollection',features});
  const nativePoint=p=>({type:'Feature',properties:{id:p.id,kind:p.kind,label:p.label||'',approx:p.approximate?1:0,color:p.color||'#d97706'},
    geometry:{type:'Point',coordinates:[p.coords[1],p.coords[0]]}});
  function fit(){
    if(!map||!orders.length)return;
    if(orders.length===1){
      map.easeTo({center:[orders[0].coords[1],orders[0].coords[0]],zoom:14,duration:280});
      return;
    }
    const bounds=new maplibregl.LngLatBounds();
    for(const p of orders)bounds.extend([p.coords[1],p.coords[0]]);
    map.fitBounds(bounds,{padding:{left:55,right:55,top:65,bottom:55},maxZoom:14,duration:280});
  }
  function updateLines(){
    if(!ready)return;
    // No routes for an assigned master or an unselected map.
    const start=orders.find(p=>p.id===selected&&p.kind==='new');
    const features=start?currentNearest.slice(0,3).map((id,i)=>{
      const dest=orders.find(p=>p.id===id);
      return dest?{type:'Feature',properties:{priority:i},
        geometry:{type:'LineString',coordinates:[
          [start.coords[1],start.coords[0]],[dest.coords[1],dest.coords[0]]
        ]}}:null;
    }).filter(Boolean):[];
    map.getSource('dh-lines').setData(collection(features));
  }
  function setSelected(value){
    selected=String(value||'');
    map.setFilter('dh-selection',['==',['get','id'],selected]);
    updateLines();
  }
  function draw(data){
    if(!ready)return;
    const next=new Map();
    for(const raw of Array.isArray(data.points)?data.points:[]){
      if(!valid(raw))continue;
      const kind=raw.kind==='master'?'master':'new';
      const p={
                id:String(raw.id),kind,coords:[raw.coords[0],raw.coords[1]],approximate:raw.approximate===true,
        color:data.mode==='ads'&&/^#[0-9a-f]{6}$/i.test(raw.color||'')?raw.color:'#d97706',
        // Text is a MapLibre text-field value, never parsed as HTML.
        label:kind==='master'?String(raw.name||'').replace(/[\u0000-\u001f\u007f]+/g,' ').trim().slice(0,64):''
      };
      next.set(p.id,p);
      if(next.size>=(data.mode==='ads'?1500:250))break;
    }
    orders=[...next.values()];adsMode=data.mode==='ads';
    // GeoJSON circles are placed by MapLibre's own renderer and stay fixed
    // to geocoordinates during pan/zoom. Do not remove/recreate DOM markers.
    map.getSource('dh-points').setData(collection(orders.map(nativePoint)));
    // Separate advertising mode: density heatmap. Regular dispatch map never
    // enables this layer or changes its pins/labels.
    map.setLayoutProperty('dh-ads-heat','visibility',
      data.mode==='ads' && data.heat!==false?'visible':'none');
    currentNearest=(Array.isArray(data.nearest)?data.nearest:[]).map(String);
    setSelected(data.selected);
    if(data.fit)fit();
    // Never auto-pan for routine geocode refreshes; only on an explicit
    // user selection. This prevents the "jumping map" symptom.
    else if(data.center){
      const p=orders.find(x=>x.id===String(data.center));
      if(p)map.easeTo({center:[p.coords[1],p.coords[0]],
        zoom:Math.max(map.getZoom(),13),duration:220});
    }
  }
  function addLayers(){
    map.addSource('dh-points',{type:'geojson',data:EMPTY});
    map.addSource('dh-lines',{type:'geojson',data:EMPTY});
    map.addLayer({id:'dh-ads-heat',type:'heatmap',source:'dh-points',
      layout:{visibility:'none'},
      paint:{
        'heatmap-weight':1,
        'heatmap-intensity':['interpolate',['linear'],['zoom'],8,0.65,14,1.3],
        'heatmap-radius':['interpolate',['linear'],['zoom'],8,17,14,42],
        'heatmap-opacity':0.65,
        'heatmap-color':['interpolate',['linear'],['heatmap-density'],
          0,'rgba(250,204,21,0)',0.15,'rgba(250,204,21,0.25)',
          0.4,'rgba(249,115,22,0.55)',0.75,'rgba(234,88,12,0.75)',
          1,'rgba(185,28,28,0.9)']
      }});
    map.addLayer({id:'dh-lines-layer',type:'line',source:'dh-lines',
      layout:{'line-join':'round','line-cap':'round'},
      paint:{'line-color':'#bd6b14','line-width':3,'line-opacity':.8,'line-dasharray':[2,1.5]}});
    // Native circle layers do not depend on CSS position or DOM transforms.
    map.addLayer({id:'dh-selection',type:'circle',source:'dh-points',
      filter:['==',['get','id'],''],
      paint:{'circle-radius':16,'circle-color':'#facc15','circle-opacity':.92,
        'circle-stroke-color':'#fff','circle-stroke-width':1}});
    // Amber outline means a STREET CENTRE, not a confirmed house.
    map.addLayer({id:'dh-approx-ring',type:'circle',source:'dh-points',
      filter:['==',['get','approx'],1],
      paint:{'circle-radius':15,'circle-color':'#ffffff',
        'circle-opacity':0,'circle-stroke-color':'#f59e0b',
        'circle-stroke-width':3.5,'circle-stroke-opacity':.94}});
    map.addLayer({id:'dh-new',type:'circle',source:'dh-points',
      filter:['==',['get','kind'],'new'],
      paint:{'circle-radius':10,'circle-color':['get','color'],
        'circle-stroke-color':'#ffffff','circle-stroke-width':2}});
    map.addLayer({id:'dh-master',type:'circle',source:'dh-points',
      filter:['==',['get','kind'],'master'],
      paint:{'circle-radius':10,'circle-color':'#2563eb',
        'circle-stroke-color':'#ffffff','circle-stroke-width':2}});
    map.addLayer({id:'dh-centers',type:'circle',source:'dh-points',
      paint:{'circle-radius':2.5,'circle-color':'#ffffff'}});
    // Stable labels above BLUE master markers, using native map symbol glyphs.
    // Always track the same geographic point during dragging and zooming.
    map.addLayer({id:'dh-master-labels',type:'symbol',source:'dh-points',
      filter:['==',['get','kind'],'master'],
      layout:{
        'text-field':['get','label'],
        'text-font':['Noto Sans Regular'],
        'text-size':12,
        'text-anchor':'bottom',
        'text-offset':[0,-1.35],
        'text-max-width':16,
        'text-line-height':1.15,
        'text-allow-overlap':true,
        'text-ignore-placement':true,
        'text-rotation-alignment':'viewport',
        'text-pitch-alignment':'viewport'
      },
      paint:{
        'text-color':'#183d68','text-halo-color':'#ffffff',
        'text-halo-width':2,'text-halo-blur':0.4
      }
    });
    // One map click handler prevents duplicate selection when a label
    // overlaps its blue marker and both layers are hit by the same click.
    map.on('click',e=>{
      if(pickMode)return;
      const results=map.queryRenderedFeatures(e.point,{layers:[
        'dh-master-labels','dh-master','dh-new'
      ]});
      let obj=results[0];
      // Advertising pins can overlap, or be temporarily absent from the rendered
      // feature index during source refresh. Match the actual native point radius.
      if(adsMode&&!obj){
        let best=null,distance=16;
        for(const p of orders){
          const pixel=map.project([p.coords[1],p.coords[0]]);
          const d=Math.hypot(pixel.x-e.point.x,pixel.y-e.point.y);
          if(d<=distance){distance=d;best=p;}
        }
        if(best)obj={properties:{id:best.id,kind:best.kind}};
      }
      if(obj&&/^\d+$/.test(String(obj.properties?.id||'')))
        send('click',{id:String(obj.properties.id),kind:obj.properties.kind, ...(adsMode?{point:{x:e.point.x,y:e.point.y}}:{})});
      else if(selected||adsMode)send('clear');
    });
    map.on('dragstart',()=>{if(adsMode)send('mapMove');});
    // Zoom must not dismiss a card immediately after selecting a point.
    for(const layer of ['dh-new','dh-master','dh-master-labels']){
      map.on('mouseenter',layer,()=>{if(!pickMode)map.getCanvas().style.cursor='pointer';});
      map.on('mouseleave',layer,()=>{map.getCanvas().style.cursor=pickMode?'crosshair':'';});
    }
  }
  try{
    if(!window.maplibregl)throw Error('Не удалось загрузить библиотеку карты');
    map=new maplibregl.Map({
      container:'map',style:'https://tiles.openfreemap.org/styles/liberty',
      center:DEFAULT_VIEW.center,zoom:DEFAULT_VIEW.zoom,attributionControl:false
    });
    map.addControl(new maplibregl.NavigationControl({showCompass:false}),'top-right');
    map.on('load',()=>{
      addLayers();ready=true;setStatus('');send('ready');
    });
    map.on('click',e=>{
      if(!pickMode)return;
      pickMode=false;map.getCanvas().style.cursor='';
      send('picked',{lat:e.lngLat.lat,lon:e.lngLat.lng});
    });
    map.on('error',()=>{
      if(!ready){setStatus('Сервис карты недоступен. Проверь интернет.');
        send('error',{message:'Ошибка загрузки OpenFreeMap'});}
    });
  }catch(e){setStatus('Ошибка запуска карты: '+(e.message||e));}
  window.addEventListener('message',e=>{
    if(e.source!==window.parent||!ORIGIN_RE.test(e.origin)||
       !e.data||e.data.dhAutoMap!==true)return;
    parentOrigin=e.origin;
    const m=e.data;
    if(m.type==='ping'){send(ready?'ready':'loading');return;}
    if(!ready)return;
    if(m.type==='view'){
      const c=m.center,z=Number(m.zoom);
      if(Array.isArray(c)&&c.length===2&&Number.isFinite(c[0])&&Number.isFinite(c[1])&&
         Math.abs(c[0])<=85&&Math.abs(c[1])<=180)
        map.jumpTo({center:[c[1],c[0]],
          zoom:Number.isFinite(z)?Math.max(5,Math.min(16,z)):DEFAULT_VIEW.zoom});
      return;
    }
    if(m.type==='pick'){
      pickMode=m.enabled===true;
      map.getCanvas().style.cursor=pickMode?'crosshair':'';
      return;
    }
    if(m.type==='draw'){draw(m);return;}
    if(m.type==='fit')fit();
  });
  parent.postMessage({dhAutoMap:true,type:'hello'},'*');
})();