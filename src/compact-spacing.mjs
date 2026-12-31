import {horizontalLabelGap,labelRunGap} from './label-clearance.mjs';
// Logical columns remain aligned across every lane. Only expand the specific
// interval used by a label; adjacent empty edges need routing clearance only.
export function checkSpacing(spacing){
 if(spacing!==undefined&&spacing!=='standard'&&spacing!=='compact')throw Error('Invalid spacing mode');
 return spacing==='compact';
}
export function columnCenters(cols,widthOf,edges,measure,{baseGap=40,labelPad=56,fontSize=14,minPitch=0}={}){
 const ranks=[...new Set(cols.values())].sort((a,b)=>a-b);
 const half=ranks.map(r=>Math.max(...[...cols].filter(([,v])=>v===r).map(([id])=>widthOf(id)/2)));
 const gaps=ranks.slice(1).map((_,i)=>Math.max(half[i]+half[i+1]+baseGap,minPitch*(ranks[i+1]-ranks[i])));
 const index=new Map(ranks.map((r,i)=>[r,i]));
 for(const {from,to,label} of edges){
  const a=index.get(cols.get(from)),b=index.get(cols.get(to)); if(a===b||!label)continue;
  const lo=Math.min(a,b),hi=Math.max(a,b),j=lo+Math.floor((hi-lo-1)/2);
  const width=Math.ceil(measure(label)); if(!Number.isFinite(width)||width<0)throw Error('Invalid label width');
  // Give the relevant gap enough room for the measured label and arrowhead,
  // including for a branch or skip link with a horizontal routed segment.
  gaps[j]=Math.max(gaps[j],half[j]+half[j+1]+Math.max(width+labelPad,horizontalLabelGap(width,fontSize)));
 }
 const centers=new Map([[ranks[0],0]]);
 for(let i=1;i<ranks.length;i++)centers.set(ranks[i],centers.get(ranks[i-1])+gaps[i-1]);
 return new Map([...cols].map(([id,r])=>[id,centers.get(r)]));
}
export function sequenceCenters(order,messages,measure,{base=168,labelPad=64,origin=144,spans=[],fontSize=17,participantWidth=0,participantPad=12}={}){
 const index=new Map(order.map((id,i)=>[id,i])),gaps=Array(order.length-1).fill(base);
 const pairSlots=new Map();
 const slot=(from,to)=>{
  const a=index.get(from),b=index.get(to),lo=Math.min(a,b),hi=Math.max(a,b);
  // Same tie-break as the standard renderer: an even span uses the gap on
  // the receiving side of the central lifeline, never a foreign lifeline.
  const key=lo+':'+hi;
  if(!pairSlots.has(key))pairSlots.set(key,lo+Math.floor((hi-lo-1)/2)+(Math.abs(a-b)%2===0&&b>a?1:0));
  return pairSlots.get(key);
 };
 for(const m of messages){
  const width=Math.ceil(measure(m.text));if(!Number.isFinite(width)||width<0)throw Error('Invalid label width');
  const j=slot(m.from,m.to);gaps[j]=Math.max(gaps[j],width+labelPad,labelRunGap(width)+6,participantWidth+width+2*participantPad);
  // Whole-message native width, including for messages that cross lifelines.
  const lo=Math.min(index.get(m.from),index.get(m.to)),hi=Math.max(index.get(m.from),index.get(m.to));
  const need=horizontalLabelGap(width,fontSize)+6,current=gaps.slice(lo,hi).reduce((a,b)=>a+b,0);
  if(current<need)gaps[j]+=need-current;
 }
 for(const {from,to,width} of spans){
  const lo=Math.min(index.get(from),index.get(to)),hi=Math.max(index.get(from),index.get(to));
  const current=gaps.slice(lo,hi).reduce((a,b)=>a+b,0);
  if(current<width)gaps[lo]+=Math.ceil(width-current);
 }
 const positions=new Map([[order[0],origin]]);
 for(let i=1;i<order.length;i++)positions.set(order[i],positions.get(order[i-1])+gaps[i-1]);
 return {positions,labelCenter:(from,to)=>{const j=slot(from,to);return (positions.get(order[j])+positions.get(order[j+1]))/2;}};
}
