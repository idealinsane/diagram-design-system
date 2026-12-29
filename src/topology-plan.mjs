import {check,isObject,single,own} from './data-source.mjs';

// A logical link (---) says nothing about direction or end-to-end reachability.
// No arrangement or step in the config is allowed to create a link.
// The class is a normal Mermaid annotation, not display text or an image URL.
// Only the topology renderer substitutes native, grouped Excalidraw elements.
const icons=['operator','server','mail','internet','workstation'];
const glyphs=new Set([...icons,'service','focus']);
const roles=new Map([...icons.map(k=>['icon_'+k,k]),['focus','focus'],['service','service']]);
const pair=a=>Array.isArray(a)&&a.length===2;
const only=(obj,keys)=>isObject(obj)&&Object.keys(obj).every(k=>keys.includes(k));
export function topologyPlan(source,c){
 check(only(c,['columns','symbols','split','barrier','groups','dashed','steps','layers']),'Unknown topology setting');
 const lines=source.split(/\r?\n/).map(s=>s.trim()).filter(s=>s&&!s.startsWith('%%'));
 check(lines.shift()==='flowchart LR','Expected flowchart LR');
 const nodes=new Map(),links=[],classes=new Map();
 function assign(id,cls){
  check(roles.has(cls),'Unknown topology class '+cls+' on '+id);
  const kind=roles.get(cls);
  check(!classes.has(id)||classes.get(id)===kind,'Conflicting Mermaid classes on '+id);
  classes.set(id,kind);
 }
 for(const line of lines){
  let m=line.match(/^([a-zA-Z_]\w*)\["([^"\n]+)"\](?::::([a-zA-Z_]\w*))?$/);
  if(m){
   check(single(m[2])&&!nodes.has(m[1]),'Invalid or repeated node: '+m[1]);
   nodes.set(m[1],{id:m[1],label:m[2]});
   if(m[3])assign(m[1],m[3]);
   continue;
  }
  m=line.match(/^class\s+([a-zA-Z_]\w*(?:,[a-zA-Z_]\w*)*)\s+([a-zA-Z_]\w*);?$/);
  if(m){for(const id of m[1].split(','))assign(id,m[2]);continue;}
  m=line.match(/^([a-zA-Z_]\w*)\s+(---|-->)\s*(?:\|([^|\n]+)\|\s*)?([a-zA-Z_]\w*)$/);
  check(m,'Unsupported topology line: '+line);
  links.push({id:'link-'+links.length,from:m[1],to:m[4],directed:m[2]==='-->',label:m[3]||''});
 }
 check(nodes.size>=2&&links.length&&Array.isArray(c.columns)&&c.columns.length>=2,'Declare nodes, links and columns');
 const {symbols={},groups={},dashed=[],steps=[]}=c;
 for(const table of [symbols,groups])check(isObject(table)&&Object.keys(table).every(id=>nodes.has(id)),'Unknown topology node');
 for(const [id,kind] of classes){
  check(nodes.has(id),'Class references undeclared node: '+id);
  check(!Object.hasOwn(groups,id),'A component group cannot also have a Mermaid icon or box class: '+id);
  check(!Object.hasOwn(symbols,id)||symbols[id]===kind,'Conflicting Mermaid class and JSON symbol: '+id);
 }
 const cols=c.columns.map((col,i)=>{
  check(Array.isArray(col)&&col.length>=1&&col.length<=2&&col.some(Boolean),'Expected one centered node or two row slots');
  return col.map((id,r)=>{
   if(id===null)return null;
   const n=nodes.get(id);check(n&&n.col===undefined,'Missing or repeated node: '+id);
   const members=own(groups,id),kind=classes.get(id)??own(symbols,id)??'service';
   check(glyphs.has(kind),'Unsupported symbol: '+id);
   if(members!==undefined)check(!Object.hasOwn(symbols,id)&&Array.isArray(members)&&members.length>=2&&members.length<=4&&members.every(v=>only(v,['label','kind'])&&single(v.label)&&glyphs.has(v.kind)&&!['service','focus'].includes(v.kind)),'Expected 2-4 named components: '+id);
   return Object.assign(n,{kind,members,col:i,row:col.length===1?0:r?1:-1});
  }).filter(Boolean);
 });
 check([...nodes.values()].every(n=>n.col!==undefined),'Each declared node must occur in columns once');
 check(Array.isArray(dashed)&&new Set(dashed).size===dashed.length&&dashed.every(i=>Number.isInteger(i)&&links[i]),'Invalid dashed link index');
 check(Array.isArray(steps)&&(!steps.length||steps.length===links.length)&&steps.every(n=>n===null||Number.isSafeInteger(n)&&n>0),'Use one positive step or null per link');
 for(const [i,l] of links.entries()){
  const a=nodes.get(l.from),b=nodes.get(l.to);
  check(a&&b&&Math.abs(a.col-b.col)===1,'Links must connect neighbouring columns: '+l.from+' / '+l.to);
  check(!steps[i]||l.label,'A numbered step requires an explicit link label');
  l.dashed=dashed.includes(i);if(steps[i])l.label=String(steps[i])+'. '+l.label;
 }
 if(c.split!==undefined){
  const s=c.split;check(only(s,['between','labels'])&&pair(s.between)&&pair(s.labels)&&s.labels.every(single),'Specify two split members and names');
  const [a,b]=s.between.map(id=>nodes.get(id));check(a&&b&&a.col===b.col&&a.row===-1&&b.row===1,'The named split must match the two rows of one column');
 }
 if(c.barrier!==undefined){
  const b=c.barrier;
  check(only(b,['before','label','row'])&&nodes.get(b.before)?.col>0,'Barrier requires a node to its right');
  if(b.row===undefined)check(single(b.label),'A full-height boundary requires a label');
  else {
   const side=nodes.get(b.before),row=b.row==='lower'?1:b.row==='upper'?-1:0;
   check(row&&side.row===row&&c.split&&nodes.get(c.split.between[0]).col+1===side.col,'A partial boundary needs a matching upper or lower slot immediately after the split');
   check(b.label===undefined||single(b.label),'Invalid boundary label');
  }
 }
 return {nodes,links,cols};
}
