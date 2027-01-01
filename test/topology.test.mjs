import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {topologyPlan} from '../src/topology-plan.mjs';
import {validateSpec} from '../src/topology-layer-layout.mjs';

const cli=fileURLToPath(new URL('../cli.mjs',import.meta.url));
const example=file=>readFileSync(new URL('../examples/'+file,import.meta.url),'utf8');
const source=example('topology-layers.mmd');
const input=()=>JSON.parse(example('topology-layers.json'));
const assets=Array.from(topologyPlan(source,input()).nodes.values());

test('topology plan: class, boundaries and link labels do not imply arrowheads',()=>{
 const mmd=example('topology.mmd').replace('Control --> Mail','Control --- Mail');
 const config=JSON.parse(example('topology.json'));
 const {nodes,links}=topologyPlan(mmd,config);
 assert.equal(nodes.get('Control').kind,'focus');
 assert.equal(nodes.get('Internet').row,1);
 assert.deepEqual(links.map(l=>[l.from,l.to,l.directed,l.label]),[
  ['Staff','Control',true,'접속'],['Control','Business',true,''],
  ['Control','Mail',false,''],['Mail','Internet',true,'']
 ]);
 assert.throws(()=>topologyPlan(mmd,{...config,symbols:{Mail:'server'}}),/Conflicting/);
 assert.throws(()=>topologyPlan(mmd+'\nStaff --> Mail',config),/neighbouring/);
});

test('layer inputs reject manual positions, ambiguous ordering and unknown emphasis or leader IDs',()=>{
 for(const [change,message] of [
  [l=>l.annotations[0].x=0,/좌표/],
  [l=>l.annotations[0].anchor='absent',/자산 ID/],
  [l=>l.annotations[0].id='verify',/주석 ID/],
  [l=>l.order.pop(),/분석 단계 순서/],
  [l=>l.order[0]='verify',/분석 단계 순서/],
  [l=>l.emphasis.heading='absent',/emphasis.heading/],
  [l=>l.emphasis={color:'#111111'},/emphasis.heading/],
  [l=>l.emphasis.color='#ZZZZZZ',/hex/],
  [l=>l.presentation.directionalLeaders=['absent'],/directionalLeaders/],
  [l=>l.presentation.directionalLeaders=['verify','verify'],/directionalLeaders/],
  [l=>l.presentation.kind='pins',/presentation must name kind/],
  [l=>{l.presentation={kind:'badges'};delete l.order;},/Badges presentation requires order/],
  [l=>{l.presentation={kind:'badges',layout:'chronological'};},/Unknown presentation setting/],
  [l=>{l.presentation={kind:'badges',directionalLeaders:['receive']};},/Unknown presentation setting/]
 ]){
  const {layers}=input();change(layers);
  assert.throws(()=>validateSpec(layers,assets),message);
 }
});

function render(t,mmd,config,png=false){
 const dir=mkdtempSync(join(tmpdir(),'dds-topology-'));
 t.after(()=>rmSync(dir,{recursive:true,force:true}));
 const path=file=>join(dir,file),read=file=>readFileSync(path(file),'utf8');
 writeFileSync(path('source.mmd'),mmd);
 writeFileSync(path('config.json'),JSON.stringify(config));
 const args=[cli,'topology','source.mmd','config.json','scene.excalidraw','--svg','scene.svg','--layers','layers'];
 if(png)args.push('--png','scene.png');
 const run=()=>execFileSync(process.execPath,args,{cwd:dir,stdio:'pipe'});
 run();
 const {elements}=JSON.parse(read('scene.excalidraw'));
 const index=new Map(elements.map(e=>[e.id,e]));
 assert.equal(index.size,elements.length);
 const chromatic=c=>/^#[0-9a-f]{6}$/i.test(c)&&(c.slice(1,3)!==c.slice(3,5)||c.slice(3,5)!==c.slice(5,7));
 const accents=elements.filter(e=>chromatic(e.strokeColor)||chromatic(e.backgroundColor));
 const layers=readdirSync(path('layers')).sort();
 const view=f=>read(f).match(/viewBox="0 0 (\d+) (\d+)"/).slice(1).map(Number);
 const size=view('scene.svg');
 for(const f of layers){
  if(f.endsWith('.svg'))assert.deepEqual(view('layers/'+f),size);
 }
 if(png)for(const f of ['scene.png',...layers.filter(n=>n.endsWith('.png')).map(n=>'layers/'+n)]){
  const bytes=readFileSync(path(f));
  assert.equal(bytes.subarray(1,4).toString(),'PNG');
  assert.deepEqual([bytes.readUInt32BE(16),bytes.readUInt32BE(20)],size.map(v=>v*3));
 }
 return {elements,get:id=>index.get(id),layers,accents,read,run};
}

