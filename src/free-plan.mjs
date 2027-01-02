import {isDiamond,shapePort,diamondInteriorHit,validateDecisionBranches,DECISION_WIDTH,DECISION_HEIGHT} from './decision-shape.mjs';
import {tidy, optimizeRoutes, relation, arrivalPriority} from './route-candidates.mjs';
import {checkCenteredPorts,portOn} from './port-centers.mjs';
import {horizontalLabelGap,labelRunGap,LABEL_HEAD,LABEL_PAD,LABEL_SHAFT} from './label-clearance.mjs';

const fail = message => { throw Error(message); };
const require = (condition, message) => { if (!condition) fail(message); };
const object = x => x !== null && typeof x === 'object' && !Array.isArray(x);
const only = (x, keys) => object(x) && Object.keys(x).every(k => keys.includes(k));
const idPattern = /^[A-Za-z_]\w*$/;
const clean = s => typeof s === 'string' && s.trim() === s && !!s && !/[\r\n<>]/.test(s);
const intersects = (a,b) => a.x < b.x+b.width && b.x < a.x+a.width && a.y < b.y+b.height && b.y < a.y+a.height;
export const W=156,H=83;
const X=340,Y=212;
const grid = value => Array.isArray(value) && value.length===2 && value.every(v=>typeof v==='number'&&Number.isSafeInteger(v*2)&&v>=0&&v<=16);

// For compact diagrams, retain the author's logical ranks and center
// alignment, but derive spacing from shape dimensions and actual text width.
// Standard spacing retains the existing grid as a minimum.
const defaultLabelWidth=s=>Math.ceil([...s].reduce((w,c)=>w+(/[\u2e80-\uffff]/u.test(c)?14:c===' '?4:8),0));
const BASE_GAP=32,LIST_STACK_GAP=16;
// A connection between horizontally disjoint outer visual units
// has one shared label corridor, independent of its individual endpoint boxes.
function horizontalCorridorPairs(nodes,groups,edges){
 const unit=id=>{
  const parent=groups.filter(g=>g.nodes.includes(id)).sort((a,b)=>b.nodes.length-a.nodes.length)[0];
  const ids=parent?.nodes??[id],items=ids.map(id=>nodes.get(id));
  return {id:parent?.id,items,min:Math.min(...items.map(n=>n.col)),max:Math.max(...items.map(n=>n.col))};
 };
 return edges.flatMap(edge=>{
  const a=nodes.get(edge.from),b=nodes.get(edge.to);
  if(!edge.label||a.col===b.col)return [];
  const u=unit(a.id),v=unit(b.id);
  if((!u.id&&!v.id)||(u.id&&u.id===v.id)||(a.row!==b.row&&(!u.id||!v.id)))return [];
  const [left,right]=u.max<v.min?[u,v]:v.max<u.min?[v,u]:[];
  return left?[{edge,left,right}]:[];
 });
}
function corridorMargin(unit,directed){
 return Math.max(12,LABEL_PAD+LABEL_SHAFT+(directed?LABEL_HEAD:0)-(unit.id?18:0));
}

