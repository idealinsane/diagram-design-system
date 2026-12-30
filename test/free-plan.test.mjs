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
