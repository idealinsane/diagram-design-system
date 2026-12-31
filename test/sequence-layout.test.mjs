import test from 'node:test';
import assert from 'node:assert/strict';
import {sequenceLayout} from '../src/sequence-layout.mjs';
import {parseSequence} from '../src/sequence.js';

const actors=new Map([['W','[서비스] API'],['C','[고객사] 앱'],['J','[서비스] 큐'],['L','[고객사] 웹']]);
const messages=[{from:'C',to:'W',role:'request',text:'hello'}];
const input=[...actors.keys()];

test('group order and member order follow declarations, not the first message',()=>{
 const original=[...actors];
 for(const cfg of [messages,{messages}]){
  const layout=sequenceLayout(actors,cfg);
  assert.deepEqual(layout.order,['W','J','C','L']);
  assert.equal(layout.messages,messages);
 }
 assert.deepEqual([...actors],original);
});

test('any number of groups, including singleton and numeric tags, keep insertion order',()=>{
 const tagged=new Map([['A','[20] x'],['B','[3] y'],['C','[Team Z] api'],
  ['D','[3] z'],['E','[20] t'],['F','[__proto__] a'],['G','[team z] db']]);
 assert.deepEqual(sequenceLayout(tagged,[]).order,['A','E','B','D','C','G','F']);
});

test('compare normalized keys, without changing display text or translating names',()=>{
 const labels=['[ Café ] A','[연구 팀] B','[CAFE\u0301] C','[Research] D','[연구 팀] E'];
 const tagged=new Map(labels.map((label,i)=>[String(i),label]));
 assert.deepEqual(sequenceLayout(tagged,[]).order,['0','2','1','4','3']);
 assert.deepEqual([...tagged.values()],labels);
});

test('no built-in priority; renaming the groups cannot change placement',()=>{
 for(const [a,b] of [['피해자','공격자'],['west','east'],['R&D','현장 2']]){
  const tagged=new Map([['A',`[${a}] A`],['B',`[${b}] B`],['C',`[${a}] C`]]);
  assert.deepEqual(sequenceLayout(tagged,[]).order,['A','C','B']);
 }
});

test('one missing, empty or malformed prefix leaves all columns in source order',()=>{
 for(const label of ['웹','웹 [고객사]','[] 웹','[  ] 웹','[고객사 웹','[[팀]] 웹']){
  const mixed=new Map(actors).set('L',label);
  assert.deepEqual(sequenceLayout(mixed,messages).order,input);
 }
});

test('explicit order wins; false keeps source order even for fully tagged actors',()=>{
 const groups=[['J','W'],['L'],['C']];
 assert.deepEqual(sequenceLayout(actors,{messages,participant_groups:groups}).order,['J','W','L','C']);
 assert.deepEqual(sequenceLayout(actors,{messages,participant_groups:false}).order,input);
});

test('reject empty groups, omissions, duplicates, unknown IDs and invalid messages',()=>{
 for(const groups of [null,true,[],[[]],[input,[]],input,[['C','W']],[[...input,'C']],
  [['C','C'],['J','L']],[['C','W'],['J','X']],[['C','W'],['J',['L']]]]){
  assert.throws(()=>sequenceLayout(actors,{messages,participant_groups:groups}),/participant_groups/);
 }
 for(const cfg of [null,{},'text',{messages:{}}])assert.throws(()=>sequenceLayout(actors,cfg),/메시지 배열/);
});

test('sequence parser accepts repeated else only inside a non-nested alt',()=>{
 const header='sequenceDiagram\nparticipant A as A\nparticipant B as B\n';
 const body='alt First\nA->>B: one\nelse Second\nA->>B: two\nelse Third\nA->>B: three\nend';
 const {events,blocks}=parseSequence(header+body);
 assert.deepEqual(events.map(e=>e.type),['alt','msg','else','msg','else','msg','end']);
 assert.deepEqual(blocks,[{start:0,branches:2,end:6}]);
 assert.throws(()=>parseSequence(header+'else Outside\nA->>B: one'),/else 위치/);
 assert.throws(()=>parseSequence(header+'alt Outer\nalt Inner\nA->>B: one\nend\nend'),/중첩 alt/);
 assert.throws(()=>parseSequence(header+body.replace(/\nend$/,'')),/end로 닫히지/);
});
