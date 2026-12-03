/* Map button origin and master label smoke/regression test (Node ESM). */
import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';

const genie=fs.readFileSync('genie.js','utf8');
const overlay=fs.readFileSync('map-overlay.js','utf8');
const content=fs.readFileSync('content.js','utf8');
const sidebar=fs.readFileSync('sidebar.js','utf8');
const outer=fs.readFileSync('overlay.js','utf8');
const launcher=fs.readFileSync('launcher.js','utf8');
const clientMap=fs.readFileSync('map.js','utf8');
const host=fs.readFileSync('site/auto-map.js','utf8');
const html=fs.readFileSync('site/auto-map.html','utf8');

assert(content.includes('window.__dhMapOverlay(b)'), 'CRM Map button must be the anchor');
assert(sidebar.includes("mapButton.getBoundingClientRect()"), 'mini-CRM Map button must give real position');
assert(sidebar.includes("dhMapOverlay:'toggle'"), 'mini-CRM must relay anchor to parent frame');
assert(outer.includes("frameRect.left+"),'iframe anchor translated to tab position');
assert(launcher.includes("{ file: 'map-overlay.js' }"), 'map overlay available in external site');
assert(host.includes("id:'dh-master-labels'"), 'native master label layer exists');
assert(host.includes("p.id===selected&&p.kind==='new'"), 'only selected new job can draw distance lines');
assert(host.includes("else if(selected)send('clear')"), 'blank map click clears proximity lines');
assert(clientMap.includes("nearest:selected?.kind==='new'?"), 'selected master must never show lines');
assert(clientMap.includes("function clearSelection()"), 'deselect action exists');
assert(clientMap.includes("row.id===state.selected?clearSelection():select(row.id)"), 'second click hides lines');
assert(clientMap.includes("if(msg.type==='clear')clearSelection()"), 'clear message handled');
assert(host.includes("'text-anchor':'bottom'"), 'master label is above pin');
assert(host.includes("'text-field':['get','label']"), 'label reads name field');
assert(host.includes("'text-allow-overlap':true"), 'do not hide master labels');
assert(host.includes("map.getSource('dh-points').setData"), 'native georeferenced labels');
assert(clientMap.includes("name:r.kind==='master'?"), 'only assigned master name forwarded');
assert(html.includes('auto-map.js?v=ads2'), 'host cache is busted');

const reduced={matchMedia:()=>({matches:false})};
vm.runInNewContext(genie,reduced);
const element={style:{},animate(frames,opts){return{frames,opts}}};
const a=reduced.dhGenie(element,false,'-120px 63px');
assert.equal(element.style.transformOrigin,'-120px 63px');
assert.equal(a.opts.direction,'normal');
const b=reduced.dhGenie(element,true,'-120px 63px');
assert.equal(element.style.transformOrigin,'-120px 63px');
assert.equal(b.opts.direction,'reverse');

const calls=[];
const fake={
  window:{},
  browser:{runtime:{getURL:x=>'moz-extension://test-uuid/'+x}},
  document:{
    documentElement:{append(){}},
    createElement(tag){
      return {
        tag,style:{},children:[],
        setAttribute(){},addEventListener(){},
        append(...c){this.children.push(...c)},
        focus(){},remove(){},
        getBoundingClientRect(){
          if(tag==='section')return {left:300,top:0,width:850,height:800};
          return {left:0,top:0,width:0,height:0};
        }
      };
    },
    addEventListener(){}
  },
  dhGenie(el,reverse,origin){
    const motion={onfinish:null,oncancel:null,cancel(){}};
    calls.push({reverse,origin,motion});return motion;
  }
};
vm.runInNewContext(overlay,fake);
const mapButton={getBoundingClientRect:()=>({left:140,top:48,width:80,height:30})};
fake.window.__dhMapOverlay(mapButton);
assert.equal(calls.length,1);
assert.equal(calls[0].reverse,false);
assert.equal(calls[0].origin,'-120.0px 63.0px');
calls[0].motion.onfinish();
fake.window.__dhMapOverlay();
assert.equal(calls.length,2);
assert.equal(calls[1].reverse,true);
assert.equal(calls[1].origin,calls[0].origin,'close returns to same Map button');
console.log('Map anchored animation + native master-label checks passed');
