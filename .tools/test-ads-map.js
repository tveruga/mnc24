/* Regression: geography of own advertising leads, month filter and page scan. */
import fs from 'node:fs';
import assert from 'node:assert/strict';
const tg=fs.readFileSync('tg.js','utf8');
const dash=fs.readFileSync('dashboard.js','utf8');
const ads=fs.readFileSync('ads-map.js','utf8');
const html=fs.readFileSync('ads-map.html','utf8');
const host=fs.readFileSync('site/auto-map.js','utf8');
const a=tg.indexOf('function dhAdsDateParts('),b=tg.indexOf("browser.runtime.onMessage.addListener(m=>{",a);
assert(a>0&&b>a,'Monthly map parser and collector exist');
class FakeDate extends Date{
  constructor(...args){super(...(args.length?args:['2026-12-03T10:00:00']));}
  static now(){return new Date('2026-12-03T10:00:00').getTime();}
}
const rows=[
 {id:'111111',createdLocal:'03.12.2026 10:00',partner:false, address:'Амурская улица, 18', city:'Красноярск',status:'В работе СД'},
 {id:'111112',createdLocal:'02.12.2026 10:00',partner:true, address:'партнерская улица, 2', city:'Красноярск'},
 {id:'111113',createdLocal:'01.12.2026 10:00',partner:null, address:'неопределенная улица, 3', city:'Красноярск'},
 {id:'111114',createdLocal:'30.11.2026 10:00',partner:false, address:'улица Ленина, 10', city:'Красноярск'},
 {id:'111115',createdLocal:'16.11.2026 10:00',partner:false, address:'улица Мира, 22', city:'Красноярск'},
 {id:'111116',createdLocal:'02.11.2026 10:00',partner:true, address:'партнерская улица, 1', city:'Красноярск'},
 {id:'111117',createdLocal:'15.10.2026 10:00',partner:false, address:'старая улица, 4', city:'Красноярск'},
 {id:'111118',createdLocal:'10.09.2026 10:00',partner:false, address:'очень старая, 1', city:'Красноярск'}
];
function makePage(row,partner=true){
  return{rows:row,heads:['ID','П','Статус','Создано (лок)','Адрес','Город'],
    dates:{createdLocal:true,created:true,partner},total:8};
}
const pages={1:makePage(rows.slice(0,4)),2:makePage(rows.slice(4,7)),3:makePage(rows.slice(7,8)),4:makePage([])};
let calls=[];
const mk=(pageLoader=async p=>pages[p]||makePage([]))=>{
  const body=tg.slice(a,b);
  return new Function('dhFetchCountPage','dhMapBranchCity','Date',body+
   '\nreturn {dhAdsDateParts,dhAdsMapOrders};')(async (p,...args)=>{calls.push(p);return pageLoader(p,...args);},
     async()=>({city:'Красноярск',source:'CRM'}),FakeDate);
};
const instance=mk();
assert.equal(instance.dhAdsDateParts('03.12.2026 12:00').ym,'2026-12');
assert.equal(instance.dhAdsDateParts('2026-11-18 07:25').ym,'2026-11');
assert.equal(instance.dhAdsDateParts('31.11.2026'),null);
assert.equal(instance.dhAdsDateParts('03.12.26').ym,'2026-12');
const current=await instance.dhAdsMapOrders(0);
assert.equal(current.period,'2026-12');
assert.deepEqual(current.orders.map(x=>x.id),['111111']);
assert.equal(current.orders[0].status,'В работе СД','own includes all statuses including SD');
assert.equal(current.partners,1);
assert.equal(current.unknown,1);
assert.equal(current.source,'Время заявки (резерв: Создано лок)');
const last=await instance.dhAdsMapOrders(-1);
assert.equal(last.period,'2026-11');
assert.deepEqual(last.orders.map(x=>x.id),['111114','111115']);
assert(last.orders.every(x=>x.address&&!x.address.includes('партнерская')));
await assert.rejects(instance.dhAdsMapOrders(-2),/текущий и прошлый/);
const missing=mk(async p=>({...makePage(rows.slice(0,1),false),total:1}));
await assert.rejects(missing.dhAdsMapOrders(0),/колонку «П»/);
assert(dash.includes('adGeoSection()'), 'embed geo map after advertising reports');
assert(dash.includes('src="\${esc(src)}"'), 'iframe bound to extension URL');
assert(html.includes('id="now"') && html.includes('id="prev"'), 'both month controls exist');
assert(ads.includes("dhAdsMap:'orders',offset"), 'month switch requests filtered CRM data');
assert(ads.includes('browser.runtime.sendMessage({dhMapGeocode'), 'geocode address via privileged extension background');
assert(host.includes("id:'dh-ads-heat'"), 'marketing heatmap is available');

