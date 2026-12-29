import mermaid from 'mermaid';
import {convertToExcalidrawElements,exportToSvg} from '@excalidraw/excalidraw';
import comic from '../node_modules/@excalidraw/excalidraw/dist/prod/fonts/ComicShanns/ComicShanns-Regular-279a7b317d12eb88de06167bd672b4b4.woff2';
import {check,isObject,single} from './data-source.mjs';

export const row=44, blue='#e7f5ff', shade='#f0f0f0', paper='#ffffff', rule='#555555';
const ink='#1e1e1e';
const mono='Comic Shanns,Menlo,Consolas,monospace',sans='Nunito,Helvetica,Arial,sans-serif';

function bounds(e){
 for(const [i,key] of ['width','height'].entries()){
  const values=e.points.map(p=>p[i]);
  e[key]=Math.max(...values)-Math.min(...values);
 }
}

// Text and shapes remain separate, grouped Excalidraw elements. Measure the
// editor face and common standalone SVG fallbacks before allocating columns.
function canvas(config){
 const elements=[],anchors=[],bindings=[];
 const ctx=document.createElement('canvas').getContext('2d');
 function measure(value,size=16,font=8){
  const families=font===8?[mono,'Menlo,Consolas,monospace','monospace']:[sans,'sans-serif'];
  return Math.ceil(Math.max(...families.map(family=>{
   ctx.font=`${size}px ${family}`;
   return ctx.measureText(String(value)).width;
  })));
 }
 function add(element,group){
  const e={roughness:0,roundness:null,fillStyle:'solid',strokeStyle:'solid',strokeWidth:1,strokeColor:rule,
   groupIds:Array.isArray(group)?group:group?[group]:[],...element};
  if(e.points)bounds(e);
  elements.push(e);
  return e;
 }
 function rect(id,x,y,width,fill,group,options={}){
  return add({id,type:'rectangle',x,y,width,height:row,backgroundColor:fill,...options},group);
 }
 function text(id,value,x,y,group,{size=16,font=8,color=ink,align='center',limit=Infinity}={}){
  const label=String(value);
  check(single(label),'Expected a single nonempty line: '+id);
  add({id,type:'text',text:label,x,y,fontSize:size,fontFamily:font,strokeColor:color,textAlign:align,strokeWidth:2},group);
  anchors.push({id,label,x,y,align,limit});
 }
 function line(id,coords,group,options={}){
  const [x,y]=coords[0];
  return add({id,type:'line',x,y,points:coords.map(([u,v])=>[u-x,v-y]),...options},group);
 }
 function arrow(id,from,to,route){
  line(id,route,null,{type:'arrow',start:{id:from.id},end:{id:to.id},elbowed:false,strokeWidth:2,
   startArrowhead:'circle_outline',endArrowhead:'triangle',backgroundColor:paper});
  bindings.push({id,from,to,route});
 }
 // Metadata is never inferred from ABI, platform, task names or time units.
 // The header consumes no space unless the caller deliberately supplies it.
 const {title,note}=config,top=title||note?40:0;
 function heading(width){
  const needed=(title?measure(title,20,6):0)+(note?measure(note,14):0)+32;
  if(title)text('title',title,0,13,'heading',{size:20,font:6,align:'left'});
  if(note)text('note',note,Math.max(width,needed),13,'heading',{size:14,color:rule,align:'right'});
 }
 function finish(){
  const scene=convertToExcalidrawElements(elements,{regenerateIds:false});
  const map=new Map(scene.map(e=>[e.id,e]));
  check(map.size===scene.length,'Duplicate diagram element');
  for(const {id,x,y,label,align,limit} of anchors){
   const e=map.get(id);
   check(e?.text===label&&e.width<=limit+1,'Label does not fit: '+id);
   e.x=x-e.width*({left:0,center:0.5,right:1})[align];
   e.y=y-e.height/2;
  }
  // Excalidraw's default binding snaps the hollow origin to the box edge.
  // Restore the actual value-cell center and the selected incoming port.
  for(const {id,from,to,route} of bindings){
   const e=map.get(id),[x,y]=route[0],[u,v]=route.at(-1);
   check(e.startBinding?.elementId===from.id&&e.endBinding?.elementId===to.id,'Missing native binding: '+id);
   check(x===from.x+from.width/2&&y===from.y+from.height/2&&u===to.x&&v>to.y&&v<to.y+to.height,'Invalid pointer endpoints: '+id);
   e.x=x;e.y=y;
   e.points=route.map(([a,b])=>[a-x,b-y]);
   Object.assign(e.startBinding,{focus:0,gap:0,mode:'inside',fixedPoint:[0.5,0.5]});
   Object.assign(e.endBinding,{focus:0,gap:0,mode:'orbit',fixedPoint:[0,(v-to.y)/to.height]});
  }
  for(const e of scene){
   if(e.points)bounds(e);
   check([e.x,e.y,e.width,e.height].every(Number.isFinite),'Invalid geometry: '+e.id);
  }
  return scene;
 }
 return {top,measure,rect,text,line,arrow,heading,finish};
}

export async function renderData(source,config,layout){
 check(isObject(config),'Expected a configuration object');
 for(const key of ['title','note'])if(config[key]!==undefined)check(single(config[key]),'Expected a short '+key);
 mermaid.initialize({startOnLoad:false,securityLevel:'strict'});
 await mermaid.parse(source);
 const face=new FontFace('Comic Shanns',`url(${comic})`);
 document.fonts.add(await face.load());
 await document.fonts.ready;
 const drawing=canvas(config);
 layout(source,config,drawing);
 const elements=drawing.finish(),appState={viewBackgroundColor:paper};
 const svg=await exportToSvg({elements,files:{},appState:{...appState,exportBackground:true},exportPadding:18,skipInliningFonts:true});
 for(const node of svg.querySelectorAll('text')){
  const family=node.getAttribute('font-family')?.split(',')[0];
  if(family==='Comic Shanns'||family==='Nunito')node.setAttribute('font-family',family==='Nunito'?sans:mono);
 }
 document.getElementById('diagram').replaceChildren(svg);
 return {svg:svg.outerHTML,scene:JSON.stringify({type:'excalidraw',version:2,source:'https://excalidraw.com',elements,appState,files:{}},null,2)};
}
