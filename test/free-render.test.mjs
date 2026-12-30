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

test('TB CLI keeps lower and upper face ports for a branching layout, including native edge text',t=>{
 const dir=mkdtempSync(join(tmpdir(),'dds-tb-axis-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));
 const p=name=>join(dir,name);
 writeFileSync(p('source.mmd'),'flowchart TB\nA["새로운 과제"]\nB["직접 학습"]\nC["LLM에 위임"]\nD["독립 수행 검증"]\nE["결과 검증"]\nA -->|원리 미이해| B\nA -->|원리 이해| C\nB --> D\nC --> E');
 writeFileSync(p('config.json'),JSON.stringify({positions:{A:[1,0],B:[0,1],C:[2,1],D:[0,2],E:[2,2]},groups:[{id:'learning',title:'학습',nodes:['B','D']},{id:'delegation',title:'활용',nodes:['C','E']}]}));
 execFileSync(process.execPath,[cli,'free',p('source.mmd'),p('config.json'),p('out.excalidraw'),'--svg',p('out.svg')],{stdio:'pipe'});
 const {elements}=JSON.parse(readFileSync(p('out.excalidraw'),'utf8')), by=new Map(elements.map(e=>[e.id,e]));
 const ports=[];
 for(const a of elements.filter(e=>e.type==='arrow')){
  const from=by.get(a.startBinding.elementId),to=by.get(a.endBinding.elementId);
  const [sx,sy]=a.points[0], [ex,ey]=a.points.at(-1);
  assert.ok(Math.abs(a.y+sy-(from.y+from.height))<=.51);
  assert.ok(Math.abs(a.y+ey-to.y)<=.51);
  assert.ok(Math.abs(a.x+ex-(to.x+to.width/2))<=.51);
  assert.equal(a.endArrowhead,'arrow');
  if(from.id==='A')ports.push(a.x+sx);
 }
 assert.equal(ports.length,2);assert.notEqual(...ports);
 const svg=readFileSync(p('out.svg'),'utf8');assert.match(svg,/원리 미이해/);assert.match(svg,/원리 이해/);
});
test('TB alternate port is used when the primary would cover a real group heading',t=>{
 const dir=mkdtempSync(join(tmpdir(),'dds-tb-heading-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));
 const p=name=>join(dir,name);
 writeFileSync(p('source.mmd'),'flowchart TB\nA["Start"]\nB["Step"]\nC["End"]\nA --> B\nB --> C');
 writeFileSync(p('config.json'),JSON.stringify({positions:{A:[0,0],B:[1,1],C:[1,2]},groups:[{id:'section',title:'긴 그룹 제목 문구',nodes:['B','C']}]}));
 execFileSync(process.execPath,[cli,'free',p('source.mmd'),p('config.json'),p('out.excalidraw'),'--svg',p('out.svg')],{stdio:'pipe'});
 const {elements}=JSON.parse(readFileSync(p('out.excalidraw'),'utf8')), by=new Map(elements.map(e=>[e.id,e]));
 const a=by.get('free-edge-0'),b=by.get('B'),start=by.get('A');
 assert.ok(Math.abs(a.x+a.points[0][0]-(start.x+start.width))<=.51);
 assert.ok(Math.abs(a.x+a.points.at(-1)[0]-b.x)<=.51);
 const inner=by.get('free-edge-1'),c=by.get('C');
 assert.ok(Math.abs(inner.y+inner.points[0][1]-(b.y+b.height))<=.51);
 assert.ok(Math.abs(inner.y+inner.points.at(-1)[1]-c.y)<=.51);
});
test('compact CLI shortens unlabeled runs and expands only the intervals required by actual bound labels',t=>{
 const dir=mkdtempSync(join(tmpdir(),'dds-compact-gaps-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));const p=n=>join(dir,n);
 const graph='flowchart TB\nA["Input"]\nB["Step"]\nC["Result"]\nD["Other"]\nE["Work"]\nF["End"]\nA --> B\nB -->|검증| C\nD --> E\nE -->|자동화 결과를 독립적으로 검증| F';
 writeFileSync(p('source.mmd'),graph);
 writeFileSync(p('config.json'),JSON.stringify({positions:{A:[0,0],B:[0,1],C:[0,2],D:[0,3],E:[1,3],F:[2,3]},spacing:'compact'}));
 execFileSync(process.execPath,[cli,'free',p('source.mmd'),p('config.json'),p('out.excalidraw'),'--svg',p('out.svg')],{stdio:'pipe'});
 const {elements}=JSON.parse(readFileSync(p('out.excalidraw'),'utf8')),by=new Map(elements.map(e=>[e.id,e]));
 const gap=(a,b,axis)=>axis==='x'?by.get(b).x-(by.get(a).x+by.get(a).width):by.get(b).y-(by.get(a).y+by.get(a).height);
 assert.equal(gap('A','B','y'),32);assert.ok(gap('B','C','y')>=56);
 assert.equal(gap('D','E','x'),44);
 const a=by.get('free-edge-3'),label=elements.find(e=>e.type==='text'&&e.containerId===a.id);
 assert.equal(label.text,'자동화 결과를 독립적으로 검증');assert.ok(gap('E','F','x')>=label.width+29);
 assert.ok(a.boundElements.some(e=>e.id===label.id));
 for(const id of ['A','B','C','D','E','F']){assert.equal(by.get(id).width,156);assert.equal(by.get(id).height,83);}
});
