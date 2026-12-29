import mermaid from 'mermaid';
import {convertToExcalidrawElements as cvt,exportToSvg} from '@excalidraw/excalidraw';
import {placeBound} from './native-labels.mjs';
import {relation} from './route-candidates.mjs';
import {checkCenteredPorts} from './port-centers.mjs';
const I='#1e1e1e', W=156,H=83,S=300, pool=[], headings=[];
const insist=(v,m)=>{if(!v)throw Error(m)};
function text(id,x,y,value,size=18,color=I){pool.push({id,type:'text',x,y,text:value,fontFamily:6,fontSize:size,strokeColor:color,roughness:0});}
function rect(id,x,y,width,height,o={}){const e={id,type:'rectangle',x,y,width,height,strokeColor:o.color??I,strokeWidth:o.stroke??1.6,backgroundColor:o.fill??'#fff',fillStyle:'solid',roughness:0};if(o.label)e.label={text:o.label,fontFamily:6,fontSize:o.size??19,strokeColor:I};pool.push(e);return e;}
function arrow(id,p,from,to,label=''){const [x,y]=p[0];pool.push({id,type:'arrow',x,y,points:p.map(([a,b])=>[a-x,b-y]),strokeColor:I,strokeWidth:1.6,endArrowhead:'arrow',roughness:0,...(from?{start:{id:from},end:{id:to}}:{}),...(label?{label:{text:label,fontFamily:6,fontSize:16,strokeColor:I}}:{})})}
function parse(s){
 const nodes=new Map(),links=[];
 const [head,...lines]=s.trim().split('\n');insist(head==='flowchart LR','flowchart LR required');
 for(const row of lines.map(t=>t.trim())){
  let m;if(m=row.match(/^(\w+)\["([^"]+)"\]$/)){insist(!nodes.has(m[1]),'duplicate node');nodes.set(m[1],m[2]);}
  else if(m=row.match(/^(\w+) -->\s*(?:\|([^|]+)\|\s*)?(\w+)$/))links.push({a:m[1],b:m[3],label:m[2]??''});
  else throw Error('Unsupported '+row);
 }return {nodes,links};
}
const key=(a,b)=>a+'→'+b;
const points=a=>a.points.map(([x,y])=>[x+a.x,y+a.y]);
const segs=p=>p.slice(1).map((v,i)=>[p[i],v]);
const hit=(a,b)=>a[0]<b[2]&&b[0]<a[2]&&a[1]<b[3]&&b[1]<a[3];
const bounds=(p,q,m=1)=>[Math.min(p[0],q[0])-m,Math.min(p[1],q[1])-m,Math.max(p[0],q[0])+m,Math.max(p[1],q[1])+m];
const box=e=>[e.x,e.y,e.x+e.width,e.y+e.height];
function sizeLabel(id,s){
 const t=value=>cvt([{type:'rectangle',id,x:0,y:0,width:W,height:H,label:{text:value,fontSize:19,fontFamily:6}}],{regenerateIds:false}).find(e=>e.type==='text');
 const single=t(s);if(single.text===s)return s;
 const words=s.split(/\s+/u);
 const choices=words.slice(1).map((_,j)=>[words.slice(0,j+1).join(' '),words.slice(j+1).join(' ')]).map(l=>({l,t:l.map(t)})).filter(({l,t})=>t.every((v,i)=>v.text===l[i]));
 choices.sort((a,b)=>Math.abs(a.t[0].width-a.t[1].width)-Math.abs(b.t[0].width-b.t[1].width));
 insist(choices.length,id+' : box label exceeds two intact-word lines');return choices[0].l.join('\n');
}
function tree(g,positions,seen,depth){
 insist(g.items?.length,'empty group '+g.id);let kids=[], max=depth;
 for(const n of g.items){
  if(typeof n==='string'){
   insist(positions.has(n)&&!seen.has(n),'invalid group assignment '+n);seen.add(n);
   const [x,y]=positions.get(n);kids.push({bbox:[x,y,x+W,y+H]});
  }else{const child=tree(n,positions,seen,depth+1);kids.push(child);max=Math.max(max,child.max);}
 }
 const b=[Math.min(...kids.map(x=>x.bbox[0]))-16,Math.min(...kids.map(x=>x.bbox[1]))-45,Math.max(...kids.map(x=>x.bbox[2]))+16,Math.max(...kids.map(x=>x.bbox[3]))+18];
 for(let i=0;i<kids.length;i++)for(let j=i+1;j<kids.length;j++)if(kids[i].g&&kids[j].g)insist(!hit(kids[i].bbox,kids[j].bbox),'Sibling frames overlap: '+g.id);
 return {g,bbox:b,kids,depth,max};
}
function draw(t){if(!t.g)return;const {id,title}=t.g,[x,y,r,b]=t.bbox;
 rect('group-'+id,x,y,r-x,b-y,{color:t.depth===1?'#cfcfcf':'#dcdcdc',fill:t.depth===1?'#f5f5f5':t.depth===2?'#fcfcfc':'#f3f3f3'});
 text('title-'+id,x+8,y+4,title,t.depth===1?21:16,I);headings.push('title-'+id);
 t.kids.forEach(draw);
}
export const renderHierarchy=async(src,{phases,main_path,hierarchy:sub})=>{
 pool.length=0;headings.length=0;
 mermaid.initialize({startOnLoad:false,securityLevel:'strict'});
 await mermaid.parse(src);
 const {nodes,links}=parse(src), labelBy=new Map([...nodes].map(([k,v])=>[k,sizeLabel(k,v)])), owner=new Map(), expected=[];
 for(const g of phases)for(const n of g.nodes){insist(!owner.has(n)&&nodes.has(n),'Phase assignment '+n);owner.set(n,g.id);}
 insist(owner.size===nodes.size&&links.every(e=>owner.has(e.a)&&owner.has(e.b)),'Unmapped node');
 const transitions=links.filter(e=>owner.get(e.a)!==owner.get(e.b));
 insist(transitions.length===phases.length-1,'Invalid phase transitions');
 text('overview-title',44,14,'전체 흐름',25);
 const ow=238,gap=58;
 for(const [i,g] of phases.entries()){
   const x=44+i*(ow+gap);
   rect('overview-'+g.id,x,56,ow,55,{label:`0${i+1}  ${g.name}`,color:'#c6c6c6',fill:'#f5f5f5'});
   if(i)arrow('overview-arrow-'+i,[[x-gap+6,83.5],[x-6,83.5]]);
 }
 let top=158,maxDepth=0, local=0;
 for(const [i,g] of phases.entries()){
   const main=main_path.filter(n=>owner.get(n)===g.id), alt=g.nodes.filter(n=>!main.includes(n)), inside=links.filter(e=>owner.get(e.a)===g.id&&owner.get(e.b)===g.id);
   insist(alt.length===1,'Current router requires one branch per phase');
   const q=alt[0], inc=inside.filter(e=>e.b===q), out=inside.filter(e=>e.a===q);
   insist(inc.length===1&&out.length===1,'Branch cardinality');
   const j=main.indexOf(inc[0].a), k=main.indexOf(out[0].b);insist(j>=0&&j<k,'Branch direction');
   const positions=new Map(main.map((n,l)=>[n,[92+l*S,0]]));
   positions.set(q,[92+(j+k)*S/2,185]);
   const seen=new Set(),root={id:g.id,title:`0${i+1}  ${g.name}`,items:sub[g.id]};
   const pilot=tree(root,positions,seen,1);insist(seen.size===g.nodes.length,'Unmapped child');
   const shift=top-pilot.bbox[1]+30;
   positions.forEach(p=>p[1]+=shift);
   const group=tree(root,positions,new Set(),1);maxDepth=Math.max(maxDepth,group.max);group.bbox[0]=44;group.bbox[2]=1170;draw(group);
   for(const n of g.nodes){const [x,y]=positions.get(n);rect(n,x,y,W,H,{label:labelBy.get(n)});}
   for(const e of inside){
    const [x,y]=positions.get(e.a),[u,v]=positions.get(e.b), a=x+W/2,b=u+W/2;
    const p=e.b===q?[[a,y+H],[a,v-44],[b,v-44],[b,v]]:
      e.a===q?[[x+W,y+H/2],[b,y+H/2],[b,v+H]]:
      u>x?[[x+W,y+H/2],[u,v+H/2]]:
      [[a,y],[a,y-17],[b,v-17],[b,v]];
    const id='edge-'+local++;
    arrow(id,p,e.a,e.b,e.label);
    expected.push({...e,id});
   }
   const [, y,, bottom]=group.bbox;
   if(i){const t=transitions[i-1];insist(t.b===main[0]&&!t.label,'Unsupported handoff');}
   if(i<phases.length-1){const t=transitions[i];insist(t.a===main.at(-1)&&owner.get(t.b)===phases[i+1].id&&!t.label,'Unsupported exit');}
   top=bottom+6;
 }
 const scene=cvt(pool,{regenerateIds:false}), by=new Map(scene.map(x=>[x.id,x]));
 const boxes=[...nodes.keys()].map(n=>by.get(n)), arrows=expected.map(e=>by.get(e.id)), labels=scene.filter(e=>e.type==='text'&&by.get(e.containerId)?.type==='arrow'), headers=headings.map(id=>by.get(id));
 for(const a of arrows){
   const raw=pool.find(e=>e.id===a.id);
   a.x=raw.x;a.y=raw.y;a.points=raw.points.map(p=>p.slice());
 }
 const layout=placeBound([...boxes,...arrows,...labels]);
 insist(scene.filter(e=>e.type==='text').every(e=>e.strokeColor===I),'Non-black text');
 const ports=checkCenteredPorts(arrows,boxes);
 insist(!ports.offCenter.length,'Off-center single ports '+JSON.stringify(ports.offCenter));
 for(const n of boxes){
   const t=scene.find(e=>e.containerId===n.id);
   insist(n.width===W&&n.height===H&&t.text===labelBy.get(n.id)&&t.text.split('\n').length<=2,'Box size or wrapping '+n.id);
 }
 for(const e of expected){
   const a=by.get(e.id);insist(a.startBinding?.elementId===e.a&&a.endBinding?.elementId===e.b&&!a.startArrowhead&&a.endArrowhead==='arrow','Binding or direction '+e.id);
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
 const names=new Set(labels.map(x=>x.text));let white=0;
 for(const t of svg.querySelectorAll('text')){
   if(parseFloat(t.getAttribute('font-size'))!==16||!names.has(t.textContent))continue;
   const b=t.getBBox(),r=document.createElementNS('http://www.w3.org/2000/svg','rect');
   for(const [k,v] of Object.entries({x:b.x-1,y:b.y-1,width:b.width+2,height:b.height+2,fill:'#fff'}))r.setAttribute(k,v);
   t.before(r);white++;
 }
 insist(white===labels.length,'Export label backgrounds');
 const report={blackText:scene.filter(e=>e.type==='text').length,visibleNestedGroups:scene.filter(e=>e.type==='rectangle'&&e.id.startsWith('group-')).length-phases.length,maxGroupDepth:maxDepth,leaves:nodes.size,sourceLinks:links.length,boundArrows:arrows.length,implicitSequentialHandoffs:transitions,nativeLabels:labels.length,fixedBox:[W,H],centeredSinglePorts:ports.singles.length,crossings,overlaps,labelClearanceChecks:labels.length*(arrows.length-1),whiteExportBackings:white};
 return {svg:svg.outerHTML,scene:JSON.stringify({type:'excalidraw',version:2,source:'https://excalidraw.com',elements:scene,appState:{viewBackgroundColor:'#ffffff'},files:{}},null,2),report};
};