function arrangeCompact(nodes,edges,rawGroups,direction,measureLabel,measureLabelHeight,standard=false){
 const ns=[...nodes.values()], groups=(Array.isArray(rawGroups)?rawGroups:[])
  .filter(g=>object(g)&&Array.isArray(g.nodes)&&g.nodes.length&&g.nodes.every(id=>nodes.has(id)))
  .map(g=>({members:new Set(g.nodes),minRow:Math.min(...g.nodes.map(id=>nodes.get(id).row)),maxRow:Math.max(...g.nodes.map(id=>nodes.get(id).row))}));
 const membership=n=>groups.filter(g=>g.members.has(n.id));
 const distinctMargins=(a,b)=>18*(membership(a).filter(g=>!g.members.has(b.id)).length+membership(b).filter(g=>!g.members.has(a.id)).length);
 const pitches=Array(16).fill(standard?X:200);
 // Grow only the grid intervals crossed by a constraint. Interpolation
 // keeps a half-column exactly centered even if other columns are wider.
 const span=(a,b)=>pitches.map((_,i)=>Math.max(0,Math.min(Math.max(a,b),i+1)-Math.max(Math.min(a,b),i)));
 const xAt=col=>span(0,col).reduce((sum,k,i)=>sum+k*pitches[i],0);
 const ensure=(a,b,minimum)=>{
  if(a===b)return;
  const weights=span(a,b),current=weights.reduce((sum,k,i)=>sum+k*pitches[i],0);
  if(current>=minimum)return;
  const extra=Math.ceil((minimum-current)/Math.abs(b-a)/2)*2;
  weights.forEach((k,i)=>{if(k)pitches[i]+=extra;});
 };
 // Only same-row nodes actually need the same horizontal clearance.
 // A decision on a half column between lower branches need not reserve
 // its full width in both branch lanes.
 for(const [i,a] of ns.entries())for(const b of ns.slice(i+1))if(a.row===b.row&&a.col!==b.col)
  ensure(a.col,b.col,a.width/2+b.width/2+BASE_GAP+distinctMargins(a,b));
 for(const e of edges){
  const a=nodes.get(e.from),b=nodes.get(e.to),dx=Math.abs(a.col-b.col);
  const label=e.label?Math.ceil(measureLabel(e.label)):0;
  require(Number.isFinite(label)&&label>=0,'Invalid edge label measurement: '+e.id);
  if(!dx){
   // Bound vertical labels are horizontal text. Reserve clearance from
   // other occupied lanes within the edge's row interval.
   if(label)for(const n of ns){
    const delta=Math.abs(n.col-a.col);
    if(delta&&n.row>=Math.min(a.row,b.row)&&n.row<=Math.max(a.row,b.row))
     ensure(a.col,n.col,label/2+n.width/2+12);
   }
   continue;
  }
  if(a.row===b.row||direction==='LR')
   ensure(a.col,b.col,a.width/2+b.width/2+Math.max(Math.max(BASE_GAP,label?label+30:BASE_GAP)+distinctMargins(a,b),label?horizontalLabelGap(label,14,e.directed):BASE_GAP));
  else if(label)
   ensure(a.col,b.col,Math.max(label+48,horizontalLabelGap(label,14,e.directed)));
 }
 // Reserve width between the OUTER frame bounds, including branches
 // on other rows and all nested horizontal padding.
 for(const {edge,left,right} of horizontalCorridorPairs(nodes,rawGroups??[],edges)){
  const gap=Math.ceil(measureLabel(edge.label))+2*Math.max(corridorMargin(left,edge.directed),corridorMargin(right,edge.directed))+1;
  for(const a of left.items)for(const b of right.items)
   ensure(a.col,b.col,a.width/2+b.width/2+18*(membership(a).length+membership(b).length)+gap);
 }
 const ranks=[...new Set(ns.map(n=>n.row))].sort((a,b)=>a-b), centers=new Map();
 const rowNodes=r=>ns.filter(n=>n.row===r);
 const dimension=r=>Math.max(...rowNodes(r).map(n=>n.height/2));
 const groupedMargin=(r,start)=>Math.max(0,...rowNodes(r).map(n=>membership(n).filter(g=>(start?g.minRow:g.maxRow)===r).length*(start?42:18)));
 const width=ns.map(n=>xAt(n.col)+n.width/2);
 if(Math.max(...width)>32000)fail('Compact horizontal extent exceeds supported range');
 centers.set(ranks[0],80+H/2+ranks[0]*Y);
 for(let i=1;i<ranks.length;i++){
  const before=ranks[i-1],after=ranks[i];
  const crossing=edges.filter(e=>{const a=nodes.get(e.from).row,b=nodes.get(e.to).row;return Math.min(a,b)<=before&&Math.max(a,b)>=after;});
  let gap=BASE_GAP;
  if(crossing.some(e=>e.label))gap=Math.max(gap,56);
  if(crossing.some(e=>nodes.get(e.from).col!==nodes.get(e.to).col))gap=Math.max(gap,56);
  // Reserve actual group title/bottom padding at the rank boundary.
  const groupGap=groupedMargin(before,false)+groupedMargin(after,true);
  gap+=groupGap+Math.max(0,after-before-1)*BASE_GAP;
  for(const e of crossing)if(e.label&&nodes.get(e.from).col===nodes.get(e.to).col)gap=Math.max(gap,labelRunGap(measureLabelHeight(e.label),e.directed));
  centers.set(after,centers.get(before)+Math.max(standard?(after-before)*Y:0,dimension(before)+dimension(after)+gap));
 }
 for(const n of ns){
  n.x=48+W/2+xAt(n.col)-n.width/2;
  n.y=centers.get(n.row)-n.height/2;
 }
}
function checkNodeClearance(nodes){
 const laid=[...nodes.values()];
 for(const [i,a] of laid.entries())for(const b of laid.slice(i+1)){
  const padded={x:a.x-6,y:a.y-6,width:a.width+12,height:a.height+12};
  require(!intersects(padded,b),'Grid placements leave insufficient node clearance: '+a.id+' / '+b.id);
 }
}
export function parseFree(source, config,{measureLabel=defaultLabelWidth,measureLabelHeight=()=>19,fitsStackLine=s=>defaultLabelWidth(s)<=W-12}={}) {
 require(only(config,['positions','groups','dashed','emphasis','title','spacing','layers']), 'Unknown free setting');
 require(config.spacing===undefined||['standard','compact'].includes(config.spacing),'Invalid spacing mode');
 const lines=source.split(/\r?\n/).map(s=>s.trim()).filter(s=>s&&!s.startsWith('%%'));
 const heading=lines.shift()??'', direction=heading.match(/^flowchart (LR|TB)$/)?.[1];
 require(direction,'Expected flowchart LR or TB');
 const nodes=new Map(),edges=[];
 for(const line of lines){
  let m=line.match(/^([A-Za-z_]\w*)\["([^"\n]+)"\]$/);
  if(m){
   require(clean(m[2])&&!nodes.has(m[1]),'Invalid or repeated node: '+m[1]);
   nodes.set(m[1],{id:m[1],label:m[2],type:"rectangle"}); continue;
  }
  m=line.match(/^([A-Za-z_]\w*)\{"([^"\n]+)"\}$/);
  if(m){
   require(clean(m[2])&&!nodes.has(m[1]),'Invalid or repeated decision: '+m[1]);
   nodes.set(m[1],{id:m[1],label:m[2],type:'diamond'});continue;
  }
  m=line.match(/^([A-Za-z_]\w*)\s+(-->|---)\s*(?:\|([^|\n]+)\|\s*)?([A-Za-z_]\w*)$/);
  require(m&&(!m[3]||clean(m[3])),'Unsupported free line: '+line);
  edges.push({id:'free-edge-'+edges.length,from:m[1],to:m[4],directed:m[2]==='-->',label:m[3]??''});
 }
 require(nodes.size>0&&nodes.size<=40&&edges.length<=64,'Free size limit: 1–40 nodes and 0–64 edges');
 require(object(config.positions)&&Object.keys(config.positions).length===nodes.size&&Object.keys(config.positions).every(id=>nodes.has(id)&&grid(config.positions[id])),'Specify one [column,row] position for every declared node (0–16, whole or half steps)');
 const groups=config.groups??[];
 require(Array.isArray(groups)&&groups.length<=20,'Invalid groups');
 const gs=groups.map(g=>{
  require(only(g,['id','title','nodes','layout'])&&typeof g.id==='string'&&idPattern.test(g.id)&&clean(g.title)&&Array.isArray(g.nodes)&&g.nodes.length>=2&&new Set(g.nodes).size===g.nodes.length&&g.nodes.every(id=>nodes.has(id)),'Invalid group');
  require(g.layout===undefined||g.layout==='stack','Unknown group layout: '+g.id);
  return {...g,members:new Set(g.nodes)};
 });
 require(new Set(gs.map(g=>g.id)).size===gs.length,'Repeated group ID');
 require(gs.every(g=>!nodes.has(g.id)),'Group ID conflicts with node ID.');
 const groupIds=new Set(gs.map(g=>g.id));
 require(edges.every(e=>(nodes.has(e.from)||groupIds.has(e.from))&&(nodes.has(e.to)||groupIds.has(e.to))&&e.from!==e.to),'Missing endpoint or unsupported self-link');
 const nodeEdges=edges.filter(e=>nodes.has(e.from)&&nodes.has(e.to));
 validateDecisionBranches([...nodes.values()].filter(isDiamond).map(n=>n.id),edges);
 const subset=(a,b)=>[...a.members].every(id=>b.members.has(id));
 for(const a of gs)for(const b of gs)if(a!==b){
  require(!(subset(a,b)&&subset(b,a)),'Groups must not duplicate the same members');
  require(![...a.members].some(id=>b.members.has(id))||subset(a,b)||subset(b,a),'Groups must be disjoint or nested');
 }
 const stackHeight=new Map();
 const stacks=gs.filter(g=>g.layout==='stack');
 for(const g of stacks){
  require(g.nodes.every(id=>!isDiamond(nodes.get(id)))&&new Set(g.nodes.map(id=>config.positions[id][0])).size===1,'Stack must contain rectangles sharing one column: '+g.id);
  require(gs.every(h=>h===g||!subset(h,g)),'Stack must be a leaf group: '+g.id);
  const height=g.nodes.every(id=>fitsStackLine(nodes.get(id).label))?45:65;
  for(const id of g.nodes)stackHeight.set(id,height);
 }
 const used=new Set();
 for(const n of nodes.values()){
  const [c,r]=config.positions[n.id],k=c+','+r;
  require(!used.has(k),'Repeated grid cell: '+k);used.add(k);
  const width=isDiamond(n)?DECISION_WIDTH:W,height=isDiamond(n)?DECISION_HEIGHT:(stackHeight.get(n.id)??H);
  Object.assign(n,{x:48+c*X+(W-width)/2,y:80+r*Y+(H-height)/2,width,height,col:c,row:r});
 }
 // Preserve standard-grid input validity before label-driven expansion.
 if(config.spacing!=='compact')checkNodeClearance(nodes);
 if(config.spacing==='compact'||nodeEdges.some(e=>e.label))arrangeCompact(nodes,nodeEdges,config.groups,direction,measureLabel,measureLabelHeight,config.spacing!=='compact');
 // An explicit leaf stack is an independent vertical layout. Only
 // align its outer frame with ungrouped rectangular peers on its anchor
 // rank; nested groups preserve their own enclosing layout.
 for(const g of stacks){
  const members=g.nodes.map(id=>nodes.get(id)).sort((a,b)=>a.row-b.row);
  const ids=g.members;
  if(!gs.some(h=>h!==g&&subset(g,h))){
   const peers=[...nodes.values()].filter(n=>n.row===members[0].row&&!isDiamond(n)&&!gs.some(h=>h.members.has(n.id)));
   if(peers.length)members[0].y=Math.max(...peers.map(n=>n.y))+42;
  }
  // A list whose items have no individual connections needs no arrow corridor.
  // Group-frame links do not connect its individual items.
  const memberConnected=edges.some(e=>ids.has(e.from)||ids.has(e.to));
  const gap=Math.max(memberConnected?BASE_GAP:LIST_STACK_GAP,...edges.filter(e=>ids.has(e.from)&&ids.has(e.to)&&e.label).map(e=>labelRunGap(measureLabelHeight(e.label),e.directed)));
  for(let i=1;i<members.length;i++)members[i].y=members[i-1].y+members[i-1].height+gap;
 }
 // Half-grid steps let a decision center itself between two adjacent
 // branch columns without inserting a completely empty column. Keep the
 // actual shapes apart (including larger decisions), not merely grid cells.
 checkNodeClearance(nodes);
 const dashed=config.dashed??[];
 require(Array.isArray(dashed)&&new Set(dashed).size===dashed.length&&dashed.every(i=>Number.isInteger(i)&&edges[i]),'Invalid dashed edge index');
 edges.forEach((e,i)=>e.dashed=dashed.includes(i));
 const emphasis=config.emphasis??{};
 require(only(emphasis,['nodes','edges']),'Invalid emphasis');
 const ns=emphasis.nodes??{},es=emphasis.edges??{};
 const color=v=>v==='red'||v==='blue';
 require(object(ns)&&Object.entries(ns).every(([id,v])=>nodes.has(id)&&color(v)),'Invalid node emphasis');
 require(object(es)&&Object.entries(es).every(([id,v])=>/^(0|[1-9]\d*)$/.test(id)&&edges[Number(id)]?.label&&color(v))&&Object.keys(es).length<=1,'Only one labelled edge may be emphasized');
 require((Object.keys(ns).length+Object.keys(es).length)/(nodes.size+edges.length)<=.2,'Accent limit is 20%');
 for(const n of nodes.values())n.emphasis=ns[n.id];
 edges.forEach((e,i)=>e.emphasis=es[i]);
 gs.sort((a,b)=>a.members.size-b.members.size||a.id.localeCompare(b.id,'en'));
 for(const g of gs){
  const items=[...g.members].map(id=>nodes.get(id)).concat(gs.filter(k=>k!==g&&subset(k,g)&&k.width!==undefined));
  const minX=Math.min(...items.map(n=>n.x)),minY=Math.min(...items.map(n=>n.y));
  const maxX=Math.max(...items.map(n=>n.x+n.width)),maxY=Math.max(...items.map(n=>n.y+n.height));
  Object.assign(g,{x:minX-18,y:minY-42,width:maxX-minX+36,height:maxY-minY+60});
  require([...nodes.values()].every(n=>g.members.has(n.id)||!intersects(g,n)),'Group encloses unrelated node: '+g.id);
 }
 for(const a of gs)for(const b of gs)if(a!==b&&!subset(a,b)&&!subset(b,a))require(!intersects(a,b),'Group frames overlap: '+a.id+' / '+b.id);
 if(config.title!==undefined)require(clean(config.title),'Invalid title');
 const outerBounds=u=>u.id?gs.find(g=>g.id===u.id):u.items[0];
 const labelCorridors=new Map(horizontalCorridorPairs(nodes,gs,nodeEdges).map(({edge,left,right})=>{
  const l=outerBounds(left),r=outerBounds(right),low=l.x+l.width,high=r.x;
  require(high>low,'Group label corridor is blocked: '+edge.id);
  return [edge.id,{low,high,center:(low+high)/2}];
 }));
 return {direction,nodes,edges,groups:gs.reverse(),title:config.title,alignedPorts:true,labelCorridors};
}

