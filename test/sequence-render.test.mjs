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

test('compact: local message width, reverse directions and binding stay correct',()=>{
 const source='sequenceDiagram\nparticipant A as 사용자\nparticipant B as 서비스\nparticipant C as 저장소\nA->>B: 요청\nB->>C: 신청 정보 저장 및 확인\nC-->>B: 결과\nB-->>A: 응답';
 const messages=[{from:'A',to:'B',text:'요청',role:'request'},{from:'B',to:'C',text:'신청 정보 저장 및 확인',role:'handoff'},{from:'C',to:'B',text:'결과',role:'response'},{from:'B',to:'A',text:'응답',role:'response'}];
 const {elements,svg}=render(source,{messages,spacing:'compact'});
 const x=id=>elements.find(e=>e.id==='lifeline-'+id).x;
 assert.ok(x('B')-x('A')<x('C')-x('B'));
 assert.ok(x('B')-x('A')<295);
 for(const [i,m] of messages.entries()){
  const a=elements.find(e=>e.id==='message-'+i),l=elements.find(e=>e.containerId===a.id);
  assert.equal(l.text,m.text);assert.ok(svg.includes(m.text));assert.ok(a.boundElements.some(k=>k.id===l.id));
  assert.equal(a.strokeStyle,m.role==='response'?'dashed':'solid');
 }
});

for(const spacing of ['compact','standard'])test('sequence '+spacing+': long participant aliases keep complete words and uniform boxes',()=>{
 const alias='[서비스] 사용자 인증 및 접근 권한 관리 서비스';
 const source='sequenceDiagram\nparticipant A as '+alias+'\nparticipant B as [서비스] DB\nA->>B: 조회\nB-->>A: 결과';
 const messages=[{from:'A',to:'B',text:'조회',role:'request'},{from:'B',to:'A',text:'결과',role:'response'}];
 const {elements}=render(source,{spacing,messages});
 const get=id=>elements.find(e=>e.id===id);
 const a=get('actor-A'),b=get('actor-B');
 assert.deepEqual([a.width,a.height],[b.width,b.height]);
 assert.ok(a.height>45&&a.width<=320);
 const label=elements.find(e=>e.containerId===a.id);
 assert.equal(label.text.split('\n').length,2);
 assert.equal(label.text.replaceAll('\n',' '),alias);
 assert.ok(label.x>=a.x&&label.x+label.width<=a.x+a.width);
 assert.ok(label.y>=a.y&&label.y+label.height<=a.y+a.height);
 for(const actor of [a,b]){
  const line=get('lifeline-'+actor.id.slice(6));
  assert.equal(line.y,actor.y+actor.height);
  assert.equal(line.x,actor.x+actor.width/2);
  for(const m of elements.filter(e=>e.type==='arrow'))assert.ok(m.y>=actor.y+actor.height+9);
 }
});

test('sequence rejects one oversized unbreakable word rather than splitting or expanding indefinitely',()=>{
 const source='sequenceDiagram\nparticipant A as '+('권한'.repeat(20))+'\nparticipant B as DB\nA->>B: 조회';
 const messages=[{from:'A',to:'B',text:'조회',role:'request'}];
 assert.throws(()=>render(source,{spacing:'compact',messages}),e=>/참여자 이름이 어절 단위 두 줄에 들어가지 않음/.test(String(e.stderr)));
});

test('sequence: three or more mutually exclusive branch guards preserve order, messages and frame',()=>{
 const outcomes=[['인증 성공','로그인 완료'],['비밀번호 불일치','인증 실패'],['계정 잠김','잠금 안내'],['추가 인증 필요','인증 요청 안내']];
 const messages=[{from:'U',to:'S',text:'로그인',role:'request'},...outcomes.map(([,text])=>({from:'S',to:'U',text,role:'response'}))];
 const source=['sequenceDiagram','participant U as 사용자','participant S as 인증 서비스','U->>S: 로그인',
  ...outcomes.flatMap(([guard,message],i)=>[(i?'else ':'alt ')+guard,'S-->>U: '+message]),'end'].join('\n');
 const {elements,svg}=render(source,{spacing:'compact',messages});
 const byId=id=>elements.find(e=>e.id===id);
 const guards=elements.filter(e=>e.type==='text'&&e.id.startsWith('guard-')).sort((a,b)=>a.y-b.y);
 assert.deepEqual(guards.map(e=>e.text),outcomes.map(([guard],i)=>(i?'또는 · ':'조건 · ')+guard));
 assert.equal(elements.filter(e=>e.type==='rectangle'&&e.id.startsWith('frame-')).length,1);
 assert.equal(elements.filter(e=>e.type==='line'&&e.id.startsWith('divider-')).length,outcomes.length-1);
 const arrows=elements.filter(e=>e.type==='arrow').sort((a,b)=>a.y-b.y);
 assert.equal(arrows.length,messages.length);
 const frame=byId('frame-0');
 for(const [i,a] of arrows.entries()){
  const label=elements.find(e=>e.containerId===a.id);
  assert.equal(label.text,messages[i].text);assert.ok(a.boundElements.some(b=>b.id===label.id));
  assert.equal(a.strokeStyle,i?'dashed':'solid');
  assert.ok(svg.includes(messages[i].text));
  if(i)assert.ok(a.y>guards[i-1].y&&a.y<frame.y+frame.height);
 }
});
