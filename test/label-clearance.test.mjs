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
test('free: request and response use the actual outside gap between unequal actor frames',t=>{
 const src='flowchart TB\nU["신청"]\nR["접수"]\nD{"재고 있음?"}\nA["등록"]\nW["대기"]\nM["결과 전송"]\nV["결과 수신"]\nU -->|예약 요청| R\nR --> D\nD -->|있음| A\nD -->|없음| W\nA --> M\nW --> M\nM -->|예약·대기 결과| V';
 const cfg={spacing:'compact',positions:{U:[0,0],R:[1.5,0],D:[1.5,1],A:[1,2],W:[2,2],M:[1.5,3],V:[0,3]},
  groups:[{id:'user',title:'이용자',nodes:['U','V']},{id:'service',title:'도서관 서비스',nodes:['R','D','A','W','M']}],dashed:[6]};
 const {elements}=render(t,'free',src,cfg),left=elements.find(e=>e.id==='free-group-user'),right=elements.find(e=>e.id==='free-group-service');
 const lo=left.x+left.width,hi=right.x;
 const labels=elements.filter(e=>e.type==='text'&&['예약 요청','예약·대기 결과'].includes(e.text));
 assert.equal(labels.length,2);
 for(const l of labels){
  assert.ok(l.x>=lo+8&&l.x+l.width<=hi-8,JSON.stringify({lo,hi,l:l.text,x:l.x,w:l.width}));
  assert.ok(Math.abs(l.x+l.width/2-(lo+hi)/2)<.51);
 }
 assert.equal(elements.filter(e=>e.type==='arrow').length,7);
});
for(const spacing of ['standard','compact'])test('sequence '+spacing+': reciprocal skip messages share one safe vertical axis',t=>{
 const src='sequenceDiagram\nparticipant A as 앱\nparticipant B as 중계\nparticipant C as 서비스\nA->>C: 긴 요청 문구\nC-->>A: 결과';
 const cfg={spacing,messages:[{from:'A',to:'C',text:'긴 요청 문구',role:'request'},{from:'C',to:'A',text:'결과',role:'response'}]};
 const {elements}=render(t,'sequence',src,cfg);
 const [a,b]=['긴 요청 문구','결과'].map(text=>elements.find(e=>e.type==='text'&&e.text===text));
 assert.ok(Math.abs(a.x+a.width/2-b.x-b.width/2)<.51);
 const lines=elements.filter(e=>e.id.startsWith('lifeline-'));
 for(const t of [a,b])assert.ok(lines.every(l=>l.x<t.x-9||l.x>t.x+t.width+9));
 const boxes=elements.filter(e=>e.id.startsWith('actor-'));
 for(const t of [a,b])assert.ok(boxes.every(l=>t.x>=l.x+l.width+12-.01||t.x+t.width<=l.x-12+.01));
});

for(const spacing of ['standard','compact'])test('sequence '+spacing+': long participant columns reserve a projected-boundary label corridor',t=>{
 const src='sequenceDiagram\nparticipant A as [서버] 사용자 인증 및 접근 권한 관리 서비스\nparticipant B as 저장소\nA->>B: 저장 요청 및 결과 검증\nB-->>A: 완료';
 const cfg={spacing,messages:[{from:'A',to:'B',text:'저장 요청 및 결과 검증',role:'request'},{from:'B',to:'A',text:'완료',role:'response'}]};
 const {elements}=render(t,'sequence',src,cfg);
 const [a,b]=['A','B'].map(id=>elements.find(e=>e.id==='actor-'+id));
 assert.ok(a.width>144);assert.equal(a.width,b.width);
 for(const text of ['저장 요청 및 결과 검증','완료']){
  const l=elements.find(e=>e.type==='text'&&e.text===text);
  assert.ok(l.x>=a.x+a.width+12-.01&&l.x+l.width<=b.x-12+.01,JSON.stringify({text,labelX:l.x,width:l.width,left:a.x+a.width,right:b.x}));
 }
});
