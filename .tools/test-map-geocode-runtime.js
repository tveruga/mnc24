/* Regression: candidate -> geocodeOne -> local cache -> map marker. */
import fs from 'node:fs';
import assert from 'node:assert/strict';

const src=fs.readFileSync('map.js','utf8');
const host=fs.readFileSync('site/auto-map.js','utf8');
const html=fs.readFileSync('map.html','utf8');

function take(a,b){
  const i=src.indexOf(a),j=src.indexOf(b,i+a.length);
  assert(i>=0&&j>i,'Missing production section: '+a);
  return src.slice(i,j);
}
const code=[
  take('  const n=s=>','  const CACHE_KEY='),
  take('  const CITY_ZONES=','  function setCityView'),
  take('  const good=p=>','  const note=s=>'),
  take('  function addressQuery(r){','  function rowsOfMasters'),
  take('  function scoreResult(','  async function photonRequest'),
  take('  async function geocodeOne(r){','  let geocodePromise')
].join('\n');
const factory=new Function('state','photonRequest','AbortController','setTimeout','clearTimeout',
  code+'\nreturn {geocodeOne,coords,scoreStreet,scoreResult,streetAndHouse};');
const FakeAbort=class{abort(){}};
const mockTimer=(cb,ms)=>{if(ms<3000)cb();return 0;};
const make=(state,photon)=>factory(state,photon,FakeAbort,mockTimer,()=>{});
const street={
  type:'Feature',properties:{name:'улица Ленина',city:'Красноярск',
    countrycode:'RU',osm_key:'highway',osm_value:'primary'},
  geometry:{coordinates:[92.8522218,56.0125327]}
};
const wrongVillage={
  type:'Feature',properties:{street:'улица Ленина',housenumber:'10',
    city:'Вознесенка',countrycode:'RU',osm_key:'building'},
  geometry:{coordinates:[93.2642299,56.0091791]}
};
const exact={
  type:'Feature',properties:{street:'улица Ленина',housenumber:'10',
    city:'Красноярск',countrycode:'RU',osm_key:'building'},
  geometry:{coordinates:[92.8,56.01]}
};
const row={address:'улица Ленина, 10',city:'Красноярск'};
const state={city:'Красноярск',cache:{},manual:{}};
const calls=[];
const runtime=make(state,async end=>{
  calls.push(end);return end==='structured'?[street]:[wrongVillage];
});
const approximate=await runtime.geocodeOne(row);
assert.equal(approximate.verified,true,'street lookup survives verification to cache');
assert.equal(approximate.approximate,true,'street is never mistaken for a house');
assert.equal(approximate.quality,'street');
assert.deepEqual(calls,['structured','api']);
state.cache['красноярск улица ленина 10 россия']=approximate;
assert.equal(runtime.coords(row)?.lat,56.0125327,'street marker appears after cache lookup');
const exactFound=await make(state,async()=>[exact]).geocodeOne(row);
assert.equal(exactFound.verified,true);
assert.equal(exactFound.approximate,false);
assert.equal(exactFound.quality,'house');
assert.equal(exactFound.lat,56.01);
const failure=await make(state,async()=>[wrongVillage]).geocodeOne(row);
assert.equal(failure.miss,true,'another settlement never becomes current-city marker');
assert(src.includes("const CACHE_KEY='dhAutoMapCacheV4'"),'old failed geocoder cache must reset');
assert(src.includes("name:r.kind==='master'?"),'master name retained');
assert(src.includes("approximate:c.approximate===true"),'quality forwarded to map host');
assert(host.includes("id:'dh-approx-ring'"),'approximate pins visible with amber outline');
assert(host.includes("id:'dh-master-labels'"),'master names still displayed');
assert(html.includes('жёлтый контур'),'approximate quality explained');
console.log('PASS synthetic Photon response -> approximate or exact cache -> map serialization');
