// Карта открывается поверх CRM/мини-CRM — та же анимация «джинна», что в overlay.js.
// Не открываем новые вкладки и не покидаем текущую страницу.
(() => {
  if (window.__dhMapOverlay) return;
  let box=null, busy=false, anim=null, mapOrigin='100% 0%';
  const SRC=browser.runtime.getURL('map.html');
  function anchorOrigin(element, trigger) {
    // The animation starts from the actual «Карта» button, not the
    // browser toolbar / generic DIR HELPER corner.
    let point=null;
    if(trigger&&typeof trigger.getBoundingClientRect==='function'){
      const r=trigger.getBoundingClientRect();
      if(r.width&&r.height)point={x:r.left+r.width/2,y:r.top+r.height/2};
    }else if(trigger&&Number.isFinite(trigger.x)&&Number.isFinite(trigger.y)){
      point={x:trigger.x,y:trigger.y};
    }
    if(!point)return '100% 0%';
    const bounds=element.getBoundingClientRect();
    // Negative offsets are intentional when the clicked button is outside
    // the map panel's rectangle: scale and close exactly to its centre.
    return (point.x-bounds.left).toFixed(1)+'px '+(point.y-bounds.top).toFixed(1)+'px';
  }
  function open(trigger) {
    if(box||busy)return;
    const container=document.createElement('section');
    container.id='dh-map-overlay';
    container.setAttribute('role','dialog');
    container.setAttribute('aria-label','Карта заявок DIR HELPER');
    container.style.cssText='all:initial;box-sizing:border-box;position:fixed;top:0;right:0;width:min(100vw,min(1420px,max(660px,78vw)));height:100vh;z-index:2147483647;background:#f2f6f3;box-shadow:-14px 0 42px rgba(0,0,0,.4);display:flex;flex-direction:column;overflow:hidden;';
    // Header and close button live outside the map iframe so it can always be closed.
    const head=document.createElement('div');
    head.style.cssText='box-sizing:border-box;display:flex;justify-content:space-between;align-items:center;min-height:40px;height:40px;padding:0 12px 0 16px;flex-shrink:0;background:#1c1b22;color:#fbfbfe;font:600 14px "Segoe UI",system-ui,sans-serif;';
    const label=document.createElement('span');label.textContent='DIR HELPER · Карта заявок';
    const closeBtn=document.createElement('button');closeBtn.type='button';closeBtn.textContent='✕';closeBtn.setAttribute('aria-label','Закрыть карту');closeBtn.title='Закрыть карту';
    closeBtn.style.cssText='all:unset;box-sizing:border-box;display:grid;place-items:center;width:32px;height:30px;border-radius:7px;cursor:pointer;color:#fbfbfe;font:600 16px "Segoe UI",system-ui,sans-serif';
    closeBtn.addEventListener('mouseenter',()=>{closeBtn.style.background='#35343b';});
    closeBtn.addEventListener('mouseleave',()=>{closeBtn.style.background='transparent';});
    closeBtn.addEventListener('click',()=>close());
    head.append(label,closeBtn);
    const frame=document.createElement('iframe');
    frame.src=SRC;frame.setAttribute('title','Карта заявок и мастеров');
    frame.style.cssText='all:initial;display:block;width:100%;height:100%;min-height:0;flex:1;border:0;background:#f2f6f3;';
    container.append(head,frame);
    document.documentElement.append(container);
    box=container;busy=true;
    mapOrigin=anchorOrigin(container,trigger);
    const motion=dhGenie(container,false,mapOrigin);anim=motion;
    motion.onfinish=()=>{motion.cancel();if(anim===motion)anim=null;busy=false;};
    motion.oncancel=()=>{if(anim===motion)anim=null;busy=false;};
    closeBtn.focus({preventScroll:true});
  }
  function close() {
    if(!box)return;
    if(anim){anim.onfinish=null;anim.oncancel=null;anim.cancel();anim=null;busy=false;}
    if(busy)return;
    busy=true;
    const target=box,motion=dhGenie(target,true,mapOrigin);anim=motion;
    motion.onfinish=()=>{motion.cancel();target.remove();if(box===target)box=null;if(anim===motion)anim=null;busy=false;};
    motion.oncancel=()=>{if(anim===motion)anim=null;busy=false;};
  }
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&box&&!busy){e.preventDefault();close();}},true);
  window.__dhMapOverlay=(trigger)=>box?close():open(trigger);
})();
