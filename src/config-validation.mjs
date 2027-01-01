const allowed={
 flow:['main','spacing','column_pairs','emphasis'],
 hierarchy:['phases','main_path','hierarchy','spacing'],
 sequence:['messages','spacing','participant_groups'],
 topology:['columns','symbols','split','barrier','groups','dashed','steps','layers'],
 free:['positions','groups','dashed','emphasis','title','spacing','layers'],
 structure:['title','note','arrays','sizes','names','types','values'],
 timeline:['title','note','labels','unit','focus','overlap','origin','step'],
 memory:['title','note','target','abi','padding_label','platform']
};
const object=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
function keys(value,valid,path){
 if(!object(value))throw Error('Expected configuration object: '+path);
 for(const key of Object.keys(value))if(!valid.includes(key))throw Error('Unknown setting: '+path+'.'+key);
}
export function validateConfig(mode,config){
 if(mode==='sequence'&&Array.isArray(config)){
  for(const [i,r] of config.entries())keys(r,['from','to','text','role'],'sequence.messages['+i+']');
  return;
 }
 keys(config,allowed[mode],mode);
 if(config.spacing!==undefined&&!['standard','compact'].includes(config.spacing))throw Error('Invalid spacing mode');
 if(mode==='sequence'&&Array.isArray(config.messages))
  for(const [i,r] of config.messages.entries())keys(r,['from','to','text','role'],'sequence.messages['+i+']');
 if(mode==='flow'&&config.column_pairs!==undefined&&!Array.isArray(config.column_pairs))throw Error('column_pairs must be an array');
 if(mode==='flow'&&config.emphasis!==undefined){
  keys(config.emphasis,['nodes','edges'],'flow.emphasis');
  for(const kind of ['nodes','edges'])if(config.emphasis[kind]!==undefined){
   const map=config.emphasis[kind];
   if(!object(map)||Object.values(map).some(c=>!['blue','red'].includes(c)))throw Error('Invalid emphasis: flow.emphasis.'+kind+' (blue or red)');
  }
 }
 if(mode==='hierarchy'){
  if(Array.isArray(config.phases))for(const [i,p] of config.phases.entries())keys(p,['id','name','nodes','column_pairs'],'hierarchy.phases['+i+']');
  function groups(items){
   if(Array.isArray(items))for(const item of items)if(typeof item!=='string'){
    keys(item,['id','title','items'],'hierarchy.group');groups(item.items);
   }
  }
  if(object(config.hierarchy))Object.values(config.hierarchy).forEach(groups);
 }
 if(mode==='memory'&&config.abi!==undefined){
  keys(config.abi,['size','align','fields'],'memory.abi');
  if(Array.isArray(config.abi.fields))for(const [i,f] of config.abi.fields.entries())keys(f,['name','off','size'],'memory.abi.fields['+i+']');
 }
 if(mode==='structure'&&object(config.arrays))for(const [id,a] of Object.entries(config.arrays))keys(a,['type','values'],'structure.arrays.'+id);
}
