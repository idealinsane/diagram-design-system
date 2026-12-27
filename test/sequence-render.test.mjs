import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdtempSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';

const cli=fileURLToPath(new URL('../cli.mjs',import.meta.url));
function render(source,config){
 const dir=mkdtempSync(join(tmpdir(),'dds-sequence-'));
 const path=ext=>join(dir,'diagram.'+ext);
 try{
  writeFileSync(path('mmd'),source);
  writeFileSync(path('json'),JSON.stringify(config));
  execFileSync(process.execPath,[cli,'sequence',path('mmd'),path('json'),path('excalidraw'),'--svg',path('svg')]);
  const {elements}=JSON.parse(readFileSync(path('excalidraw'),'utf8'));
  return {elements,svg:readFileSync(path('svg'),'utf8')};
 }finally{rmSync(dir,{recursive:true,force:true});}
}

test('both directions across one, two and three gaps keep labels between lifelines',()=>{
 const ids=['A','B','C','D'];
 const messages=ids.slice(1).flatMap(to=>[
  {from:'A',to,text:'to '+to,role:'request'},
  {from:to,to:'A',text:'from '+to,role:'response'}
 ]);
 const source=['sequenceDiagram',...ids.map(id=>`participant ${id} as ${id}`),
  ...messages.map(m=>`${m.from}${m.role==='request'?'->>':'-->>'}${m.to}: ${m.text}`)].join('\n');
 const {elements,svg}=render(source,messages);
 const lines=elements.filter(e=>e.id.startsWith('lifeline-')).map(e=>e.x);
 assert.equal(lines.length,4);
 for(const [i,m] of messages.entries()){
  const label=elements.find(e=>e.containerId==='message-'+i);
  assert.equal(label.text,m.text);
  assert.ok(svg.includes(m.text));
  for(const x of lines)assert.ok(x<label.x-8||x>label.x+label.width+8);
 }
});

test('grouping moves columns and the conditional frame, not message direction or order',()=>{
 const source=`sequenceDiagram
participant C as [공격자] Client
participant W as [피해자] 웹서버
participant J as [피해자] JVM
participant L as [공격자] LDAP
C->>W: 요청
W->>L: 조회
L-->>W: 응답
alt 허용
W->>J: 내부 처리
else 중단
W-->>J: 중단 알림
end`;
 const messages=[
  {from:'C',to:'W',text:'요청',role:'request'},
  {from:'W',to:'L',text:'조회',role:'request'},
  {from:'L',to:'W',text:'응답',role:'response'},
  {from:'W',to:'J',text:'내부 처리',role:'handoff'},
  {from:'W',to:'J',text:'중단 알림',role:'notice'}
 ];
 const {elements,svg}=render(source,messages);
 const byId=id=>elements.find(e=>e.id===id);
 const x=id=>byId('lifeline-'+id).x;
 assert.ok(x('C')<x('L')&&x('L')<x('W')&&x('W')<x('J'));
 const frame=byId('frame-0');
 assert.ok(x('L')<frame.x&&frame.x<x('W')&&frame.x+frame.width>x('J'));
 const arrows=elements.filter(e=>e.type==='arrow').sort((a,b)=>a.y-b.y);
 assert.equal(arrows.length,messages.length);
 for(const [i,a] of arrows.entries()){
  const m=messages[i], label=elements.find(e=>e.containerId===a.id);
  assert.equal(label.text,m.text);
  assert.ok(a.boundElements.some(b=>b.id===label.id));
  assert.equal(a.strokeStyle,['response','notice'].includes(m.role)?'dashed':'solid');
  assert.equal(a.endArrowhead,'arrow');
  assert.ok(Math.abs(a.x-x(m.from))<5&&Math.abs(a.x+a.points.at(-1)[0]-x(m.to))<5);
  assert.ok(svg.includes(m.text));
 }
});

test('arbitrary group names form contiguous columns in both exports',()=>{
 const aliases={A:'[북] 앱',B:'[QA] API',C:'[서] 앱',D:'[북] 웹',E:'[서] 웹',F:'[qa] DB'};
 const source=['sequenceDiagram',...Object.entries(aliases).map(([id,name])=>`participant ${id} as ${name}`),
  'C->>A: 요청','A-->>C: 응답'].join('\n');
 const messages=[{from:'C',to:'A',text:'요청',role:'request'},{from:'A',to:'C',text:'응답',role:'response'}];
 const {elements,svg}=render(source,messages);
 const order=['A','D','B','F','C','E'];
 const lines=elements.filter(e=>e.id.startsWith('lifeline-')).sort((a,b)=>a.x-b.x);
 assert.deepEqual(lines.map(e=>e.id),order.map(id=>'lifeline-'+id));
 const labels=[...svg.matchAll(/<text [^>]*>([^<]+)<\/text>/g)].map(m=>m[1]);
 assert.deepEqual(labels.slice(0,order.length),order.map(id=>aliases[id]));
});
