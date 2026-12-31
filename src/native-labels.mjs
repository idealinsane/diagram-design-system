import {LABEL_HEAD,LABEL_PAD,LABEL_SHAFT} from './label-clearance.mjs';
import {isDiamond,isNodeShape} from './decision-shape.mjs';
import {relation} from './route-candidates.mjs';
const rect=(x,y,w,h,m=0)=>[x-m,y-m,x+w+m,y+h+m];
const hit=(a,b)=>a[0]<b[2]&&b[0]<a[2]&&a[1]<b[3]&&b[1]<a[3];
const segs=p=>p.slice(1).map((q,i)=>[p[i],q]);
const along=(p,q,t)=>p.map((x,i)=>x+(q[i]-x)*t);
const segBox=([a,b],m)=>rect(Math.min(a[0],b[0]),Math.min(a[1],b[1]),Math.abs(a[0]-b[0]),Math.abs(a[1]-b[1]),m);
const abs=e=>e.points.map(([x,y])=>[e.x+x,e.y+y]);
function centered(p,j,t,preserveEnd=false){
 let left=p.slice(0,j+1),right=p.slice(j+1);
 const at=along(p[j],p[j+1],t);
 function add(a,head){
  if(head)a.splice(1,0,along(a[0],a[1]??at,0.5));
  else if(preserveEnd)a.unshift(along(at,a[0],0.5));
  else if(a.length>1)a.splice(a.length-1,0,along(a.at(-2),a.at(-1),0.5));
  else a.unshift(along(at,a[0],0.5));
 }
 while(left.length<right.length){
   if(left.length===1)left.push(along(left[0],at,0.5));else add(left,true);
 }
 while(right.length<left.length)add(right,false);
 return {at,p:[...left,at,...right]};
}
// Retain the independently placed labels as a safe fallback. Only align
// matching edges on paired paths, never labels chosen by spelling or row.
function alignPeerLabels(peers, runs, arrows, boxes, placed,preserveEnd){
 const mate=new Map(peers), byEdge=new Map(), aligned=[];
 const key=(s,t)=>JSON.stringify([s,t]);
 for(const r of runs){
  const {startBinding:s,endBinding:t}=r.arrow.e;
  if(!s||!t)continue;
  const k=key(s.elementId,t.elementId);
  byEdge.set(k,byEdge.has(k)?null:r); // no ambiguous parallel edges
 }
 for(const a of byEdge.values()){
  if(!a)continue;
  const s=a.arrow.e.startBinding.elementId,t=a.arrow.e.endBinding.elementId;
  if(!mate.has(s)&&!mate.has(t))continue;
  const b=byEdge.get(key(mate.get(s)??s,mate.get(t)??t));
  if(!b||b.y-a.y<(a.t.height+b.t.height)/2+4)continue;
  const pair=[a,b], blocked=[];
  // Center the widest label in the common span, not each label on its
  // own line. Reserve extra room at arrowheads and exclude occupied spans.
  const start=Math.max(a.left,b.left), end=Math.min(a.right,b.right);
  let lo=start+LABEL_PAD+LABEL_SHAFT,hi=Infinity;
  for(const r of pair){
   hi=Math.min(hi,r.right-r.t.width-(LABEL_PAD+LABEL_SHAFT+(r.j===r.path.length-2&&r.arrow.e.endArrowhead?LABEL_HEAD:0)));
   const h=r.t.height/2+2;
   const avoid=([x,y,u,v])=>{
    if(y<r.y+h&&v>r.y-h)blocked.push([x-r.t.width-2,u+2]);
   };
   for(const n of boxes)avoid(n.b);
   for(const l of placed)if(l!==a.entry&&l!==b.entry)avoid(l.b);
   for(const ar of arrows.values())if(ar!==r.arrow)for(const seg of segs(ar.p))avoid(segBox(seg,3));
  }
  if(lo>hi)continue;
  const ideal=(start+end-Math.max(a.t.width,b.t.width))/2;
  const left=[ideal,lo,hi,...blocked.flat()].filter(x=>x>=lo&&x<=hi&&!blocked.some(([l,h])=>x>l&&x<h))
    .sort((x,y)=>Math.abs(x-ideal)-Math.abs(y-ideal))[0];
  if(left===undefined)continue;
  for(const r of pair){
   const {t,arrow,path,j,entry}=r;
   const {p}=centered(path,j,(left+t.width/2-r.left)/(r.right-r.left),preserveEnd);
   arrow.p=p;
   arrow.e.points=p.map(([x,y])=>[x-arrow.e.x,y-arrow.e.y]);
   t.x=left;t.textAlign='left';
   entry.b=rect(t.x,t.y,t.width,t.height,2);
  }
  aligned.push([a.t.containerId,b.t.containerId]);
 }
 return aligned;
}
// Parallel vertical arrows with a shared departure or arrival rank can
// read as a single row of captions. Keep the shorter path's existing
// anchor when possible; never move a port, cover a frame or change a route.
function alignVerticalLabels(labels,arrows,boxes,placed,acceptLabel){
 const candidates=labels.flatMap(t=>{
  const arrow=arrows.get(t.containerId), p=arrow.p, a=p[0], z=p.at(-1);
  if(a[0]!==z[0]||a[1]===z[1]||p.some(v=>v[0]!==a[0]))return [];
  return [{t,arrow,a,z,dir:Math.sign(z[1]-a[1]),entry:placed.find(e=>e.id===t.containerId)}];
 });
 const aligned=[],done=new Set();
 for(const end of ['a','z']){
  const groups=new Map();
  for(const r of candidates){
   if(done.has(r.t.containerId))continue;
   const key=r.dir+':'+Math.round(r[end][1]);
   if(!groups.has(key))groups.set(key,[]);
   groups.get(key).push(r);
  }
  for(const rs of groups.values()){
   if(rs.length<2||new Set(rs.map(r=>r.a[0])).size!==rs.length)continue;
   const range=rs.map(r=>{
    const h=r.t.height/2,base=LABEL_PAD+LABEL_SHAFT;
    const start=base+(r.arrow.e.startArrowhead?LABEL_HEAD:0),end=base+(r.arrow.e.endArrowhead?LABEL_HEAD:0);
    return r.dir>0?[r.a[1]+h+start,r.z[1]-h-end]:[r.z[1]+h+end,r.a[1]-h-start];
   });
   const lo=Math.max(...range.map(a=>a[0])),hi=Math.min(...range.map(a=>a[1]));
   if(lo>hi)continue;
   const ordered=[...rs].sort((u,v)=>Math.abs(u.z[1]-u.a[1])-Math.abs(v.z[1]-v.a[1])||u.t.containerId.localeCompare(v.t.containerId,'en'));
   const clamp=y=>Math.max(lo,Math.min(hi,y));
   const memberEntries=new Set(rs.map(r=>r.entry));
   const trials=[...ordered.map(r=>clamp(r.t.y+r.t.height/2)),(lo+hi)/2,lo,hi];
   // Candidate positions must clear every box, existing label, foreign
   // arrow and group boundary, including the other labels in this row.
   let chosen=null;
   for(const y of trials){
    const bs=rs.map(r=>rect(r.a[0]-r.t.width/2,y-r.t.height/2,r.t.width,r.t.height,2));
    if(bs.some((b,i)=>!acceptLabel(b,rs[i].t.containerId)||boxes.some(n=>hit(b,n.b))||
     placed.some(l=>!memberEntries.has(l)&&hit(b,l.b))||bs.slice(i+1).some(q=>hit(b,q))||
     [...arrows.values()].some(a=>a!==rs[i].arrow&&segs(a.p).some(s=>hit(b,segBox(s,3))))))continue;
    chosen={y,bs};break;
   }
   if(!chosen)continue;
   for(const [i,r] of rs.entries()){
    const {t,arrow,a,z,entry}=r;
    arrow.p=[a,[a[0],chosen.y],z];
    arrow.e.points=arrow.p.map(([x,y])=>[x-arrow.e.x,y-arrow.e.y]);
    t.x=a[0]-t.width/2;t.y=chosen.y-t.height/2;
    entry.b=chosen.bs[i];done.add(t.containerId);
   }
   aligned.push(rs.map(r=>r.t.containerId));
  }
 }
 return aligned;
}
export class LabelPlacementError extends Error {}
export function placeBound(elements,{preferHorizontal=false,preferStraight=false,preserveEnd=false,obstacles=[],peers=[],acceptLabel=()=>true,labelCenterX=()=>undefined}={}){
 const arrows=new Map(elements.filter(x=>x.type==='arrow').map(e=>[e.id,{e,p:abs(e)}]));
 const boxes=elements.filter(e=>isNodeShape(e)&&e.id!=='exception-lane').map(e=>({id:e.id,b:rect(e.x,e.y,e.width,e.height,3)}));
 const labels=elements.filter(x=>x.type==='text'&&arrows.has(x.containerId)).sort((a,b)=>b.width-a.width||a.containerId.localeCompare(b.containerId,'en'));
 for(const e of obstacles)boxes.push({id:e.id,b:rect(e.x,e.y,e.width,e.height,3)});
 const movedPorts=[],paired=new Set();
 const labelBy=new Map(labels.map(x=>[x.containerId,x]));
 for(const [id,a] of arrows){
  if(paired.has(id)||!labelBy.has(id)||a.p.length!==2||a.p[0][0]!==a.p[1][0])continue;
  const mate=[...arrows].find(([j,b])=>j!==id&&b.p.length===2&&b.p[0][0]===b.p[1][0]&&
   a.e.startBinding?.elementId===b.e.endBinding?.elementId&&a.e.endBinding?.elementId===b.e.startBinding?.elementId);
  if(!mate)continue;
  if(elements.some(e=>isDiamond(e)&&[a.e.startBinding?.elementId,a.e.endBinding?.elementId].includes(e.id)))continue;
  const [j,b]=mate;paired.add(id);paired.add(j);
  const ta=labelBy.get(id),tb=labelBy.get(j),oldA=a.p[0][0],oldB=b.p[0][0];
  const needed=Math.max(ta.width/2,(tb?.width??0)/2)+12;
  if(Math.abs(oldA-oldB)>=needed)continue;
  const ya=a.p.map(p=>p[1]),yb=b.p.map(p=>p[1]);
  const aBox=boxes.find(z=>z.id===a.e.startBinding.elementId), bBox=boxes.find(z=>z.id===a.e.endBinding.elementId);
  const lo=Math.max(aBox.b[0],bBox.b[0])+14,hi=Math.min(aBox.b[2],bBox.b[2])-14;
  const grid=[oldA,oldB,...Array.from({length:Math.floor((hi-lo)/4)+1},(_,i)=>lo+i*4),hi];
  const others=[...arrows.values()].filter(z=>z!==a&&z!==b);
  const acceptable=(q,x,o,ys)=>{
   if(boxes.some(z=>z.id!==o.e.startBinding.elementId&&z.id!==o.e.endBinding.elementId&&hit(segBox(q,3),z.b)))return false;
   return others.every(z=>{const n=relation(q,z.p);
    return !n.crossing&&!n.overlap&&!n.touch&&!z.p.some((p,i)=>(i===0||i===z.p.length-1)&&p[0]===x&&ys.includes(p[1]));});
  };
  const choices=[];
  for(const x of grid)for(const z of grid){
   if(x<lo||z<lo||x>hi||z>hi||Math.abs(x-z)<needed||Math.sign(x-z)!==Math.sign(oldA-oldB))continue;
   const p=ya.map(y=>[x,y]),q=yb.map(y=>[z,y]);
   if(acceptable(p,x,a,ya)&&acceptable(q,z,b,yb))choices.push({p,q,cost:Math.abs(x-oldA)+Math.abs(z-oldB)});
  }
  choices.sort((x,y)=>x.cost-y.cost);
  if(choices.length){
   const {p,q}=choices[0];a.p=p;b.p=q;
   movedPorts.push({arrows:[id,j],before:Math.abs(oldA-oldB),after:Math.abs(p[0][0]-q[0][0])});
  }
 }
 const placed=[],rerouted=[],runs=[];
 for(const t of labels){
  const a=arrows.get(t.containerId), other=[...arrows.values()].filter(z=>z!==a);
  const raw=a.p, paths=[{p:raw,shift:0}];
  if(raw.length===2&&raw[0][0]===raw[1][0]&&Math.abs(raw[1][1]-raw[0][1])>68){
   const [[x,y],[,v]]=raw,sign=Math.sign(v-y);
   for(const shift of [-40,40,-55,55,-70,70,-90,90,-110,110])paths.push({p:[[x,y],[x,y+24*sign],[x+shift,y+24*sign],[x+shift,v-24*sign],[x,v-24*sign],[x,v]],shift});
  }
  const hits=[];
  for(const cand of paths){
   const ss=segs(cand.p);
   if(cand.shift&&(boxes.some(b=>b.id!==a.e.startBinding?.elementId&&b.id!==a.e.endBinding?.elementId&&ss.some(s=>hit(segBox(s,2),b.b)))||
    other.some(b=>{const c=relation(cand.p,b.p);return c.crossing||c.touch||c.overlap;})||
    placed.some(b=>ss.some(s=>hit(segBox(s,3),b.b)))))continue;
   for(let j=0;j<ss.length;j++){
    const [u,v]=ss[j];if(Math.hypot(v[0]-u[0],v[1]-u[1])<20)continue;
    const anchor=labelCenterX(t.containerId),qs=[0.5,0.38,0.62,0.25,0.75];
    if(Number.isFinite(anchor)&&u[1]===v[1]&&v[0]!==u[0]){
     const q=(anchor-u[0])/(v[0]-u[0]);if(q>0&&q<1)qs.unshift(q);
    }
    for(const q of qs){
     const {at,p}=centered(cand.p,j,q,preserveEnd), b=rect(at[0]-t.width/2,at[1]-t.height/2,t.width,t.height,2);
     if(!acceptLabel(b,t.containerId)||boxes.some(x=>hit(b,x.b))||placed.some(x=>hit(b,x.b)))continue;
     if(other.some(x=>segs(x.p).some(s=>hit(b,segBox(s,3)))))continue;
     // The native arrowhead is measured from the final segment after
     // the label's center point has been inserted. Never mask it.
     const endpoint=p.at(-1), predecessor=p.at(-2), len=Math.hypot(predecessor[0]-endpoint[0],predecessor[1]-endpoint[1])||1;
     const head=a.e.endArrowhead?Math.min(LABEL_HEAD,len/2):0;
     if(head&&hit(rect(at[0]-t.width/2,at[1]-t.height/2,t.width,t.height,LABEL_PAD),
       segBox([endpoint,along(endpoint,predecessor,head/len)],1)))continue;
     const axis=u[1]===v[1]?0:1, extent=axis===0?t.width:t.height;
     const before=Math.abs(at[axis]-u[axis])-extent/2,after=Math.abs(at[axis]-v[axis])-extent/2;
     const preferredBefore=LABEL_PAD+LABEL_SHAFT+(j===0&&a.e.startArrowhead?LABEL_HEAD:0);
     const preferredAfter=LABEL_PAD+LABEL_SHAFT+(j===ss.length-1&&a.e.endArrowhead?LABEL_HEAD:0);
     const deficit=Math.max(0,preferredBefore-before)+Math.max(0,preferredAfter-after);
     // Keep the established axis/port priorities; for equally safe routes
     // prefer a readable shaft on both sides instead of covering the elbow.
     if(ss.length===1&&deficit>0)continue;
     // A label wider than a horizontal run must not obscure its elbow.
     const horizontal=u[1]===v[1];
     if(preferHorizontal&&ss.length>1&&horizontal&&(b[0]<Math.min(u[0],v[0])+3||b[2]>Math.max(u[0],v[0])-3))continue;
     hits.push({b,p,at,path:cand.p,j,deficit,anchorError:Number.isFinite(anchor)?Math.abs(at[0]-anchor):0,rank:preferHorizontal&&!horizontal?1:0,cost:(cand.shift?100+Math.abs(cand.shift):0)+Math.abs(j-(ss.length-1)/2)*9+Math.abs(q-.5)*15,shift:cand.shift});
    }
   }
  }
  // In compact flow, do not introduce a detour merely to make a label
  // horizontal when the existing straight path already has safe clearance.
  hits.sort((x,y)=>(preferStraight?Number(!!x.shift)-Number(!!y.shift):0)||x.rank-y.rank||x.anchorError-y.anchorError||x.deficit-y.deficit||x.cost-y.cost);
  if(!hits.length)throw new LabelPlacementError('읽을 공간이 없는 화살표 라벨: '+t.containerId+' '+t.text);
  const q=hits[0];a.p=q.p;
  t.x=q.at[0]-t.width/2;t.y=q.at[1]-t.height/2;
  a.e.points=q.p.map(([x,y])=>[x-a.e.x,y-a.e.y]);
  a.e.width=Math.max(...q.p.map(p=>p[0]))-Math.min(...q.p.map(p=>p[0]));
  a.e.height=Math.max(...q.p.map(p=>p[1]))-Math.min(...q.p.map(p=>p[1]));
  const entry={id:t.containerId,b:q.b,text:t.text};placed.push(entry);
  const {path,j}=q, [left,y]=path[j], [right,y2]=path[j+1];
  if(peers.length&&y===y2&&right>left)runs.push({t,arrow:a,path,j,entry,left,right,y});
  if(q.shift)rerouted.push({id:t.containerId,offset:q.shift});
 }
 const aligned=alignPeerLabels(peers,runs,arrows,boxes,placed,preserveEnd);
 aligned.push(...alignVerticalLabels(labels,arrows,boxes,placed,acceptLabel));
 return {checked:labels.length,rerouted,movedPorts,centers:placed,aligned};
}

