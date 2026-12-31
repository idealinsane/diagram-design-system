import {renderFlow} from './flow.js';
import {judgmentStatusLabels} from './judgment-labels.mjs';

const ID=/^\w+$/;
const oneLine=(s,max=120)=>typeof s==='string'&&s.trim().length>0&&s.length<=max&&!/[\r\n"]/u.test(s);

function fail(message){throw Error(message);}
function validate(model){
 if(!model||typeof model!=='object'||Array.isArray(model))fail('judgment 입력은 JSON 객체여야 합니다.');
 if(!Array.isArray(model.steps)||model.steps.length<2||model.steps.length>6)fail('steps는 2~6개여야 합니다.');
 const ids=new Set();
 for(const [i,s] of model.steps.entries()){
  if(!s||typeof s!=='object'||!ID.test(s.id??''))fail('step id는 영문자·숫자·밑줄만 쓴 식별자여야 합니다.');
  if(ids.has(s.id))fail('중복된 step id: '+s.id);
  if(!oneLine(s.label,110))fail('step label이 비었거나 너무 길거나 줄바꿈·따옴표를 포함합니다: '+s.id);
  if(!['evidence','inference','answer'].includes(s.role))fail('step role은 evidence, inference, answer 중 하나여야 합니다: '+s.id);
  if(i>0&&s.relation!==undefined&&!oneLine(s.relation,40))fail('연결 라벨이 올바르지 않습니다: '+s.id);
  ids.add(s.id);
 }
 const last=model.steps.at(-1);
 if(last.role!=='answer')fail('마지막 step이 대표 답(answer)이어야 합니다.');
 if(model.steps.slice(0,-1).some(s=>s.role==='answer'))fail('대표 답은 마지막 step 하나만 허용합니다.');
 if(!model.steps.slice(0,-1).some(s=>s.role==='evidence'))fail('대표 답 앞에 evidence step이 필요합니다.');
 if(!['none','blue','red',undefined].includes(model.emphasis))fail('emphasis는 blue, red, none 중 하나여야 합니다.');
 const alternatives=model.alternatives??[];
 if(!Array.isArray(alternatives)||alternatives.length>6)fail('alternatives는 0~6개여야 합니다.');
 for(const a of alternatives){
  if(!a||typeof a!=='object'||!ID.test(a.id??''))fail('alternative id는 영문자·숫자·밑줄만 쓴 식별자여야 합니다.');
  if(ids.has(a.id))fail('중복된 ID: '+a.id);
  if(!ids.has(a.from))fail('alternative.from은 기존 step id여야 합니다: '+a.from);
  if(!oneLine(a.label,100))fail('alternative label이 올바르지 않습니다: '+a.id);
  if(a.status!==undefined&&!Object.hasOwn(judgmentStatusLabels,a.status))fail('alternative status는 rejected, held, unverified, alternative 중 하나여야 합니다: '+a.id);
  if(a.relation!==undefined&&!oneLine(a.relation,40))fail('alternative 연결 라벨이 올바르지 않습니다: '+a.id);
  ids.add(a.id);
 }
 return {steps:model.steps,alternatives,emphasis:model.emphasis??'none'};
}

export const renderJudgment=async(source)=>{
 let model;
 try{model=JSON.parse(source);}catch{fail('judgment 입력은 유효한 JSON이어야 합니다.');}
 const m=validate(model);
 const lines=['flowchart LR'];
 for(const s of m.steps)lines.push(`${s.id}["${s.label}"]`);
 for(const a of m.alternatives){
  const label=[judgmentStatusLabels[a.status],a.label].filter(Boolean).join(' · ');
  lines.push(`${a.id}["${label}"]`);
 }
 for(const [i,s] of m.steps.entries())if(i){
  if(s.relation)lines.push(`${m.steps[i-1].id} -->|${s.relation}| ${s.id}`);
  else lines.push(`${m.steps[i-1].id} --> ${s.id}`);
 }
 for(const a of m.alternatives){
  if(a.relation)lines.push(`${a.from} -->|${a.relation}| ${a.id}`);
  else lines.push(`${a.from} --> ${a.id}`);
 }
 const answer=m.steps.at(-1),config={main:m.steps.map(s=>s.id)};
 if(m.emphasis!=='none')config.emphasis={nodes:{[answer.id]:m.emphasis}};
 const result=await renderFlow(lines.join('\n'),config);
 return {...result,report:{...result.report,mode:'judgment',answer:answer.id,evidence:m.steps.filter(s=>s.role==='evidence').map(s=>s.id),alternatives:m.alternatives.map(a=>a.id)}};
};
