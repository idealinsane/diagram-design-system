const roleStyles=Object.freeze({request:'solid',handoff:'solid',response:'dashed',notice:'dashed'});
export function checkMessageRoles(events,roles){
 const msg=events.filter(e=>e.type==='msg');
 if(msg.length!==roles.length)throw Error('메시지 역할 개수 불일치');
 const checked=[];
 for(const [i,e] of msg.entries()){
  const r=roles[i];
  if(!r||e.from!==r.from||e.to!==r.to||e.text!==r.text||!Object.hasOwn(roleStyles,r.role))throw Error('메시지 역할 지정 불일치: '+e.text);
  const got=e.dashed?'dashed':'solid',expected=roleStyles[r.role];
  if(got!==expected)throw Error(e.from+'→'+e.to+' ‘'+e.text+'’: '+r.role+'은 '+expected+'여야 하지만 '+got+'입니다');
  checked.push({...r,style:got});
 }
 return checked;
}
