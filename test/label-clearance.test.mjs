import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {placeBound} from '../src/native-labels.mjs';
import {horizontalLabelGap,labelRunGap,LABEL_PAD,LABEL_HEAD,LABEL_SHAFT} from '../src/label-clearance.mjs';
const cli=fileURLToPath(new URL('../cli.mjs',import.meta.url));
const label='검증 결과 및 후속 처리 상태 전달';
const main=['A','B','C','D'], nodes=[...main,'U','R'];
const edges=[['A','B',''],['B','C',label],['C','D',''],['A','U',''],['U','R',''],['R','D','']];
const source=['flowchart LR',...nodes.map(id=>id+'["'+id+'"]'),...edges.map(([a,b,l])=>a+' --> '+(l?'|'+l+'| ':'')+b)].join('\n');
function render(t,mode,source,config){
 const dir=mkdtempSync(join(tmpdir(),'dds-label-room-'));
 t.after(()=>rmSync(dir,{recursive:true,force:true}));
 const p=ext=>join(dir,'diagram.'+ext);
 writeFileSync(p('mmd'),source);writeFileSync(p('json'),JSON.stringify(config));
 execFileSync(process.execPath,[cli,mode,p('mmd'),p('json'),p('excalidraw'),'--svg',p('svg')]);
 return {elements:JSON.parse(readFileSync(p('excalidraw'))).elements,svg:readFileSync(p('svg'),'utf8')};
}
function check({elements,svg},text){
 const t=elements.find(e=>e.type==='text'&&e.text===text),a=elements.find(e=>e.id===t?.containerId);
 assert.ok(a?.boundElements.some(b=>b.id===t.id));
 assert.equal(a.endArrowhead,'arrow');
 const p=a.points.map(([x,y])=>[a.x+x,a.y+y]);
 assert.ok(p.every(q=>q[1]===p[0][1]),'long horizontal label must not need a detour');
 const lo=Math.min(p[0][0],p.at(-1)[0]),hi=Math.max(p[0][0],p.at(-1)[0]);
 assert.ok(t.x-lo>=LABEL_PAD+LABEL_SHAFT);
 const endGap=p[0][0]<p.at(-1)[0]?hi-t.x-t.width:t.x-lo;
 assert.ok(endGap>=LABEL_HEAD+LABEL_PAD+LABEL_SHAFT-.51,JSON.stringify({endGap,text}));
 assert.ok(svg.includes(text));
}
test('long labels reserve native width and visible shaft; no font shrinking',()=>{
 assert.equal(labelRunGap(94),177);
 assert.ok(horizontalLabelGap(200,14)>=Math.ceil(200/.7)+2);
 assert.ok(labelRunGap(94,false)<labelRunGap(94,true));
});
for(const mode of ['flow','hierarchy'])for(const spacing of ['standard','compact'])
test(mode+' '+spacing+': long label remains native, legible and straight',t=>{
 const config=mode==='flow'?{main,spacing}:{phases:[{id:'p',name:'처리',nodes}],main_path:main,hierarchy:{p:nodes},spacing};
 check(render(t,mode,source,config),label);
});
for(const spacing of ['standard','compact'])test('free '+spacing+': same-row long label retains the forward direction',t=>{
 const src='flowchart LR\nA["입력"]\nB["결과"]\nA --> |'+label+'| B';
 check(render(t,'free',src,{positions:{A:[0,0],B:[1,0]},spacing}),label);
});
for(const spacing of ['standard','compact'])test('sequence '+spacing+': long request and response preserve lifelines and direction',t=>{
 const src='sequenceDiagram\nparticipant A as 사용자\nparticipant B as 서비스\nA->>B: '+label+'\nB-->>A: 처리 결과 및 다음 단계 안내';
 const config={spacing,messages:[{from:'A',to:'B',text:label,role:'request'},{from:'B',to:'A',text:'처리 결과 및 다음 단계 안내',role:'response'}]};
 const out=render(t,'sequence',src,config);check(out,label);check(out,'처리 결과 및 다음 단계 안내');
});
test('topology: label clearance retains direction without hiding original head',t=>{
 const src='flowchart LR\nA["클라이언트"]:::icon_operator\nB["서비스"]:::focus\nA --> |'+label+'| B';
 check(render(t,'topology',src,{columns:[['A'],['B']]}),label);
});
for(const long of [false,true])test('stack: uniform local gap and outer top alignment ('+(long?'two lines':'one line')+')',t=>{
 const src='flowchart LR\nA["선택"]\nB["읽기"]\nS["규칙 선택표"]\nL1["L1 공통 원칙"]\nL2["'+(long?'L2 기능별 공통 설계 규칙':'L2 기능별 규칙')+'"]\nL3["L3 유형별 규칙"]\nA --> B\nA --> |참조| S\nB --> |참조| L1\nL1 --> L2\nL2 --> L3';
 const {elements}=render(t,'free',src,{spacing:'compact',positions:{A:[0,0],B:[1,0],S:[0,1],L1:[1,1],L2:[1,2],L3:[1,3]},groups:[{id:'rules',title:'설계 지침',nodes:['L1','L2','L3'],layout:'stack'}]});
 const get=id=>elements.find(e=>e.id===id);
 assert.equal(get('S').y,get('free-group-rules').y);
 const refs=elements.filter(e=>e.type==='text'&&e.text==='참조');assert.equal(refs.length,2);assert.equal(refs[0].y,refs[1].y);
 for(const id of ['L1','L2','L3'])assert.deepEqual([get(id).width,get(id).height],[156,long?65:45]);
 for(const i of [3,4]){
  const a=get('free-edge-'+i);
  assert.deepEqual(a.points,[[0,0],[0,31]]);
 }
 assert.ok(['A','B','S'].every(id=>get(id).height===83));
 assert.equal(elements.filter(e=>e.type==='arrow').length,5);
});

test('aligned vertical peers keep ports and independently safe fallback',()=>{
 const make=()=>[
  {type:'arrow',id:'a',x:0,y:0,width:0,height:100,points:[[0,0],[0,100]],endArrowhead:'arrow'},
  {type:'arrow',id:'b',x:100,y:0,width:0,height:160,points:[[0,0],[0,160]],endArrowhead:'arrow'},
  {type:'text',id:'ta',containerId:'a',x:0,y:0,width:20,height:18,text:'first'},
  {type:'text',id:'tb',containerId:'b',x:0,y:0,width:20,height:18,text:'second'}
 ];
 let es=make();placeBound(es);assert.equal(es[2].y,es[3].y);
 assert.deepEqual(es[0].points.at(-1),[0,100]);assert.deepEqual(es[1].points.at(-1),[0,160]);
 es=make();placeBound(es,{obstacles:[{id:'obstacle',x:80,y:5,width:40,height:57}]});
 assert.notEqual(es[2].y,es[3].y);assert.deepEqual(es[1].points.at(-1),[0,160]);
});
