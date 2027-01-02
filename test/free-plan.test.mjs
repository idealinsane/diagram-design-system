import test from 'node:test';
import assert from 'node:assert/strict';
import {parseFree,routesFree,validateFreeRoutes} from '../src/free-plan.mjs';
import {portOn} from '../src/port-centers.mjs';
const input='flowchart LR\nA["A"]\nB["B"]\nC["C"]\nD["D"]\nA -->|reads| B\nD --- C';
const config={positions:{A:[0,0],B:[2,0],C:[0,2],D:[2,2]},groups:[{id:'top',title:'A case',nodes:['A','B']},{id:'bottom',title:'B case',nodes:['C','D']}]};
test('independent cases preserve all relationships; shared columns create no new relation',()=>{
 const g=parseFree(input,config),routes=routesFree(g);
 assert.equal(g.nodes.size,4);assert.equal(g.edges.length,2);
 assert.deepEqual(routes.map(e=>[e.from,e.to,e.directed,e.label]),[['A','B',true,'reads'],['D','C',false,'']]);
 assert.equal(validateFreeRoutes(routes,g),0);
 assert.deepEqual(routesFree(parseFree(input,config)),routes);
});
test('arbitrary non-flow layout, isolated node and vertical relationship',()=>{
 const g=parseFree('flowchart TB\nA["One"]\nB["Two"]\nC["Unused"]\nA --> B',{positions:{A:[1,0],B:[1,2],C:[0,1]}});
 const r=routesFree(g);assert.equal(g.nodes.size,3);assert.equal(r.length,1);assert.equal(r[0].pts.length,2);assert.equal(validateFreeRoutes(r,g),0);
});
test('routing avoids intervening node',()=>{
 const g=parseFree('flowchart LR\nA["One"]\nB["Two"]\nC["Obstacle"]\nA --> B',{positions:{A:[0,0],B:[2,0],C:[1,0]}});
 const r=routesFree(g);assert.ok(r[0].pts.length>2);assert.equal(validateFreeRoutes(r,g),0);
});
test('invalid text, missing nodes, repeated cells, group collision and unsupported fields fail closed',()=>{
 assert.throws(()=>parseFree(input,{positions:{...config.positions,D:[0,0]}}),/Repeated grid/);
 assert.throws(()=>parseFree(input.replace('D --- C','D --- X'),config),/Missing endpoint/);
 assert.throws(()=>parseFree(input,{...config,unknown:1}),/Unknown free/);
 assert.throws(()=>parseFree(input,{...config,groups:[{id:'partial',title:'Partial',nodes:['A','D']}]}),/unrelated/);
 assert.throws(()=>parseFree(input,{...config,emphasis:{nodes:{A:'red',B:'blue'}}}),/Accent limit/);
});
test('nested semantic groups and no-edge diagrams are permitted',()=>{
 const g=parseFree('flowchart LR\nA["One"]\nB["Two"]\nC["Three"]',{positions:{A:[0,0],B:[1,0],C:[2,0]},groups:[{id:'outer',title:'Outer',nodes:['A','B','C']},{id:'inner',title:'Inner',nodes:['A','B']}]});
 assert.equal(g.groups[0].id,'outer');assert.equal(g.groups[1].id,'inner');assert.deepEqual(routesFree(g),[]);
});

