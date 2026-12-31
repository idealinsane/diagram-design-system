import {horizontalLabelGap} from './label-clearance.mjs';
import mermaid from 'mermaid';
import {convertToExcalidrawElements as convert} from '@excalidraw/excalidraw';
import {check} from './data-source.mjs';
import {checkCenteredPorts} from './port-centers.mjs';
import {optimizeRoutes,relation} from './route-candidates.mjs';
import {placeBound} from './native-labels.mjs';
import {exportTopology} from './topology-layers.js';
import {topologyPlan} from './topology-plan.mjs';
import {glyph,ink,blue,gray,paper,pale,secondary} from './topology-symbols.mjs';

const defaults={fillStyle:'solid',strokeWidth:1.8,roughness:0,roundness:null,strokeColor:ink};
const points=e=>e.points.map(([x,y])=>[e.x+x,e.y+y]);
const hit=(a,b)=>a.x<b.x+b.width&&b.x<a.x+a.width&&a.y<b.y+b.height&&b.y<a.y+a.height;
const pathHits=(path,r)=>path.slice(1).some(([x,y],i)=>{const [a,b]=path[i];return hit({x:Math.min(x,a)-2,y:Math.min(y,b)-2,width:Math.abs(a-x)+4,height:Math.abs(b-y)+4},r)});
const rect=(n)=>({id:n.id,x:n.x-n.w/2,y:n.y-n.h/2,width:n.w,height:n.h});
const mid=(a,b)=>(a+b)/2;
function arrange(g,c,measure){
 const {cols,links,nodes}=g,two=cols.some(col=>col.some(v=>v.row!==0));
 const barrier=c.barrier&&nodes.get(c.barrier.before).col;
 const split=c.split&&nodes.get(c.split.between[0]).col;
 const step=two?(c.split?119:92):0;
 for(const n of nodes.values()){
  n.box=!n.members&&['service','focus'].includes(n.kind);
  if(n.members){n.unit=Math.max(80,...n.members.map(m=>measure(m.label,15)+16));n.w=n.unit*n.members.length+22;n.h=98;}
  else if(n.box){n.w=Math.max(144,measure(n.label,20)+44);n.h=68;}
  else {n.w=86;n.h=74;}
  n.y=n.row*step;
  n.extent=Math.ceil(Math.max(n.w,measure(n.label,20)+10,...(n.col===split?c.split.labels.map(s=>measure(s,18)+20):[]))/2);
 }
 for(const [i,col] of cols.entries()){
  let x=0;
  if(i){
   const prev=cols[i-1], left=prev[0].x;
   x=left+Math.max(...prev.map(n=>n.extent))+Math.max(...col.map(n=>n.extent))+44;
   for(const l of links){let a=nodes.get(l.from),b=nodes.get(l.to);if(a.col>b.col)[a,b]=[b,a];if(b.col!==i)continue;
    const space=(l.label?Math.max(measure(l.label,17)+(l.dashed?112:80),horizontalLabelGap(measure(l.label,17),17,l.directed)):78)+(a.y===b.y?0:46)+(barrier===i?64:0);
    x=Math.max(x,left+a.w/2+space+b.w/2);
   }
  }
  for(const n of col)n.x=Math.ceil(x);
 }
 const regions=[];
 if(c.split){
  const [up,down]=c.split.between.map(k=>nodes.get(k));
  const half=Math.max(110,up.extent+10,down.extent+10);
  regions.push({id:'zone',line:[[up.x-half,0],[up.x+half,0]],names:[up,down].map((v,i)=>[c.split.labels[i],v.x,v.y-v.h/2-20])});
 }
 if(c.barrier){
  const left=cols[barrier-1],side=nodes.get(c.barrier.before),{row,label}=c.barrier;
  const outside=Math.max(...left.map(n=>n.x+n.extent));
  const x=row?mid(outside,side.x-side.extent):outside+25;
  const top=row==='lower'?0:Math.min(...[...nodes.values()].map(n=>n.y-n.h/2))-(c.split?45:12);
  const bottom=row==='upper'?0:Math.max(...[...nodes.values()].map(n=>n.y+n.h/2+44));
  // Only the specified row ends at this boundary. Do not extend it through the other zone.
  if(row)regions.find(r=>r.id==='zone').line[1][0]=x;
  const names=label?[[label,x+measure(label,18)/2+10,row==='lower'?top+25:top-16]]:[];
  regions.push({id:'boundary',line:[[x,top],[x,bottom]],names});
 }
 return regions;
}
function planLinks({nodes,links}){
 const ports=new Map();
 for(const l of links)for(const [k,id,other] of [['start',l.from,l.to],['end',l.to,l.from]]){
  const n=nodes.get(id),dest=nodes.get(other),sign=Math.sign(dest.x-n.x),key=id+':'+sign;
  if(!ports.has(key))ports.set(key,[]);
  ports.get(key).push({l,k,n,dest,sign});
 }
 for(const slot of ports.values())slot.sort((a,b)=>a.dest.y-b.dest.y).forEach(({l,k,n,sign},i)=>{
  const shift=(i-(slot.length-1)/2)*Math.min(30,n.h/(slot.length+.3));
  l[k]=[n.x+sign*n.w/2,n.y+shift];
 });
 const boxes=[...nodes.values()].map(rect);
 const plans=links.map(l=>{
  const {start:[x,y],end:[u,v]}=l,sign=Math.sign(u-x);
  const bend=nodes.get(l.from).row===0?x+sign*37:u-sign*37;
  const candidates=y===v?[[l.start,l.end]]:[bend,mid(x,u),x+sign*28,u-sign*28].map(t=>[l.start,[t,y],[t,v],l.end]);
  return {...l,routeDirection:"LR",candidates,initial:candidates[0]};
 });
 return optimizeRoutes(plans,boxes);
}
export async function renderTopology(source,config,options={}){
 const graph=topologyPlan(source,config),{nodes,links}=graph;
 mermaid.initialize({startOnLoad:false,securityLevel:'strict'});await mermaid.parse(source);await document.fonts.ready;
 const ctx=document.createElement('canvas').getContext('2d');
 const measure=(s,size)=>{ctx.font=size+'px Nunito';return Math.ceil(ctx.measureText(s).width);};
 const regions=arrange(graph,config,measure),paths=planLinks(graph),all=[],anchors=[];
 function text(id,value,x,y,groupIds,fontSize=20,color=ink){
  all.push({...defaults,id,type:'text',x,y,text:value,fontFamily:6,fontSize,strokeColor:color,textAlign:'center',groupIds});
  anchors.push({id,x,y,value});
 }
 for(const {id,line:[[x,y],[a,b]],names} of regions){
  const group=[config.barrier?.row?'part-zone':'part-'+id];
  all.push({...defaults,type:'line',id:'line-'+id,x,y,width:Math.abs(a-x),height:Math.abs(b-y),points:[[0,0],[a-x,b-y]],strokeColor:'#939393',strokeWidth:1.7,groupIds:group});
  names.forEach(([label,x,y],i)=>text('tag-'+id+'-'+i,label,x,y,group,18,secondary));
 }
 for(const n of nodes.values()){
  const {id,x,y,kind,label,members}=n,group=['node-'+id],accent=kind==='focus';
  all.push({...defaults,type:'rectangle',...rect(n),groupIds:group,roundness:{type:3,value:10},backgroundColor:accent?pale:n.box||members?paper:'transparent',strokeColor:accent?blue:n.box?ink:members?'#939393':'transparent',strokeWidth:accent?2.2:1.7});
  if(members)members.forEach(({kind,label},i)=>{
   const sx=x+(i-(members.length-1)/2)*n.unit,key=id+'-'+i,sub=['component-'+key,...group];
   glyph(all,key,kind,sx,y-12,sub,.68);text('sub-'+key,label,sx,y+24,sub,15);
  });
  else if(!n.box)glyph(all,id,kind,x,y,group);
  text('name-'+id,label,x,n.box?y:y+n.h/2+18,group);
 }
 for(const p of paths){const [x,y]=p.pts[0];
  all.push({...defaults,type:'arrow',id:p.id,x,y,points:p.pts.map(([a,b])=>[a-x,b-y]),start:{id:p.from},end:{id:p.to},startArrowhead:null,endArrowhead:p.directed?'arrow':null,strokeColor:gray,strokeStyle:p.dashed?'dashed':'solid',strokeWidth:2,elbowed:false,...(p.label?{label:{text:p.label,fontSize:17,fontFamily:6,strokeColor:ink}}:{})});
 }
 const elements=convert(all,{regenerateIds:false}),by=new Map(elements.map(e=>[e.id,e]));
 check(by.size===elements.length,'Duplicate element IDs');
 for(const e of elements.filter(e=>e.type==='line')){
  const span=i=>Math.max(...e.points.map(p=>p[i]))-Math.min(...e.points.map(p=>p[i]));
  e.width=span(0);e.height=span(1);
 }
 for(const r of regions){
  const line=by.get('line-'+r.id);
  check(line?.type==='line'&&JSON.stringify(points(line))===JSON.stringify(r.line),'Lost boundary: '+r.id);
 }
 for(const {id,x,y,value} of anchors){const t=by.get(id);check(t.text===value,'Unexpected label wrap: '+id);t.x=x-t.width/2;t.y=y-t.height/2;}
 const boxes=[...nodes.keys()].map(id=>by.get(id)),arrows=paths.map(p=>by.get(p.id));
 const texts=anchors.map(a=>by.get(a.id));
 const native=elements.filter(e=>e.type==='text'&&by.get(e.containerId)?.type==='arrow');
 const obstacles=[...texts,...regions.map(({id,line:[[a,b],[x,y]]})=>({id:'line-'+id,x:Math.min(a,x)-3,y:Math.min(b,y)-3,width:Math.abs(a-x)+6,height:Math.abs(b-y)+6}))];
 placeBound(elements,{preferHorizontal:true,obstacles});
 check(native.length===links.filter(l=>l.label).length,'Incorrect label count');
 const ports=checkCenteredPorts(arrows,boxes);check(!ports.offCenter.length,'Off-center single connection');
 for(const [i,e] of arrows.entries()){
  const l=links[i];check(e.startBinding?.elementId===l.from&&e.endBinding?.elementId===l.to&&!e.startArrowhead&&e.endArrowhead===(l.directed?'arrow':null),'Link binding or direction changed: '+l.id);
  if(l.label)check(native.some(t=>t.containerId===l.id&&t.text===l.label),'Link text changed: '+l.id);
  const p=points(e),dir=Math.sign(nodes.get(l.to).x-nodes.get(l.from).x);
  check(dir*(p.at(-1)[0]-p.at(-2)[0])>0,'Last segment faces away from its target: '+l.id);
  for(const b of [...boxes,...texts])if(![l.from,l.to].includes(b.id))check(!pathHits(p,b),'Link touches '+b.id);
  for(const a of arrows.slice(i+1)){const r=relation(p,points(a));check(!r.crossing&&!r.overlap&&!r.touch,'Links intersect: '+l.id+' / '+a.id);}
 }
 const labels=[...texts,...native];
 for(const [i,t] of labels.entries()){
  check(!labels.slice(i+1).some(b=>hit(t,b)),'Overlapping text: '+t.text);
  check(!arrows.some(a=>a.id!==t.containerId&&pathHits(points(a),t)),'Foreign link obscures label: '+t.text);
  check(!regions.some(r=>pathHits(r.line,t)),'Boundary obscures label: '+t.text);
 }
 return exportTopology(elements,config.layers,options);
}
