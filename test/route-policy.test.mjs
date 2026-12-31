import test from 'node:test';
import assert from 'node:assert/strict';
import {arrivalPriority,routePreference,chooseRoute} from '../src/route-candidates.mjs';
const a={id:'A',type:'rectangle',x:0,y:0,width:20,height:20},b={id:'B',type:'rectangle',x:100,y:0,width:20,height:20};
const rightward=[[20,10],[100,10]],wrong=[[20,10],[40,10],[40,40],[140,40],[140,10],[120,10]];
const backwards={id:'e',from:'A',to:'B',routeDirection:'LR',candidates:[wrong,rightward]};
test('common directional rank distinguishes forward, perpendicular, true return and wrong tips',()=>{
 assert.equal(arrivalPriority([100,0],[1,0],'LR'),0);
 assert.equal(arrivalPriority([100,0],[-1,0],'LR'),2);
 assert.equal(arrivalPriority([-100,0],[-1,0],'LR'),0);
 assert.equal(arrivalPriority([0,-100],[1,0],'TB',{requireTBReturn:true}),2);
 assert.equal(arrivalPriority([0,-100],[0,-1],'TB',{requireTBReturn:true}),0);
 assert.equal(arrivalPriority([0,-100],[1,0],'TB'),0);
});
test('the common preference acts only within the mode candidate set; collisions and semantic ports take precedence',()=>{
 const selected=(plan,obstacles)=>chooseRoute(plan,[],obstacles).selected.pts;
 assert.deepEqual(selected(backwards,[a,b]),rightward);
 // A fixed semantic port is not replaced or supplemented.
 assert.deepEqual(selected({...backwards,candidates:[wrong]},[a,b]),wrong);
 const barrier={id:'block',x:65,y:0,width:10,height:20};
 assert.deepEqual(selected(backwards,[a,b,barrier]),wrong);
 assert.deepEqual(routePreference(wrong,a,b,'LR',false),{arrival:0,apex:0});
 assert.deepEqual(routePreference(wrong,a,b,undefined),{arrival:0,apex:0});
});
test('same legal direction and bend count prefers a decision apex without inventing a port',()=>{
 const d={id:'D',type:'diamond',x:0,y:0,width:200,height:120},t={id:'T',type:'rectangle',x:400,y:0,width:100,height:120};
 const slope=[[180,72],[400,72]],apex=[[200,60],[400,60]];
 assert.deepEqual(routePreference(slope,d,t,'LR'),{arrival:0,apex:1});
 assert.deepEqual(routePreference(apex,d,t,'LR'),{arrival:0,apex:0});
 const plan={id:'e',from:'D',to:'T',routeDirection:'LR',candidates:[slope,apex]};
 assert.deepEqual(chooseRoute(plan,[],[d,t]).selected.pts,apex);
 // Mode fixes a sloped semantic endpoint; do not manufacture an apex.
 assert.deepEqual(chooseRoute({...plan,candidates:[slope]},[],[d,t]).selected.pts,slope);
});
