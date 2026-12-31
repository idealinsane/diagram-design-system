import {isDiamond} from './decision-shape.mjs';
const EPS=1e-7;
const open=(x,a,b)=>x>Math.min(a,b)+EPS&&x<Math.max(a,b)-EPS;
const segs=p=>p.slice(1).map((q,i)=>[p[i],q]);
const unique=p=>p.filter((a,i)=>!i||a[0]!==p[i-1][0]||a[1]!==p[i-1][1]);
export function tidy(p){
 const a=unique(p); const out=[];
 for(const q of a){
  const x=out.at(-2),y=out.at(-1);
  if(x&&y&&((x[0]===y[0]&&y[0]===q[0])||(x[1]===y[1]&&y[1]===q[1])))out.pop();
  out.push(q);
 }
 return out;
}
export function relation(p,q){
 let crossing=0,overlap=0,touch=0;
 for(let [a,b] of segs(p))for(let [c,d] of segs(q)){
  const ah=a[1]===b[1],ch=c[1]===d[1];
  if(ah!==ch){
   if(!ah)[a,b,c,d]=[c,d,a,b];
   const x=c[0],y=a[1];
   if(open(x,a[0],b[0])&&open(y,c[1],d[1]))crossing++;
   else if((open(x,a[0],b[0])&&(y===c[1]||y===d[1]))||(open(y,c[1],d[1])&&(x===a[0]||x===b[0])))touch++;
  }else if(ah&&a[1]===c[1]||!ah&&a[0]===c[0]){
   const k=ah?0:1;
   const l=Math.min(Math.max(a[k],b[k]),Math.max(c[k],d[k]))-Math.max(Math.min(a[k],b[k]),Math.min(c[k],d[k]));
   if(l>EPS)overlap+=l;
  }
 }
 return {crossing,overlap,touch};
}
const intersects=([a,b],r,pad)=>a[0]===b[0]
 ?open(a[0],r.x-pad,r.x+r.width+pad)&&Math.min(a[1],b[1])<r.y+r.height+pad&&Math.max(a[1],b[1])>r.y-pad
 :open(a[1],r.y-pad,r.y+r.height+pad)&&Math.min(a[0],b[0])<r.x+r.width+pad&&Math.max(a[0],b[0])>r.x-pad;
const eq=(a,b)=>a[0]===b[0]&&a[1]===b[1];
export function score(p,others){
 let crossing=0,overlap=0,touch=0;
 for(const q of others){const i=relation(p,q);crossing+=i.crossing;overlap+=i.overlap;touch+=i.touch;}
 const length=segs(p).reduce((sum,[[x,y],[a,b]])=>sum+Math.abs(x-a)+Math.abs(y-b),0);
 return {crossing,overlap,touch,bends:p.length-2,length};
}
// Evaluate the target-facing ray only after the mode establishes what
// the relationship and permitted endpoints mean. A spatial rank never
// supplies an arrowhead or reverses the original relation.
export function arrivalPriority([dx,dy],[vx,vy],direction,{requireTBReturn=false}={}){
 const tb=direction==='TB';
 if(tb&&requireTBReturn&&dy<0&&vy>=0)return 2;
 if((tb?dy*vy:dx*vx)<0)return 2;
 return dx*vx+dy*vy<0?1:0;
}
const center=b=>[b.x+b.width/2,b.y+b.height/2];
const onVertex=(p,b)=>{
 const [x,y]=center(b),dx=Math.abs(p[0]-x),dy=Math.abs(p[1]-y);
 return dx<.51&&Math.abs(dy-b.height/2)<=.51||dy<.51&&Math.abs(dx-b.width/2)<=.51;
};
// Preference is deliberately optional: no primary axis is inferred for
// structure, sequence, memory, or unrelated/undirected links.
export function routePreference(path,from,to,direction,directed=true){
 if(!direction||directed===false||!from||!to)return {arrival:0,apex:0};
 const p=tidy(path),[a,b]=p.slice(-2),[x,y]=center(from),[u,v]=center(to);
 return {
  arrival:arrivalPriority([u-x,v-y],[b[0]-a[0],b[1]-a[1]],direction),
  apex:Number(isDiamond(from)&&!onVertex(p[0],from))+Number(isDiamond(to)&&!onVertex(p.at(-1),to))
 };
}
export function chooseRoute({id,from,to,candidates,routeDirection,directed},other,obstacles){
 const legal=[];
 const routePool=new Set();
 const source=obstacles.find(n=>n.id===from),target=obstacles.find(n=>n.id===to);
 for(const co of candidates){
  const p=tidy(co);if(p.length<2)continue;
  const key=JSON.stringify(p);if(routePool.has(key))continue;routePool.add(key);
  if(segs(p).some(([[x,y],[a,b]])=>x!==a&&y!==b))continue;
  if(obstacles.some(r=>r.id!==from&&r.id!==to&&segs(p).some(s=>intersects(s,r,4))))continue;
  if(other.some(q=>[q.pts[0],q.pts.at(-1)].some(v=>eq(v,p[0])||eq(v,p.at(-1))))) continue;
  legal.push({pts:p,metrics:score(p,other.map(r=>r.pts)),preference:routePreference(p,source,target,routeDirection,directed),order:legal.length});
 }
 if(!legal.length)throw Error('충돌 없이 연결할 수 없음: '+id+' ('+from+' → '+to+')');
 // Mode-defined candidates and collision safety come first. Where
 // selection remains, favor direction and vertex without requiring an
 // unnecessary bend for an already straight multi-port connection.
 legal.sort((a,b)=>a.metrics.crossing-b.metrics.crossing||a.metrics.overlap-b.metrics.overlap||a.metrics.touch-b.metrics.touch||
  a.preference.arrival-b.preference.arrival||a.metrics.bends-b.metrics.bends||a.preference.apex-b.preference.apex||
  a.metrics.length-b.metrics.length||a.order-b.order);
 return {selected:legal[0],legal};
}
export function optimizeRoutes(plans,obstacles){
 let routes=plans.map(p=>({...p,pts:tidy(p.initial)}));
 // Search only candidates that keep node positions and edge endpoints' node IDs fixed.
 // Stable candidate order and a four-pass bound keep the search reproducible and finite.
 for(let pass=0;pass<4;pass++){
  let changed=false;
  for(let i=0;i<routes.length;i++){
   const old=routes[i],others=routes.filter((_,j)=>i!==j);
   const {selected}=chooseRoute(old,others,obstacles);
   if(JSON.stringify(selected.pts)!==JSON.stringify(old.pts)){routes[i]={...old,pts:selected.pts};changed=true;}
  }
  if(!changed)break;
 }
 return routes.map((r,i)=>{
  const others=routes.filter((_,j)=>i!==j);
  const {legal}=chooseRoute(r,others,obstacles);
  return {...r,trial:{valid:legal.length,selected:score(r.pts,others.map(q=>q.pts)),
   evaluated:legal.map(c=>({startX:c.pts[0][0],metrics:c.metrics}))}};
 });
}