const vectors={left:[-1,0],right:[1,0],top:[0,-1],bottom:[0,1]};
// Native Excalidraw can shift a bound vertex transversely by half a pixel.
// Preserve binding but snap it back onto the planned orthogonal ray.
export function snapNativeEndpoints(arrows,routes){
 for(const [i,a] of arrows.entries()){
  const ps=a.points.map(([x,y])=>[a.x+x,a.y+y]),r=routes[i];
  for(const [j,expected,side] of [[0,r.pts[0],r.startSide],[ps.length-1,r.pts.at(-1),r.endSide]]){
   const [vx,vy]=vectors[side],dx=ps[j][0]-expected[0],dy=ps[j][1]-expected[1];
   const gap=dx*vx+dy*vy,transverse=dx*vy-dy*vx;
   require(Math.abs(gap)<=.51&&Math.abs(transverse)<=.51,'Unexpected native endpoint movement: '+r.id);
   ps[j]=[expected[0]+Math.max(0,gap)*vx,expected[1]+Math.max(0,gap)*vy];
  }
  [a.x,a.y]=ps[0];a.points=ps.map(([x,y])=>[x-a.x,y-a.y]);
  a.width=Math.max(...ps.map(p=>p[0]))-Math.min(...ps.map(p=>p[0]));
  a.height=Math.max(...ps.map(p=>p[1]))-Math.min(...ps.map(p=>p[1]));
 }
}
const add=(p,v,k)=>[p[0]+k*v[0],p[1]+k*v[1]];
const segments=p=>p.slice(1).map((b,i)=>[p[i],b]);
export function routeHits(path,r,pad=0){
 return segments(path).some(([[a,b],[x,y]])=>intersects({x:Math.min(a,x)-.001-pad,y:Math.min(b,y)-.001-pad,width:Math.abs(a-x)+.002+2*pad,height:Math.abs(b-y)+.002+2*pad},r));
}
function endpoint(n,side,delta){return shapePort(n,side,delta);}
// The incoming ray points opposite the destination face's outward normal.
// Its axial component must not oppose the actual source-to-target progress.
function tipPriority(g,e,side){
 if(e.directed===false)return 0;
 const a=g.nodes.get(e.from),b=g.nodes.get(e.to),dx=b.col-a.col,dy=b.row-a.row;
 const [vx,vy]=vectors[side];
 return arrivalPriority([dx,dy],[-vx,-vy],g.direction,{requireTBReturn:true});
}
// Base geometric candidates; the semantic direction remains unchanged.
function sideOptions(a,b,direction){
 const dx=b.col-a.col,dy=b.row-a.row;
 const horizontal=dx===0?null:dx>0?['right','left']:['left','right'];
 const vertical=dy===0?null:dy>0?['bottom','top']:['top','bottom'];
 const options=(direction==='TB'?[vertical,horizontal]:[horizontal,vertical]).filter(Boolean);
 if(!horizontal)options.push(['left','left'],['right','right']);
 if(!vertical)options.push(['top','top'],['bottom','bottom']);
 return options;
}
// Reserve the forward reading axis for collinear progress. When a connection
// returns toward an earlier rank, keep its logical direction; TB must
// enter from below, LR prefers an orthogonal corridor.
function rankedSideOptions(g,e,forwardOut,forwardIn,decisionAux){
 const a=g.nodes.get(e.from),b=g.nodes.get(e.to),tb=g.direction==='TB';
 const axial=tb?b.row-a.row:b.col-a.col,transverse=tb?b.col-a.col:b.row-a.row;
 const base=sideOptions(a,b,g.direction);
 const aux=tb?['left','right']:['top','bottom'];
 const toward=transverse>0?[aux[1],aux[0]]:[aux[0],aux[1]];
 const primary=tb?['bottom','top']:['right','left'];
 let preferred=[];
 if(e.directed!==false&&axial<0){
  if(tb){
   // The head faces up into the target's bottom. For a diagonal return,
   // prefer the source-side vertex toward the target, then alternate exits.
   if(transverse)preferred.push([toward[0],'bottom']);
   preferred.push(['top','bottom'],['left','bottom'],['right','bottom'],['bottom','bottom']);
  }else if(isDiamond(a)){
   preferred.push(['left','bottom']);
   preferred.push([aux[0],aux[0]],[aux[1],aux[1]]);
  }else if(!isDiamond(a)&&transverse&&g.groups?.length){
   preferred.push(['left','bottom']);
   preferred.push([aux[0],aux[0]],[aux[1],aux[1]]);
  }else{
   if(transverse)preferred.push(toward);
   preferred.push([aux[0],aux[0]],[aux[1],aux[1]]);
  }
 }else if(e.directed!==false&&axial>0&&transverse&&(forwardOut.has(e.from)||forwardIn.has(e.to)||decisionAux.has(e.id))){
  preferred.push([forwardOut.has(e.from)||decisionAux.has(e.id)?toward[0]:primary[0],forwardIn.has(e.to)?toward[1]:primary[1]]);
 }
 const unique=new Map();
 for(const pair of [...preferred,...base]){const k=pair.join(':');if(!unique.has(k))unique.set(k,pair);}
 return [...unique.values()];
}
const uniqueSorted = arr=>[...new Set(arr)].sort((a,b)=>a-b);
function straightPorts(g,edges,sides,slots){
 const horizontal=g.direction==='LR';
 const opposite=(a,b)=>horizontal
  ? (a==='left'&&b==='right')||(a==='right'&&b==='left')
  : (a==='top'&&b==='bottom')||(a==='bottom'&&b==='top');
 const eligible=edges.map((e,i)=>{
  const [s,t]=sides[i];
  if(!opposite(s,t))return null;
  const a=g.nodes.get(e.from),b=g.nodes.get(e.to);
  if(!a||!b||a.type!=='rectangle'||b.type!=='rectangle')return null;
  if((slots.get(e.from+':'+s)?.length??0)!==1||(slots.get(e.to+':'+t)?.length??0)!==1)return null;
  return {e,s,t};
 }).filter(Boolean);
 if(!eligible.length)return new Map();
 const parent=new Map(eligible.map(x=>[x.e.id,x.e.id]));
 const find=id=>{while(parent.get(id)!==id){parent.set(id,parent.get(parent.get(id)));id=parent.get(id);}return id;};
 const union=(a,b)=>{a=find(a);b=find(b);if(a!==b)parent.set(b,a);};
 const inc=new Map();
 for(const x of eligible)for(const [id,side] of [[x.e.from,x.s],[x.e.to,x.t]])inc.set(id,[...(inc.get(id)??[]),{id:x.e.id,side}]);
 for(const list of inc.values()){
  const a=list.find(x=>horizontal?x.side==='left':x.side==='top');
  const b=list.find(x=>horizontal?x.side==='right':x.side==='bottom');
  if(a&&b&&a.id!==b.id)union(a.id,b.id);
 }
 const comps=new Map();
 for(const x of eligible){const r=find(x.e.id);if(!comps.has(r))comps.set(r,[]);comps.get(r).push(x);}
 const out=new Map();
 for(const items of comps.values()){
  const ids=new Set();for(const x of items){ids.add(x.e.from);ids.add(x.e.to);}
  const boxes=[...ids].map(id=>g.nodes.get(id));
  const lo=horizontal?Math.max(...boxes.map(b=>b.y)):Math.max(...boxes.map(b=>b.x));
  const hi=horizontal?Math.min(...boxes.map(b=>b.y+b.height)):Math.min(...boxes.map(b=>b.x+b.width));
  if(hi-lo<=0.5)continue;
  const real=boxes.filter(b=>!b.virtual);
  let coord;
  if(real.length){
   const centers=real.map(b=>horizontal?b.y+b.height/2:b.x+b.width/2);
   if(centers.some(c=>Math.abs(c-centers[0])>.51)||centers[0]<lo-.01||centers[0]>hi+.01)continue;
   coord=centers[0];
  }else coord=(lo+hi)/2;
  for(const x of items){out.set(x.e.id+':start',coord);out.set(x.e.id+':end',coord);}
 }
 return out;
}
function attemptRoutes(g,obstacles,options,choices,policy){
 // Port counts and offsets depend on the complete assignment; a fallback
 // must recompute all ports rather than move one endpoint after routing.
 const boxes=[...g.nodes.values()].filter(n=>!n.virtual),slots=new Map();
 const edges=g.edges.map((e,i)=>({...e,sideChoice:choices[i]}));
 const sides=options.map((list,i)=>list[choices[i]]);
 for(const [i,e] of edges.entries()){
  const a=g.nodes.get(e.from),b=g.nodes.get(e.to);
  const [s,t]=sides[i];
  for(const [n,other,side,k] of [[a,b,s,'start'],[b,a,t,'end']]){
   const key=n.id+':'+side,slot=slots.get(key)??[];
   slot.push({n,other,side,k,e});slots.set(key,slot);
  }
 }
 const straight=straightPorts(g,edges,sides,slots);
 for(const slot of slots.values()){
  const h=['left','right'].includes(slot[0].side);
  slot.sort((a,b)=>(h?a.other.row-b.other.row:a.other.col-b.other.col)||a.e.id.localeCompare(b.e.id,'en'));
  require(slot.length<=7,'Too many edges on one side');
  const dimension=h?slot[0].n.height:slot[0].n.width;
  const aligned=policy.aligned&&slot.length>1?slot.map(({n,other})=>h?n.row===other.row:n.col===other.col):[];
  // If a reverse edge must share a primary face, keep the sole forward
  // collinear connection centered. Without a unique one, use the sole
  // face-aligned connection or distribute symmetrically.
  const forward=aligned.map((v,i)=>{
   const e=slot[i].e,a=g.nodes.get(e.from),b=g.nodes.get(e.to);
   return v&&e.directed!==false&&(g.direction==='TB'?b.row>a.row&&b.col===a.col:b.col>a.col&&b.row===a.row);
  });
  const preferred=forward.filter(Boolean).length===1?forward:aligned;
  const anchor=preferred.filter(Boolean).length===1?preferred.indexOf(true):(slot.length-1)/2;
  policy.changed ||= anchor!==(slot.length-1)/2;
  const step=Math.min(g.portSpacing??20,dimension/(slot.length+1),(dimension/2-6)/Math.max(1,anchor,slot.length-1-anchor));
  slot.forEach(({n,side,k,e},i)=>{
   const coord=straight.get(e.id+':'+k);
   const offset=coord===undefined?(i-anchor)*step:coord-(h?n.y+n.height/2:n.x+n.width/2);
   e[k]=endpoint(n,side,offset);
   e[k+'Side']=side;
  });
 }
 const cx=uniqueSorted(boxes.flatMap(n=>[n.x-42,n.x+n.width+42]));
 const cy=uniqueSorted(boxes.flatMap(n=>[n.y-42,n.y+n.height+42]));
 const plans=edges.map(e=>{
  const p=e.start,q=e.end,p1=add(p,vectors[e.startSide],24),q1=add(q,vectors[e.endSide],24);
  const inner=[];
  if(p1[0]===q1[0]||p1[1]===q1[1])inner.push([p1,q1]);
  inner.push([p1,[q1[0],p1[1]],q1],[p1,[p1[0],q1[1]],q1]);
  for(const x of uniqueSorted([...cx,(p1[0]+q1[0])/2]))inner.push([p1,[x,p1[1]],[x,q1[1]],q1]);
  for(const y of uniqueSorted([...cy,(p1[1]+q1[1])/2]))inner.push([p1,[p1[0],y],[q1[0],y],q1]);
  const own=[g.nodes.get(e.from),g.nodes.get(e.to)];
  const groupBlockers=(g.groups??[]).map(gr=>({id:'avoid-'+gr.id,frameId:'free-group-'+gr.id,x:gr.x,y:gr.y,width:gr.width,height:gr.height,contains:new Set(gr.nodes)}));
  const allows=(grp,edge)=>grp.contains.has(edge.from)||grp.contains.has(edge.to)||edge.from===grp.frameId||edge.to===grp.frameId;
  const blockedFrames=groupBlockers.filter(grp=>!allows(grp,e));
  const legal=inner.filter(path=>!own.some(n=>isDiamond(n)?diamondInteriorHit(path,n):routeHits(path,n,1)))
    .map(path=>tidy([p,...path,q])).filter(path=>!boxes.some(n=>!own.includes(n)&&routeHits(path,n,4))&&!obstacles.some(n=>routeHits(path,n,4)));
  let candidates=legal.filter(path=>!blockedFrames.some(n=>routeHits(path,n,4)));
  if(!candidates.length&&blockedFrames.length){
   const xs=uniqueSorted([...cx,...blockedFrames.flatMap(f=>[f.x-28,f.x+f.width+28]),(p1[0]+q1[0])/2]);
   const ys=uniqueSorted([...cy,...blockedFrames.flatMap(f=>[f.y-28,f.y+f.height+28]),(p1[1]+q1[1])/2]);
   const extra=[];
   for(const x of xs)for(const y of ys)extra.push([p1,[p1[0],y],[x,y],[x,q1[1]],q1]);
   candidates=extra.filter(path=>!own.some(n=>isDiamond(n)?diamondInteriorHit(path,n):routeHits(path,n,1)))
    .map(path=>tidy([p,...path,q])).filter(path=>!boxes.some(n=>!own.includes(n)&&routeHits(path,n,4))&&!obstacles.some(n=>routeHits(path,n,4))&&!blockedFrames.some(n=>routeHits(path,n,4)));
  }
  if(!candidates.length)candidates=legal;
  require(candidates.length,'No unobstructed route: '+e.id);
  return {...e,candidates,initial:candidates[0]};
 });
 const routes=optimizeRoutes(plans,[...boxes,...obstacles]);
 // A shared segment or an ambiguous tee is not a valid drawing of independent edges.
 const crossings=validateFreeRoutes(routes,g,obstacles);
 return {routes,crossings};
}
export function routesFree(g,obstacles=[],validateCandidate){
 const forwardOut=new Set(),forwardIn=new Set(),tb=g.direction==='TB';
 for(const e of g.edges){
  const a=g.nodes.get(e.from),b=g.nodes.get(e.to);
  if(e.directed!==false&&(tb?b.row>a.row&&b.col===a.col:b.col>a.col&&b.row===a.row)){
   forwardOut.add(e.from);forwardIn.add(e.to);
  }
 }
 // Prefer distinct diamond vertices rather than splitting a single apex.
 // With no collinear successor, opposite-side outcomes use their respective
 // auxiliary vertices. For outcomes on one side, reserve the forward apex
 // for the closest-to-axis outcome and the auxiliary apex for the farthest.
 // The existing collision search can still distribute ports on a shared face.
 const decisionAux=new Set();
 for(const n of g.nodes.values()){
  if(!isDiamond(n)||forwardOut.has(n.id))continue;
  const out=g.edges.filter(e=>e.from===n.id&&e.directed!==false).map(e=>{
   const b=g.nodes.get(e.to);
   return {e,a:tb?b.row-n.row:b.col-n.col,b:tb?b.col-n.col:b.row-n.row};
  }).filter(e=>e.a>0&&e.b!==0);
  const sides=[out.filter(e=>e.b<0),out.filter(e=>e.b>0)];
  if(sides.every(side=>side.length)){
   for(const side of sides)for(const e of side)decisionAux.add(e.e.id);
  }else if(out.length>1){
   out.sort((a,b)=>Math.abs(a.b)-Math.abs(b.b)||a.e.id.localeCompare(b.e.id,'en'));
   decisionAux.add(out.at(-1).e.id);
  }
 }
 const options=g.edges.map(e=>{
  const defaults=rankedSideOptions(g,e,forwardOut,forwardIn,decisionAux);
  const preferred=g.preferredSides?.get(e.id);
  const pairs=preferred?[preferred,...defaults.filter(x=>x[0]!==preferred[0]||x[1]!==preferred[1])]:defaults;
  // An explicitly preferred exit does not license a backwards-facing tip.
  // Perpendicular arrival is valid except for TB returns; use a transverse wrong-way arrival only
  // as a collision fallback. Keep original priorities within each tier.
  return pairs.filter(pair=>tipPriority(g,e,pair[1])!==2)
    .sort((a,b)=>tipPriority(g,e,a[1])-tipPriority(g,e,b[1]));
 });
 require(options.every(choices=>choices.length),'No direction-consistent arrowhead port');
 // A diagonal return from a diamond may share the incoming auxiliary apex.
 // Try the unused reverse-axis exit while preserving its correctly oriented
 // arrowhead orientation. Keep reciprocal straight pairs on their shared face.
 for(const [i,e] of g.edges.entries()){
  const a=g.nodes.get(e.from),b=g.nodes.get(e.to),[s,t]=options[i][0];
  const axial=tb?b.row-a.row:b.col-a.col,transverse=tb?b.col-a.col:b.row-a.row;
  const back=tb?'top':'left',aux=tb?['left','right']:['top','bottom'];
  if(!isDiamond(a)||e.directed===false||axial>=0||!transverse||!aux.includes(s)||(tb?t!=='bottom':!aux.includes(t))||g.preferredSides?.has(e.id))continue;
  const incoming=g.edges.some((q,j)=>q.to===e.from&&q.from!==e.to&&options[j][0][1]===s);
  const occupied=g.edges.some((q,j)=>j!==i&&(q.from===e.from&&options[j][0][0]===back||q.to===e.from&&options[j][0][1]===back));
  if(incoming&&!occupied)options[i]=[[back,t],...options[i].filter(pair=>pair[0]!==back||pair[1]!==t)];
 }
 const initial=options.map(()=>0);
 const MAX_ATTEMPTS=96,MAX_CHANGES=2;
 const queue=[initial],seen=new Set([initial.join(',')]);
 let best=null,firstError=null,attempts=0;
 while(queue.length&&attempts<MAX_ATTEMPTS){
  const choices=queue.shift();
  const changes=choices.filter(Boolean).length;
  let candidate, failure;
  // Prefer a centered collinear connection. If that distribution is
  // blocked, retry symmetric ports on the same faces before changing faces.
  const policy={aligned:g.alignedPorts,changed:false};
  for(let i=0;i<2&&attempts<MAX_ATTEMPTS;i++){
   if(i&&!policy.changed)break;
   if(i)policy.aligned=false;
   attempts++;
   try{
    candidate=attemptRoutes(g,obstacles,options,choices,policy);
    // Validate actual native label geometry before accepting an assignment.
    if(validateCandidate){
     const actual=validateCandidate(candidate.routes);
     if(Number.isSafeInteger(actual)&&actual>=0)candidate.crossings=actual;
    }
    candidate.changes=changes;
    if(!best||candidate.crossings<best.crossings||(candidate.crossings===best.crossings&&changes<best.changes))best=candidate;
    if(candidate.crossings===0)return candidate.routes;
   }catch(e){failure=e;firstError??=e;}
  }
  if(changes===MAX_CHANGES)continue;
  // Prefer edges implicated by the actual collision. Search is finite and
  // never accepts side changes merely because they shorten a valid route.
  const impacted=new Set();
  if(candidate?.routes){
   for(const [i,r] of candidate.routes.entries())for(const [j,q] of candidate.routes.entries()){
    if(j<=i)continue;
    const m=relation(r.pts,q.pts);
    if(m.crossing||m.overlap||m.touch){impacted.add(i);impacted.add(j);}
   }
  }
  if(failure)for(const m of String(failure.message).matchAll(/free-edge-(\d+)/g))impacted.add(Number(m[1]));
  const order=options.map((_,i)=>i).sort((a,b)=>Number(impacted.has(b))-Number(impacted.has(a))||a-b);
  for(const i of order){
   if(choices[i]!==0)continue;
   for(let j=1;j<options[i].length;j++){
    const next=choices.slice();next[i]=j;const key=next.join(',');
    if(!seen.has(key)&&seen.size<MAX_ATTEMPTS){seen.add(key);queue.push(next);}
   }
  }
 }
 if(best)return best.routes;
 fail('No valid route assignment after '+attempts+' attempts: '+(firstError?.message??'unknown conflict'));
}
export function validateFreeRoutes(routes,g,obstacles=[]){
 const allBoxes=[...g.nodes.values()],boxes=allBoxes.filter(n=>!n.virtual);
 for(const [i,r] of routes.entries()){
  const p=tidy(r.pts), own=[r.from,r.to];
  require(p.length>=2&&segments(p).every(([[a,b],[x,y]])=>a===x||b===y),'Non-orthogonal route: '+r.id);
  for(const [id,a,b] of [[r.from,p[0],p[1]],[r.to,p.at(-1),p.at(-2)]]){
   const n=g.nodes.get(id),side=portOn(a,n,.51,b).side,v=vectors[side];
   require(side===(id===r.from?r.startSide:r.endSide),'Route changed its assigned side: '+r.id);
   require((b[0]-a[0])*v[0]+(b[1]-a[1])*v[1]>0,'Route must face outward: '+r.id);
   require(!(isDiamond(n)?diamondInteriorHit(p,n,.51):routeHits(p,{...n,x:n.x+1,y:n.y+1,width:n.width-2,height:n.height-2})),'Route reenters endpoint: '+r.id);
  }
  require(tipPriority(g,r,r.endSide)!==2,'Arrowhead conflicts with connection direction: '+r.id);
  require(!boxes.some(n=>!own.includes(n.id)&&routeHits(p,n,2))&&!obstacles.some(n=>routeHits(p,n,2)),'Route obscures element: '+r.id);
  for(const q of routes.slice(i+1)){const m=relation(p,tidy(q.pts));require(!m.overlap&&!m.touch,'Ambiguous edge overlap: '+r.id+' / '+q.id);}
 }
 const arrows=routes.map(r=>({id:r.id,x:0,y:0,points:r.pts,startBinding:{elementId:r.from},endBinding:{elementId:r.to}}));
 require(!checkCenteredPorts(arrows,boxes).offCenter.length,'Single connection is not centered');
 return routes.reduce((sum,r,i)=>sum+routes.slice(i+1).reduce((n,q)=>n+relation(tidy(r.pts),tidy(q.pts)).crossing,0),0);
}
