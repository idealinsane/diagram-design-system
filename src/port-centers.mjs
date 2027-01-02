import {isDiamond,diamondPort} from './decision-shape.mjs';
const EPS=0.51;
export function portOn(point,box,epsilon=EPS,adjacent){
 if(isDiamond(box))return diamondPort(point,box,epsilon,adjacent);
 const [x,y]=point;
 const sides=[
  {side:'left',dist:Math.abs(x-box.x),coord:y,mid:box.y+box.height/2,low:box.y,high:box.y+box.height},
  {side:'right',dist:Math.abs(x-(box.x+box.width)),coord:y,mid:box.y+box.height/2,low:box.y,high:box.y+box.height},
  {side:'top',dist:Math.abs(y-box.y),coord:x,mid:box.x+box.width/2,low:box.x,high:box.x+box.width},
  {side:'bottom',dist:Math.abs(y-(box.y+box.height)),coord:x,mid:box.x+box.width/2,low:box.x,high:box.x+box.width}
 ].filter(s=>s.dist<=epsilon&&s.coord>=s.low-epsilon&&s.coord<=s.high+epsilon).sort((a,b)=>a.dist-b.dist);
 if(!sides.length)throw Error('접점이 테두리에 없음: '+box.id);
 const a=sides[0];return {...a,offset:a.coord-a.mid};
}
export function centerSinglePorts(plans,boxes){
 const map=new Map(boxes.map(b=>[b.id,b])), usages=new Map();
 const endpoint=(p,i,ps)=>portOn(i?ps.at(-1):ps[0],map.get(i?p.to:p.from),0.01,i?ps.at(-2):ps[1]);
 for(const plan of plans)for(const i of [0,1]){
  const k=(i?plan.to:plan.from)+':'+endpoint(plan,i,plan.initial).side;
  usages.set(k,(usages.get(k)||0)+1);
 }
 return plans.map(p=>{
  const sides=[0,1].map(i=>endpoint(p,i,p.initial).side);
  const candidates=p.candidates.filter(c=>sides.every((side,i)=>{
   const key=(i?p.to:p.from)+':'+side, e=endpoint(p,i,c);
   return e.side===side&&(usages.get(key)>1||Math.abs(e.offset)<=.01);
  }));
  if(!candidates.length)throw Error('가운데 접점을 확보할 수 없음: '+p.from+' → '+p.to);
  return {...p,initial:candidates[0],candidates};
 });
}
export function checkCenteredPorts(arrows,boxes){
 const map=new Map(boxes.map(b=>[b.id,b])), groups=new Map();
 for(const a of arrows)for(const [n,b,i] of [['start',a.startBinding,0],['end',a.endBinding,a.points.length-1]]){
  const box=map.get(b.elementId);if(!box)continue;
  const p=a.points[i],near=a.points[i===0?1:i-1],v=portOn([a.x+p[0],a.y+p[1]],box,EPS,[a.x+near[0],a.y+near[1]]),key=box.id+':'+v.side;
  groups.set(key,[...(groups.get(key)||[]),{arrow:a.id,endpoint:n,node:box.id,side:v.side,offset:v.offset}]);
 }
 const all=[...groups.values()], singles=all.filter(x=>x.length===1).flat();
 return {singles,offCenter:singles.filter(x=>Math.abs(x.offset)>.01),multiSides:all.length-singles.length};
}
