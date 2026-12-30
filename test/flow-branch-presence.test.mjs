import test from 'node:test';
import assert from 'node:assert/strict';
import {relayout} from '../src/layout.js';

const options={mainHeight:83,otherHeight:83,boundLabels:true};

test('flow omits the alternative lane and title when every node is on the main path',()=>{
 const {els}=relayout(`flowchart LR
A["요청"]
B["처리"]
class A,B main`,options);
 assert.equal(els.some(e=>e.id==='exception-lane'||e.id==='exception-title'),false);
});

test('flow keeps the alternative lane when an off-main node exists',()=>{
 const {els}=relayout(`flowchart LR
A["요청"]
B["처리"]
C["대안"]
class A,B main`,options);
 assert.equal(els.some(e=>e.id==='exception-lane'),true);
 assert.equal(els.some(e=>e.id==='exception-title'),true);
});

test('compact flow requires a real directed main path, not all branch nodes in declaration order',()=>{
 const source='flowchart LR\nA["접수"]\nB["검사 A"]\nC["검사 B"]\nD["취합"]\nA --> B\nA --> C\nB --> D\nC --> D\nclass ';
 const strict={...options,geometryOnly:true,requireMainPath:true};
 assert.doesNotThrow(()=>relayout(source+'A,B,D main',strict));
 assert.throws(()=>relayout(source+'A,B,C,D main',strict),/Main path has no directed edge: B -> C/);
 assert.throws(()=>relayout(source+'D,B,A main',strict),/Main path has no directed edge: D -> B/);
});

test('compact alternative lane contains every final lower-lane node with clearance, including diamonds',()=>{
 const source=`flowchart LR
A["접수"]
B{"잔액 충분?"}
C["이체 실행"]
D["완료 기록"]
E["정보 요청"]
F{"기한 내 수신?"}
G["거절 기록"]
A --> B
B -->|예| C
B -->|아니오| E
C --> D
E --> F
F -->|예| B
F -->|아니오| G
class A,B,C,D main`;
 const {els}=relayout(source,{...options,spacing:'compact',geometryOnly:true,requireMainPath:true,measureLabel:s=>s.length*14});
 const lane=els.find(e=>e.id==='exception-lane');
 for(const id of ['E','F','G']){
  const b=els.find(e=>e.id===id);
  assert.ok(b.x-lane.x>=18,id+' left clearance');
  assert.ok(b.y-lane.y>=36,id+' top clearance');
  assert.ok(lane.x+lane.width-b.x-b.width>=18,id+' right clearance');
  assert.ok(lane.y+lane.height-b.y-b.height>=18,id+' bottom clearance');
 }
});

test('compact alternative lane extends 18px beyond a branch ending at the last main column',()=>{
 const source=`flowchart LR
A["접수"]
B{"잔액 충분?"}
C["이체 실행"]
D["완료 기록"]
E["이체 거절"]
F["거절 결과 기록"]
A --> B
B -->|예| C
B -->|아니오| E
C --> D
E --> F
class A,B,C,D main`;
 const {els}=relayout(source,{...options,spacing:'compact',geometryOnly:true,requireMainPath:true,measureLabel:s=>s.length*14});
 const lane=els.find(e=>e.id==='exception-lane'),last=els.find(e=>e.id==='F');
 assert.equal(lane.x+lane.width-last.x-last.width,18);
});
