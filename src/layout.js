import {isDiamond,projectDiamondEnds,diamondInteriorHit,validateDecisionBranches,DECISION_WIDTH,DECISION_HEIGHT} from './decision-shape.mjs';
import {centerSinglePorts,portOn} from "./port-centers.mjs";
import {optimizeRoutes,tidy} from "./route-candidates.mjs";
import {columnCenters} from './compact-spacing.mjs';
import {branchColumns} from './branch-columns.mjs';
export function relayout(source, options = {}) {
 const nodes=new Map(), decisions=new Set(),edges=[];let main=[];
 for(const line of source.trim().split(/\n/).map(s=>s.trim())) {
  let m;
  if (!line || /^flowchart LR$/.test(line)) continue;
  if(m=line.match(/^(\w+)\["([^"]+)"\]$/)){if(nodes.has(m[1]))throw Error("Duplicate node");nodes.set(m[1],m[2]);}
  else if(m=line.match(/^(\w+)\{"([^"]+)"\}$/)){if(nodes.has(m[1]))throw Error("Duplicate node");nodes.set(m[1],m[2]);decisions.add(m[1]);}
  else if(m=line.match(/^(\w+) -->\s*(?:\|([^|]+)\|\s*)?(\w+)$/))edges.push({from:m[1],to:m[3],label:m[2]??""});
  else if(m=line.match(/^class ([\w,]+) main$/))main=m[1].split(",");
  else throw Error("Unsupported input: "+line);
 }
 if(!main.length||new Set(main).size!==main.length||main.some(x=>!nodes.has(x))||edges.some(e=>!nodes.has(e.from)||!nodes.has(e.to))) throw Error("Invalid graph");
 if(options.requireMainPath)for(let i=1;i<main.length;i++){
  const from=main[i-1],to=main[i];
  if(!edges.some(e=>e.from===from&&e.to===to))throw Error('Main path has no directed edge: '+from+' -> '+to);
 }
 validateDecisionBranches(decisions,edges);
 const W=156,H=options.mainHeight??52,XH=options.otherHeight??52,S=266, delta=H-52,compact=options.spacing==='compact',crossLane=edges.filter(e=>main.includes(e.from)!==main.includes(e.to)).length,shrink=compact&&crossLane<=4?30:0,Y=266+delta-shrink, ink="#1e1e1e", gray="#8e8e8e",blue="#1864ab",red="#c92a2a";
 const pos=new Map(), els=[], mainSet=new Set(main);
 const tone={blue,red}; const accents=options.emphasis??{nodes:{},edges:{}};
 const off=[...nodes.keys()].filter(id=>!mainSet.has(id));
 const grid=branchColumns(main,off,edges,options.column_pairs);
 if(!grid&&options.column_pairs?.length)throw Error('Cannot align ambiguous secondary paths; use disjoint linear branches');
 const cols=new Map();
 for(const [i,id] of main.entries()){const col=grid?.cols.get(id)??i;cols.set(id,col);pos.set(id,[38+col*S,52]);}
 let prev=-1;
 for(const id of off){
  const parents=edges.filter(e=>e.to===id&&mainSet.has(e.from));
  const legacy=parents.length?Math.min(...parents.map(e=>main.indexOf(e.from))):prev+1;
  const place=grid?.cols.get(id)??Math.max(legacy,prev+1);
  prev=place;cols.set(id,place);pos.set(id,[38+place*S,Y]);
 }
 if(compact||options.measureLabel){
  const centers=columnCenters(cols,id=>decisions.has(id)?DECISION_WIDTH:W,edges,options.measureLabel,{baseGap:compact?110:0,minPitch:compact?0:S});
  for(const [id,p] of pos)p[0]=38+centers.get(id);
 }
 if(off.length){
  const last=Math.max(...[...pos].map(([id,p])=>p[0]+W+(decisions.has(id)?(DECISION_WIDTH-W)/2:0)));
  const bottomW=Math.max(last-21+(off.some(id=>decisions.has(id))?24:0),compact?170:off.length*S+28);
  let laneX=18,laneY=178+delta,laneRight=laneX+bottomW,laneBottom=laneY+165+XH-52-shrink;
  if(compact){
   // Keep the visual region outside every actual lower-lane shape,
   // including a wider/taller diamond, rather than estimating from columns.
   for(const id of off){
    const [x,y]=pos.get(id),diamond=decisions.has(id),w=diamond?DECISION_WIDTH:W,h=diamond?DECISION_HEIGHT:XH;
    const left=x+(W-w)/2,top=y+(XH-h)/2;
    laneX=Math.min(laneX,left-18);laneY=Math.min(laneY,top-36);
    laneRight=Math.max(laneRight,left+w+18);laneBottom=Math.max(laneBottom,top+h+18);
   }
  }
  els.push({type:"rectangle",id:"exception-lane",x:laneX,y:laneY,width:laneRight-laneX,height:laneBottom-laneY,strokeColor:"#ececec",backgroundColor:"#f9f9f9",fillStyle:"solid",roughness:0,strokeWidth:1});
  els.push({type:"text",id:"exception-title",x:laneX+21,y:laneY+12,text:"분기 · 대안",fontSize:17,fontFamily:6,strokeColor:"#6b6b6b",roughness:0});
 }
 for(const [id,label] of nodes) {
  const [x,y]=pos.get(id), primary=mainSet.has(id);
  const baseHeight=primary?H:XH,diamond=decisions.has(id), width=diamond?DECISION_WIDTH:W,height=diamond?DECISION_HEIGHT:baseHeight;
  els.push({type:diamond?"diamond":"rectangle",id,x:x+(W-width)/2,y:y+(baseHeight-height)/2,width,height,strokeColor:tone[accents.nodes[id]]??ink,backgroundColor:"#ffffff",fillStyle:"solid",roughness:0,strokeWidth:accents.nodes[id]?2.5:1.6,label:{text:options.nodeDisplay?.get(id)??label,fontSize:18,fontFamily:6,strokeColor:ink}});
 }
 // Compact routing consumes final shapes and the same logical peer pairing,
 // without running the legacy bottom/top lane router first.
 const peers=grid?.branches.flatMap(b=>b.pairs.map(([i,j])=>[b.top[i],b.lane[j]]))??[];
 if(options.geometryOnly)return {els,nodes,edges,peers};
 const nports=new Map(), routeY={down:139+delta,up:226+delta-shrink,off:362+delta+XH-52-shrink,fwd:78,nav:18};
 function port(id,side,direction=0){
  const k=id+side, used=nports.get(k)??new Set();
  const candidates=direction>0?[49,28,0,-28,-49]:direction<0?[-49,-28,0,28,49]:[0,28,-28,49,-49];
  const offset=candidates.find(v=>!used.has(v));
  if(offset===undefined)throw Error("Too many ports: "+id+" "+side);
  used.add(offset);nports.set(k,used);return offset;
 }

 const routes=[], plans=[],byNode=new Map(els.filter(e=>nodes.has(e.id)).map(e=>[e.id,e]));
 for(const [i,e] of edges.entries()){
  const [x,y]=pos.get(e.from),[u,v]=pos.get(e.to),fm=mainSet.has(e.from),tm=mainSet.has(e.to);
  let pts,c=tone[accents.edges[e.from+"->"+e.to]]??ink,candidates=[];
  const neighbors=cols.get(e.to)===cols.get(e.from)+1||(grid&&u>x&&!Array.from(pos.values()).some(([px,py])=>py===y&&x<px&&px<u));
  if(fm&&tm&&neighbors)pts=[[x+W,y+H/2],[u,v+H/2]];
  else if(fm&&tm){const a=x+W/2+port(e.from,"t"),d=u+W/2+port(e.to,"t");pts=[[a,y],[a,routeY.nav],[d,routeY.nav],[d,v]];routeY.nav-=18;}
  else if(!fm&&!tm&&neighbors)pts=[[x+W,y+XH/2],[u,v+XH/2]];
  else if(!fm&&!tm){const a=x+W/2+port(e.from,"b"),d=u+W/2+port(e.to,"b");pts=[[a,y+XH],[a,routeY.off],[d,routeY.off],[d,v+XH]];routeY.off+=22;}
  else {
    const a=x+W/2+port(e.from,fm?"b":"t",u-x),d=u+W/2+port(e.to,tm?"b":"t",x-u);
    const yy=fm?(routeY.down+=16):(routeY.up+=13);
    const sy=y+(fm?H:0), ty=v+(tm?H:0);
    pts=[[a,sy],[a,yy],[d,yy],[d,ty]];
    const slots=[0,-28,28,-49,49], tracks=[0,-18,18,-36,36].map(k=>yy+k).filter(k=>k>Math.min(sy,ty)+13&&k<Math.max(sy,ty)-13);
    for(const f of slots)for(const t of slots)for(const track of tracks){
      const s=x+W/2+f,z=u+W/2+t;
      candidates.push([[s,sy],[s,track],[z,track],[z,ty]]);
    }
  }
  const from=byNode.get(e.from),to=byNode.get(e.to);
  const paths=[pts,...candidates].map(p=>isDiamond(from)||isDiamond(to)?projectDiamondEnds(tidy(p),from,to):p).filter(p=>{
   // Legacy branch tracks can be inside the larger decision's bbox.
   // Discard candidates invalid after projecting to the true sloped edge.
   try{
    for(const [n,point,adj] of [[from,p[0],p[1]],[to,p.at(-1),p.at(-2)]])if(isDiamond(n)){
     portOn(point,n,.01,adj);if(diamondInteriorHit(p,n,.01))return false;
    }
    return true;
   }catch{return false;}
  });
  if(!paths.length)throw Error('No legal diamond endpoint route: '+e.from+' → '+e.to);
  plans.push({...e,id:"edge-"+i,i,c,x,u,fm,tm,routeDirection:"LR",initial:paths[0],candidates:paths});
 }
 const obstacles=els.filter(e=>nodes.has(e.id));
 const routed=optimizeRoutes(centerSinglePorts(plans,obstacles),obstacles);
 for(const e of routed){
  const {i,id,c,x,u,fm,tm,pts}=e,[ox,oy]=pts[0];
  els.push({type:"arrow",id,x:ox,y:oy,points:pts.map(([a,d])=>[a-ox,d-oy]),strokeColor:c,roughness:0,strokeWidth:1.7,endArrowhead:"arrow",start:{id:e.from},end:{id:e.to},...(e.label&&options.boundLabels?{label:{text:e.label,fontSize:14,fontFamily:6,strokeColor:ink}}:{})});
  if(e.label&&!options.boundLabels){
    let best=null;
    for(let k=1;k<pts.length;k++){const a=pts[k-1],d=pts[k];const dist=Math.abs(d[0]-a[0]);if(dist>0&&(!best||dist>best.dist))best={dist,x:(a[0]+d[0])/2,y:a[1]};}
    const tw=[...e.label].reduce((n,c)=>n+(c===' '?5:14),0);
    const goesUp=pts.at(-1)[1]<oy;
    let lx=best?best.x-tw/2:(goesUp?ox-tw-8:ox+8),ly=best?best.y-20:(oy+pts.at(-1)[1])/2-15;
    if(fm!==tm&&x===u){
      const xx=pts.map(p=>p[0]);
      lx=goesUp?Math.max(...xx)+10:Math.min(...xx)-tw-10;
      ly=(oy+pts.at(-1)[1])/2-13;
    }
    els.push({type:"text",id:"label-"+i,x:lx,y:ly,text:e.label,fontSize:14,fontFamily:6,strokeColor:ink,roughness:0});
  }
  routes.push({from:e.from,to:e.to,label:e.label,id,pts,trial:e.trial});
 }
 return {els,nodes,edges,routes,peers};
}
