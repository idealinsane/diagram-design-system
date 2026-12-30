import test from 'node:test';
import assert from 'node:assert/strict';
import {shapePort,diamondLabelFits,diamondInteriorHit,validateDecisionBranches,DECISION_WIDTH,DECISION_HEIGHT} from '../src/decision-shape.mjs';
import {portOn,checkCenteredPorts} from '../src/port-centers.mjs';
import {parseFree,routesFree,validateFreeRoutes} from '../src/free-plan.mjs';
import {relayout} from '../src/layout.js';
const box={id:'D',type:'diamond',x:0,y:0,width:DECISION_WIDTH,height:DECISION_HEIGHT};
test('decision ports follow the sloped boundary, not the bounding rectangle',()=>{
 const p=shapePort(box,'bottom',20);
 assert.deepEqual(p,[120,108]);
 assert.equal(portOn(p,box,.01,[120,150]).side,'bottom');
 assert.equal(portOn(p,box,.01,[120,150]).offset,20);
 assert.throws(()=>portOn([120,120],box,.01,[120,150]),/마름모/);
 assert.equal(diamondInteriorHit([p,[120,150]],box),false);
 assert.equal(diamondInteriorHit([p,[120,40]],box),true);
 assert.equal(diamondLabelFits({x:60,y:45,width:80,height:30},box),true);
 assert.equal(diamondLabelFits({x:5,y:5,width:190,height:110},box),false);
});
test('explicit decisions require at least two unique labelled directed outcomes; ordinary fanout stays a rectangle',()=>{
 const source='flowchart TB\nA["Input"]\nD{"Ready?"}\nB["Yes"]\nC["No"]\nA --> D\nD -->|yes| B\nD -->|no| C';
 const config={positions:{A:[1,0],D:[1,1],B:[0,2],C:[2,2]}};
 const g=parseFree(source,config);
 assert.equal(g.nodes.get('D').type,'diamond');assert.equal(g.nodes.get('A').type,'rectangle');
 assert.equal(validateFreeRoutes(routesFree(g),g),0);
 assert.deepEqual(routesFree(g).filter(r=>r.from==='D').map(r=>r.startSide),['bottom','bottom']);
 assert.throws(()=>parseFree(source.replace('|no|','|yes|'),config),/Decision requires/);
 assert.throws(()=>parseFree(source.replace('|no|',''),config),/Decision requires/);
 assert.throws(()=>parseFree(source.replace('D -->|no| C','D ---|no| C'),config),/Decision requires/);
 assert.throws(()=>parseFree(source.replace('\nD -->|no| C',''),config),/Decision requires/);
 assert.equal(parseFree(source.replace('D{"Ready?"}','D["Parallel"]'),config).nodes.get('D').type,'rectangle');
});
test('legacy flow retains ordinary boxes and projects explicit decision ports',()=>{
 const input='flowchart LR\nA["Request"]\nD{"Ready?"}\nB["Auto"]\nC["Manual"]\nE["End"]\nA --> D\nD -->|yes| B\nD -->|no| C\nB --> E\nC --> E\nclass A,D,B,E main';
 const g=relayout(input,{mainHeight:83,otherHeight:83,boundLabels:true});
 const d=g.els.find(e=>e.id==='D');assert.equal(d.type,'diamond');assert.equal(d.width,200);assert.equal(g.els.find(e=>e.id==='A').width,156);
 for(const r of g.routes.filter(r=>r.from==='D'||r.to==='D')){
  const start=r.from==='D';const p=start?r.pts[0]:r.pts.at(-1),near=start?r.pts[1]:r.pts.at(-2);assert.doesNotThrow(()=>portOn(p,d,.01,near));
  assert.equal(diamondInteriorHit(r.pts,d),false);
 }
 assert.throws(()=>relayout(input.replace('|no|','|yes|'),{mainHeight:83,otherHeight:83}),/Decision requires/);
});
test('half-grid decision centers two adjacent branches and reduces whitespace without overlapping nodes',()=>{
 const src='flowchart TB\nD{"Ready?"}\nA["First"]\nB["Second"]\nD -->|yes| A\nD -->|no| B';
 const full=parseFree(src,{positions:{D:[1,0],A:[0,1],B:[2,1]}});
 const compact=parseFree(src,{positions:{D:[.5,0],A:[0,1],B:[1,1]}});
 const gap=g=>g.nodes.get('B').x-(g.nodes.get('A').x+g.nodes.get('A').width);
 assert.equal(gap(full),524);assert.equal(gap(compact),184);
 const center=n=>n.x+n.width/2;
 assert.equal(center(compact.nodes.get('D')),(center(compact.nodes.get('A'))+center(compact.nodes.get('B')))/2);
 assert.equal(validateFreeRoutes(routesFree(compact),compact),0);
 assert.throws(()=>parseFree(src,{positions:{D:[.5,1],A:[0,1],B:[1,1]}}),/insufficient node clearance/);
 assert.throws(()=>parseFree(src,{positions:{D:[.25,0],A:[0,1],B:[1,1]}}),/whole or half steps/);
});
