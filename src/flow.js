import {routesFree,validateFreeRoutes} from './free-plan.mjs';
import {checkSpacing} from './compact-spacing.mjs';
import {isDiamond,isNodeShape,diamondLabelFits,diamondInteriorHit} from './decision-shape.mjs';
import {checkCenteredPorts,portOn} from "./port-centers.mjs";
import mermaid from 'mermaid';
import {convertToExcalidrawElements as convert,exportToSvg} from '@excalidraw/excalidraw';
import {relayout} from './layout.js';
import {placeBound,addLabelBackings} from './native-labels.mjs';
import {relation} from './route-candidates.mjs';
const params={mainHeight:83,otherHeight:83,boundLabels:true};
const points=a=>a.points.map(([x,y])=>[x+a.x,y+a.y]);
const segs=p=>p.slice(1).map((q,i)=>[p[i],q]);
const extendsInto=(p,q,r,m=0)=>Math.min(p[0],q[0])-m<r[2]&&Math.max(p[0],q[0])+m>r[0]&&Math.min(p[1],q[1])-m<r[3]&&Math.max(p[1],q[1])+m>r[1];
const hits=(a,b)=>a[0]<b[2]&&b[0]<a[2]&&a[1]<b[3]&&b[1]<a[3];
const normal=s=>String(s).replace(/\s+/gu,'');
function fail(s){throw Error(s);}
function validateLabels(arrows,labels,boxes){
 let checks=0;
 for(const [i,l] of labels.entries()){
  if(boxes.some(b=>hits(l.b,[b.x,b.y,b.x+b.width,b.y+b.height])))fail('라벨이 박스를 가림: '+l.text);
  if(labels.slice(i+1).some(b=>hits(l.b,b.b)))fail('라벨끼리 겹침: '+l.text);
  for(const a of arrows){
   if(a.id===l.id)continue;
   checks++;if(segs(points(a)).some(([p,q])=>extendsInto(p,q,l.b,3)))fail('라벨이 다른 화살표를 가림: '+l.text+' / '+a.id);
  }
 }
 return checks;
}
// Use the already-tested preferred-axis search on the fixed flow geometry.
// Every candidate is checked with native labels before a side exception wins.
function preferredFlow(graph,config){
 const ink='#1e1e1e',tone={blue:'#1864ab',red:'#c92a2a'};
 const boxes=graph.els.filter(e=>graph.nodes.has(e.id));
 const nodes=new Map(boxes.map(e=>[e.id,{...e,col:e.x+e.width/2,row:e.y+e.height/2}]));
 const edges=graph.edges.map((e,i)=>({...e,id:'free-edge-'+i}));
 // A two-outcome LR decision has a right vertex for its aligned path
 // and a bottom port for a lower branch. A single port uses the vertex;
 // multiple ports share that face. The branch's destination
 // uses the LR-facing side unless it is on the same column/reverse.
 // Geometry, not the spelling of an outcome label, determines the role.
 const preferredSides=new Map();
 for(const n of nodes.values()){
  if(!isDiamond(n))continue;
  const out=edges.filter(e=>e.from===n.id);
  if(out.length!==2)continue;
  const main=out.find(e=>nodes.get(e.to).row===n.row&&nodes.get(e.to).col>n.col);
  const lower=out.find(e=>nodes.get(e.to).row>n.row);
  if(!main||!lower)continue;
  const target=nodes.get(lower.to);
  preferredSides.set(main.id,['right','left']);
  preferredSides.set(lower.id,['bottom',target.col>n.col?'left':target.col<n.col?'right':'top']);
 }
 const plan={direction:'LR',nodes,edges,portSpacing:36,alignedPorts:true,preferredSides};
 const title=convert(graph.els.filter(e=>e.id==='exception-title'),{regenerateIds:false});
 const prepared=new Map();
 const selected=routesFree(plan,title,routes=>{
  const skeleton=structuredClone(graph.els);
  for(const [i,r] of routes.entries()){
   const [x,y]=r.pts[0];
   skeleton.push({type:'arrow',id:'edge-'+i,x,y,points:r.pts.map(([a,b])=>[a-x,b-y]),strokeColor:tone[config.emphasis?.edges?.[r.from+'->'+r.to]]??ink,roughness:0,strokeWidth:1.7,endArrowhead:'arrow',start:{id:r.from},end:{id:r.to},...(r.label?{label:{text:r.label,fontSize:14,fontFamily:6,strokeColor:ink}}:{})});
  }
  const scene=convert(skeleton,{regenerateIds:false});
  const arrows=scene.filter(e=>e.type==='arrow');
  // Native binding conversion can move an endpoint by half a pixel,
  // including transversely at a diamond vertex. Snap to the planned
  // orthogonal ray, keeping only the permitted outward binding gap.
  const vectors={left:[-1,0],right:[1,0],top:[0,-1],bottom:[0,1]};
  for(const [i,a] of arrows.entries()){
   const ps=points(a),r=routes[i];
   for(const [j,expected,side] of [[0,r.pts[0],r.startSide],[ps.length-1,r.pts.at(-1),r.endSide]]){
    const [vx,vy]=vectors[side],dx=ps[j][0]-expected[0],dy=ps[j][1]-expected[1];
    const gap=dx*vx+dy*vy,transverse=dx*vy-dy*vx;
    if(Math.abs(gap)>.51||Math.abs(transverse)>.51)fail('Unexpected native endpoint movement: '+r.id);
    ps[j]=[expected[0]+Math.max(0,gap)*vx,expected[1]+Math.max(0,gap)*vy];
   }
   [a.x,a.y]=ps[0];a.points=ps.map(([x,y])=>[x-a.x,y-a.y]);
   a.width=Math.max(...ps.map(p=>p[0]))-Math.min(...ps.map(p=>p[0]));
   a.height=Math.max(...ps.map(p=>p[1]))-Math.min(...ps.map(p=>p[1]));
  }
  const layout=placeBound(scene,{peers:graph.peers,preferHorizontal:true,preferStraight:true,preserveEnd:true,obstacles:title});
  const final=routes.map((r,i)=>({...r,pts:points(arrows[i])}));
  const crossings=validateFreeRoutes(final,plan,title);
  // validateFreeRoutes checks the assigned side, perimeter, outgoing ray
  // and all single-port midpoints. Multi-port offsets may be nonzero.
  const actualBoxes=scene.filter(e=>graph.nodes.has(e.id)&&isNodeShape(e));
  validateLabels(arrows,layout.centers,[...actualBoxes,...title]);
  prepared.set(routes,{scene,layout});
  return crossings;
 });
 return {...prepared.get(selected),decisionVertexExceptions:selected.filter(r=>preferredSides.has(r.id)&&r.sideChoice!==0).map(r=>({edge:r.from+'->'+r.to,start:r.startSide,end:r.endSide})),sideExceptions:selected.filter(r=>r.sideChoice!==0).map(r=>({edge:r.from+'->'+r.to,start:r.startSide,end:r.endSide}))};
}
window.stage='idle';window.renderCalls=0;
export const renderFlow=async(source,config)=>{
 window.stage='input';
 if(!Array.isArray(config.main)||!config.main.length)fail('주 경로를 지정해야 합니다');
 mermaid.initialize({startOnLoad:false,securityLevel:'strict'});await mermaid.parse(source);
 if(!/^flowchart LR\s*\n/.test(source))fail('지원 문법: flowchart LR');
 const input=source.trimEnd()+'\nclass '+config.main.join(',')+' main';
 const compact=checkSpacing(config.spacing);
 const settings={...params,column_pairs:config.column_pairs,requireMainPath:true};
 const initial=relayout(input,{...settings,geometryOnly:compact}), nodes=new Map(initial.els.filter(e=>initial.nodes.has(e.id)).map(e=>[e.id,e]));
 const explicitNodes=Object.entries(config.emphasis?.nodes??{});
 for(const [id,color] of explicitNodes)if(!initial.nodes.has(id)||!['blue','red'].includes(color))fail('존재하는 노드에 blue 또는 red 강조만 지정할 수 있습니다: '+id);
 const width=(id,phrase)=>{
  const e=nodes.get(id), t=convert([{...e,label:{...e.label,text:phrase}}],{regenerateIds:false}).find(e=>e.type==='text');
  return !t||t.text.includes('\n')||!diamondLabelFits(t,e)?Infinity:t.width;
 };
 const display=new Map();
 for(const [id,raw] of initial.nodes){
  const words=raw.trim().split(/\s+/u), text=words.join(' ');
  if(Number.isFinite(width(id,text))){display.set(id,text);continue;}
  const options=words.slice(1).map((_,i)=>[words.slice(0,i+1).join(' '),words.slice(i+1).join(' ')]).map(lines=>({lines,w:lines.map(s=>width(id,s))})).filter(x=>x.w.every(Number.isFinite)).filter(x=>{const e=nodes.get(id);if(!isDiamond(e))return true;const t=convert([{...e,label:{...e.label,text:x.lines.join('\n')}}],{regenerateIds:false}).find(e=>e.type==='text');return t?.text===x.lines.join('\n')&&diamondLabelFits(t,e);});
  options.sort((a,b)=>Math.abs(a.w[0]-a.w[1])-Math.abs(b.w[0]-b.w[1]));
  if(!options.length)fail(id+' 노드가 어절 단위 두 줄에 들어가지 않음: '+raw);
  display.set(id,options[0].lines.join('\n'));
 }
 window.stage='layout';
 const explicitArrows=Object.entries(config.emphasis?.edges??{});
 if(explicitArrows.length>1)fail('강조색 화살표는 최대 1개입니다');
 for(const [edge,col] of explicitArrows){
  const matches=initial.edges.filter(e=>e.from+'->'+e.to===edge);
  if(matches.length!==1||!matches[0].label||!['blue','red'].includes(col))fail('문구가 있고 정확히 하나인 화살표에만 강조색을 지정할 수 있습니다: '+edge);
 }
 const measureLabel=value=>{
  const w=convert([{type:'text',id:'measure-edge',x:0,y:0,text:value,fontSize:14,fontFamily:6}],{regenerateIds:false})[0].width;
  // The native arrow label reserves only part of the path width. Allow
  // long text extra horizontal space so a two-port split need not wrap it.
  return w>80?Math.ceil(w*1.45):w;
 };
 const graph=relayout(input,{...settings,spacing:compact?'compact':'standard',geometryOnly:compact,measureLabel,emphasis:{nodes:{},edges:{},...config.emphasis},nodeDisplay:display});
 const prepared=compact?preferredFlow(graph,config):null;
 const scene=prepared?.scene??convert(graph.els,{regenerateIds:false});
 const layout=prepared?.layout??placeBound(scene,{peers:graph.peers});
 const arrows=scene.filter(e=>e.type==='arrow'), byId=new Map(scene.map(e=>[e.id,e]));
 const boxes=scene.filter(e=>isNodeShape(e)&&graph.nodes.has(e.id));
 if(arrows.length!==graph.edges.length||boxes.length!==graph.nodes.size||!boxes.every(b=>{const e=graph.els.find(s=>s.id===b.id);return b.width===e.width&&b.height===e.height&&b.type===e.type;}))fail('요소 또는 박스 크기가 달라졌습니다');
 const bound=scene.filter(e=>e.type==='text'&&byId.get(e.containerId)?.type==='arrow');
 if(bound.length!==graph.edges.filter(e=>e.label).length)fail('라벨 수 차이');
 for(const [i,e] of graph.edges.entries()){
  const a=byId.get('edge-'+i);if(a.startBinding?.elementId!==e.from||a.endBinding?.elementId!==e.to||a.startArrowhead||a.endArrowhead!=='arrow')fail('연결 또는 방향 변경: '+i);
  if(e.label){
   const t=bound.find(t=>t.containerId===a.id);
   if(!t||!a.boundElements?.some(k=>k.type==='text'&&k.id===t.id)||normal(t.text)!==normal(e.label)||t.strokeColor!=='#1e1e1e')fail('라벨 연결 오류: '+i);
  }
  const p=points(a), pairs=[[p[0],byId.get(e.from)],[p.at(-1),byId.get(e.to)]];
  for(const [j,[[x,y],b]] of pairs.entries()){
   if(isDiamond(b)){
    portOn([x,y],b,.51,j?p.at(-2):p[1]);
    if(diamondInteriorHit(p,b,.51))fail('화살표가 마름모 내부를 통과: '+i);
   }else{
    const gap=Math.max(b.x-x,x-b.x-b.width,b.y-y,y-b.y-b.height);
    if(gap < -0.01||gap > 0.51)fail('끝점이 테두리와 맞지 않음: '+i+' '+b.id+' '+gap+' '+JSON.stringify([x,y,b.x,b.y,b.width,b.height]));
   }
  }
  if(boxes.some(b=>b.id!==e.from&&b.id!==e.to&&segs(p).some(([u,v])=>extendsInto(u,v,[b.x+1,b.y+1,b.x+b.width-1,b.y+b.height-1]))))fail('화살표가 박스를 가로지름: '+i);
 }
 for(const t of scene.filter(e=>e.type==='text'&&graph.nodes.has(e.containerId))){
  if(t.text!==display.get(t.containerId)||t.text.split('\n').length>2||!diamondLabelFits(t,byId.get(t.containerId)))fail('노드 라벨 줄바꿈 오류: '+t.containerId);
 }
 let crossings=0, overlaps=0;
 for(let i=0;i<arrows.length;i++)for(let j=i+1;j<arrows.length;j++){const r=relation(points(arrows[i]),points(arrows[j]));crossings+=r.crossing;overlaps+=r.overlap;}
 let accents=[...boxes,...arrows].filter(e=>e.strokeColor!=='#1e1e1e').length;
 if(accents/(boxes.length+arrows.length)>.2)fail('강조색 개수 상한 초과');
 const centeredPorts=checkCenteredPorts(arrows,boxes);
 if(centeredPorts.offCenter.length)fail('단일 접점 가운데 정렬 실패: '+JSON.stringify(centeredPorts.offCenter));
 const clearanceChecks=validateLabels(arrows,layout.centers,boxes);
 window.stage='render';window.renderCalls++;
 const svg=await exportToSvg({elements:scene,files:{},appState:{viewBackgroundColor:'#ffffff',exportBackground:true},exportPadding:12,skipInliningFonts:true});
 document.getElementById('c').replaceChildren(svg);
 const white=addLabelBackings(svg,bound,14);
 if(white!==bound.length)fail('렌더링 후 흰 라벨 수 불일치');
 const report={decisionVertexExceptions:prepared?.decisionVertexExceptions??null,sideExceptions:prepared?.sideExceptions??null,centeredPorts,nodes:boxes.length,arrows:arrows.length,boundLabels:bound.length,endpointCount:arrows.length*2,crossings,overlaps,clearanceChecks,whiteBackings:white,movedPorts:layout.movedPorts,detours:layout.rerouted,accents,coloredArrows:arrows.filter(a=>a.strokeColor!=='#1e1e1e').length};
 window.stage='done';
 return {svg:svg.outerHTML,scene:JSON.stringify({type:'excalidraw',version:2,source:'https://excalidraw.com',elements:scene,appState:{viewBackgroundColor:'#ffffff'},files:{}},null,2),report};
};
