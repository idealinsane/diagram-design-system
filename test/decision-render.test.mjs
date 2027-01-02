import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdtempSync,readFileSync,rmSync,writeFileSync,existsSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {portOn,checkCenteredPorts} from '../src/port-centers.mjs';
import {diamondLabelFits,diamondInteriorHit} from '../src/decision-shape.mjs';
import {relation,tidy} from '../src/route-candidates.mjs';
const cli=fileURLToPath(new URL('../cli.mjs',import.meta.url));
const source='flowchart LR\nA["신청 접수"]\nB{"정보 존재?"}\nC["자동 심사"]\nD["결과 기록"]\nU["정보 요청"]\nA --> B\nB -->|예| C\nB -->|아니오| U\nC --> D\nU --> D';
for(const mode of ['free','flow','hierarchy']){
 test(mode+': explicit native decision, shape-aware binding and intact labels',t=>{
  const dir=mkdtempSync(join(tmpdir(),'dds-decision-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));const p=n=>join(dir,n);
  const graph=mode==='free'?source.replace('flowchart LR','flowchart TB').replace('정보 존재?','인증 정보 존재?'):source;
  const cfg=mode==='free'?{positions:{A:[1,0],B:[1,1],C:[0,2],U:[2,2],D:[1,3]}}:mode==='flow'?{main:['A','B','C','D']}:{phases:[{id:'p',name:'처리',nodes:['A','B','C','D','U']}],main_path:['A','B','C','D'],hierarchy:{p:['A','B','C','D','U']}};
  writeFileSync(p('source.mmd'),graph);writeFileSync(p('config.json'),JSON.stringify(cfg));
  const run=name=>execFileSync(process.execPath,[cli,mode,p('source.mmd'),p('config.json'),p(name+'.excalidraw'),'--svg',p(name+'.svg')],{stdio:'pipe'});
  run('valid');
  const {elements}=JSON.parse(readFileSync(p('valid.excalidraw'),'utf8')),by=new Map(elements.map(e=>[e.id,e]));
  const d=by.get('B'),label=elements.find(e=>e.type==='text'&&e.containerId==='B');
  assert.equal(d.type,'diamond');assert.equal(d.width,200);assert.equal(d.height,120);assert.ok(diamondLabelFits(label,d));
  assert.equal(label.text.replace(/\n/g,' '),mode==='free'?'인증 정보 존재?':'정보 존재?');
  assert.equal(by.get('A').type,'rectangle');assert.equal(by.get('A').width,156);assert.equal(by.get('A').height,83);
  const arrows=elements.filter(e=>e.type==='arrow'&&e.startBinding&&e.endBinding);
  assert.equal(arrows.length,5);assert.ok(!checkCenteredPorts(arrows,['A','B','C','D','U'].map(id=>by.get(id))).offCenter.length);
  const seen=[];
  for(const a of arrows){
   const from=a.startBinding.elementId,to=a.endBinding.elementId;if(from!=='B'&&to!=='B')continue;
   const points=a.points.map(([x,y])=>[a.x+x,a.y+y]),start=from==='B';
   assert.doesNotThrow(()=>portOn(start?points[0]:points.at(-1),d,.51,start?points[1]:points.at(-2)));
   assert.equal(diamondInteriorHit(points,d,.51),false);
   if(start){const label=elements.find(e=>e.type==='text'&&e.containerId===a.id);seen.push(label.text);assert.ok(a.boundElements.some(e=>e.id===label.id)); const port=portOn(points[0],d,.51,points[1]);assert.equal(port.offset,0);if(mode==='free')assert.equal(port.side,to==='C'?'left':'right');}
  }
  assert.deepEqual(seen.sort(),['아니오','예'].sort());
  assert.match(readFileSync(p('valid.svg'),'utf8'),/정보/);
  writeFileSync(p('source.mmd'),graph.replace('|아니오|','|예|'));
  assert.throws(()=>run('bad'),/Decision requires/);assert.ok(!existsSync(p('bad.svg'))&&!existsSync(p('bad.excalidraw')));
 });
}

// Exercise the authoring rule's actual example in every mode that supports
// explicit decisions. Outcome labels must not trigger automatic diamonds.
const outcomeSource=readFileSync(new URL('../references/features/nodes.md',import.meta.url),'utf8').match(/```text\n([\s\S]+?)\n```/)[1];
for(const mode of ['flow','hierarchy','free']){
 test(mode+': documented direct operation outcomes retain rectangle and bound result labels',t=>{
  const dir=mkdtempSync(join(tmpdir(),'dds-operation-outcomes-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));const p=n=>join(dir,n);
  const nodes=['A','B','C','D'];
  const cfg=mode==='free'?{positions:{A:[0,0],B:[1,0],C:[1,1],D:[2,0]}}:mode==='flow'?{main:['A','B','D']}:{phases:[{id:'p',name:'파일 처리',nodes}],main_path:['A','B','D'],hierarchy:{p:nodes}};
  writeFileSync(p('source.mmd'),outcomeSource);
  writeFileSync(p('config.json'),JSON.stringify({...cfg,spacing:'compact'}));
  execFileSync(process.execPath,[cli,mode,p('source.mmd'),p('config.json'),p('valid.excalidraw'),'--svg',p('valid.svg')],{stdio:'pipe'});
  const {elements}=JSON.parse(readFileSync(p('valid.excalidraw'),'utf8')),by=new Map(elements.map(e=>[e.id,e]));
  assert.ok(nodes.every(id=>by.get(id)?.type==='rectangle'));
  assert.ok(!elements.some(e=>e.type==='diamond'));
  const arrows=elements.filter(e=>e.type==='arrow'&&e.startBinding&&e.endBinding);
  assert.deepEqual(arrows.map(a=>a.startBinding.elementId+'->'+a.endBinding.elementId).sort(),['A->B','A->C','B->D','C->D']);
  for(const [to,result] of [['B','성공'],['C','실패']]){
   const a=arrows.find(e=>e.startBinding.elementId==='A'&&e.endBinding.elementId===to);
   const label=elements.find(e=>e.type==='text'&&e.containerId===a.id);
   assert.equal(label.text,result);assert.equal(a.endArrowhead,'arrow');
   assert.ok(a.boundElements.some(e=>e.id===label.id));
   assert.match(readFileSync(p('valid.svg'),'utf8'),new RegExp(result));
  }
 });
}

test('flow compact: decision branches use right and bottom vertices, merge preserves the main arrival',t=>{
 const dir=mkdtempSync(join(tmpdir(),'dds-lr-flow-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));
 const p=name=>join(dir,name);
 writeFileSync(p('source.mmd'),source);
 writeFileSync(p('config.json'),JSON.stringify({main:['A','B','C','D'],spacing:'compact'}));
 execFileSync(process.execPath,[cli,'flow',p('source.mmd'),p('config.json'),p('valid.excalidraw'),'--svg',p('valid.svg')]);
 const {elements}=JSON.parse(readFileSync(p('valid.excalidraw'),'utf8')),by=new Map(elements.map(e=>[e.id,e]));
 const arrows=elements.filter(e=>e.type==='arrow'&&e.startBinding&&e.endBinding);
 assert.equal(arrows.length,5);
 for(const a of arrows){
  const from=by.get(a.startBinding.elementId),to=by.get(a.endBinding.elementId);
  const points=a.points.map(([x,y])=>[a.x+x,a.y+y]);
  const port=portOn(points[0],from,.51,points[1]);
  assert.equal(port.side,a.id==='edge-2'?'bottom':'right');
  if(a.id==='edge-1'||a.id==='edge-2')assert.equal(port.offset,0);
  assert.equal(portOn(points.at(-1),to,.51,points.at(-2)).side,a.id==='edge-4'?'bottom':'left');
  if(['edge-0','edge-1','edge-3'].includes(a.id))assert.ok(points.every(p=>p[1]===points[0][1]),'aligned main path is straight');
 }
 assert.equal(by.get('B').type,'diamond');
 assert.equal(by.get('A').width,156);
 assert.ok(!checkCenteredPorts(arrows,['A','B','C','D','U'].map(id=>by.get(id))).offCenter.length);
 for(const label of ['예','아니오'])assert.ok(elements.some(e=>e.type==='text'&&e.text===label&&by.get(e.containerId)?.type==='arrow'));
});


test('flow compact: reciprocal connections share a diamond face and stay straight without reserving its vertex',t=>{
 const dir=mkdtempSync(join(tmpdir(),'dds-tip-conflict-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));
 const p=name=>join(dir,name);
 writeFileSync(p('source.mmd'),source+'\nU -->|재확인| B');
 writeFileSync(p('config.json'),JSON.stringify({main:['A','B','C','D'],spacing:'compact'}));
 execFileSync(process.execPath,[cli,'flow',p('source.mmd'),p('config.json'),p('valid.excalidraw'),'--svg',p('valid.svg')]);
 const {elements}=JSON.parse(readFileSync(p('valid.excalidraw'),'utf8')),by=new Map(elements.map(e=>[e.id,e]));
 const arrows=elements.filter(e=>e.type==='arrow'&&e.startBinding&&e.endBinding);
 const abs=a=>a.points.map(([x,y])=>[a.x+x,a.y+y]);
 assert.equal(arrows.length,6);
 const no=arrows.find(a=>a.startBinding.elementId==='B'&&a.endBinding.elementId==='U'),back=arrows.find(a=>a.startBinding.elementId==='U'&&a.endBinding.elementId==='B');
 const b=by.get('B'),np=abs(no),bp=abs(back);
 const outgoing=portOn(np[0],b,.51,np[1]),incoming=portOn(bp.at(-1),b,.51,bp.at(-2));
 assert.equal(outgoing.side,'bottom');assert.equal(incoming.side,'bottom');
 assert.ok(outgoing.offset<0&&incoming.offset>0,'both ports may leave the apex');
 assert.equal(outgoing.offset,-incoming.offset,'balanced offsets');
 assert.ok(np.every(p=>p[0]===np[0][0])&&bp.every(p=>p[0]===bp[0][0]),'both reciprocal arrows are straight');
 assert.equal(portOn(np.at(-1),by.get('U'),.51,np.at(-2)).side,'top');
 assert.equal(portOn(bp[0],by.get('U'),.51,bp[1]).side,'top');
 assert.ok(!checkCenteredPorts(arrows,['A','B','C','D','U'].map(id=>by.get(id))).offCenter.length);
 assert.notDeepEqual(np[0],bp.at(-1));
 for(const [i,a] of arrows.entries())for(const q of arrows.slice(i+1)){
  const m=relation(tidy(abs(a)),tidy(abs(q)));assert.equal(m.overlap,0);assert.equal(m.crossing,0);assert.equal(m.touch,0);
 }
});


for(const spacing of ['compact','standard']){
 test('hierarchy '+spacing+': native two-line diamond keeps planned geometry and exact ports',t=>{
  const dir=mkdtempSync(join(tmpdir(),'dds-hierarchy-two-line-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));const p=n=>join(dir,n);
  // Independent review fixture: the 19px native label previously expanded
  // the 200x120 decision to 200x124 after its routes were planned.
  const graph='flowchart LR\nA["Begin check-in"]\nD{"Check-in method?"}\nB["Scan QR"]\nC["Manual lookup"]\nE["Record attendance"]\nA --> D\nD -->|QR| B\nD -->|Manual| C\nB --> E\nC --> E';
  const cfg={spacing,phases:[{id:'p',name:'Check-in',nodes:['A','D','B','C','E']}],main_path:['A','D','B','E'],hierarchy:{p:['A',{id:'choice',title:'Check-in choice',items:['D','B','C']},'E']}};
  writeFileSync(p('source.mmd'),graph);writeFileSync(p('config.json'),JSON.stringify(cfg));
  execFileSync(process.execPath,[cli,'hierarchy',p('source.mmd'),p('config.json'),p('valid.excalidraw'),'--svg',p('valid.svg')],{stdio:'pipe'});
  const {elements}=JSON.parse(readFileSync(p('valid.excalidraw'),'utf8')),by=new Map(elements.map(e=>[e.id,e]));
  const d=by.get('D'),label=elements.find(e=>e.type==='text'&&e.containerId==='D');
  assert.deepEqual([d.type,d.width,d.height],['diamond',200,120]);
  assert.equal(label.text,'Check-in\nmethod?');
  assert.ok(diamondLabelFits(label,d));
  assert.ok(d.boundElements.some(e=>e.id===label.id));
  const arrows=elements.filter(e=>e.type==='arrow'&&e.startBinding&&e.endBinding);
  assert.equal(arrows.length,5);
  assert.ok(!checkCenteredPorts(arrows,['A','D','B','C','E'].map(id=>by.get(id))).offCenter.length);
  const actual=arrows.map(a=>a.startBinding.elementId+'->'+a.endBinding.elementId).sort();
  assert.deepEqual(actual,['A->D','B->E','C->E','D->B','D->C'].sort());
  for(const a of arrows.filter(a=>a.startBinding.elementId==='D'||a.endBinding.elementId==='D')){
   const ps=a.points.map(([x,y])=>[a.x+x,a.y+y]),out=a.startBinding.elementId==='D';
   assert.doesNotThrow(()=>portOn(out?ps[0]:ps.at(-1),d,.51,out?ps[1]:ps.at(-2)));
   assert.equal(diamondInteriorHit(ps,d,.51),false);
   if(out){const e=elements.find(e=>e.type==='text'&&e.containerId===a.id);assert.equal(e.text,a.endBinding.elementId==='B'?'QR':'Manual');assert.ok(a.boundElements.some(n=>n.id===e.id));}
  }
  assert.match(readFileSync(p('valid.svg'),'utf8'),/Check-in/);
 });
}

test('hierarchy: overview titles share a measured height and nested headings fit without splitting words',t=>{
 const dir=mkdtempSync(join(tmpdir(),'dds-hierarchy-heading-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));const p=n=>join(dir,n);
 const graph='flowchart LR\nA["신청"]\nQ{"자격 충족?"}\nB["자동 승인"]\nC["수동 심사"]\nD["결과 통지"]\nE["결제 요청"]\nT{"카드 선택?"}\nF["카드 결제"]\nG["계좌 결제"]\nH["완료"]\nA --> Q\nQ -->|예| B\nQ -->|아니오| C\nB --> D\nC --> D\nD --> E\nE --> T\nT -->|예| F\nT -->|아니오| G\nF --> H\nG --> H';
 const title='자격 검증 결과에 따른 승인 처리',phaseTitle='지원 자격 검증 및 신청 결과 통지';
 const cfg={spacing:'compact',phases:[{id:'p',name:phaseTitle,nodes:['A','Q','B','C','D']},{id:'p2',name:'결제',nodes:['E','T','F','G','H']}],
  main_path:['A','Q','B','D','E','T','F','H'],hierarchy:{p:['A','Q',{id:'approval',title,items:['B','C']},'D'],p2:['E','T','F','G','H']}};
 writeFileSync(p('source.mmd'),graph);writeFileSync(p('config.json'),JSON.stringify(cfg));
 execFileSync(process.execPath,[cli,'hierarchy',p('source.mmd'),p('config.json'),p('valid.excalidraw'),'--svg',p('valid.svg')],{stdio:'pipe'});
 const {elements}=JSON.parse(readFileSync(p('valid.excalidraw'),'utf8')),by=new Map(elements.map(e=>[e.id,e]));
 const a=by.get('overview-p'),b=by.get('overview-p2'),edge=by.get('overview-arrow-1');
 assert.equal(a.width,b.width);assert.equal(a.height,b.height);assert.ok(a.height>55);
 assert.equal(edge.y,a.y+a.height/2);assert.equal(edge.y,b.y+b.height/2);
 const label=elements.find(e=>e.containerId===a.id);
 assert.equal(label.text.replace('\n',' '),'01  '+phaseTitle);assert.equal(label.text.split('\n').length,2);
 const group=by.get('group-approval'),heading=by.get('title-approval');
 assert.equal(heading.text.replace('\n',' '),title);assert.equal(heading.text.split('\n').length,2);
 assert.ok(heading.x>=group.x+7&&heading.x+heading.width<=group.x+group.width-7);
 assert.ok(heading.y+heading.height<by.get('B').y);
 const inside=elements.filter(e=>e.type==='arrow'&&e.startBinding&&e.endBinding);
 assert.deepEqual(inside.map(e=>[e.startBinding.elementId,e.endBinding.elementId]),[['A','Q'],['Q','B'],['Q','C'],['B','D'],['C','D'],['E','T'],['T','F'],['T','G'],['F','H'],['G','H']]);
});

test('hierarchy documentation example renders multiple phases and a real nested group',t=>{
 const doc=readFileSync(new URL('../references/modes/hierarchy.md',import.meta.url),'utf8');
 const source=doc.match(/```text\n([\s\S]*?)\n```/)[1];
 const config=JSON.parse(doc.match(/```json\n([\s\S]*?)\n```/)[1]);
 const dir=mkdtempSync(join(tmpdir(),'dds-hierarchy-doc-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));const p=n=>join(dir,n);
 writeFileSync(p('source.mmd'),source);writeFileSync(p('config.json'),JSON.stringify(config));
 execFileSync(process.execPath,[cli,'hierarchy',p('source.mmd'),p('config.json'),p('valid.excalidraw'),'--svg',p('valid.svg')],{stdio:'pipe'});
 const {elements}=JSON.parse(readFileSync(p('valid.excalidraw'),'utf8')),by=new Map(elements.map(e=>[e.id,e]));
 assert.ok(config.phases.length>=2);
 for(const phase of config.phases)assert.ok(by.has('overview-'+phase.id)&&by.has('group-'+phase.id));
 const nested=config.phases.flatMap(phase=>config.hierarchy[phase.id].filter(item=>typeof item==='object').map(item=>({phase,item})));
 assert.ok(nested.length>=1);
 for(const {phase,item} of nested){
  const child=by.get('group-'+item.id),parent=by.get('group-'+phase.id);
  assert.ok(child.x>=parent.x&&child.x+child.width<=parent.x+parent.width&&child.y>parent.y&&child.y+child.height<=parent.y+parent.height);
 }
});