test('TB branch uses bottom-to-top ports even if column delta equals/exceeds row delta',()=>{
 const g=parseFree('flowchart TB\nA["Task"]\nB["Learn"]\nC["Delegate"]\nA --> B\nA --> C',{positions:{A:[2,0],B:[0,1],C:[4,1]}});
 const routes=routesFree(g);
 assert.deepEqual(routes.map(r=>[r.startSide,r.endSide,r.sideChoice]),[['bottom','top',0],['bottom','top',0]]);
 assert.equal(routes[0].pts[0][1],routes[1].pts[0][1]);assert.notEqual(routes[0].pts[0][0],routes[1].pts[0][0]);
 assert.equal(validateFreeRoutes(routes,g),0);
 assert.deepEqual(routesFree(g),routes);
});
test('progress follows the primary axis; real reverse edges prefer auxiliary faces without changing direction',()=>{
 for(const [direction,from,to,expected] of [
  ['LR',[0,0],[1,3],['right','left']],
  ['LR',[1,3],[0,0],['top','bottom']],
  ['LR',[0,2],[0,0],['top','bottom']],
  ['TB',[1,3],[0,0],['left','bottom']],
  ['TB',[0,0],[2,0],['right','left']]
 ]){
  const g=parseFree('flowchart '+direction+'\nA["A"]\nB["B"]\nA --> B',{positions:{A:from,B:to}});
  const [r]=routesFree(g);assert.deepEqual([r.startSide,r.endSide],expected);
  assert.equal(r.from,'A');assert.equal(r.to,'B');assert.equal(r.sideChoice,0);
 }
});
test('an unobstructed preferred-axis detour retains the axis; a blocked primary port permits a side exception',()=>{
 const g=parseFree('flowchart TB\nA["A"]\nB["B"]\nC["Obstacle"]\nA --> B',{positions:{A:[0,0],B:[0,2],C:[0,1]}});
 const [r]=routesFree(g);assert.equal(r.sideChoice,0);assert.equal(r.startSide,'bottom');assert.ok(r.pts.length>2);
 const h=parseFree('flowchart TB\nA["A"]\nB["B"]\nA --> B',{positions:{A:[0,0],B:[1,1]}});
 const a=h.nodes.get('A'),block={id:'heading',x:a.x+50,y:a.y+a.height+4,width:56,height:24};
 const route=routesFree(h,[block]);assert.equal(route[0].sideChoice,1);assert.deepEqual([route[0].startSide,route[0].endSide],['right','left']);
 assert.equal(validateFreeRoutes(route,h,[block]),0);assert.deepEqual(routesFree(h,[block]),route);
});
test('actual native-label validation failure may trigger exception, but valid preferred path is never replaced just for length',()=>{
 const g=parseFree('flowchart TB\nA["A"]\nB["B"]\nA -->|condition| B',{positions:{A:[0,0],B:[2,1]}});
 let called=0;
 const r=routesFree(g,[],routes=>{called++;return 0;});
 assert.equal(called,1);assert.equal(r[0].sideChoice,0);
 const fallback=routesFree(g,[],routes=>{if(!routes[0].sideChoice)throw Error('Label collision: free-edge-0');return 0;});
 assert.equal(fallback[0].sideChoice,1);
 assert.throws(()=>routesFree(g,[],()=>{throw Error('Unresolvable label collision');}),/No valid route assignment/);
});
test('crossed diagonal branches may change two side assignments only after preferred geometry is ambiguous',()=>{
 const g=parseFree('flowchart TB\nA["A"]\nB["B"]\nC["C"]\nD["D"]\nA --> D\nB --> C',{positions:{A:[0,0],B:[2,0],C:[0,2],D:[2,2]}});
 assert.throws(()=>routesFree(g,[],rs=>{if(rs.some(r=>r.sideChoice))throw Error('No side exception');}),/Ambiguous edge overlap/);
 const routes=routesFree(g);
 assert.deepEqual(routes.map(r=>[r.from,r.to,r.sideChoice]),[['A','D',1],['B','C',1]]);
 assert.equal(validateFreeRoutes(routes,g),0);
 assert.deepEqual(routesFree(g),routes);
});
test('compact spacing shortens unlabeled edges, reserves actual label width and preserves the standard grid',()=>{
 const graph='flowchart LR\nA["Input"]\nB["Output"]\nA --> B',cfg={positions:{A:[0,0],B:[1,0]}};
 const std=parseFree(graph,cfg), compact=parseFree(graph,{...cfg,spacing:'compact'});
 const gap=g=>g.nodes.get('B').x-(g.nodes.get('A').x+g.nodes.get('A').width);
 assert.equal(gap(std),184);assert.equal(gap(compact),44);
 const labeled=parseFree(graph.replace('A --> B','A -->|long label| B'),{...cfg,spacing:'compact'},{measureLabel:()=>120});
 assert.ok(gap(labeled)>=150);assert.equal(validateFreeRoutes(routesFree(labeled),labeled),0);
 assert.deepEqual(parseFree(graph,{...cfg,spacing:'standard'}),std);
});
test('compact vertical gaps are 32 without text, wider for text and group boundaries',()=>{
 const graph='flowchart TB\nA["Input"]\nB["Output"]\nC["Result"]\nA --> B\nB --> C';
 const cfg={positions:{A:[0,0],B:[0,1],C:[0,2]},spacing:'compact'};
 const gap=(g,a,b)=>g.nodes.get(b).y-(g.nodes.get(a).y+g.nodes.get(a).height);
 const unlabeled=parseFree(graph,cfg),labeled=parseFree(graph.replace('A --> B','A -->|condition| B'),cfg);
 assert.equal(gap(unlabeled,'A','B'),32);
 assert.equal(gap(labeled,'A','B'),102);assert.equal(gap(labeled,'B','C'),32);
 const grouped=parseFree(graph,{...cfg,groups:[{id:'scope',title:'Section',nodes:['B','C']}]});
 assert.ok(gap(grouped,'A','B')>=74);assert.equal(gap(grouped,'B','C'),32);
 assert.equal(validateFreeRoutes(routesFree(grouped),grouped),0);
});
test('a long horizontal label expands only its affected grid interval',()=>{
 const src='flowchart LR\nA["A"]\nB["B"]\nC["C"]\nA --> B\nB -->|long label| C';
 const g=parseFree(src,{positions:{A:[0,0],B:[1,0],C:[2,0]},spacing:'compact'},{measureLabel:()=>150});
 const gap=(a,b)=>g.nodes.get(b).x-(g.nodes.get(a).x+g.nodes.get(a).width);
 assert.equal(gap('A','B'),44);assert.ok(gap('B','C')>=233);
 assert.equal(validateFreeRoutes(routesFree(g),g),0);
});
test('mode-specific decision vertex preference falls back only if the bottom route is blocked',()=>{
 const g=parseFree('flowchart LR\nD{"조건?"}\nA["주 경로"]\nB["하단"]\nD -->|예| A\nD -->|아니오| B',{positions:{D:[0,0],A:[1,0],B:[1,1]}});
 g.preferredSides=new Map([['free-edge-0',['right','left']],['free-edge-1',['bottom','left']]]);
 const primary=routesFree(g);
 assert.deepEqual(primary.map(r=>[r.startSide,r.endSide,r.sideChoice]),[['right','left',0],['bottom','left',0]]);
 const d=g.nodes.get('D'),obstacle={id:'obstacle',x:d.x+d.width/2-20,y:d.y+d.height+3,width:40,height:26};
 const fallback=routesFree(g,[obstacle]);
 assert.ok(fallback[1].sideChoice>0);
 assert.equal(fallback[1].startSide,'right');
 assert.equal(validateFreeRoutes(fallback,g,[obstacle]),0);
});
test('one collinear connection keeps the midpoint among two or more same-face ports',()=>{
 for(const direction of ['LR','TB'])for(const count of [2,3]){
  const grid=p=>direction==='LR'?p:[p[1],p[0]];
  const names=['B','C','D'].slice(0,count);
  const src='flowchart '+direction+'\nA["A"]\n'+names.map(n=>n+'["'+n+'"]').join('\n')+'\n'+names.map(n=>'A --> '+n).join('\n');
  const positions={A:grid([0,0]),...Object.fromEntries(names.map((n,i)=>[n,grid([1,i])]))};
  const g=parseFree(src,{positions});
  // Explicit same-face constraint exercises port distribution when the
  // orthogonal branch face cannot be used, separate from face preference.
  g.preferredSides=new Map(names.map((_,i)=>['free-edge-'+i,direction==='LR'?['right','left']:['bottom','top']]));
  const routes=routesFree(g),a=g.nodes.get('A'),axis=direction==='LR'?1:0;
  const mid=axis?a.y+a.height/2:a.x+a.width/2;
  assert.equal(routes[0].pts.length,2);assert.equal(routes[0].pts[0][axis],mid);
  assert.ok(routes.every(r=>r.sideChoice===0));
  assert.equal(new Set(routes.map(r=>r.pts[0][axis])).size,count);
  assert.equal(validateFreeRoutes(routes,g),0);assert.deepEqual(routesFree(g),routes);
 }
});
test('a blocked aligned midpoint falls back to symmetric ports before changing faces',()=>{
 const g=parseFree('flowchart LR\nA["A"]\nB["B"]\nC["C"]\nA --> B\nA --> C',{positions:{A:[0,0],B:[1,0],C:[1,1]}});
 g.preferredSides=new Map([['free-edge-0',['right','left']],['free-edge-1',['right','left']]]);
 const a=g.nodes.get('A'),mid=a.y+a.height/2,block={id:'heading',x:a.x+a.width+4,y:mid-1,width:12,height:2};
 const r=routesFree(g,[block]);
 assert.ok(r.every(e=>e.sideChoice===0&&e.startSide==='right'&&e.endSide==='left'));
 assert.ok(r.every(e=>e.pts[0][1]!==mid));assert.equal(r[0].pts[0][1]+r[1].pts[0][1],mid*2);
 assert.equal(validateFreeRoutes(r,g,[block]),0);assert.deepEqual(routesFree(g,[block]),r);
});
test('reserve forward vertex and arrival face; route feedback along secondary axis',()=>{
 for(const direction of ['LR','TB']){
  const grid=p=>direction==='LR'?p:[p[1],p[0]];
  const src='flowchart '+direction+'\nA["Start"]\nD{"Continue?"}\nB["Next"]\nR["Retry"]\nA --> D\nD -->|yes| B\nD -->|no| R\nR --> A';
  const g=parseFree(src,{positions:{A:grid([0,0]),D:grid([1,0]),B:grid([2,0]),R:grid([2,1])}});
  const routes=routesFree(g);
  const [incoming,main,branch,feedback]=routes;
  const forward=direction==='LR'?['right','left']:['bottom','top'];
  const auxiliary=direction==='LR'?['bottom','top']:['right','left'];
  assert.deepEqual([incoming.startSide,incoming.endSide],forward);
  assert.deepEqual([main.startSide,main.endSide],forward);assert.equal(main.pts.length,2);
  assert.equal(branch.startSide,auxiliary[0]);
  assert.deepEqual([feedback.startSide,feedback.endSide],direction==='TB'?['left','bottom']:auxiliary.slice().reverse());
  assert.equal(feedback.from,'R');assert.equal(feedback.to,'A');
  assert.equal(validateFreeRoutes(routes,g),0);assert.deepEqual(routesFree(g),routes);
 }
});
test('same-rank reverse corridor prefers side ports; blocked alternatives may use axial reverse',()=>{
 const g=parseFree('flowchart LR\nA["A"]\nB["B"]\nA --> B',{positions:{A:[1,0],B:[0,0]}});
 const [r]=routesFree(g);assert.deepEqual([r.startSide,r.endSide],['top','top']);assert.equal(r.from,'A');assert.equal(r.to,'B');
 // Both auxiliary departure faces are blocked immediately; retain actual
 // direction through the otherwise valid axial channel instead of losing it.
 const a=g.nodes.get('A'),blocks=[
  {id:'top',x:a.x,y:a.y-25,width:a.width,height:20},
  {id:'bottom',x:a.x,y:a.y+a.height+5,width:a.width,height:20}
 ];
 const [f]=routesFree(g,blocks);assert.deepEqual([f.startSide,f.endSide],['left','right']);assert.equal(validateFreeRoutes([f],g,blocks),0);
});

