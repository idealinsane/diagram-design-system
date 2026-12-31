import {LABEL_HEAD,LABEL_PAD,LABEL_SHAFT} from './label-clearance.mjs';
import {checkSpacing,sequenceCenters} from './compact-spacing.mjs';
import mermaid from 'mermaid';
import {convertToExcalidrawElements as cvt, exportToSvg} from '@excalidraw/excalidraw';
import {parseSequence} from './sequence.js';
import {sequenceLayout} from './sequence-layout.mjs';
import {checkMessageRoles} from './message-role-check.mjs';
const K='#1e1e1e', border='#adadad', X=144,S=295;
const ACTOR_WIDTH=144,ACTOR_HEIGHT=45,ACTOR_FONT=19,MAX_ACTOR_WIDTH=320;
const text=(id,x,y,label,size=17)=>({id,type:'text',x,y,text:label,fontFamily:6,fontSize:size,strokeColor:K,roughness:0});
const horizontal=(id,x,y,length,color=border,dashed=true)=>({id,type:'line',x,y,points:[[0,0],[length,0]],strokeColor:color,strokeStyle:dashed?'dashed':'solid',strokeWidth:1,roughness:0});
export const renderSequence=async(source,config)=>{
 mermaid.initialize({startOnLoad:false,securityLevel:'strict'});await mermaid.parse(source);
 const data=parseSequence(source);
 const {messages:roles,order}=sequenceLayout(data.actors,config);
 const roleChecks=checkMessageRoles(data.events,roles), compact=checkSpacing(Array.isArray(config)?undefined:config.spacing);
 const measure=(value,size)=>cvt([{type:'text',id:'measure-text',x:0,y:0,text:value,fontSize:size,fontFamily:6}],{regenerateIds:false})[0];
 const measureLabel=value=>measure(value,17).width;
 // Choose whole-word line breaks before allocating a shared participant size.
 const actorLabels=new Map();
 let actorWidth=ACTOR_WIDTH,actorHeight=ACTOR_HEIGHT;
 for(const [id,raw] of data.actors){
  const words=raw.trim().split(/\s+/u),phrase=words.join(' ');
  const candidates=[phrase,...words.slice(1).map((_,i)=>words.slice(0,i+1).join(' ')+'\n'+words.slice(i+1).join(' '))];
  const measured=candidates.map(label=>({label,width:Math.ceil(Math.max(...label.split('\n').map(line=>measure(line,ACTOR_FONT).width)))+18}));
  const chosen=measured[0].width<=ACTOR_WIDTH?measured[0]:measured.sort((a,b)=>a.width-b.width||a.label.length-b.label.length)[0];
  if(chosen.width>MAX_ACTOR_WIDTH)throw Error('참여자 이름이 어절 단위 두 줄에 들어가지 않음: '+id+' '+raw);
  actorLabels.set(id,chosen.label);
  actorWidth=Math.max(actorWidth,chosen.width);
  actorHeight=Math.max(actorHeight,Math.ceil(measure(chosen.label,ACTOR_FONT).height)+10);
 }
 const headerBottom=12+actorHeight,extraHeight=actorHeight-ACTOR_HEIGHT;
 const stride=Math.max(S,actorWidth+24);
 const spans=data.blocks.map(b=>{
  const events=data.events.slice(b.start,b.end),ids=events.filter(e=>e.type==='msg').flatMap(e=>[e.from,e.to]).sort((a,b)=>order.indexOf(a)-order.indexOf(b));
  const width=Math.max(0,...events.filter(e=>e.type==='alt'||e.type==='else').map(e=>[...(e.type==='alt'?'조건 · ':'또는 · ')+e.text].reduce((n,c)=>n+(c===' '?5:16),23)));
  return {from:ids[0],to:ids.at(-1),width:width-54};
 });
 const dynamic=sequenceCenters(order,data.events.filter(e=>e.type==='msg'),measureLabel,{spans,base:compact?actorWidth+24:stride,origin:Math.max(X,actorWidth/2+72),participantWidth:actorWidth});
 const positions=dynamic.positions;
 let y=102+extraHeight;
 const marks=data.events.map(e=>{const now=y;y+=e.type==='msg'?48:e.type==='end'?24:35;return now;});
 const skeleton=[];
 const frames=new Map();
 for(const [i,b] of data.blocks.entries()){
  const xs=data.events.slice(b.start,b.end).filter(e=>e.type==='msg').flatMap(e=>[positions.get(e.from),positions.get(e.to)]);
  if(!xs.length)throw Error('Empty conditional frame');
  const left=Math.min(...xs)-28,right=Math.max(...xs)+28;
  const frame={id:'frame-'+i,x:left,y:marks[b.start]-12,width:right-left,height:marks[b.end]-marks[b.start]+20,strokeColor:border,backgroundColor:'#f4f4f4',fillStyle:'solid',strokeWidth:1.2,roughness:0};
  for(let n=b.start;n<b.end;n++)frames.set(n,frame);
  skeleton.push({type:'rectangle',...frame});
 }
 for(const id of order){
  const x=positions.get(id),label=actorLabels.get(id);
  skeleton.push({type:'line',id:'lifeline-'+id,x,y:headerBottom,points:[[0,0],[0,y-headerBottom-17]],strokeColor:'#7b7b7b',strokeStyle:'solid',strokeWidth:1.35,roughness:0});
  skeleton.push({type:'rectangle',id:'actor-'+id,x:x-actorWidth/2,y:12,width:actorWidth,height:actorHeight,strokeColor:K,backgroundColor:'#ffffff',fillStyle:'solid',strokeWidth:1.8,roughness:0,label:{text:label,fontFamily:6,fontSize:ACTOR_FONT,strokeColor:K}});
 }
 const messages=[];
 data.events.forEach((e,i)=>{
  if(e.type==='alt'||e.type==='else'){
   const f=frames.get(i); if(!f)throw Error('Branch guard has no frame');
   if(e.type==='else')skeleton.push(horizontal('divider-'+i,f.x,marks[i]-13,f.width));
   const phrase=(e.type==='alt'?'조건 · ':'또는 · ')+e.text;
   const width=[...phrase].reduce((sum,c)=>sum+(c===' '?5:16),23);
   // A compact header tab shares the frame's left edge and keeps its own caption readable.
   skeleton.push({type:'rectangle',id:'guard-tab-'+i,x:f.x+1,y:marks[i]-11,width,height:28,strokeColor:'transparent',backgroundColor:'#ececec',fillStyle:'solid',roughness:0,strokeWidth:0});
   skeleton.push(text('guard-'+i,f.x+10,marks[i]-6,phrase,16));
  }else if(e.type==='msg'){
   const ax=positions.get(e.from),bx=positions.get(e.to),sign=Math.sign(bx-ax);
   const x=ax+sign*2,end=bx-sign*3;
   const cx=dynamic.labelCenter(e.from,e.to);
   const id='message-'+i;
   messages.push({...e,id,x,end,cx,y:marks[i]});
   skeleton.push({id,type:'arrow',x,y:marks[i],points:[[0,0],[cx-x,0],[end-x,0]],strokeColor:K,strokeStyle:e.dashed?'dashed':'solid',strokeWidth:1.8,roughness:0,endArrowhead:'arrow',label:{text:e.text,fontSize:17,fontFamily:6,strokeColor:K}});
  }
 });
 const els=cvt(skeleton,{regenerateIds:false}), byId=new Map(els.map(e=>[e.id,e]));
 for(const id of order){
  const a=byId.get('actor-'+id),l=els.find(e=>e.type==='text'&&e.containerId===a.id),lifeline=byId.get('lifeline-'+id);
  if(a.width!==actorWidth||a.height!==actorHeight||l?.text!==actorLabels.get(id)||l.x<a.x||l.x+l.width>a.x+a.width||l.y<a.y||l.y+l.height>a.y+a.height)
   throw Error('참여자 라벨 또는 박스 크기 불일치: '+id);
  if(lifeline.y!==a.y+a.height||lifeline.x!==a.x+a.width/2||messages.some(m=>m.y<=a.y+a.height+9))
   throw Error('참여자 박스와 생명선 또는 메시지 충돌: '+id);
 }
 for(const m of messages){
  const a=byId.get(m.id), l=els.find(e=>e.type==='text'&&e.containerId===m.id);
  if(!a||a.startArrowhead||a.endArrowhead!=='arrow'||Math.sign(a.points.at(-1)[0])!==Math.sign(m.end-m.x))throw Error('메시지 방향 불일치: '+m.text);
  if(!l||!a.boundElements?.some(e=>e.id===l.id)||l.text!==m.text||l.strokeColor!==K||a.strokeStyle!==(m.dashed?'dashed':'solid'))throw Error('메시지 저장 불일치: '+m.text);
  if(Math.abs(m.end-m.cx)-l.width/2<LABEL_HEAD+LABEL_PAD+LABEL_SHAFT)throw Error('메시지 라벨과 화살촉 간격 부족: '+m.text);
  const center=l.x+l.width/2;
  if(Math.abs(center-m.cx)>.51)throw Error('공통 메시지 축에서 벗어난 라벨: '+m.text);
  // Project both edges of each participant rectangle down its lifeline.
  // A message caption belongs in the channel OUTSIDE every participant column.
  if(order.some(id=>{const actor=byId.get('actor-'+id);return l.x<actor.x+actor.width+12-.01&&l.x+l.width>actor.x-12+.01;}))
   throw Error('메시지 라벨이 참가자 박스의 수직 투영 영역을 침범함: '+m.text);
 }
 const svg=await exportToSvg({elements:els,files:{},appState:{viewBackgroundColor:'#ffffff',exportBackground:true},exportPadding:17,skipInliningFonts:true});
 document.querySelector('#diagram').replaceChildren(svg);
 const summary={roleChecks,guardLeftInset:10,frames:[...new Set(frames.values())].map(f=>({x:f.x,width:f.width})),participants:data.actors.size,messages:messages.length,boundLabels:messages.length,dashed:messages.filter(m=>m.dashed).length,blocks:data.blocks.length,foreignLifelineLabelOverlap:0,participantColumnLabelOverlap:0};
 return {svg:svg.outerHTML,scene:JSON.stringify({type:'excalidraw',version:2,source:'https://excalidraw.com',elements:els,appState:{viewBackgroundColor:'#ffffff'},files:{}},null,2),summary};
};
