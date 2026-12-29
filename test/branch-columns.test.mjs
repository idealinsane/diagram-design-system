import test from 'node:test';
import assert from 'node:assert/strict';
import {branchColumns} from '../src/branch-columns.mjs';

const edges=(...paths)=>paths.flatMap(ids=>ids.slice(1).map((to,i)=>({from:ids[i],to})));
const main=['A','B','C','D'];

test('automatic anchors follow edges through a longer branch, not declaration order',()=>{
 const alt=['A','U','V','R','D'];
 const {cols,branches}=branchColumns(main,['R','U','V'],edges(main,alt).reverse());
 assert.deepEqual(branches[0].lane,['U','V','R']);
 assert.deepEqual(main.map(id=>cols.get(id)),[0,1,3,4]);
 assert.deepEqual(alt.map(id=>cols.get(id)),[0,1,2,3,4]);
 assert.equal(cols.size,7);
});

test('a single peer defaults to the split and can be aligned to the merge instead',()=>{
 const links=edges(main,['A','U','D']);
 const automatic=branchColumns(main,['U'],links).cols;
 const explicit=branchColumns(main,['U'],links,[['C','U']]).cols;
 assert.equal(automatic.get('U'),automatic.get('B'));
 assert.equal(explicit.get('U'),explicit.get('C'));
 assert.notEqual(explicit.get('U'),explicit.get('B'));
});

test('explicit matches override only their own fork',()=>{
 const upper=[...main,'E','F','G'];
 const links=edges(upper,['A','U','D'],['D','V','G']);
 const {cols,branches}=branchColumns(upper,['V','U'],links,[['C','U']]);
 assert.equal(branches.length,2);
 assert.equal(cols.get('U'),cols.get('C'));
 assert.equal(cols.get('V'),cols.get('E'));
 assert.ok(upper.every((id,i)=>!i||cols.get(id)>cols.get(upper[i-1])));
 assert.throws(()=>branchColumns(upper,['V','U'],links,[['E','U']]),/same fork/);
});

test('reject repeated, reversed, out-of-branch and malformed pairs',()=>{
 const check=pairs=>branchColumns(main,['U','R'],edges(main,['A','U','R','D']),pairs);
 for(const pairs of [ [['B','U'],['C','U']], [['B','U'],['B','R']], [['B','R'],['C','U']] ]){
  assert.throws(()=>check(pairs),/one-to-one/);
 }
 assert.throws(()=>check([['A','U']]),/same fork/);
 assert.throws(()=>check([['C','missing']]),/same fork/);
 assert.throws(()=>check([['C']]),/Expected/);
 assert.throws(()=>check('C:U'),/must be an array/);
});

test('ambiguous or overlapping alternatives defer to general routing',()=>{
 assert.equal(branchColumns(main,['U','R'],edges(main,['A','U','R','D'],['B','R'])),null);
 assert.equal(branchColumns(main,['U','R'],edges(main,['A','U','C'],['B','R','D'])),null);
});