test('decision outcomes prefer distinct apexes even when neither is collinear',()=>{
 for(const direction of ['LR','TB'])for(const [targets,expected] of [
  [[[1,0],[1,2]],['top','bottom']],
  [[[1,2],[1,3]],['right','bottom']],
  [[[1,0],[1,1],[1,2]],['top','right','bottom']]
 ]){
  const grid=p=>direction==='LR'?p:[p[1],p[0]], transpose={top:'left',bottom:'right',right:'bottom'};
  const names=['A','B','C'].slice(0,targets.length);
  const src='flowchart '+direction+'\nD{"Ready?"}\n'+names.map(n=>n+'["'+n+'"]').join('\n')+'\n'+names.map(n=>'D -->|'+n+'| '+n).join('\n');
  const g=parseFree(src,{positions:{D:grid([0,1]),...Object.fromEntries(names.map((n,i)=>[n,grid(targets[i])]))}});
  const r=routesFree(g);
  assert.deepEqual(r.map(e=>e.startSide),expected.map(s=>direction==='LR'?s:transpose[s]));
  assert.ok(r.every(e=>portOn(e.pts[0],g.nodes.get('D'),.01,e.pts[1]).offset===0));
  assert.deepEqual(r.map(e=>[e.from,e.to,e.label]),names.map(n=>['D',n,n]));
  assert.equal(validateFreeRoutes(r,g),0);assert.deepEqual(routesFree(g),r);
 }
});
test('blocked diamond auxiliary apex permits shared-face fallback',()=>{
 const g=parseFree('flowchart LR\nD{"Ready?"}\nA["First"]\nB["Second"]\nD -->|first| A\nD -->|second| B',{positions:{D:[0,1],A:[1,0],B:[1,2]}});
 const d=g.nodes.get('D'),block={id:'block',x:d.x+d.width/2-20,y:d.y+d.height+3,width:40,height:26};
 const r=routesFree(g,[block]);
 assert.equal(r[0].startSide,'top');assert.equal(r[1].startSide,'right');
 assert.ok(r[1].sideChoice>0);assert.equal(validateFreeRoutes(r,g,[block]),0);
});

