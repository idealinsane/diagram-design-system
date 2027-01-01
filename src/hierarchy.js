import {checkSpacing,columnCenters} from './compact-spacing.mjs';
import {isDiamond,diamondLabelFits,diamondInteriorHit,projectDiamondEnds,validateDecisionBranches,DECISION_WIDTH,DECISION_HEIGHT} from './decision-shape.mjs';
import mermaid from 'mermaid';
import {convertToExcalidrawElements as cvt,exportToSvg} from '@excalidraw/excalidraw';
import {placeBound,LabelPlacementError,addLabelBackings} from './native-labels.mjs';
import {relation,routePreference} from './route-candidates.mjs';
import {checkCenteredPorts,portOn} from './port-centers.mjs';
import {branchColumns} from './branch-columns.mjs';
const I='#1e1e1e', W=156,H=83,S=300, pool=[], headings=[];
const insist=(v,m)=>{if(!v)throw Error(m)};
function text(id,x,y,value,size=18,color=I){pool.push({id,type:'text',x,y,text:value,fontFamily:6,fontSize:size,strokeColor:color,roughness:0});}
function rect(id,x,y,width,height,o={}){const e={id,type:o.type??'rectangle',x,y,width,height,strokeColor:o.color??I,strokeWidth:o.stroke??1.6,backgroundColor:o.fill??'#fff',fillStyle:'solid',roughness:0};if(o.label)e.label={text:o.label,fontFamily:6,fontSize:o.size??19,strokeColor:I};pool.push(e);return e;}
function arrow(id,p,from,to,label=''){const [x,y]=p[0];pool.push({id,type:'arrow',x,y,points:p.map(([a,b])=>[a-x,b-y]),strokeColor:I,strokeWidth:1.6,endArrowhead:'arrow',roughness:0,...(from?{start:{id:from},end:{id:to}}:{}),...(label?{label:{text:label,fontFamily:6,fontSize:16,strokeColor:I}}:{})})}
function parse(s){
 const nodes=new Map(),decisions=new Set(),links=[];
 const [head,...lines]=s.trim().split('\n');insist(head==='flowchart LR','flowchart LR required');
 for(const row of lines.map(t=>t.trim())){
  let m;if(m=row.match(/^(\w+)\["([^"]+)"\]$/)){insist(!nodes.has(m[1]),'duplicate node');nodes.set(m[1],m[2]);}
  else if(m=row.match(/^(\w+)\{"([^"]+)"\}$/)){insist(!nodes.has(m[1]),"duplicate node");nodes.set(m[1],m[2]);decisions.add(m[1]);}
  else if(m=row.match(/^(\w+) -->\s*(?:\|([^|]+)\|\s*)?(\w+)$/))links.push({a:m[1],b:m[3],label:m[2]??''});
  else throw Error('Unsupported '+row);
 }validateDecisionBranches(decisions,links.map(e=>({from:e.a,to:e.b,label:e.label})));return {nodes,links,decisions};
}
const key=(a,b)=>a+'→'+b;
const points=a=>a.points.map(([x,y])=>[x+a.x,y+a.y]);
const segs=p=>p.slice(1).map((v,i)=>[p[i],v]);
const hit=(a,b)=>a[0]<b[2]&&b[0]<a[2]&&a[1]<b[3]&&b[1]<a[3];
const bounds=(p,q,m=1)=>[Math.min(p[0],q[0])-m,Math.min(p[1],q[1])-m,Math.max(p[0],q[0])+m,Math.max(p[1],q[1])+m];
const box=e=>[e.x,e.y,e.x+e.width,e.y+e.height];
// Each phase has one independent branch. Retry only its incoming edge;
// rebuilding the point lists prevents label anchors leaking into a second try.
function layoutPhase(edges,by,labels,boxes,headers,peers=[]){
 const branch=edges.find(e=>e.detour), arrows=edges.map(e=>by.get(e.id));
 const ids=new Set(edges.map(e=>e.id)), texts=labels.filter(t=>ids.has(t.containerId));
 for(const detour of [false,true]){
   for(const e of edges){
     const a=by.get(e.id), path=detour&&e===branch?e.detour:e.path;
     [a.x,a.y]=path[0];a.points=path.map(([x,y])=>[x-a.x,y-a.y]);
     a.width=Math.max(...path.map(p=>p[0]))-Math.min(...path.map(p=>p[0]));
     a.height=Math.max(...path.map(p=>p[1]))-Math.min(...path.map(p=>p[1]));
   }
   if(!detour){
     const path=branch.path;
     const blocked=[...boxes,...headers].some(n=>n.id!==branch.a&&n.id!==branch.b&&
       segs(path).some(([p,q])=>hit(bounds(p,q),box(n))));
     if(blocked||edges.some(e=>{
       if(e===branch)return false;
       const r=relation(path,e.path);return r.crossing||r.overlap||r.touch;
     }))continue;
   }
   try{
     return placeBound([...boxes,...arrows,...texts],{preferHorizontal:true,obstacles:headers,peers});
   }catch(err){
     if(detour||!(err instanceof LabelPlacementError))throw err;
   }
 }
}
function shape(id,positions,decisions){
 const [x,y]=positions.get(id),diamond=decisions.has(id),width=diamond?DECISION_WIDTH:W,height=diamond?DECISION_HEIGHT:H;
 return {id,type:diamond?'diamond':'rectangle',x:x+(W-width)/2,y:y+(H-height)/2,width,height};
}
function sizeLabel(id,s,decision){
 const b={type:decision?'diamond':'rectangle',id,x:0,y:0,width:decision?DECISION_WIDTH:W,height:decision?DECISION_HEIGHT:H};
 const words=s.split(/\s+/u);
 // A native bound label can enlarge its container (e.g. a two-line
 // decision at 19px becomes 124px high). Accept only a measured label
 // whose converted shape retains the exact geometry used by the router.
 for(const fontSize of decision?[19,18]:[19]){
  const probe=value=>{
   const converted=cvt([{...b,label:{text:value,fontSize,fontFamily:6}}],{regenerateIds:false});
   return {box:converted.find(e=>e.id===id),text:converted.find(e=>e.type==='text')};
  };
  const fits=(value,{box,text})=>text?.text===value&&box?.width===b.width&&box.height===b.height&&diamondLabelFits(text,b);
  const single=probe(s);
  if(fits(s,single))return {text:s,fontSize};
  const choices=words.slice(1).map((_,j)=>[words.slice(0,j+1).join(' '),words.slice(j+1).join(' ')])
   .map(l=>({l,t:l.map(v=>probe(v).text)})).filter(({l,t})=>t.every((v,i)=>v?.text===l[i]))
   .filter(({l})=>{const value=l.join('\n');return fits(value,probe(value));});
  choices.sort((a,b)=>Math.abs(a.t[0].width-a.t[1].width)-Math.abs(b.t[0].width-b.t[1].width));
  if(choices.length)return {text:choices[0].l.join('\n'),fontSize};
 }
 throw Error(id+' : node label exceeds two intact-word lines in fixed geometry');
}
// Measure the real typeface, keeping original words intact. No silent truncation.
function headingText(value,width,fontSize){
 const measure=text=>cvt([{type:'text',id:'measure-heading',x:0,y:0,text,fontSize,fontFamily:6}],{regenerateIds:false})[0];
 const single=measure(value);
 if(single.width<=width)return {text:value,height:single.height};
 const candidates=[...value.matchAll(/ +/g)].map(m=>{
  const lines=[value.slice(0,m.index),value.slice(m.index+m[0].length)];
  const widths=lines.map(l=>measure(l).width);
  return {text:lines.join('\n'),widths,diff:Math.abs(widths[0]-widths[1])};
 }).filter(c=>c.widths.every(w=>w<=width)).sort((a,b)=>a.diff-b.diff);
 insist(candidates.length,'Heading does not fit within two whole-word lines: '+value);
 return {text:candidates[0].text,height:measure(candidates[0].text).height};
}
function tree(g,positions,seen,depth,decisions){
 insist(g.items?.length,'empty group '+g.id);let kids=[], max=depth;
 for(const n of g.items){
  if(typeof n==='string'){
   insist(positions.has(n)&&!seen.has(n),'invalid group assignment '+n);seen.add(n);
   const b=shape(n,positions,decisions);kids.push({bbox:[b.x,b.y,b.x+b.width,b.y+b.height]});
  }else{const child=tree(n,positions,seen,depth+1,decisions);kids.push(child);max=Math.max(max,child.max);}
 }
 const left=Math.min(...kids.map(x=>x.bbox[0]))-16,right=Math.max(...kids.map(x=>x.bbox[2]))+16;
 const caption=headingText(g.title,right-left-16,depth===1?21:16);
 const b=[left,Math.min(...kids.map(x=>x.bbox[1]))-Math.max(45,Math.ceil(caption.height)+12),right,Math.max(...kids.map(x=>x.bbox[3]))+18];
 for(let i=0;i<kids.length;i++)for(let j=i+1;j<kids.length;j++)if(kids[i].g&&kids[j].g)insist(!hit(kids[i].bbox,kids[j].bbox),'Sibling frames overlap: '+g.id);
 return {g,bbox:b,kids,depth,max,caption};
}
function draw(t){if(!t.g)return;const {id}=t.g,[x,y,r,b]=t.bbox;
 rect('group-'+id,x,y,r-x,b-y,{color:t.depth===1?'#cfcfcf':'#dcdcdc',fill:t.depth===1?'#f5f5f5':t.depth===2?'#fcfcfc':'#f3f3f3'});
 text('title-'+id,x+8,y+4,t.caption.text,t.depth===1?21:16,I);headings.push('title-'+id);
 t.kids.forEach(draw);
}
export const renderHierarchy=async(src,{phases,main_path,hierarchy:sub,spacing})=>{
 const compact=checkSpacing(spacing);
 const measureLabel=value=>cvt([{type:'text',id:'measure-edge',x:0,y:0,text:value,fontSize:16,fontFamily:6}],{regenerateIds:false})[0].width;
 pool.length=0;headings.length=0;
 mermaid.initialize({startOnLoad:false,securityLevel:'strict'});
 await mermaid.parse(src);
 const {nodes,links,decisions}=parse(src), labelBy=new Map([...nodes].map(([k,v])=>[k,sizeLabel(k,v,decisions.has(k))])), owner=new Map(), expected=[];
 insist(phases.length>0&&new Set(phases.map(g=>g.id)).size===phases.length&&Object.keys(sub).length===phases.length&&phases.every(g=>Object.hasOwn(sub,g.id)),'Invalid phase IDs or hierarchy keys');
 insist(main_path.length>0&&new Set(main_path).size===main_path.length&&main_path.every(id=>nodes.has(id)),'Invalid main_path node IDs');
 for(let i=1;i<main_path.length;i++)insist(links.some(e=>e.a===main_path[i-1]&&e.b===main_path[i]),'Main path has no directed edge: '+main_path[i-1]+' -> '+main_path[i]);
 for(const g of phases)for(const n of g.nodes){insist(!owner.has(n)&&nodes.has(n),'Phase assignment '+n);owner.set(n,g.id);}
 insist(owner.size===nodes.size&&links.every(e=>owner.has(e.a)&&owner.has(e.b)),'Unmapped node');
 const transitions=links.filter(e=>owner.get(e.a)!==owner.get(e.b));
 insist(transitions.length===phases.length-1,'Invalid phase transitions');
 text('overview-title',44,14,'전체 흐름',25);
 const ow=238,gap=compact?32:58;
 const overview=phases.map((g,i)=>headingText(`0${i+1}  ${g.name}`,ow-20,19));
 const oh=Math.max(55,...overview.map(c=>Math.ceil(c.height)+12));
 for(const [i,g] of phases.entries()){
   const x=44+i*(ow+gap);
   rect('overview-'+g.id,x,56,ow,oh,{label:overview[i].text,color:'#c6c6c6',fill:'#f5f5f5'});
   if(i)arrow('overview-arrow-'+i,[[x-gap+6,56+oh/2],[x-6,56+oh/2]]);
 }
 let top=(compact?135:158)+oh-55,maxDepth=0, local=0;
 const phaseFrames=[], alignedPairs=[];
 for(const [i,g] of phases.entries()){
   const main=main_path.filter(n=>owner.get(n)===g.id), alt=g.nodes.filter(n=>!main.includes(n)), inside=links.filter(e=>owner.get(e.a)===g.id&&owner.get(e.b)===g.id);
   const grid=branchColumns(main,alt,inside.map(e=>({from:e.a,to:e.b})),g.column_pairs);
   insist(grid?.branches.length===1,'Expected one linear branch in phase '+g.id);
   const fork=grid.branches[0];
   insist(fork.split!=null&&fork.join!=null,'Branch must leave and rejoin the main path in '+g.id);
   const first=fork.lane[0],last=fork.lane.at(-1);
   for(const [m,n] of fork.pairs)alignedPairs.push([fork.top[m],fork.lane[n]]);
   const centers=columnCenters(grid.cols,id=>decisions.has(id)?DECISION_WIDTH:W,inside.map(e=>({from:e.a,to:e.b,label:e.label})),measureLabel,{baseGap:compact?52:0,minPitch:compact?0:S,fontSize:16});
   const nested=sub[g.id].some(x=>typeof x!=='string');
   const positions=new Map(g.nodes.map(n=>[n,[92+(centers?centers.get(n):grid.cols.get(n)*S),main.includes(n)?0:compact&&!nested?155:185]]));
   const seen=new Set(),root={id:g.id,title:`0${i+1}  ${g.name}`,items:sub[g.id]};
   const pilot=tree(root,positions,seen,1,decisions);insist(seen.size===g.nodes.length,'Unmapped child');
   const shift=top-pilot.bbox[1]+30;
   positions.forEach(p=>p[1]+=shift);
   const group=tree(root,positions,new Set(),1,decisions);maxDepth=Math.max(maxDepth,group.max);
   group.bbox[0]=Math.min(44,group.bbox[0]);draw(group);
   phaseFrames.push(pool.find(e=>e.id==='group-'+g.id));
   for(const n of g.nodes){const b=shape(n,positions,decisions);const label=labelBy.get(n);rect(n,b.x,b.y,b.width,b.height,{label:label.text,size:label.fontSize,type:b.type});}
   for(const e of inside){
    const [x,y]=positions.get(e.a),[u,v]=positions.get(e.b), a=x+W/2,b=u+W/2;
    const entry=e.b===first&&e.a===fork.split, exit=e.a===last&&e.b===fork.join;
    let detour=entry?[[a,y+H],[a,v-44],[b,v-44],[b,v]]:null;
    let p=entry?[[a,y+H],[a,v+H/2],[u,v+H/2]]:
      exit?[[x+W,y+H/2],[b,y+H/2],[b,v+H]]:
      u>x?[[x+W,y+H/2],[u,v+H/2]]:
      [[a,y],[a,y-17],[b,v-17],[b,v]];
    const from=shape(e.a,positions,decisions),to=shape(e.b,positions,decisions);
    if(isDiamond(from)||isDiamond(to)){p=projectDiamondEnds(p,from,to);if(detour)detour=projectDiamondEnds(detour,from,to);}
    const id='edge-'+local++;
    arrow(id,p,e.a,e.b,e.label);
    expected.push({...e,id,path:p,detour,phase:g.id});
   }
   const [, y,, bottom]=group.bbox;
   if(i){const t=transitions[i-1];insist(t.b===main[0]&&!t.label,'Unsupported handoff');}
   if(i<phases.length-1){const t=transitions[i];insist(t.a===main.at(-1)&&owner.get(t.b)===phases[i+1].id&&!t.label,'Unsupported exit');}
   top=bottom+6;
 }
 // Let long branches expand the canvas without clipping the last column.
 const right=Math.max(compact?0:1170,...phaseFrames.map(f=>f.x+f.width+6));
 for(const f of phaseFrames)f.width=right-f.x;
 const scene=cvt(pool,{regenerateIds:false}), by=new Map(scene.map(x=>[x.id,x]));
 for(const [a,b] of alignedPairs)insist(by.get(a).x+by.get(a).width/2===by.get(b).x+by.get(b).width/2,'Unaligned peers '+a+' / '+b);
 for(const [i,g] of phases.entries()){
   const b=by.get('overview-'+g.id),t=scene.find(e=>e.containerId===b.id);
   insist(b.width===ow&&b.height===oh&&t?.text===overview[i].text&&t.x>=b.x&&t.x+t.width<=b.x+b.width&&t.y>=b.y&&t.y+t.height<=b.y+b.height,'Overview box or heading changed: '+g.id);
 }
 for(const id of headings){
   const t=by.get(id),f=by.get(id.replace(/^title-/,'group-'));
   insist(t.x>=f.x+7&&t.x+t.width<=f.x+f.width-7&&t.y+t.height<=f.y+f.height,'Group heading outside frame: '+id);
 }
 const boxes=[...nodes.keys()].map(n=>by.get(n)), arrows=expected.map(e=>by.get(e.id)), labels=scene.filter(e=>e.type==='text'&&by.get(e.containerId)?.type==='arrow'), headers=headings.map(id=>by.get(id));
 // Check actual native geometry before placing labels or validating ports.
 for(const n of boxes)insist(n.width===(decisions.has(n.id)?DECISION_WIDTH:W)&&n.height===(decisions.has(n.id)?DECISION_HEIGHT:H),'Node changed size after preflight: '+n.id);
 const layout={centers:phases.flatMap(g=>layoutPhase(expected.filter(e=>e.phase===g.id),by,labels,boxes,headers,alignedPairs).centers)};
 insist(scene.filter(e=>e.type==='text').every(e=>e.strokeColor===I),'Non-black text');
 const ports=checkCenteredPorts(arrows,boxes);
 insist(!ports.offCenter.length,'Off-center single ports '+JSON.stringify(ports.offCenter));
 for(const n of boxes){
   const t=scene.find(e=>e.containerId===n.id);
   insist(n.type===(decisions.has(n.id)?'diamond':'rectangle')&&n.width===(decisions.has(n.id)?DECISION_WIDTH:W)&&n.height===(decisions.has(n.id)?DECISION_HEIGHT:H)&&t.text===labelBy.get(n.id).text&&t.fontSize===labelBy.get(n.id).fontSize&&t.text.split('\n').length<=2&&diamondLabelFits(t,n),'Box size or wrapping '+n.id);
 }
 for(const e of expected){
   const a=by.get(e.id);insist(a.startBinding?.elementId===e.a&&a.endBinding?.elementId===e.b&&!a.startArrowhead&&a.endArrowhead==='arrow','Binding or direction '+e.id);
   const p=points(a);
   insist(routePreference(p,by.get(e.a),by.get(e.b),'LR').arrival!==2,'Arrowhead opposes phase progress: '+e.id);
   for(const [id,point,adj] of [[e.a,p[0],p[1]],[e.b,p.at(-1),p.at(-2)]]){
    const b=by.get(id);
    if(isDiamond(b)){portOn(point,b,.51,adj);insist(!diamondInteriorHit(p,b,.51),'Route passes through decision '+id);}
   }
   if(e.label)insist(labels.some(t=>t.containerId===e.id&&t.text===e.label&&t.strokeColor===I&&a.boundElements?.some(x=>x.id===t.id)),'Native label '+e.id);
   for(const n of [...boxes.filter(n=>n.id!==e.a&&n.id!==e.b),...headers])insist(!segs(points(a)).some(([p,q])=>hit(bounds(p,q),box(n))),'Arrow collides with '+n.id+' / '+key(e.a,e.b)+JSON.stringify([box(n),points(a)]));
 }
 for(const [i,l] of layout.centers.entries()){
   for(const n of [...headers,...boxes])insist(!hit(l.b,box(n)),'Label collides with '+n.id+' / '+l.text);
   insist(!layout.centers.slice(i+1).some(k=>hit(l.b,k.b)),'Labels overlap: '+l.text);
   insist(!arrows.some(a=>a.id!==l.id&&segs(points(a)).some(([p,q])=>hit(l.b,bounds(p,q,3)))),'Label crosses foreign arrow: '+l.text);
 }
 let crossings=0,overlaps=0;
 for(let i=0;i<arrows.length;i++)for(let j=i+1;j<arrows.length;j++){const r=relation(points(arrows[i]),points(arrows[j]));crossings+=r.crossing;overlaps+=r.overlap;}
 insist(!crossings&&!overlaps,'Arrow intersections '+crossings+'/'+overlaps);
 const svg=await exportToSvg({elements:scene,files:{},appState:{viewBackgroundColor:'#fff',exportBackground:true},exportPadding:14,skipInliningFonts:true});
 document.querySelector('#grouped').replaceChildren(svg);
 const white=addLabelBackings(svg,labels,16,1);
 insist(white===labels.length,'Export label backgrounds');
 const report={blackText:scene.filter(e=>e.type==='text').length,visibleNestedGroups:scene.filter(e=>e.type==='rectangle'&&e.id.startsWith('group-')).length-phases.length,maxGroupDepth:maxDepth,leaves:nodes.size,sourceLinks:links.length,boundArrows:arrows.length,implicitSequentialHandoffs:transitions,nativeLabels:labels.length,fixedBox:[W,H],centeredSinglePorts:ports.singles.length,crossings,overlaps,labelClearanceChecks:labels.length*(arrows.length-1),whiteExportBackings:white};
 return {svg:svg.outerHTML,scene:JSON.stringify({type:'excalidraw',version:2,source:'https://excalidraw.com',elements:scene,appState:{viewBackgroundColor:'#ffffff'},files:{}},null,2),report};
};
