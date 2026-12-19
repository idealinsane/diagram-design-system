export function parseSequence(source){
 const lines=source.trim().split(/\n/).map(s=>s.trim()).filter(Boolean);
 if(lines.shift()!=='sequenceDiagram')throw Error('sequenceDiagram만 지원합니다');
 const actors=new Map(),events=[],blocks=[];let open=null;
 for(const [i,line] of lines.entries()){
  let m;
  if(m=line.match(/^participant\s+(\w+)\s+as\s+(.+)$/)){
   if(events.length||actors.has(m[1]))throw Error('참가자 선언 위치 또는 중복: '+m[1]);actors.set(m[1],m[2]);
  }else if(m=line.match(/^(\w+)\s*(-->>|->>)\s*(\w+)\s*:\s*(.+)$/)){
   if(!actors.has(m[1])||!actors.has(m[3])||m[1]===m[3])throw Error('지원하지 않는 참여자 연결: '+line);
   events.push({type:'msg',from:m[1],to:m[3],dashed:m[2]==='-->>',text:m[4]});
  }else if(m=line.match(/^alt\s+(.+)$/)){
   if(open)throw Error('중첩 alt는 이번 버전에서 미지원');open={start:events.length,branches:0};events.push({type:'alt',text:m[1]});
  }else if(m=line.match(/^else\s+(.+)$/)){
   if(!open||open.branches)throw Error('else 위치가 잘못됨');open.branches++;events.push({type:'else',text:m[1]});
  }else if(line==='end'){if(!open)throw Error('닫을 분기가 없습니다');blocks.push({...open,end:events.length});open=null;events.push({type:'end'});}
  else throw Error('지원하지 않는 문법, 줄 '+(i+2)+': '+line);
 }
 if(open)throw Error('분기가 end로 닫히지 않았습니다');
 if(!actors.size||!events.some(e=>e.type==='msg'))throw Error('빈 도식');
 return {actors,events,blocks};
}