test('terminal arrowhead must not oppose actual axial progress even under a conflicting port preference',()=>{
 for(const direction of ['LR','TB'])for(const reverse of [false,true]){
  const grid=p=>direction==='LR'?p:[p[1],p[0]];
  const g=parseFree('flowchart '+direction+'\nA["A"]\nB["B"]\nA --> B',{positions:{A:grid([reverse?2:0,0]),B:grid([reverse?0:2,0])}});
  const wrong=direction==='LR'?(reverse?'left':'right'):(reverse?'top':'bottom');
  g.preferredSides=new Map([['free-edge-0',[wrong,wrong]]]);
  const [r]=routesFree(g);
  assert.notEqual(r.endSide,wrong);
  const [p,q]=r.pts.slice(-2),axis=direction==='LR'?0:1;
  assert.ok((q[axis]-p[axis])*(reverse?-1:1)>=0);
  assert.equal(r.from,'A');assert.equal(r.to,'B');assert.equal(validateFreeRoutes([r],g),0);
 }
});

test('diagonal feedback uses an unused diamond vertex rather than sharing its distinct incoming vertex',()=>{
 for(const direction of ['LR','TB']){
  const grid=p=>direction==='LR'?p:[p[1],p[0]];
  const g=parseFree('flowchart '+direction+'\nA["Develop"]\nB["Review"]\nD{"Revise?"}\nE["Release"]\nA --> B\nB --> D\nD -->|yes| A\nD -->|no| E',{positions:{A:grid([0,0]),B:grid([1,0]),D:grid([1,1]),E:grid([2,1])}});
  const r=routesFree(g),d=g.nodes.get('D');
  assert.deepEqual([r[2].startSide,r[2].endSide],direction==='LR'?['left','bottom']:['top','bottom']);
  assert.equal(portOn(r[2].pts[0],d,.01,r[2].pts[1]).offset,0);
  assert.equal(portOn(r[1].pts.at(-1),d,.01,r[1].pts.at(-2)).offset,0);
  assert.equal(r[2].to,'A');assert.equal(validateFreeRoutes(r,g),0);
 }
});

