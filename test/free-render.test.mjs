import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdtempSync,readFileSync,rmSync,writeFileSync,existsSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
const cli=fileURLToPath(new URL('../cli.mjs',import.meta.url));
test('free CLI renders independent cases, native labels and deterministic geometry; invalid input writes nothing',t=>{
 const dir=mkdtempSync(join(tmpdir(),'dds-free-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));
 const p=name=>join(dir,name);
 const config={title:'공통 원리',positions:{A:[0,0],B:[1,0],C:[0,1],D:[1,1]},groups:[{id:'first',title:'사례 A',nodes:['A','B']},{id:'second',title:'사례 B',nodes:['C','D']}]};
 writeFileSync(p('source.mmd'),'flowchart LR\nA["대상 A"]\nB["결과 A"]\nC["대상 B"]\nD["결과 B"]\nA -->|검사| B\nC ---|관계| D');
 writeFileSync(p('config.json'),JSON.stringify(config));
 const run=name=>execFileSync(process.execPath,[cli,'free',p('source.mmd'),p('config.json'),p(name+'.excalidraw'),'--svg',p(name+'.svg')],{stdio:'pipe'});
 const read=name=>JSON.parse(readFileSync(p(name+'.excalidraw'),'utf8')).elements;
 run('first');run('second');
 const els=read('first'), by=new Map(els.map(e=>[e.id,e]));
 assert.equal(els.filter(e=>e.type==='arrow').length,2);
 for(const [i,from,to,head,label] of [[0,'A','B','arrow','검사'],[1,'C','D',null,'관계']]){
  const a=by.get('free-edge-'+i);
  assert.equal(a.startBinding.elementId,from);assert.equal(a.endBinding.elementId,to);
  assert.equal(a.endArrowhead,head);
  const text=els.find(e=>e.type==='text'&&e.containerId===a.id);
  assert.equal(text.text,label);assert.ok(a.boundElements.some(e=>e.id===text.id));assert.equal(text.strokeColor,'#1e1e1e');
 }
 assert.equal(by.get('A').x,by.get('C').x);assert.equal(by.get('B').x,by.get('D').x);
 const geom=elements=>elements.map(e=>({key:e.containerId??e.id,type:e.type,x:e.x,y:e.y,width:e.width,height:e.height,points:e.points,text:e.text}));
 assert.deepEqual(geom(els),geom(read('second')));
 const svg=readFileSync(p('first.svg'),'utf8');assert.match(svg,/검사/);assert.match(svg,/관계/);assert.match(svg,/fill="#fff"/);
 writeFileSync(p('config.json'),JSON.stringify({...config,positions:{...config.positions,B:[0,0]}}));
 assert.throws(()=>run('bad'));assert.equal(existsSync(p('bad.excalidraw')),false);assert.equal(existsSync(p('bad.svg')),false);
});
