import test from 'node:test';
import assert from 'node:assert/strict';
import {sequenceLayout} from '../src/sequence-layout.mjs';

const actors=new Map([['W','[피해자] Web'],['C','[공격자] Client'],['J','[Victim] JVM'],['L','[ATTACKER] LDAP']]);
const messages=[{from:'C',to:'W',role:'request',text:'hello'}];
const input=[...actors.keys()];

test('fully tagged participants form stable owner groups, regardless of the first sender',()=>{
 const original=[...actors];
 for(const cfg of [messages,{messages}]){
  const layout=sequenceLayout(actors,cfg);
  assert.deepEqual(layout.order,['C','L','W','J']);
  assert.equal(layout.messages,messages);
 }
 assert.deepEqual([...actors],original);
 assert.deepEqual(sequenceLayout(new Map([['L','[공격자] L'],['C','[공격자] C']]),messages).order,['L','C']);
});

test('unknown, partial and unrelated tags do not imply ownership',()=>{
 for(const label of ['LDAP','[내부] LDAP','LDAP [공격자]','[attacker proxy] LDAP']){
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
