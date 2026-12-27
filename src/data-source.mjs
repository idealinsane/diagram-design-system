// Keep the supported Mermaid subset unambiguous. Mermaid validates syntax too;
// these checks protect the layout from silently dropping data or guessing a unit.
export function check(condition,message){
 if(!condition)throw Error(message);
}
export const isObject=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
export const positive=n=>Number.isSafeInteger(n)&&n>0;
export const single=v=>typeof v==='string'&&v.trim().length>0&&!/[\r\n\t]/.test(v);
export const own=(o,k)=>Object.hasOwn(o,k)?o[k]:undefined;

function lines(source,kind){
 const list=source.split('\n').map(s=>s.trim()).filter(s=>s&&!s.startsWith('%%'));
 check(list.shift()===kind,`Expected ${kind}`);
 return list;
}

export function parseClasses(source){
 const records=new Map(),edges=[],used=new Set();
 let fields=null;
 for(const line of lines(source,'classDiagram')){
  let m;
  if(fields){
   if(line==='}'){fields=null;continue;}
   m=line.match(/^([\w]+(?:\s+\w+)*?)\s*(\*+)\s*(\w+)$/) || line.match(/^(\w+(?:\s+\w+)*)\s+()([\w]+)$/);
   check(m,'Expected a type and field name: '+line);
   const [,type,stars,name]=m;
   check(!fields.has(name),'Duplicate field: '+name);
   fields.set(name,{name,type,stars});
  }else if(line==='direction LR')continue;
  else if((m=line.match(/^class\s+(\w+)\s*(\{)?$/))){
   check(!records.has(m[1]),'Duplicate class: '+m[1]);
   const record=new Map();
   records.set(m[1],record);
   if(m[2])fields=record;
  }else if((m=line.match(/^(\w+)\s*-->\s*(\w+)\s*:\s*(\w+)$/))){
   edges.push({from:m[1],to:m[2],field:m[3]});
  }else throw Error('Unsupported classDiagram line: '+line);
 }
 check(!fields&&records.size,'Missing class or closing brace');
 for(const {from,to,field} of edges){
  const key=from+'.'+field;
  check(records.has(to)&&records.get(from)?.get(field)?.stars,'Expected a pointer field and declared target: '+key+' -> '+to);
  check(!used.has(key),'Multiple destinations for '+key);
  used.add(key);
 }
 return {records,edges};
}

export function memoryParts(source,{target,abi}){
 const {records}=parseClasses(source);
 const fields=records.get(target??(records.size===1?records.keys().next().value:undefined));
 check(fields?.size,'Select a non-empty target class');
 check(positive(abi?.size)&&Array.isArray(abi.fields)&&abi.fields.length===fields.size,'Expected abi.size and every field in declaration order');
 if(abi.align!==undefined)check(positive(abi.align)&&abi.size%abi.align===0,'Invalid abi.align for abi.size');
 const names=[...fields.keys()],parts=[];
 let cursor=0;
 function gap(end){
  if(end>cursor)parts.push({off:cursor,size:end-cursor,pad:true});
 }
 for(const [i,f] of abi.fields.entries()){
  check(f?.name===names[i],'Expected field: '+names[i]);
  check(Number.isSafeInteger(f.off)&&f.off>=cursor&&positive(f.size)&&f.size<=abi.size-f.off,'Overlapping or out-of-range field: '+f.name);
  gap(f.off);
  parts.push({name:f.name,off:f.off,size:f.size});
  cursor=f.off+f.size;
 }
 gap(abi.size);
 return parts;
}

export function parseIntervals(source){
 const lanes=[],ids=new Set();
 for(const line of lines(source,'gantt')){
  let m;
  if(!lanes.length&&/^(dateFormat\s+x|axisFormat\s+%L)$/.test(line))continue;
  if((m=line.match(/^section\s+(.+)$/))){
   lanes.push({name:m[1],items:[]});
   continue;
  }
  m=line.match(/^([^:]+?)\s*:\s*(\w+)\s*,\s*(\d+)\s*,\s*(\d+)$/);
  check(m&&lanes.length,'Expected a section and label :id, start, end: '+line);
  const [,label,id,a,b]=m,items=lanes.at(-1).items,start=Number(a),end=Number(b);
  check(!ids.has(id),'Duplicate interval ID: '+id);
  check(Number.isSafeInteger(end)&&end>start&&(!items.length||items.at(-1).end<=start),'Intervals must be positive, ordered and disjoint per section: '+id);
  ids.add(id);
  items.push({label,id,start,end});
 }
 check(lanes.length&&lanes.every(l=>l.items.length),'Every section must have intervals');
 return lanes;
}

// Half-open time ranges, intersected across lanes. Repeated labels need not
// line up by occurrence index. Touching endpoints have no shared duration.
export function intersections(lanes,focus){
 const ranges=lanes.map(l=>l.items.filter(t=>t.label===focus));
 if(ranges.length<2)return [];
 return ranges.reduce((left,right)=>{
  const common=[];
  let i=0,j=0;
  while(i<left.length&&j<right.length){
   const a=left[i],b=right[j];
   const start=Math.max(a.start,b.start),end=Math.min(a.end,b.end);
   if(start<end)common.push({start,end});
   if(a.end<=b.end)i++;
   if(a.end>=b.end)j++;
  }
  return common;
 });
}
