import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';

const cli=fileURLToPath(new URL('../cli.mjs',import.meta.url));
const read=file=>readFileSync(new URL('../examples/'+file,import.meta.url),'utf8');
function render(mode,source=read(mode==='timeline'?'work.mmd':'job.mmd'),config=JSON.parse(read(mode+'.json'))){
 const dir=mkdtempSync(join(tmpdir(),'dds-'+mode+'-'));
 const file=ext=>join(dir,'result.'+ext);
 try{
  writeFileSync(file('mmd'),source);
  writeFileSync(file('json'),JSON.stringify(config));
  execFileSync(process.execPath,[cli,mode,file('mmd'),file('json'),file('excalidraw'),'--svg',file('svg')]);
  const svg=readFileSync(file('svg'),'utf8');
  const {elements}=JSON.parse(readFileSync(file('excalidraw'),'utf8'));
  const byId=new Map(elements.map(e=>[e.id,e]));
  assert.equal(byId.size,elements.length);
  const labels=elements.filter(e=>e.type==='text').map(e=>e.text);
  assert.deepEqual([...svg.matchAll(/<text [^>]*>([^<]+)<\/text>/g)].map(m=>m[1]),labels);
  assert.equal(byId.get('title')?.text,config.title);
  assert.equal(byId.get('note')?.text,config.note);
  assert.doesNotMatch(svg,/arm64|정렬|예시 시간/);
  for(const e of elements){
   assert.equal(e.roughness,0);
   assert.ok(!e.roundness);
   if(e.type==='rectangle'){
    assert.equal(e.height,44);
    assert.equal(e.strokeColor,'#555555');
    const focused=mode==='timeline'&&config.focus&&e.id.startsWith('event-')&&
     byId.get(e.id.replace(/^event-/,'label-')).text.startsWith(config.focus+' ');
    const shaded=(mode==='structure'&&e.id.startsWith('header-'))||
     (mode==='memory'&&e.id.startsWith('field-')&&e.strokeStyle!=='dashed');
    assert.equal(e.backgroundColor,focused?'#e7f5ff':shaded?'#f0f0f0':'#ffffff',e.id);
   }
  }
  return {get:id=>byId.get(id),elements,labels};
 }finally{rmSync(dir,{recursive:true,force:true});}
}

function checkArrow(get,index,origin,destination){
 const a=get('ptr-'+index),from=get(origin),to=get(destination);
 assert.equal(a.startBinding.elementId,origin);
 assert.equal(a.endBinding.elementId,destination);
 assert.equal(a.startArrowhead,'circle_outline');
 assert.equal(a.endArrowhead,'triangle');
 assert.equal(a.x,from.x+from.width/2);
 assert.equal(a.y,from.y+from.height/2);
 assert.equal(a.x+a.points.at(-1)[0],to.x);
 assert.equal(a.y+a.points.at(-1)[1],to.y+to.height*a.endBinding.fixedPoint[1]);
 for(const e of [from,to])assert.ok(e.boundElements.some(b=>b.id===a.id));
 for(const [i,p] of a.points.entries())if(i)assert.ok(p[0]===a.points[i-1][0]||p[1]===a.points[i-1][1]);
 return a;
}

test('structure: bind each pointer to the value cell and the referenced header or first item',()=>{
 const {get}=render('structure');
 checkArrow(get,0,'field-Job-buf-right','header-Buffer-left');
 checkArrow(get,1,'field-Buffer-data-right','item-Bytes-0-left');
 assert.equal(get('item-Bytes-3-val').text,'0x44');
 assert.equal(get('size-Job').text,'size: 16 (0x10)');
 assert.equal(get('field-Job-state-desc').fontFamily,8);
 assert.equal(get('field-Job-buf-right').groupIds.length,2);
});

test('structure: skip, reverse and self pointers avoid other objects without automatic size labels',()=>{
 const source=`classDiagram
class A {
 Node* next
}
class Gap {
 int n
}
class B {
 Node* prev
 Node* self
}
A --> B : next
B --> A : prev
B --> B : self`;
 const {get,elements,labels}=render('structure',source,{values:{Gap:{n:0}}});
 assert.ok(!labels.some(l=>l.startsWith('size:')));
 assert.equal(get('field-Gap-n-val').text,'0');
 const bottom=Math.max(...elements.filter(e=>e.type==='rectangle').map(e=>e.y+e.height));
 const links=[checkArrow(get,0,'field-A-next-right','header-B-left'),checkArrow(get,1,'field-B-prev-right','header-A-left'),checkArrow(get,2,'field-B-self-right','header-B-left')];
 assert.notDeepEqual(links[0].endBinding.fixedPoint,links[2].endBinding.fixedPoint);
 for(const a of links)assert.ok(a.points.some(p=>a.y+p[1]>bottom));
});

test('timeline: one axis unit, proportional durations and only the actual overlap',()=>{
 const {get,labels}=render('timeline');
 assert.equal(get('axis-unit').text,'ms');
 assert.equal(labels.filter(s=>s==='ms').length,1);
 const x=t=>get('time-'+t).x;
 assert.equal(get('event-a2').x,x(2));
 assert.equal(get('event-b2').x,x(6));
 assert.equal(get('event-a2').width/get('event-b2').width,1.5);
 assert.equal(get('overlap-0').x,x(6));
 assert.equal(get('overlap-0').width,x(8)-x(6));
 assert.equal(get('duration-0').text,'동시 처리 2 ms');
});

test('timeline: explicit note, arbitrary unit, no spurious overlap or hard-coded lane count',()=>{
 const src=`gantt
 dateFormat x
 section One
 read :first, 3, 5
 section Two
 read :second, 5, 9
 section Three
 read :third, 6, 10`;
 const {get,labels}=render('timeline',src,{focus:'read',unit:'s',overlap:true,note:'sample',title:'Run'});
 assert.equal(get('axis-unit').text,'s');
 assert.equal(get('overlap-0'),undefined);
 assert.ok(labels.includes('read 4 s'));
 assert.equal(get('event-first').x,get('time-3').x);
 assert.equal(get('event-third').x+get('event-third').width,get('time-10').x);
});

test('memory: data-only output, one byte scale, exact end boundary and dashed padding',()=>{
 const cfg={...JSON.parse(read('memory.json')),platform:'arm64'};
 const {get,labels}=render('memory',undefined,cfg);
 assert.ok(!labels.includes('struct Job')&&!labels.includes('16 B'));
 const unit=(get('byte-16').x-get('byte-0').x)/16;
 for(const [off,size] of [[0,4],[4,1],[5,3],[8,8]]){
  assert.equal(get('field-'+off).x,get('byte-'+off).x);
  assert.equal(get('field-'+off).width,unit*size);
  assert.equal(get('size-'+off).width,unit*size);
  assert.equal(get('width-'+off).text,size+' B');
  assert.equal(get('field-'+off).strokeStyle,off===5?'dashed':'solid');
 }
});

test('memory: one field, explicit title and large sparse range do not allocate a tick per byte',()=>{
 const field={name:'content',off:0,size:500000};
 const {get,elements}=render('memory','classDiagram\nclass Packet {\n bytes content\n}',{
  title:'Packet',abi:{size:1000000,fields:[field]},padding_label:'padding'
 });
 assert.equal(get('name-500000').text,'padding');
 assert.equal(get('field-0').width,get('field-500000').width);
 assert.equal(elements.filter(e=>e.id.startsWith('byte-')).length,3);
});