assert(tg.includes('maxPages=600'),'scanner must not silently stop at 100 pages');
assert(tg.includes("finishReason='page-limit'"),'scan cap must be explicit');
assert(tg.includes('dhAdsMapProgress'),'scan must publish live counts');
{
  const deepPages=150, pageSize=10, all=deepPages*pageSize;
  let owned=0, num=200000;
  const deepLoader=async page=>{
    if(page>deepPages)return makePage([]);
    const entries=[];
    for(let i=0;i<pageSize;i++){
      const target=(page<=8&&i===0)||(page>=110&&page<=121&&
        (page<121||i<8));
      if(target)owned++;
      entries.push({
        id:String(++num),
        createdLocal:target?'12.11.2026 10:00':page%2?'01.12.2026 10:00':'10.10.2026 10:00',
        partner:false,address:'Тестовая улица, '+i,city:'Красноярск',status:'Закрыта'
      });
    }
    return {...makePage(entries),total:all};
  };
  const heavy=mk(deepLoader);
  const x=await heavy.dhAdsMapOrders(-1);
  assert.equal(owned,126,'fixture: 126 of 1500 are November own orders');
  assert.equal(x.orders.length,126,
    'Nov 126 own orders must be found even if only 8 are on first 100 pages');
  assert.equal(x.pages,150);
  assert.equal(x.partial,false);
  assert.equal(x.complete,true);
  assert.equal(x.scanned,1500);
}


{
  // Replicates the observed 8-vs-126 failure: 'Создано (лок)' column is
  // present on every page, but values exist in just 8 of 126 November leads.
  const goal=126,rows=[],total=goal+15;
  for(let i=0;i<total;i++){
    const own=i<goal;
    rows.push({
      id:String(600000+i),
      createdLocal:own&&i<8?'16.11.2026 10:00':'',
      created:own?'16.11.2026 10:00':'03.12.2026 10:00',
      partner:false,address:'Тестовая улица, '+i,city:'Красноярск',
      status:'Закрыто'
    });
  }
  const old=mk(async page=>{
    const part=rows.slice((page-1)*12,page*12);
    return {...makePage(part),total:rows.length};
  });
  const result=await old.dhAdsMapOrders(-1);
  assert.equal(result.own,126,
    'all 126 should count, not the 8 with populated Created local');
  assert.equal(result.missingLocalForPeriod,118,
    '118 rows have no Created local value but a valid customer request date');
  assert.equal(result.complete,true);
  assert(result.pages>=12);
}
{
  // A conflicting local-created date must not overwrite the actual date
  // of the customer request when attributing an advertising month.
  const conflicting=mk(async page=>page===1?makePage([{
    id:'987654',created:'27.11.2026 15:00',
    createdLocal:'01.12.2026 08:00',partner:false,
    address:'улица Ленина, 10',city:'Красноярск'
  }]):makePage([]));
  const result=await conflicting.dhAdsMapOrders(-1);
  assert.equal(result.own,1);
  assert.equal(result.sourceMismatch,1);
}
assert(ads.includes('function audit()'), 'scan audit must not disappear after geocoding');
assert(ads.includes("id") || html.includes('id="copyDiag"'), 'diagnostics copy button available');


{
  // Yii/CRM can use a namespaced parameter instead of plain ?page=2.
  const source=tg.slice(tg.indexOf('function dhCountPageLink('),
    tg.indexOf('async function dhFetchCountPage('));
  const extract=new Function('URL',source+'\nreturn dhCountPageLink;')(URL);
  const links=[{
    getAttribute(){return '/admin/domain/customer-request/index?CustomerRequestSearch-page=2&sort=-created_at';}
  }];
  const doc={querySelectorAll:()=>links};
  const page=extract(doc,'https://mnc-lead-centre.ru/admin/domain/customer-request/index');
  assert.equal(page.key,'CustomerRequestSearch-page');
  const u=new URL(page.url);u.searchParams.set(page.key,'7');
  assert.equal(u.searchParams.get('CustomerRequestSearch-page'),'7');
}
{
  const paging={url:'https://mnc-lead-centre.ru/admin/domain/customer-request/index?CustomerRequestSearch-page=2',
    key:'CustomerRequestSearch-page'};
  let visited=0;
  const scanner=mk(async (page,sort,pager)=>{
    if(page>1){visited++;assert.equal(pager?.key,paging.key,'preserve native CRM page parameter');}
    const data=page===1?[{id:'988001',partner:false,created:'17.11.2026 10:00',
      createdLocal:'',address:'улица Ленина, 10',city:'Красноярск'}]:
      page===2?[{id:'988002',partner:false,created:'19.11.2026 10:00',
      createdLocal:'',address:'улица Мира, 22',city:'Красноярск'}]:[];
    return {...makePage(data),paging,total:2};
  });
  const result=await scanner.dhAdsMapOrders(-1);
  assert.equal(result.own,2);
  assert(visited>=1);
  assert.equal(result.pagingDetected,true);
}
assert(dash.includes('rkPrevious'), 'compare map with own count from CRM campaign report');
assert(ads.includes('function audit()'), 'persistent scan audit displayed even after geocoding');


