import {diamondLabelFits} from './decision-shape.mjs';
import mermaid from 'mermaid';
import {convertToExcalidrawElements as convert,exportToSvg} from '@excalidraw/excalidraw';
import {parseFree,routesFree,validateFreeRoutes,routeHits,snapNativeEndpoints} from './free-plan.mjs';
import {placeBound,addLabelBackings} from './native-labels.mjs';
import {exportTopology} from './topology-layers.js';
const ink='#1e1e1e', colors={red:'#c92a2a',blue:'#1864ab'};
const require=(v,m)=>{if(!v)throw Error(m);};
const hit=(a,b)=>a.x<b.x+b.width&&b.x<a.x+a.width&&a.y<b.y+b.height&&b.y<a.y+a.height;
const points=e=>e.points.map(([x,y])=>[e.x+x,e.y+y]);
const equalText=(a,b)=>a.replace(/\n/g,' ')===b;
const style={roughness:0,fillStyle:'solid',strokeColor:ink,strokeWidth:1.6,backgroundColor:'#ffffff',roundness:null};

export async function renderFree(source,config,options={}){
 await document.fonts.ready;
 const measureLabel=value=>Math.ceil(convert([{type:'text',id:'measure-edge',x:0,y:0,text:value,fontSize:14,fontFamily:6}],{regenerateIds:false})[0].width);
 const measureLabelHeight=value=>Math.ceil(convert([{type:'text',id:'measure-edge-height',x:0,y:0,text:value,fontSize:14,fontFamily:6}],{regenerateIds:false})[0].height);
 const fitsStackLine=value=>{
  const es=convert([{type:'rectangle',id:'stack-probe',x:0,y:0,width:156,height:45,label:{text:value,fontSize:18,fontFamily:6}}],{regenerateIds:false});
  const t=es.find(e=>e.type==='text'),b=es.find(e=>e.id==='stack-probe');
  return t?.text===value&&b?.height===45&&t.width<=144&&t.height<=33;
 };
 const graph=parseFree(source,config,{measureLabel,measureLabelHeight,fitsStackLine}),{nodes,edges,groups,title}=graph;
 // Group IDs can be edge endpoints. Resolve them to the rendered frame
 // after layout, when the frame bounds are known, and add a virtual
 // endpoint for routing without rendering it as another node.
 const groupById=new Map(groups.map(g=>[g.id,g]));
 for(const e of edges)for(const key of ['from','to']){
  const g=groupById.get(e[key]); if(!g)continue;
  const id='free-group-'+g.id;
  if(!nodes.has(id)){
   const members=g.nodes.map(n=>nodes.get(n));
   nodes.set(id,{id,virtual:true,type:'rectangle',label:g.title,x:g.x,y:g.y,width:g.width,height:g.height,
    col:(Math.min(...members.map(n=>n.col))+Math.max(...members.map(n=>n.col)))/2,
    row:(Math.min(...members.map(n=>n.row))+Math.max(...members.map(n=>n.row)))/2});
  }
  e[key]=id;
 }
 mermaid.initialize({startOnLoad:false,securityLevel:'strict'});await mermaid.parse(source);
 const skeleton=[],obstacles=[],texts=new Map();
 const measure=(value,size=17)=>convert([{type:'text',id:'width-probe',x:0,y:0,text:value,fontSize:size,fontFamily:6}],{regenerateIds:false})[0];
 const box=n=>({...style,type:n.type,id:n.id,x:n.x,y:n.y,width:n.width,height:n.height,strokeColor:colors[n.emphasis]??ink,strokeWidth:n.emphasis?2.5:1.6});
 const fits=(n,label)=>{
  const t=convert([{...box(n),label:{text:label,fontSize:18,fontFamily:6,strokeColor:ink}}],{regenerateIds:false}).find(e=>e.type==='text');
  return t&&t.text===label&&t.width<=n.width-12&&t.height<=n.height-12&&diamondLabelFits(t,box(n))?t.width:Infinity;
 };
 for(const n of nodes.values()){
  if(n.virtual)continue;
  const words=n.label.split(/\s+/u),normalized=words.join(' ');
  const candidates=[normalized,...words.slice(1).map((_,i)=>words.slice(0,i+1).join(' ')+'\n'+words.slice(i+1).join(' '))];
  const scored=candidates.map((s,i)=>({s,i,w:fits(n,s)})).filter(x=>Number.isFinite(x.w));
  require(scored.length,'Node label exceeds two whole-word lines: '+n.id);
  scored.sort((a,b)=>(a.i===0?-1:b.i===0?1:a.w-b.w)||a.i-b.i);
  texts.set(n.id,scored[0].s);
 }
 function addHeading(id,t,x,y,maxWidth){
  const m=measure(t,17);
  require(m.text===t&&m.width<=maxWidth,'Heading too wide: '+t);
  const spec={type:'text',id,x,y,text:t,fontSize:17,fontFamily:6,strokeColor:ink,textAlign:'left',roughness:0};
  skeleton.push(spec);obstacles.push({id,x,y,width:m.width,height:m.height});
 }
 // Frames are transparent and have semantic titles; they are not link endpoints.
 for(const g of groups){
  skeleton.push({...style,id:'free-group-'+g.id,type:'rectangle',x:g.x,y:g.y,width:g.width,height:g.height,strokeColor:'#9a9a9a',backgroundColor:'transparent',strokeWidth:1});
  addHeading('free-title-'+g.id,g.title,g.x+10,g.y+8,g.width-20);
 }
 if(title){
  const items=[...groups,...nodes.values()];
  const x=Math.min(...items.map(n=>n.x)),y=Math.min(...items.map(n=>n.y))-36;
  const width=Math.max(...items.map(n=>n.x+n.width))-x;
  addHeading('free-diagram-title',title,x,y,width);
 }
 for(const n of nodes.values())if(!n.virtual)skeleton.push({...box(n),label:{text:texts.get(n.id),fontSize:18,fontFamily:6,strokeColor:ink}});
 const prepared=new WeakMap();
 function prepareScene(routes){
  const candidateSkeleton=structuredClone(skeleton);
  for(const r of routes){
   const [x,y]=r.pts[0];
   candidateSkeleton.push({...style,id:r.id,type:'arrow',x,y,points:r.pts.map(([a,b])=>[a-x,b-y]),start:{id:r.from},end:{id:r.to},startArrowhead:null,endArrowhead:r.directed?'arrow':null,strokeStyle:r.dashed?'dashed':'solid',strokeColor:colors[r.emphasis]??ink,strokeWidth:1.7,elbowed:false,...(r.label?{label:{text:r.label,fontSize:14,fontFamily:6,strokeColor:ink}}:{})});
  }
  const scene=convert(candidateSkeleton,{regenerateIds:false}),by=new Map(scene.map(e=>[e.id,e]));
  require(scene.length===by.size,'Duplicate scene element ID');
  const boxes=[...nodes.values()].filter(n=>!n.virtual).map(n=>by.get(n.id)),arrows=routes.map(r=>by.get(r.id));
  require(boxes.every(b=>b&&b.width===nodes.get(b.id).width&&b.height===nodes.get(b.id).height&&b.type===nodes.get(b.id).type),'Node changed size');
  snapNativeEndpoints(arrows,routes);
  const native=scene.filter(e=>e.type==='text'&&by.get(e.containerId)?.type==='arrow');
  require(native.length===edges.filter(e=>e.label).length,'Lost arrow label');
  for(const n of nodes.values()){
   if(n.virtual)continue;
   const t=scene.find(e=>e.type==='text'&&e.containerId===n.id);
   require(t?.text===texts.get(n.id)&&equalText(t.text,n.label.replace(/\s+/gu,' '))&&diamondLabelFits(t,by.get(n.id)),'Node label changed: '+n.id);
  }
  const headerIds=new Set(obstacles.map(o=>o.id)),headers=scene.filter(e=>headerIds.has(e.id));
  require(headers.length===obstacles.length,'Lost heading');
  const routeScene=scene.filter(e=>!e.id.startsWith('free-group-'));
  // Try label positions clear of group boundaries before changing the route.
  // The boundary is transparent to arrows, but must not run through a label.
  placeBound(routeScene,{preferHorizontal:true,preferStraight:true,obstacles:headers,
   labelCenterX:id=>graph.labelCorridors.get(id)?.center,
   acceptLabel:([x,y,r,b],id)=>{
    const corridor=graph.labelCorridors.get(id);
    return (!corridor||(x>=corridor.low+6&&r<=corridor.high-6))&&
      groups.every(g=>!hit(g,{x,y,width:r-x,height:b-y})||(x>g.x&&y>g.y&&r<g.x+g.width&&b<g.y+g.height));
   }});
  for(const [i,a] of arrows.entries()){
   const e=edges[i];
   require(a?.startBinding?.elementId===e.from&&a.endBinding?.elementId===e.to&&!a.startArrowhead&&a.endArrowhead===(e.directed?'arrow':null),'Changed edge direction or binding: '+e.id);
   if(e.label){
    const t=native.find(x=>x.containerId===e.id);
    require(t?.text===e.label&&t.strokeColor===ink&&a.boundElements?.some(b=>b.type==='text'&&b.id===t.id),'Lost bound edge label: '+e.id);
   }
  }
  const final=routes.map((r,i)=>({...r,pts:points(arrows[i])}));
  const crossings=validateFreeRoutes(final,graph,headers);
  const labels=[...native,...headers];
  for(const [i,t] of labels.entries()){
   require(!boxes.some(b=>hit(t,b))&&!labels.slice(i+1).some(b=>hit(t,b)),'Text obscured: '+t.text);
   require(!arrows.some(a=>a.id!==t.containerId&&routeHits(points(a),t,2)),'Foreign arrow obscures text: '+t.text);
  }
  // Reject a label intersecting its frame edge rather than masking it.
  for(const t of native){
   const c=graph.labelCorridors.get(t.containerId);
   if(c)require(t.x>=c.low+8&&t.x+t.width<=c.high-8,'Label leaves group corridor: '+t.text);
  }
  for(const g of groups)for(const t of native){
   if(hit(g,t))require(t.x>g.x&&t.y>g.y&&t.x+t.width<g.x+g.width&&t.y+t.height<g.y+g.height,'Label overlaps group boundary: '+t.text);
  }
  prepared.set(routes,{scene,native,crossings});
  return crossings;
 }
 // Try the preferred-axis assignment through native label placement
 // and collision checks, then allow the bounded exception search.
 const routes=routesFree(graph,obstacles,prepareScene);
 const {scene,native,crossings}=prepared.get(routes);
 const report={nodes:[...nodes.values()].filter(n=>!n.virtual).length,edges:edges.length,crossings,direction:graph.direction,sideExceptions:routes.filter(r=>r.sideChoice!==0).map(r=>r.id)};
 if(config.layers!==undefined){
  const out=await exportTopology(scene,config.layers,{...options,labelFontSize:14,labelPad:0,free:true});
  return {svg:out.svg,scene:out.scene,layers:out.layers,report};
 }
 const svg=await exportToSvg({elements:scene,files:{},appState:{viewBackgroundColor:'#ffffff',exportBackground:true},exportPadding:18,skipInliningFonts:true});
 document.getElementById('c').replaceChildren(svg);
 require(addLabelBackings(svg,native,14)===native.length,'Lost label background');
 return {svg:svg.outerHTML,scene:JSON.stringify({type:'excalidraw',version:2,source:'https://excalidraw.com',elements:scene,appState:{viewBackgroundColor:'#ffffff'},files:{}},null,2),report};
}
