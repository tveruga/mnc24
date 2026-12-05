/* Isolated, read-only advertising archive. CRM contract verified 2026-12-03.
   Do not reuse the closed-order city report or the unfiltered working queue. */
const DHAdsHistory = (() => {
  const ORIGIN='https://mnc-lead-centre.ru', PATH='/admin/domain/customer-request/index';
  const FIELD='CustomerRequestSearch[dates]';
  const norm=s=>String(s??'').replace(/\s+/g,' ').trim();
  // Only explicit campaign fields; the partner flag and free-text descriptions
  // are not campaign identifiers.
  const campaignHead=/^(?:РК|Реклама|Рекламная кампания|Название (?:рекламной )?кампании)(?:\s*:)?$/i;
  function campaignValue(value){
    const text=norm(value);
    return /^(?:[-—–]+|0|нет|не указано|не выбрано|выберите(?:\s+.*)?|не задано)$/i.test(text)?'':text.slice(0,200);
  }
  function campaignFromDetail(doc){
    for(const label of doc.querySelectorAll('label,.control-label')){
      if(!campaignHead.test(norm(label.textContent)))continue;
      const field=(label.htmlFor&&doc.getElementById(label.htmlFor))||label.closest('.form-group,.field,td')?.querySelector('select,input:not([type=hidden]):not([type=file]),textarea');
      if(!field)continue;
      const value=campaignValue(field.tagName==='SELECT'?(field.value?field.selectedOptions?.[0]?.textContent:''):field.value);
      if(value)return value;
    }
    // Explicit CRM campaign name/id selects, not arbitrary source or partner IDs.
    for(const field of doc.querySelectorAll('select[name],input[name]')){
      if(!/^CustomerRequest\[(?:advertising_campaign_id|advertisingCampaignId|campaign_id|campaignId|advertising_campaign|campaign_name|advertising_campaign_name)\]$/i.test(field.name))continue;
      if(field.tagName==='SELECT'&&field.value){
        const value=campaignValue(field.selectedOptions?.[0]?.textContent);
        if(value)return value;
      }else if(/(?:campaign_name|advertising_campaign_name)\]$/i.test(field.name)){
        const value=campaignValue(field.value);if(value)return value;
      }
    }
    return '';
  }
  function range(period) {
    if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(period))throw Error('Недопустимый месяц');
    const [y,m]=period.split('-').map(Number),last=new Date(y,m,0).getDate();
    return `01.${period.slice(5)}.${y} 00:00 - ${last}.${period.slice(5)}.${y} 23:59`;
  }
  function url(period) {
    const u=new URL(PATH,ORIGIN);u.searchParams.set(FIELD,range(period));
    u.searchParams.set('sort','id');return u.href;
  }
  function partner(cell) {
    if(!cell)return null;
    if(cell.querySelector('.fa-check'))return true;
    const text=norm(cell.textContent);
    if(!text&&!cell.querySelector('*'))return false;
    if(/^(0|нет|—|-)$/.test(text))return false;
    if(/^(1|да|✓|✔)$/.test(text))return true;
    return null;
  }
  function parse(doc,source,period) {
    const u=new URL(source);
    if(u.origin!==ORIGIN||u.pathname!==PATH)throw Error('CRM: вход или неожиданный адрес ответа');
    const table=doc.querySelector('#cr-grid-table');
    if(!table)throw Error('CRM: таблица заявок отсутствует');
    const heads=Array.from(table.querySelectorAll('thead tr')).map(tr=>Array.from(tr.cells||tr.querySelectorAll('th,td')).map(c=>norm(c.textContent)))
      .sort((a,b)=>b.filter(Boolean).length-a.filter(Boolean).length)[0]||[];
    const idx=re=>heads.findIndex(h=>re.test(h));
    const id=idx(/^ID$/i),p=idx(/^П$/),date=idx(/^Время заявки$/i),address=idx(/^Адрес$/i),city=idx(/^Город$/i);
    const campaign=idx(campaignHead);
    const description=idx(/^(Описание|Неисправность|Проблема|Суть заявки|Что сделать|Характер работ|Комментарий)$/i),master=idx(/^Мастер$/i),status=idx(/^Статус$/i);
    if([id,p,date,address].some(i=>i<0))throw Error('CRM: изменились обязательные колонки');
    const field=doc.querySelector('input[name="'+FIELD+'"][type="text"]');
    if(norm(field?.getAttribute('value'))!==range(period))throw Error('CRM: фильтр месяца не подтверждён');
    const box=table.closest('.grid-view')||table.parentElement;
    const summary=norm(box.querySelector('.summary')?.textContent);
    const match=summary.match(/из\s+([\d\s]+)\.?$/i)||summary.match(/Всего\s+(\d+)\s+запис/i);
    const total=match?Number(match[1].replace(/\s/g,'')):null;
    const rows=[];
    for(const tr of table.querySelectorAll('tbody tr')) {
      const cells=Array.from(tr.cells||tr.querySelectorAll('td'));
      if(cells.length===1&&/Ничего не найдено|Нет результатов/i.test(norm(tr.textContent)))continue;
      const recordId=norm(cells[id]?.textContent).match(/^\d+/)?.[0];
      if(!recordId)throw Error('CRM: строка без ID');
      rows.push({id:recordId,partner:partner(cells[p]),date:norm(cells[date]?.textContent),
        campaign:campaign<0?'':campaignValue(cells[campaign]?.textContent),address:norm(cells[address]?.textContent),city:city<0?'':norm(cells[city]?.textContent),description:norm(cells[description]?.textContent),master:norm(cells[master]?.textContent),status:norm(cells[status]?.textContent)});
    }
    let next=null;
    const link=box.querySelector('.pagination li.next:not(.disabled) a[href], .pagination a[rel="next"]');
    if(link){
      const n=new URL(link.getAttribute('href'),source);
      if(n.origin!==ORIGIN||n.pathname!==PATH||n.searchParams.get(FIELD)!==range(period))throw Error('CRM: следующая страница потеряла фильтр');
      next=n.href;
    }
    return {rows,total,next,filterApplied:true};
  }
  async function collect(period,read,{maxPages=200,deadline=Date.now()+140000}={}) {
    const seen=new Map(),visited=new Set();let next=url(period),total=null,pages=0,error='',duplicates=0;
    try {
      while(next){
        if(pages>=maxPages||Date.now()>deadline)throw Error('Достигнут лимит выгрузки');
        if(visited.has(next))throw Error('CRM повторила страницу');
        visited.add(next);
        const page=await read(next,period);pages++;
        if(!page.filterApplied)throw Error('CRM: фильтр месяца не подтверждён');
        if(page.total===null||!Number.isInteger(page.total)||page.total<0)throw Error('CRM: неизвестно общее число заявок');
        if(total!==null&&total!==page.total)throw Error('CRM: количество заявок изменилось во время выгрузки');
        total=page.total;let added=0;
        for(const row of page.rows){
          if(seen.has(row.id)){
            duplicates++;
            if(JSON.stringify(seen.get(row.id))!==JSON.stringify(row))throw Error('CRM: конфликт данных одной заявки');
          }else{seen.set(row.id,row);added++;}
        }
        if(!added&&page.next)throw Error('CRM повторила содержимое страницы');
        next=page.next;
      }
      if(seen.size!==total)throw Error('CRM: загружены не все уникальные заявки');
    }catch(e){error=String(e.message||e);}
    let unknown=0,undated=0,partners=0,matched=0,noAddress=0;const orders=[];
    for(const row of seen.values()){
      const m=row.date.match(/^(\d{2})\.(\d{2})\.(\d{2}|\d{4})\s/);
      const year=m?(m[3].length===2?'20'+m[3]:m[3]):'';
      if(!m||`${year}-${m[2]}`!==period||+m[1]<1||+m[1]>new Date(+year,+m[2],0).getDate()){undated++;continue;}
      matched++;
      if(row.partner===true){partners++;continue;}
      if(row.partner!==false){unknown++;continue;}
      if(!row.address)noAddress++;
      orders.push({id:row.id,date:row.date,address:row.address,city:row.city,status:row.status,description:row.description,master:row.master,campaign:row.campaign||''});
    }
    const complete=!error&&!unknown&&!undated;
    return {ok:pages>0,err:pages?undefined:error,error,period,orders,own:pages?orders.length:null,
      scanned:seen.size,pages,total,complete,partial:!complete,unknown,undated,partners,matched,noAddress,
      duplicates,filterApplied:pages>0,source:'Архив CRM: Время заявки',
      finishReason:error?'archive-error':complete?'archive-complete':'unclassified-rows',
      scanVersion:8,pagingDetected:true,pagingKey:'page',checkedAt:Date.now()};
  }
  async function read(source,period){
    const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),20000);
    try{
      const response=await fetch(source,{credentials:'include',cache:'no-store',signal:controller.signal});
      if(!response.ok)throw Error('CRM HTTP '+response.status);
      return parse(new DOMParser().parseFromString(await response.text(),'text/html'),response.url,period);
    }finally{clearTimeout(timer);}
  }
  return {range,url,parse,collect,read,campaignFromDetail};
})();
if(typeof module!=='undefined')module.exports=DHAdsHistory;
