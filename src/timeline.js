import {renderData,row,blue,paper,rule} from './data-canvas.js';
import {check,positive,single,parseIntervals,intersections} from './data-source.mjs';

function ticks(start,end,step){
 const span=end-start;
 if(step===undefined){
  const base=10**Math.max(0,Math.floor(Math.log10(span/6)));
  step=[1,2,5,10].map(n=>n*base).find(n=>n>=span/6);
 }
 check(positive(step)&&Math.ceil(span/step)<=200,'Choose a positive integer step with at most 200 intervals');
 const result=[start];
 for(let delta=step;delta<span;delta+=step)result.push(start+delta);
 result.push(end);
 return result;
}

function layout(source,config,{top,heading,measure,line,rect,text}){
 const lanes=parseIntervals(source),items=lanes.flatMap(l=>l.items);
 const {labels,unit='ms',focus,overlap=false}=config;
 check(single(unit),'Expected a time unit');
 check(labels===undefined||(Array.isArray(labels)&&labels.length===lanes.length&&labels.every(single)),'Supply one label per section');
 check(focus===undefined||(single(focus)&&items.some(t=>t.label===focus)),'Unknown focus label');
 check(typeof overlap==='boolean'&&(!overlap||focus!==undefined),'overlap requires focus');
 const first=Math.min(...lanes.map(l=>l.items[0].start));
 const start=config.origin??first,end=Math.max(...lanes.map(l=>l.items.at(-1).end));
 check(Number.isSafeInteger(start)&&start>=0&&start<=first,'origin must not follow the first interval');
 const marks=ticks(start,end,config.step);
 const common=overlap?intersections(lanes,focus):[];
 const left=Math.max(116,measure(unit,15)+24,...lanes.map(l=>measure(l.name,16,6)+24),...(labels??[]).map(l=>measure(l,14)+24));
 const y0=top+32,stride=row+14,base=y0+stride*lanes.length-14;
 // Account for short tasks, a partial final tick and repeated overlap labels
 // by expanding the whole axis, never changing an individual duration.
 let scale=600/(end-start);
 for(const [i,t] of marks.entries())if(i){
  const previous=marks[i-1];
  scale=Math.max(scale,((measure(previous,15)+measure(t,15))/2+14)/(t-previous));
 }
 for(const item of items){
  const duration=item.end-item.start;
  item.caption=item.label===focus?`${item.label} ${duration} ${unit}`:item.label;
  scale=Math.max(scale,(measure(item.caption,16,6)+16)/duration);
 }
 for(const [i,period] of common.entries()){
  period.caption=`동시 ${focus} ${period.end-period.start} ${unit}`;
  period.center=period.start-start+(period.end-period.start)/2;
  const prev=common[i-1];
  if(prev)scale=Math.max(scale,((measure(prev.caption,15,6)+measure(period.caption,15,6))/2+14)/(period.center-prev.center));
 }
 check(scale*(end-start)<=32768,'Proportional timeline too wide: shorten labels or narrow the time range');
 const x=t=>left+(t-start)*scale;
 heading(x(end)+measure(end,15)/2);
 text('axis-unit',unit,0,y0-24,'axis',{align:'left',size:15,color:rule});
 for(const t of marks){
  const coord=x(t);
  line('time-'+t,[[coord,y0-10],[coord,base+9]],'axis',{strokeStyle:'dashed',strokeColor:'#c5cfdc'});
  text('time-value-'+t,t,coord,y0-24,'axis',{size:15});
 }
 for(const [i,lane] of lanes.entries()){
  const y=y0+i*stride,group='lane-'+i;
  text(group+'-title',lane.name,0,y+(labels?11:row/2),group,{font:6,align:'left',limit:left-12});
  if(labels)text(group+'-label',labels[i],0,y+33,group,{size:14,align:'left',color:rule,limit:left-12});
  for(const t of lane.items){
   const id='event-'+t.id,width=(t.end-t.start)*scale,groups=['block-'+t.id,group];
   rect(id,x(t.start),y,width,t.label===focus?blue:paper,groups);
   text('label-'+t.id,t.caption,x(t.start)+width/2,y+row/2,groups,{font:6,limit:width-8});
  }
 }
 for(const [i,p] of common.entries()){
  const a=x(p.start),b=x(p.end),id='overlap-'+i;
  line(id,[[a,base+11],[a,base+20],[b,base+20],[b,base+11]],'span-'+i);
  text('duration-'+i,p.caption,(a+b)/2,base+41,'span-'+i,{size:15,font:6});
 }
}

export const renderTimeline=(source,config)=>renderData(source,config,layout);
