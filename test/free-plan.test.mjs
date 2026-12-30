import test from 'node:test';
import assert from 'node:assert/strict';
import {parseFree,routesFree,validateFreeRoutes} from '../src/free-plan.mjs';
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
test('LR uses horizontal ports even when row delta is greater; real reverse and lateral edges preserve direction',()=>{
 for(const [direction,from,to,expected] of [
  ['LR',[0,0],[1,3],['right','left']],
  ['LR',[1,3],[0,0],['left','right']],
  ['LR',[0,2],[0,0],['top','bottom']],
  ['TB',[1,3],[0,0],['top','bottom']],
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
 assert.equal(gap(labeled,'A','B'),56);assert.equal(gap(labeled,'B','C'),32);
 const grouped=parseFree(graph,{...cfg,groups:[{id:'scope',title:'Section',nodes:['B','C']}]});
 assert.ok(gap(grouped,'A','B')>=74);assert.equal(gap(grouped,'B','C'),32);
 assert.equal(validateFreeRoutes(routesFree(grouped),grouped),0);
});
test('a long horizontal label expands only its affected grid interval',()=>{
 const src='flowchart LR\nA["A"]\nB["B"]\nC["C"]\nA --> B\nB -->|long label| C';
 const g=parseFree(src,{positions:{A:[0,0],B:[1,0],C:[2,0]},spacing:'compact'},{measureLabel:()=>150});
 const gap=(a,b)=>g.nodes.get(b).x-(g.nodes.get(a).x+g.nodes.get(a).width);
 assert.equal(gap('A','B'),44);assert.ok(gap('B','C')>=180);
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
