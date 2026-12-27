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
 // Map iteration keeps both group order and member order stable. Only the
 // comparison key is normalized; the original labels stay on the diagram.
 const byGroup=new Map();
 for(const [id,label] of actors){
  const tag=label.match(/^\[([^\[\]]+)\]/u)?.[1].trim();
  if(!tag)return {messages,order:ids};
  const key=tag.normalize('NFC').toLowerCase();
  if(!byGroup.has(key))byGroup.set(key,[]);
  byGroup.get(key).push(id);
 }
 return {messages,order:[...byGroup.values()].flat()};
}
