import test from 'node:test';
import assert from 'node:assert/strict';
import {parseClasses,memoryParts,parseIntervals,intersections} from '../src/data-source.mjs';

const source=`classDiagram
direction LR
class Node {
 unsigned long count
 struct Node *next
}
class Tail
Node --> Tail : next`;

test('class member syntax keeps declaration order and pointer depth',()=>{
 const {records,edges}=parseClasses(source.replace('*next','** next'));
 assert.deepEqual([...records.keys()],['Node','Tail']);
 assert.deepEqual([...records.get('Node').values()],[
  {name:'count',type:'unsigned long',stars:''},{name:'next',type:'struct Node',stars:'**'}
 ]);
 assert.deepEqual(edges,[{from:'Node',to:'Tail',field:'next'}]);
});

test('reject missing declarations, ambiguous fields, non-pointers and duplicate links',()=>{
 for(const s of [source.replace('class Tail',''),source+'\nclass Tail',source.replace('*next','*count'),
  source.replace(': next',': count'),source+'\nNode --> Node : next',source.replace('}',''),source+'\nclass Broken {']){
  assert.throws(()=>parseClasses(s));
 }
});

const fields=[{name:'count',off:1,size:3},{name:'next',off:8,size:4}];
const abi={size:16,fields};
const parts=cfg=>memoryParts(source,{target:'Node',abi:cfg});
test('preserve leading, internal and trailing padding without inferring field sizes',()=>{
 assert.deepEqual(parts(abi),[{off:0,size:1,pad:true},fields[0],{off:4,size:4,pad:true},fields[1],{off:12,size:4,pad:true}]);
 const single='classDiagram\nclass Slice {\n uint8_t byte\n}';
 const field={name:'byte',off:0,size:1};
 assert.deepEqual(memoryParts(single,{abi:{size:1,fields:[field]}}),[field]);
});
test('do not invent a target, fields, offsets or alignment',()=>{
 for(const target of [undefined,'Missing','Tail'])assert.throws(()=>memoryParts(source,{target,abi}));
 for(const changes of [{size:0},{size:10},{size:Infinity},{align:3},{fields:[fields[0]]},{fields:[...fields].reverse()}]){
  assert.throws(()=>parts({...abi,...changes}));
 }
 for(const change of [{off:3},{off:-1},{off:4.5},{size:0},{size:Infinity},{name:'other'},{off:13}]){
  assert.throws(()=>parts({...abi,fields:[fields[0],{...fields[1],...change}]}));
 }
});

const work=`gantt
 dateFormat x
 section A
 run :a, 1, 5
 run :b, 6, 10
 section B
 run :c, 2, 8
 idle :d, 8, 9
 section C
 run :e, 3, 9`;
test('intersect repeated half-open intervals across all lanes, not only the first match',()=>{
 const lanes=parseIntervals(work);
 assert.deepEqual(intersections(lanes,'run'),[{start:3,end:5},{start:6,end:8}]);
 assert.deepEqual(intersections(lanes,'idle'),[]);
 assert.deepEqual(intersections([lanes[0]],'run'),[]);
 assert.deepEqual(intersections(parseIntervals(work.replace('2, 8','5, 6')),'run'),[]);
});
test('reject invalid time syntax, duplicate IDs, empty lanes, overlaps and unsafe endpoints',()=>{
 for(const s of [work.replace('6, 10','4, 6'),work.replace('6, 10','6, 6'),work.replace('6, 10','6, 9007199254740992'),
  work.replace(':b',':a'),work.replace('section A',''),work+'\nsection D',work.replace('1, 5','1, 2d'),work.replace('dateFormat x','dateFormat YYYY-MM-DD')]){
  assert.throws(()=>parseIntervals(s));
 }
});
