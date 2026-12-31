import test from 'node:test';
import assert from 'node:assert/strict';
import {columnCenters,sequenceCenters,checkSpacing} from '../src/compact-spacing.mjs';

test('compact columns align across lanes and expand only the label-bearing gap',()=>{
 const cols=new Map([['A',0],['B',1],['C',2],['U',1]]);
 const centers=columnCenters(cols,id=>id==='A'?200:156,[{from:'A',to:'B',label:''},{from:'B',to:'C',label:'wide'},{from:'U',to:'C',label:'short'}],s=>s==='wide'?120:20);
 assert.equal(centers.get('B'),centers.get('U'));
 assert.equal(centers.get('B')-centers.get('A'),218);
 assert.equal(centers.get('C')-centers.get('B'),359);
 assert.equal(checkSpacing(undefined),false);
 assert.throws(()=>checkSpacing('unknown'),/Invalid spacing/);
});
test('sequence keeps short-message gaps small and reserves the selected central gap for long messages',()=>{
 const seq=sequenceCenters(['A','B','C','D'],[{from:'A',to:'B',text:'short'},{from:'A',to:'C',text:'long'},{from:'D',to:'B',text:'long'}],s=>s==='long'?200:16);
 const x=id=>seq.positions.get(id);
 assert.equal(x('B')-x('A'),168);
 assert.equal(x('C')-x('B'),289);
 assert.equal(x('D')-x('C'),168);
 assert.equal(seq.labelCenter('A','C'),(x('B')+x('C'))/2);
 assert.equal(seq.labelCenter('D','B'),(x('B')+x('C'))/2);
});