{
  // Reported live case: plain CRM index lists 37 records but its month
  // selection is NOT set; the map must refuse to present six as complete.
  const baseline=mk(async page=>page===1?{
    ...makePage(Array.from({length:37},(_,i)=>({
      id:String(700000+i),partner:i>=6&&i<9,
      created:i<9?'10.11.2026 10:00':'02.12.2026 10:00',
      createdLocal:'',address:'улица Ленина, '+(i+1),city:'Красноярск'
    }))),total:37
  }:makePage([]));
  const result=await baseline.dhAdsMapOrders(-1);
  assert.equal(result.own,6);
  assert.equal(result.scanned,37);
  assert.equal(result.defaultTotal,37);
  assert.equal(result.complete,false,'37-row default list must NOT claim November is complete');
  assert.equal(result.finishReason,'default-list-limited');
}
{
  // A real GET form exposes the native date search inputs. No guessing
  // hard-coded Yii names; preserve selected city if it is in the form.
  const start=tg.indexOf('function dhAdsMonthSearchOptions(');
  const end=tg.indexOf('async function dhFetchCountPage(',start);
  assert(start>=0&&end>start,'native month range discovery helper missing');
  const getMonthOptions=new Function('URL',tg.slice(start,end)+
    '\nreturn dhAdsMonthSearchOptions;')(URL);
  const makeInput=(name,value)=>({
    name,value,type:'text',disabled:false,id:'',
    getAttribute:()=>''
  });
  const fields=[
    makeInput('CustomerRequestSearch[date_from]','01.12.2026'),
    makeInput('CustomerRequestSearch[date_to]','03.12.2026'),
    makeInput('CustomerRequestSearch[city]','Красноярск')
  ];
  const form={
    getAttribute:key=>key==='action'?'/admin/domain/customer-request/index':'get',
    querySelectorAll:()=>fields
  };
  const doc={querySelectorAll:()=>[form]};
  const got=getMonthOptions(doc,'https://mnc-lead-centre.ru/admin/domain/customer-request/index','2026-11');
  assert.equal(got.length,1);
  const url=new URL(got[0].url);
  assert.equal(url.searchParams.get('CustomerRequestSearch[date_from]'),'01.11.2026');
  assert.equal(url.searchParams.get('CustomerRequestSearch[date_to]'),'30.11.2026');
  assert.equal(url.searchParams.get('CustomerRequestSearch[city]'),'Красноярск');
}
{
  // Test choosing a wider November filter from a restricted default.
  const all=Array.from({length:140},(_,i)=>({
    id:String(800000+i),partner:i>=126,
    created:'12.11.2026 10:00',createdLocal:'12.11.2026 10:00',
    address:'улица Мира, '+(i+1),city:'Красноярск',status:'Закрыта'
  }));
  const limited=Array.from({length:37},(_,i)=>({
    id:String(900000+i),partner:i>=6&&i<9,
    created:i<9?'13.11.2026 10:00':'03.12.2026 10:00',
    createdLocal:'',address:'улица Ленина, '+i,city:'Красноярск'
  }));
  const fromUrl='https://mnc-lead-centre.ru/admin/domain/customer-request/index?CustomerRequestSearch%5Bdate_from%5D=01.11.2026&CustomerRequestSearch%5Bdate_to%5D=30.11.2026';
  const strong=mk(async (page,sort,paging,month)=>{
    if(!paging?.url){
      return {...makePage(limited),total:37,
        monthSearch:month?[{url:fromUrl,fieldNames:['CustomerRequestSearch[date_from]','CustomerRequestSearch[date_to]']}]:[]};
    }
    const rows=all.slice((page-1)*20,page*20);
    return {...makePage(rows),total:140};
  });
  const r=await strong.dhAdsMapOrders(-1);
  assert.equal(r.own,126);
  assert.equal(r.scanned,140);
  assert.equal(r.filterApplied,true);
  assert.equal(r.defaultTotal,37);
  assert.equal(r.filteredTotal,140);
  assert.equal(r.complete,true);
}
assert(ads.includes('function audit()'), 'show permanent month-source audit');
assert(ads.includes("filterCandidates"), 'safe diagnostics expose filter availability');

assert(host.includes("data.mode==='ads'"), 'marketing heatmap does not impact dispatch map');
console.log('PASS own/partner/unknown filter, current + previous month, bad dates, address data and heatmap');
