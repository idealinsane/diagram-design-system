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