test('shared frame: two pins on one asset, one colored heading, three independent layers',t=>{
 const {elements,get,layers,accents,read,run}=render(t,source,input(),true);
 assert.deepEqual(layers,['annotations.png','annotations.svg','order.png','order.svg','topology.png','topology.svg']);
 assert.deepEqual(accents.map(e=>[e.text,e.strokeColor]),[['대출 자격 확인','#9d0924']]);
 assert.equal(elements.filter(e=>e.endArrowhead).length,7);
 const a=get('annotation-receive-line'),b=get('annotation-verify-line');
 assert.equal(a.customData.anchorId,'Desk');assert.equal(b.customData.anchorId,'Desk');
 assert.ok(a.x+a.points.at(-1)[0]<b.x+b.points.at(-1)[0]);
 assert.equal(a.endArrowhead,'arrow');assert.equal(b.type,'line');
 assert.equal(get('annotation-verify-pin').type,'ellipse');
 assert.equal(get('order-edge-0').endArrowhead,'triangle');
 for(const e of elements.filter(e=>e.customData?.layer))assert.ok(!e.startBinding&&!e.endBinding);
 assert.match(read('layers/annotations.svg'),/대출 자격 확인/);
 assert.doesNotMatch(read('layers/topology.svg'),/대출 자격 확인/);
 assert.doesNotMatch(read('layers/order.svg'),/대출 자격 확인/);
 assert.throws(run,/Refusing to overwrite/);
});


test('topology badge style attaches order badges and omits leaders and order arrows',t=>{
 const config=input();
 config.layers={presentation:{kind:'badges'},annotations:config.layers.annotations,order:config.layers.order,emphasis:config.layers.emphasis};
 const {elements,get,layers,read}=render(t,source,config);
 assert.deepEqual(layers,['annotations.svg','order.svg','topology.svg']);
 assert.equal(elements.filter(e=>e.id.startsWith('annotation-')&&e.type==='arrow').length,0);
 assert.ok(get('ordinal-receive-circle'));assert.ok(get('legend-ordinal-receive-circle'));
 assert.equal(get('order-edge-0'),undefined);
 assert.match(read('layers/annotations.svg'),/예약 신청/);
});

test('no implied color, order, directional leaders or network direction',t=>{
 const config=input();config.layers={annotations:config.layers.annotations};
 const {elements,layers,accents}=render(t,source.replaceAll(' --> ',' --- '),config);
 assert.deepEqual(layers,['annotations.svg','topology.svg']);
 assert.deepEqual(accents,[]);
 assert.equal(elements.filter(e=>e.endArrowhead||e.startArrowhead).length,0);
 assert.equal(elements.filter(e=>e.startBinding&&e.endBinding).length,3);
 assert.equal(elements.filter(e=>e.id.endsWith('-pin')).length,4);
});

test('reversed order is independent of each directed, dashed or undirected link',t=>{
 const config=input();config.layers.order.reverse();config.dashed=[0,1];
 const mmd=source.replace('Reader --> Desk','Desk --> Reader').replace('Desk --> Catalog','Desk --- Catalog');
 const {get}=render(t,mmd,config);
 const reversed=get('link-0'),plain=get('link-1'),forward=get('link-2');
 assert.deepEqual([reversed.startBinding.elementId,reversed.endBinding.elementId],['Desk','Reader']);
 assert.equal(reversed.endArrowhead,'arrow');assert.ok(reversed.points.at(-1)[0]<0);
 assert.equal(plain.strokeStyle,'dashed');assert.equal(plain.endArrowhead,null);
 assert.equal(forward.endArrowhead,'arrow');assert.ok(forward.points.at(-1)[0]>0);
 for(const [i,from] of config.layers.order.slice(0,-1).entries()){
  const edge=get('order-edge-'+i);
  assert.deepEqual([edge.customData.from,edge.customData.to],[from,config.layers.order[i+1]]);
  assert.equal(edge.endArrowhead,'triangle');assert.equal(edge.startArrowhead,null);
  // Notes on the same asset can swap pins. Check the tip against the next
  // badge, not a fixed screen direction, including the last leg of detours.
  const start=get('ordinal-'+from+'-circle'),end=get('ordinal-'+config.layers.order[i+1]+'-circle');
  assert.equal(start.customData.ordinal,i+1);assert.equal(end.customData.ordinal,i+2);
  const points=edge.points.map(([x,y])=>[edge.x+x,edge.y+y]);
  const gap=([x,y],circle)=>Math.hypot(x-circle.x-circle.width/2,y-circle.y-circle.height/2)-circle.width/2;
  const originGap=gap(points[0],start),tipGap=gap(points.at(-1),end);
  assert.ok(originGap>=0&&originGap<=12&&tipGap>=0&&tipGap<=12);
  assert.ok(tipGap<gap(points.at(-2),end));
 }
});
