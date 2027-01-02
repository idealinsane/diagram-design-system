import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdtempSync,readFileSync,rmSync,writeFileSync,existsSync,readdirSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {portOn} from '../src/port-centers.mjs';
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
 const svg=readFileSync(p('first.svg'),'utf8');assert.match(svg,/검사/);assert.match(svg,/관계/);assert.doesNotMatch(svg,/<mask\b|\smask="url\(#/);assert.match(svg,/fill="#fff"/);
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

test('group handoff labels stay on the straight TB axis before trying side ports',t=>{
 const dir=mkdtempSync(join(tmpdir(),'dds-group-handoff-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));const p=n=>join(dir,n);
 // Independent order-workflow author: cancel, retry, and alternative pickup.
 writeFileSync(p('source.mmd'),"flowchart TB\nA[\"주문 접수\"]\nB{\"재고 충분?\"}\nC[\"주문 취소\"]\nD[\"결제 요청\"]\nE{\"승인 성공?\"}\nF[\"결제 재시도\"]\nG{\"수령 방식?\"}\nH[\"택배 출고\"]\nI[\"방문수령\"]\nJ[\"배송 완료\"]\nK[\"수령 완료\"]\nA --> B\nB -->|충분| D\nB -->|부족| C\nD --> E\nE -->|성공| G\nE -->|실패| F\nF --> D\nG -->|택배| H\nG -->|방문| I\nH --> J\nI --> K");
 writeFileSync(p('config.json'),JSON.stringify({"spacing":"compact","positions":{"A":[1,0],"B":[1,1],"C":[2,1],"D":[1,2],"E":[1,3],"F":[2,2],"G":[1,4],"H":[0,5],"I":[2,5],"J":[0,6],"K":[2,6]},"groups":[{"id":"order","title":"주문 확인","nodes":["A","B","C"]},{"id":"payment","title":"결제","nodes":["D","E","F"]},{"id":"fulfillment","title":"출고·수령","nodes":["G","H","I"]},{"id":"completion","title":"완료","nodes":["J","K"]}]}));
 execFileSync(process.execPath,[cli,'free',p('source.mmd'),p('config.json'),p('out.excalidraw'),'--svg',p('out.svg')],{stdio:'pipe'});
 const {elements}=JSON.parse(readFileSync(p('out.excalidraw'),'utf8')),by=new Map(elements.map(e=>[e.id,e]));
 assert.equal(elements.filter(e=>e.type==='arrow').length,11);
 // The symmetric fulfillment decision has no collinear successor.
 // Its two native branch labels keep distinct apexes and downward tips.
 for(const [i,side] of [[7,'left'],[8,'right']]){
  const a=by.get('free-edge-'+i),d=by.get('G'),ps=a.points.map(([x,y])=>[a.x+x,a.y+y]);
  const p=portOn(ps[0],d,.51,ps[1]);assert.equal(p.side,side);assert.equal(p.offset,0);
  assert.ok(ps.at(-1)[1]>ps.at(-2)[1]);
 }
 for(const a of elements.filter(e=>e.type==='arrow')){
  const from=by.get(a.startBinding.elementId),to=by.get(a.endBinding.elementId),delta=to.y+to.height/2-from.y-from.height/2;
  assert.ok(delta*(a.points.at(-1)[1]-a.points.at(-2)[1])>=0,'TB tip must not oppose progress');
  if(delta<0){
   const ps=a.points.map(([x,y])=>[a.x+x,a.y+y]),port=portOn(ps.at(-1),to,.51,ps.at(-2));
   assert.equal(port.side,'bottom');assert.ok(ps.at(-1)[1]<ps.at(-2)[1],'TB return tip points up');
  }
 }
 const frames=elements.filter(e=>e.id.startsWith('free-group-'));
 assert.equal(frames.length,4);
 const toDecision=by.get('free-edge-3'),decision=by.get('E');
 assert.ok(toDecision.points.every(([x])=>x===toDecision.points[0][0]),'collinear incoming arrow stays straight with multiple decision ports');
 assert.ok(Math.abs(toDecision.x+toDecision.points.at(-1)[0]-decision.x-decision.width/2)<=.51);
 for(const [i,from,to,label] of [[1,'B','D','충분'],[4,'E','G','성공']]){
  const a=by.get('free-edge-'+i), start=by.get(from),end=by.get(to);
  assert.equal(a.startBinding.elementId,from);assert.equal(a.endBinding.elementId,to);
  assert.ok(a.points.every(([x])=>x===a.points[0][0]),'handoff should stay vertical: '+a.id);
  assert.ok(Math.abs(a.y+a.points[0][1]-(start.y+start.height))<=.51);
  assert.ok(Math.abs(a.y+a.points.at(-1)[1]-end.y)<=.51);
  const text=elements.find(e=>e.containerId===a.id&&e.type==='text');
  assert.equal(text.text,label);
  assert.ok(frames.every(g=>text.x+text.width<=g.x||text.x>=g.x+g.width||text.y+text.height<=g.y||text.y>=g.y+g.height||
   (text.x>g.x&&text.y>g.y&&text.x+text.width<g.x+g.width&&text.y+text.height<g.y+g.height)));
 }
});

test('LR CLI separates incoming apex and diagonal feedback while preserving its upward tip',t=>{
 const dir=mkdtempSync(join(tmpdir(),'dds-feedback-apex-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));const p=n=>join(dir,n);
 writeFileSync(p('source.mmd'),'flowchart LR\nA["개발"]\nB["코드 리뷰"]\nD{"수정 필요?"}\nE["배포"]\nA --> B\nB --> D\nD -->|예| A\nD -->|아니오| E');
 writeFileSync(p('config.json'),JSON.stringify({spacing:'compact',positions:{A:[0,0],B:[1,0],D:[1,1],E:[2,1]}}));
 execFileSync(process.execPath,[cli,'free',p('source.mmd'),p('config.json'),p('out.excalidraw'),'--svg',p('out.svg')],{stdio:'pipe'});
 const {elements}=JSON.parse(readFileSync(p('out.excalidraw'),'utf8')),by=new Map(elements.map(e=>[e.id,e]));
 const d=by.get('D'),abs=a=>a.points.map(([x,y])=>[a.x+x,a.y+y]),back=by.get('free-edge-2'),incoming=by.get('free-edge-1'),main=by.get('free-edge-3'),bp=abs(back),ip=abs(incoming),mp=abs(main);
 for(const [point,adj,side] of [[bp[0],bp[1],'left'],[ip.at(-1),ip.at(-2),'top'],[mp[0],mp[1],'right']]){
  const port=portOn(point,d,.51,adj);assert.equal(port.side,side);assert.equal(port.offset,0);
 }
 assert.ok(bp.at(-1)[1]<bp.at(-2)[1]);assert.ok(mp.at(-1)[0]>mp.at(-2)[0]);
 assert.equal(back.endBinding.elementId,'A');assert.equal(main.endBinding.elementId,'E');
 assert.equal(back.endArrowhead,'arrow');assert.equal(main.endArrowhead,'arrow');
});

test('free CLI can overlay shared layers on free-form assets and export independent layer files',t=>{
 const dir=mkdtempSync(join(tmpdir(),'dds-free-layers-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));
 const p=name=>join(dir,name);
 writeFileSync(p('source.mmd'),'flowchart LR\nA["사용자"]\nB["웹 앱"]\nC["데이터베이스"]\nA --> B\nB --> C');
 writeFileSync(p('config.json'),JSON.stringify({positions:{A:[0,1],B:[1,1],C:[2,1]},layers:{annotations:[{id:'gain',anchor:'B',heading:'입력으로 얻은 정보',detail:'자산 B에서 자격 증명을 확보'},{id:'move',anchor:'C',heading:'다음 자산으로 이동',detail:'같은 정보를 자산 C에 재사용'}],order:['gain','move']}}));
 execFileSync(process.execPath,[cli,'free',p('source.mmd'),p('config.json'),p('out.excalidraw'),'--svg',p('out.svg'),'--layers',p('layers')],{stdio:'pipe'});
 const {elements}=JSON.parse(readFileSync(p('out.excalidraw'),'utf8'));
 assert.ok(elements.some(e=>e.id==='annotation-gain-line'));
 assert.ok(elements.some(e=>e.id.startsWith('ordinal-gain')));
 assert.deepEqual(readdirSync(p('layers')).sort(),['annotations.svg','order.svg','topology.svg']);
 const composite=readFileSync(p('out.svg'),'utf8'); assert.match(composite,/입력으로 얻은 정보/);
 assert.doesNotMatch(readFileSync(p('layers/topology.svg'),'utf8'),/입력으로 얻은 정보/);
});

test('chronological layer layout places ordered annotations left-to-right',t=>{
 const dir=mkdtempSync(join(tmpdir(),'dds-free-chrono-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));
 const p=name=>join(dir,name);
 writeFileSync(p('source.mmd'),'flowchart LR\nA["왼쪽"]\nB["가운데"]\nC["오른쪽"]\nA --> B\nB --> C');
 writeFileSync(p('config.json'),JSON.stringify({positions:{A:[0,1],B:[1,1],C:[2,1]},layers:{presentation:{kind:'cards',layout:'chronological'},annotations:[{id:'first',anchor:'C',heading:'첫 번째',detail:'오른쪽 자산에서 얻은 정보'},{id:'second',anchor:'A',heading:'두 번째',detail:'왼쪽 자산으로 이동한 정보'}],order:['first','second']}}));
 execFileSync(process.execPath,[cli,'free',p('source.mmd'),p('config.json'),p('out.excalidraw'),'--svg',p('out.svg')],{stdio:'pipe'});
 const {elements}=JSON.parse(readFileSync(p('out.excalidraw'),'utf8'));
 const x=id=>elements.find(e=>e.id==='ordinal-'+id+'-circle').x;
 assert.ok(x('first')<x('second'),'order badges should follow chronological order');
});

test('badge style attaches numbered badges to assets and a leaderless legend inside one grouped host',t=>{
 const dir=mkdtempSync(join(tmpdir(),'dds-free-badges-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));
 const p=name=>join(dir,name);
 writeFileSync(p('source.mmd'),'flowchart LR\nA["바깥 자산"]\nB["서비스 하나"]\nC["서비스 둘"]\nA --> B\nB --- C');
 writeFileSync(p('config.json'),JSON.stringify({positions:{A:[0,1],B:[1,1],C:[2,1]},groups:[{id:'host',title:'대상 호스트',nodes:['B','C']}],layers:{presentation:{kind:'badges'},annotations:[{id:'first',anchor:'B',heading:'첫 번째',detail:'서비스에서 얻은 정보'},{id:'second',anchor:'C',heading:'두 번째',detail:'다른 서비스로 이동'},{id:'third',anchor:'B',heading:'세 번째',detail:'같은 자산을 다시 확인'}],order:['first','second','third']}}));
 execFileSync(process.execPath,[cli,'free',p('source.mmd'),p('config.json'),p('out.excalidraw'),'--svg',p('out.svg'),'--layers',p('layers')],{stdio:'pipe'});
 const {elements}=JSON.parse(readFileSync(p('out.excalidraw'),'utf8'));
 assert.ok(elements.some(e=>e.id==='free-group-host'));
 assert.equal(elements.filter(e=>e.id.startsWith('annotation-')&&e.type==='arrow').length,0);
 assert.equal(elements.filter(e=>e.id.startsWith('order-edge-')).length,0);
 for(const id of ['first','second','third']){
  assert.ok(elements.some(e=>e.id==='ordinal-'+id+'-circle'));
  assert.ok(elements.some(e=>e.id==='legend-ordinal-'+id+'-circle'));
 }
 const firstCenter=elements.find(e=>e.id==='ordinal-first-circle'),a=elements.find(e=>e.id==='B');
 assert.ok(firstCenter.x+firstCenter.width/2>=a.x-24&&firstCenter.x+firstCenter.width/2<=a.x+a.width+24);
 assert.ok(firstCenter.y+firstCenter.height/2>=a.y-24&&firstCenter.y+firstCenter.height/2<=a.y+24);
 assert.ok(elements.some(e=>e.type==='text'&&e.text==='첫 번째'));
 const annotations=readFileSync(p('layers/annotations.svg'),'utf8');
 const order=readFileSync(p('layers/order.svg'),'utf8');
 assert.match(annotations,/첫 번째/);
 assert.doesNotMatch(order,/첫 번째/);
});

test('free CLI routes arrows to group frames without targeting inner nodes',t=>{
 const dir=mkdtempSync(join(tmpdir(),'dds-group-endpoint-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));
 const p=name=>join(dir,name);
 writeFileSync(p('source.mmd'),'flowchart LR\nA["시작"]\nB["가설 A"]\nC["가설 B"]\nD["끝"]\nA --> G\nG --> D');
 writeFileSync(p('config.json'),JSON.stringify({spacing:'compact',positions:{A:[0,0],B:[1,0],C:[1,1],D:[2,0]},groups:[{id:'G',title:'가설 추출',nodes:['B','C'],layout:'stack'}]}));
 execFileSync(process.execPath,[cli,'free',p('source.mmd'),p('config.json'),p('out.excalidraw'),'--svg',p('out.svg')],{stdio:'pipe'});
 const {elements}=JSON.parse(readFileSync(p('out.excalidraw'),'utf8'));
 const frame=elements.find(e=>e.id==='free-group-G'),arrows=elements.filter(e=>e.type==='arrow');
 const first=elements.find(e=>e.id==='B'),second=elements.find(e=>e.id==='C');
 assert.equal(second.y-first.y-first.height,16);
 assert.ok(frame);
 assert.equal(elements.some(e=>e.id==='G'),false);
 assert.equal(arrows[0].endBinding.elementId,'free-group-G');
 assert.equal(arrows[1].startBinding.elementId,'free-group-G');
 for(const a of arrows){
  const ys=a.points.map(([,y])=>Math.round(a.y+y));
  assert.equal(new Set(ys).size,1,'group-frame handoff should stay on one straight lane');
 }
 for(const [a,side] of [[arrows[0],'end'],[arrows[1],'start']]){
  const pt=a.points[side==='end'?a.points.length-1:0];
  const x=a.x+pt[0],y=a.y+pt[1];
  assert.ok(Math.abs(x-frame.x)<0.6||Math.abs(x-(frame.x+frame.width))<0.6,'group endpoint should sit on frame edge');
  assert.ok(y>=frame.y-0.6&&y<=frame.y+frame.height+0.6);
 }
});
