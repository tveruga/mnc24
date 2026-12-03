/* Historical monthly CRM report bridge regression. */
import fs from 'node:fs';
import assert from 'node:assert/strict';
const dash=fs.readFileSync('dashboard.js','utf8');
const ads=fs.readFileSync('ads-map.js','utf8');
const html=fs.readFileSync('ads-map.html','utf8');
const start=dash.indexOf('function dhAdsReportPartner('),
  end=dash.indexOf('async function allRequestRows(',start);
assert(start>0&&end>start,'report partner classifier exists');
const classify=new Function(dash.slice(start,end)+'\nreturn dhAdsReportPartner;')();
const empty=(text,opts={})=>({
  textContent:text,
  querySelector:q=>opts.checkbox&&q.includes('checkbox')?opts.checkbox:null,
  getAttribute:k=>opts.attrs?.[k]||''
});
assert.equal(classify(empty('')),false,'plain blank P means own');
assert.equal(classify(empty('—')),false);
assert.equal(classify(empty('нет')),false);
assert.equal(classify(empty('✓')),true,'marked P means partner');
assert.equal(classify(empty('партнёр')),true);
assert.equal(classify(empty('?')),null,'do not guess unknown markers');
assert.equal(classify(empty('☑')),true);
assert.equal(classify(empty('',{checkbox:{
  getAttribute:k=>k==='aria-checked'?'false':null,
  matches:()=>false
}})),false);
assert(dash.includes('const addressIndex=col(t,/^адрес/i)'),'report rows include address only when column exists');
assert(dash.includes('const trs=[...t.el.querySelectorAll('),'read checkbox from original cell');
assert(dash.includes('partner:partnerIndex>=0?'),'partner must not be inferred if column absent');
assert(dash.includes('hasAddress&&hasPartner?valid.filter'),'do not forward unknown lead sources');
assert(dash.includes('await loadAllRaw(range,true)'),'use existing authenticated monthly history report');
assert(dash.includes("event.source!==iframe.contentWindow||event.origin!==extOrigin"),'trust only own embedded panel');
assert(!dash.includes("postMessage({dhAdsHistoryProbe:'result'"),'bridge sends filtered response explicitly');
assert(ads.includes('function probeHistory()'),'fallback starts only when initial listing incomplete');
assert(ads.includes("if(state.lastScan&&!state.lastScan.complete)probeHistory()"),
  'start after scanning ends, not while loading');
assert(ads.includes("e.source!==window.parent||e.origin!==CRM_ORIGIN"),
  'accept only CRM parent response');
assert(ads.includes("if(m.ok && m.hasAddress && m.hasPartner && Array.isArray(m.orders))"),
  'never map unknown partner status from report');
assert(ads.includes("Math.max(data.own||0,state.orders.length)"),'audit counts merged rows');
assert(html.includes('id="history"'),'user can repeat report inspection');
assert(ads.includes('history:state.history?'),'diagnostics include source metadata');
console.log('PASS history report, safe own/partner classification, private source messages, complete-source guards');
