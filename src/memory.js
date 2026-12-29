import {renderData,row,shade,paper,rule} from './data-canvas.js';
import {check,memoryParts,single} from './data-source.mjs';

function layout(source,config,{top,measure,heading,line,rect,text}){
 const parts=memoryParts(source,config),size=config.abi.size;
 const padding=config.padding_label??'패딩';
 check(single(padding),'Invalid padding_label');
 const offsetWidth=measure('+'+size,14);
 const left=Math.max(12,Math.ceil(offsetWidth/2)),y=top+36;
 // Increase a single global scale, never just the narrowest cell. The right
 // boundary is one past the last byte, not the offset of the last byte.
 let unit=704/size;
 for(const p of parts){
  const small=p.size===1;
  p.label=p.pad?padding:p.name;
  p.fontSize=small?12:16;
  p.valueSize=small?14:16;
  const needed=Math.max(measure(p.label,p.fontSize,p.pad?6:8)+8,measure(p.size+' B',p.valueSize)+8,offsetWidth+10);
  unit=Math.max(unit,needed/p.size);
 }
 check(unit*size<=32768,'Proportional layout too wide: use a smaller record or shorter labels');
 const x=off=>left+off*unit;
 heading(x(size)+left);
 const boundaries=new Set([...parts.map(p=>p.off),size]);
 for(const off of boundaries){
  line('byte-'+off,[[x(off),y],[x(off),y-13]],'axis');
  text('offset-'+off,'+'+off,x(off),y-27,'axis',{size:14});
 }
 // Sparse/large objects must not generate an element for every hidden byte.
 if(unit>=8)for(let off=1;off<size;off++)if(!boundaries.has(off)){
  line('byte-'+off,[[x(off),y],[x(off),y-6]],'axis',{strokeColor:'#adadad'});
 }
 for(const p of parts){
  const w=p.size*unit,i=p.off,c=x(i)+w/2,group='area-'+i;
  const style=p.pad?{strokeStyle:'dashed'}:{},color=p.pad?rule:undefined;
  rect('field-'+i,x(i),y,w,p.pad?paper:shade,group,style);
  rect('size-'+i,x(i),y+row,w,paper,group,style);
  text('name-'+i,p.label,c,y+row/2,group,{size:p.fontSize,font:p.pad?6:8,color,limit:w-4});
  text('width-'+i,p.size+' B',c,y+row*1.5,group,{size:p.valueSize,color,limit:w-4});
 }
}

export const renderMemory=(source,config)=>renderData(source,config,layout);