test('TB true return always enters below, including when the preferred source side is blocked',()=>{
 const src='flowchart TB\nA["Retry"]\nB["Earlier"]\nA --> B';
 const g=parseFree(src,{positions:{A:[1,2],B:[0,0]}});
 const a=g.nodes.get('A'),b=g.nodes.get('B'),blocks=[{id:'left',x:a.x-35,y:a.y+a.height/2-10,width:30,height:20}];
 const [r]=routesFree(g,blocks);
 assert.equal(r.endSide,'bottom');assert.notEqual(r.startSide,'left');
 assert.ok(r.pts.at(-1)[1]<r.pts.at(-2)[1]);
 assert.equal(validateFreeRoutes([r],g,blocks),0);
 const bottom={id:'bottom',x:b.x+b.width/2-20,y:b.y+b.height+3,width:40,height:26};
 assert.throws(()=>routesFree(g,[bottom]),/No valid route assignment/);
});
test('stack is explicit, rectangular, one-column and a leaf group',()=>{
 const src='flowchart TB\nA["A"]\nB["B"]\nC["C"]\nA --> B\nB --> C';
 const config={positions:{A:[0,0],B:[0,1],C:[0,2]},spacing:'compact'};
 const g={id:'g',title:'Group',nodes:['A','B']};
 assert.equal(parseFree(src,{...config,groups:[g]}).nodes.get('A').height,83);
 assert.equal(parseFree(src,{...config,groups:[{...g,layout:'stack'}]}).nodes.get('A').height,45);
 assert.throws(()=>parseFree(src,{...config,groups:[{...g,layout:'bad'}]}),/Unknown group layout/);
 assert.throws(()=>parseFree(src,{...config,positions:{...config.positions,B:[1,1]},groups:[{...g,layout:'stack'}]}),/Stack must contain rectangles/);
 assert.throws(()=>parseFree(src,{...config,groups:[{...g,nodes:['A','B','C'],layout:'stack'},{...g,id:'inner'}]}),/Stack must be a leaf group/);
});
test('free group IDs cannot collide with node IDs',()=>{
 const src='flowchart LR\nG[\"노드\"]\nB[\"가설\"]\nC[\"대안\"]\nG --> h';
 const cfg={positions:{G:[0,0],B:[1,0],C:[1,1]},groups:[{id:'h',title:'그룹',nodes:['B','C']}]};
 assert.throws(()=>parseFree(src,{...cfg,groups:[{id:'G',title:'충돌',nodes:['B','C']}]}),/Group ID conflicts/);
});

test('only list stacks without member connections use the tighter gap, including frame links',()=>{
 const src='flowchart LR\nA["A"]\nB["B"]\nC["C"]\nD["D"]\nG --> D';
 const cfg={positions:{A:[0,0],B:[0,1],C:[0,2],D:[2,0]},groups:[{id:'G',title:'List',nodes:['A','B','C'],layout:'stack'}]};
 const gaps=g=>['A','B'].map((id,i)=>g.nodes.get(['B','C'][i]).y-g.nodes.get(id).y-g.nodes.get(id).height);
 for(const spacing of ['compact','standard']){
  const plan=source=>parseFree(source,{...cfg,spacing});
  const list=plan(src);
  assert.deepEqual(gaps(list),[16,16]);
  assert.deepEqual(list.edges.map(e=>[e.from,e.to]),[["G","D"]]);
  assert.deepEqual(gaps(plan(src+'\nA --> B')),[32,32]);
  assert.deepEqual(gaps(plan(src+'\nC --> D')),[32,32]);
  const labeled=plan(src+'\nA -->|condition| B');
  assert.ok(gaps(labeled).every(g=>g>32));
  const noEdge=plan(src.replace('G --> D',''));
  assert.deepEqual(gaps(noEdge),[16,16]);
 }
});
