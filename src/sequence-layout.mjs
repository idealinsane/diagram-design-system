// Only the participant columns move. Events and message roles stay in source order.
export function sequenceLayout(actors,config){
 const {messages,participant_groups:groups}=Array.isArray(config)?{messages:config}:config??{};
 if(!Array.isArray(messages))throw Error('sequence 설정에 메시지 배열이 필요합니다');
 const ids=[...actors.keys()];
 if(groups===false)return {messages,order:ids};
 if(groups!==undefined){
  if(!Array.isArray(groups)||!groups.length||groups.some(g=>!Array.isArray(g)||!g.length)){
   throw Error('participant_groups에는 비어 있지 않은 참여자 ID 배열들을 지정하세요');
  }
  const order=groups.flat();
  if(order.length!==ids.length||new Set(order).size!==ids.length||order.some(id=>!actors.has(id))){
   throw Error('participant_groups에는 선언한 모든 참여자 ID가 한 번씩 필요합니다');
  }
  return {messages,order};
 }
 // A protocol, a name or a request direction alone does not establish ownership.
 const attackers=[],victims=[];
 for(const [id,label] of actors){
  const tag=label.match(/^\[\s*(공격자|피해자|attacker|victim)\s*\]/i)?.[1].toLowerCase();
  if(!tag)return {messages,order:ids};
  if(tag==='공격자'||tag==='attacker')attackers.push(id);
  else victims.push(id);
 }
 return {messages,order:[...attackers,...victims]};
}
