// Regression: exact-address geocoding must never pin the wrong street/house.
const fs=require('node:fs');
const assert=require('node:assert/strict');
const main=fs.readFileSync('map.js','utf8');
const host=fs.readFileSync('site/auto-map.js','utf8');
function section(from,to){
 const start=main.indexOf(from),end=main.indexOf(to,start+from.length);
 assert(start>=0&&end>start,'missing helper: '+from);
 return main.slice(start,end);
}
const norm=v=>String(v||'').trim().toLowerCase().replace(/ё/g,'е').replace(/[\s,]+/g,' ');
const n=v=>String(v||'').trim();
const letters={
 а:'a',б:'b',в:'v',г:'g',д:'d',е:'e',ё:'e',ж:'zh',з:'z',и:'i',й:'y',
 к:'k',л:'l',м:'m',н:'n',о:'o',п:'p',р:'r',с:'s',т:'t',у:'u',ф:'f',
 х:'kh',ц:'ts',ч:'ch',ш:'sh',щ:'shch',ъ:'',ы:'y',ь:'',э:'e',ю:'yu',я:'ya'
};
const toLatin=v=>norm(v).replace(/[а-яё]/g,c=>letters[c]||c);
const zoneFor=city=>/красноярск/i.test(city)?
 {bbox:[92.15,55.55,94.08,56.6]}:null;
const helpers=section('  function cleanAddress(','  function setCityView(');
const scorer=section('  function scoreResult(','  async function photonRequest(');
const code=new Function('n','norm','toLatin','zoneFor','state',
 helpers+'\n'+scorer+'\nreturn {streetAndHouse,scoreResult};');
const {streetAndHouse,scoreResult}=code(n,norm,toLatin,zoneFor,{city:'Красноярск'});
for(const [input,street,house] of [
 ['улица Амурская, 18','улица Амурская','18'],
 ['Молодёжный проспект, 8, *','Молодёжный проспект','8'],
 ['проспект 60 лет Образования СССР, 54А','проспект 60 лет Образования СССР','54А'],
 ['улица 78-й Добровольческой Бригады, 11','улица 78-й Добровольческой Бригады','11'],
 ['улица Мира, 10, кв. 8','улица Мира','10'],
 ['улица Ленина, 15/1','улица Ленина','15/1']
]){
 assert.deepEqual(streetAndHouse(input),{street,house},'parsing: '+input);
}
function accept(properties,coords=[92.88,56.01],address='улица Амурская, 18'){
 const {street,house}=streetAndHouse(address);
 return scoreResult({type:'Feature',properties:{countrycode:'RU',...properties},
   geometry:{type:'Point',coordinates:coords}},
   {city:'Красноярск',address},street,house);
}
assert(accept({city:'Красноярск',street:'улица Амурская',housenumber:'18'}));
assert(accept({city:'Krasnoyarsk',street:'Amurskaya Street',housenumber:'18'}));
assert.equal(accept({city:'Красноярск',street:'улица Амурская'}),null,'reject street centroid');
assert.equal(accept({city:'Красноярск',street:'улица Амурская',housenumber:'19'}),null,'reject wrong house');
assert.equal(accept({city:'Красноярск',street:'улица Высотная',housenumber:'18'}),null,'reject other street with same number');
assert.equal(accept({city:'Красноярск',street:'проспект Амурская',housenumber:'18'}),null,'reject street type mismatch');
assert.equal(accept({city:'Москва',street:'улица Амурская',housenumber:'18'},[37.6,55.7]),null,'reject wrong city');
assert.equal(accept({city:'Ачинск',street:'улица Амурская',housenumber:'18'}),null,'reject wrong settlement');
assert.equal(accept({city:'Красноярск',street:'улица 60 лет Октября',housenumber:'54'}),null,'reject overlapping street words');
assert(host.includes("map.getSource('dh-points').setData"),'render native GeoJSON layers');
assert(!host.includes('new maplibregl.Marker'),'never recreate HTML markers on every update');
assert(host.includes("m.type==='pick'"),'support local manual correction');
assert(main.includes("const CACHE_KEY='dhAutoMapCacheV3'"),'invalidate old approximate cache');
assert(main.includes('select(state.selected,false)'),'no auto-pan during geocode updates');
console.log('Map stability/geocoding regression tests passed');
