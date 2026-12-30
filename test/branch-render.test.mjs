import test from 'node:test';
import assert from 'node:assert/strict';
import {portOn} from '../src/port-centers.mjs';
import {execFileSync} from 'node:child_process';
import {mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';

const cli=fileURLToPath(new URL('../cli.mjs',import.meta.url));
const main=['A','B','C','D'];
const names={A:'접수',B:'자동 확인',C:'자동 승인',D:'기록',R:'담당자 승인',U:'담당자 확인'};
const labeled=[['A','B','자동'],['B','C','검증'],['C','D','완료'],
 ['A','U','수동 검토'],['U','R','신청 확인'],['R','D','승인 완료']];

function render(t,mode,edges,pairs,spacing){
 const dir=mkdtempSync(join(tmpdir(),'dds-branches-'));
 t.after(()=>rmSync(dir,{recursive:true,force:true}));
 // Deliberately declare R before U. The lower path still runs U -> R.
 const nodes=Object.keys(names).filter(id=>edges.some(([a,b])=>a===id||b===id));
 const source=['flowchart LR',...nodes.map(id=>`${id}["${names[id]}"]`),
  ...edges.map(([a,b,label])=>`${a} --> ${label?'|'+label+'| ':''}${b}`)].join('\n');
 const config=mode==='flow'?{main,column_pairs:pairs,spacing}:{
  phases:[{id:'p',name:'처리',nodes,column_pairs:pairs}],main_path:main,hierarchy:{p:nodes},spacing
 };
 const path=ext=>join(dir,'diagram.'+ext);
 writeFileSync(path('mmd'),source);writeFileSync(path('json'),JSON.stringify(config));
 execFileSync(process.execPath,[cli,mode,path('mmd'),path('json'),path('excalidraw'),'--svg',path('svg')]);
 const {elements}=JSON.parse(readFileSync(path('excalidraw'),'utf8'));
 const byId=new Map(elements.map(e=>[e.id,e]));
 const labels=new Map(elements.filter(e=>e.type==='text'&&e.containerId).map(e=>[e.containerId,e]));
 for(const id of nodes)assert.equal(labels.get(id).textAlign,'center');
 for(const [i,[from,to,text]] of edges.entries()){
  const a=byId.get('edge-'+i);
  assert.deepEqual([a.startBinding.elementId,a.endBinding.elementId],[from,to]);
  assert.equal(a.startArrowhead,null);
  assert.equal(a.endArrowhead,'arrow');
  if(text){
   const label=labels.get(a.id);
   assert.equal(label.text,text);
   assert.ok(a.boundElements.some(b=>b.id===label.id));
  }
 }
 return {get:id=>byId.get(id),label:i=>labels.get('edge-'+i),svg:readFileSync(path('svg'),'utf8')};
}

// Excalidraw exports each bound label in a translated group. Check its left
// edge in the SVG too: identical editor coordinates alone are insufficient.
function svgLeft(svg,text){
 const end=svg.indexOf('>'+text+'</text>');
 assert.ok(end>=0,text);
 const group=svg.slice(svg.lastIndexOf('<g ',end),end);
 assert.match(group,/<rect [^>]*fill="#fff"/);
 assert.match(group,/<text [^>]*text-anchor="start"/);
 const tx=Number(group.match(/translate\(([-.\d]+)/)[1]);
 const x=Number(group.match(/<text [^>]*\bx="([-.\d]+)"/)[1]);
 return tx+x;
}

for(const mode of ['flow','hierarchy']){
 test(`${mode}: align unequal labels at split, middle and merge without changing bindings`,t=>{
  const {get,label,svg}=render(t,mode,labeled);
  assert.equal(get('B').x,get('U').x);
  assert.equal(get('C').x,get('R').x);
  assert.ok(get('U').x<get('R').x);
  assert.doesNotMatch(svg,/textLength=|lengthAdjust=/);
  for(const i of [0,1,2]){
   const upper=label(i),lower=label(i+3);
   assert.equal(upper.textAlign,'left');assert.equal(lower.textAlign,'left');
   assert.equal(upper.x,lower.x);
   assert.equal(svgLeft(svg,upper.text),svgLeft(svg,lower.text));
  }
  if(mode==='hierarchy'){
   const entry=get('edge-3'),[dx,dy]=entry.points.at(-1);
   assert.equal(entry.x+dx,get('U').x);
   assert.equal(entry.y+dy,get('U').y+get('U').height/2);
  }
 });
 test(`${mode}: explicit column_pairs override the default split-side peer`,t=>{
  const edges=[['A','B'],['B','C'],['C','D'],['A','U'],['U','D']];
  const {get}=render(t,mode,edges,[['C','U']]);
  assert.equal(get('C').x,get('U').x);
  assert.ok(get('B').x<get('U').x);
 });
}

for(const mode of ['flow','hierarchy']){
 test(mode+': compact keeps peer alignment, labels and bindings with mode-specific baseline gaps',t=>{
  const edges=labeled.map(([a,b,l],i)=>[a,b,i===1||i===4?undefined:mode==='flow'&&i===3?'추가 입력 내용을 다시 확인':l]);
  const {get,label}=render(t,mode,edges,undefined,'compact');
  assert.equal(get('B').x,get('U').x);assert.equal(get('C').x,get('R').x);
  const short=get('C').x-(get('B').x+get('B').width);
  if(mode==='flow')assert.equal(short,110,'approved baseline gap');
  else assert.ok(short<80,'unlabeled gap is compact');
  assert.ok(get('B').x-(get('A').x+get('A').width)>short);
  assert.ok(label(0)&&label(3)&&label(2)&&label(5));
  if(mode==='flow'){
   for(const [i,[from,to]] of edges.entries()){
    const a=get('edge-'+i),p=a.points.map(([x,y])=>[a.x+x,a.y+y]);
    // Preserve the forward lane's central faces; branching and rejoining
    // use the secondary face where the primary face serves the main path.
    assert.equal(portOn(p[0],get(from),.51,p[1]).side,i===3?'bottom':'right');
    assert.equal(portOn(p.at(-1),get(to),.51,p.at(-2)).side,i===5?'bottom':'left');
   }
   assert.equal(label(3).text,'추가 입력 내용을 다시 확인');
  }
 });
}
