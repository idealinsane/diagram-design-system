import {renderData,row,shade,paper} from './data-canvas.js';
import {check,isObject,single,positive,parseClasses,own} from './data-source.mjs';
import {tidy} from './route-candidates.mjs';

const scalar=v=>single(v)||Number.isFinite(v)||typeof v==='boolean';

function tables(records,config,measure){
 const {arrays={},sizes={},names={},types={},values={}}=config;
 for(const [key,map] of Object.entries({arrays,sizes,names,types,values})){
  check(isObject(map)&&Object.keys(map).every(id=>records.has(id)),'Expected declared class IDs in '+key);
 }
 return [...records].map(([id,fields],index)=>{
  const array=own(arrays,id),name=own(names,id),size=own(sizes,id),type=own(types,id);
  const data=own(values,id)??{};
  check(name===undefined||single(name),'Invalid instance name: '+id);
  check(type===undefined||single(type),'Invalid type label: '+id);
  check(size===undefined||positive(size),'Invalid byte size: '+id);
  check(isObject(data)&&Object.entries(data).every(([key,v])=>fields.has(key)&&scalar(v)),'Invalid field or value for '+id);
  let body,description;
  if(array!==undefined){
   check(!fields.size&&!type&&single(array?.type)&&Array.isArray(array.values)&&array.values.length&&array.values.every(scalar),'Expected an empty class and nonempty typed array: '+id);
   description=`${array.type}[${array.values.length}]`;
   body=array.values.map((value,i)=>({key:`item-${id}-${i}`,desc:`[${i}]`,value}));
  }else{
   description=type??'struct '+id;
   body=[...fields.values()].map(f=>({key:`field-${id}-${f.name}`,field:f.name,desc:`${f.type} ${f.stars}${f.name}`,value:own(data,f.name)}));
  }
  const rows=[{key:'header-'+id,desc:description,value:name},...body];
  const caption=size===undefined?null:`size: ${size} (0x${size.toString(16).toUpperCase().padStart(2,'0')})`;
  const valueWidth=Math.max(array?65:80,...rows.map(r=>r.value===undefined?0:measure(r.value)+16));
  const fieldWidth=Math.max(array?115:144,caption?measure(caption)+8-valueWidth:0,...rows.map((r,i)=>measure(r.desc,i?13:16)+18));
  return {index,id,rows,caption,valueWidth,fieldWidth,width:fieldWidth+valueWidth,entry:array?body[0]:rows[0],incoming:[]};
 });
}

// Reserve distinct vertical channels in each gutter. Adjacent references use
// one gutter. A skip, cycle or self-reference gets two gutters and a private
// horizontal track below every table, never through another object's fields.
function place(objects,edges){
 const byId=new Map(objects.map(o=>[o.id,o]));
 const gutters=Array.from({length:objects.length+1},()=>[]);
 let detours=0;
 const links=edges.map(({from,to,field},i)=>{
  const a=byId.get(from),b=byId.get(to),source=a.rows.find(r=>r.field===field);
  check(source.value===undefined,'Use either a pointer link or a value for '+from+'.'+field);
  const link={id:'ptr-'+i,source,target:b.entry};
  const direct=a.index+1===b.index;
  const order=a.rows.indexOf(source);
  gutters[a.index+1].push({link,key:'exit',priority:direct?1:0,order:direct?order:-order});
  if(!direct){
   link.track=detours++;
   gutters[b.index].push({link,key:'enter',priority:2,order:link.track});
  }
  b.incoming.push(link);
  return link;
 });
 let x=0;
 for(const [i,gutter] of gutters.entries()){
  if(gutter.length||(i>0&&i<objects.length)){
   const gap=Math.max(50,40+16*(gutter.length-1));
   gutter.sort((a,b)=>a.priority-b.priority||a.order-b.order);
   gutter.forEach(({link,key},j)=>{link[key]=x+gap/2+16*(j-(gutter.length-1)/2);});
   x+=gap;
  }
  const object=objects[i];
  if(!object)break;
  const incoming=object.incoming;
  check(incoming.length<=3,'Too many incoming pointers for one cell: '+object.id);
  incoming.sort((a,b)=>(a.enter??a.exit)-(b.enter??b.exit));
  incoming.forEach((link,j)=>{link.port=13*(j-(incoming.length-1)/2);});
  object.x=x;
  x+=object.width;
 }
 return {width:x,links};
}

function layout(source,config,{top,heading,measure,rect,text,arrow}){
 const {records,edges}=parseClasses(source);
 const objects=tables(records,config,measure);
 const {width,links}=place(objects,edges);
 heading(width);
 const y0=top+(objects.some(o=>o.caption)?28:0);
 for(const {x,id,caption,rows,fieldWidth:a,valueWidth:b} of objects){
  const group='object-'+id;
  if(caption)text('size-'+id,caption,x+3,y0-18,group,{align:'left',limit:a+b-3});
  for(const [i,r] of rows.entries()){
   const y=y0+i*row,fill=i?paper:shade,groups=['row-'+r.key,group];
   r.left=rect(r.key+'-left',x,y,a,fill,groups);
   r.right=rect(r.key+'-right',x+a,y,b,fill,groups);
   text(r.key+'-desc',r.desc,x+10,y+row/2,groups,{size:i?13:16,align:'left',limit:a-12});
   if(r.value!==undefined)text(r.key+'-val',r.value,x+a+b/2,y+row/2,groups,{limit:b-8});
  }
 }
 const bottom=y0+row*Math.max(...objects.map(o=>o.rows.length));
 for(const {id,source,target,port,exit,enter,track} of links){
  const from=source.right,to=target.left;
  const start=[from.x+from.width/2,from.y+row/2],end=[to.x,to.y+row/2+port];
  const route=[start,[exit,start[1]]];
  if(track!==undefined){
   const y=bottom+24+track*16;
   route.push([exit,y],[enter,y]);
  }
  route.push([enter??exit,end[1]],end);
  arrow(id,from,to,tidy(route));
 }
}

export const renderStructure=(source,config)=>renderData(source,config,layout);