// Measure the bundled font used by layout and export; never stretch text.
// The SVG must already be attached so getBBox() uses real browser metrics.
export function addLabelBackings(svg, labels, fontSize, padY=0){
 // Straight undirected lines have zero-height/width object bounding boxes;
 // SVG's default maskUnits clips the entire line. Use its actual viewport.
 const masks=new Set(labels.map(l=>'mask-'+l.containerId));
 const vb=svg.viewBox.baseVal;
 for(const mask of svg.querySelectorAll('mask'))if(masks.has(mask.id)){
  mask.setAttribute('maskUnits','userSpaceOnUse');
  for(const k of ['x','y','width','height'])mask.setAttribute(k,String(vb[k]));
 }
 const names=new Set(labels.map(l=>l.text));
 let count=0;
 for(const text of svg.querySelectorAll('text')){
  if(parseFloat(text.getAttribute('font-size'))!==fontSize||!names.has(text.textContent))continue;
  const b=text.getBBox();
  let right=b.x+b.width;

  const plate=document.createElementNS('http://www.w3.org/2000/svg','rect');
  const attrs={x:b.x-2,y:b.y-padY,width:right-b.x+4,height:b.height+2*padY,fill:'#fff'};
  for(const [k,v] of Object.entries(attrs))plate.setAttribute(k,v);
  text.before(plate);count++;
 }
 return count;
}
