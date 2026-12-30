// Keep the visible type explicit. A branch or a question mark alone does
// not turn a process into a decision.
export const DECISION_WIDTH=200, DECISION_HEIGHT=120;
export const isDiamond=b=>b?.type==='diamond'||b?.shape==='diamond';
export const isNodeShape=b=>b?.type==='rectangle'||isDiamond(b);

export function validateDecisionBranches(ids,edges){
 for(const id of ids){
  const outgoing=edges.filter(e=>e.from===id);
  if(edges.some(e=>(e.from===id||e.to===id)&&e.directed===false)||
     outgoing.length<2||outgoing.some(e=>!e.label?.trim())||
     new Set(outgoing.map(e=>e.label.trim())).size!==outgoing.length)
   throw Error('Decision requires two or more distinct labelled directed outcomes: '+id);
 }
}
export function shapePort(box,side,offset=0){
 const x=box.x+box.width/2,y=box.y+box.height/2,hw=box.width/2,hh=box.height/2;
 const d=isDiamond(box),dx=d?hw*(1-Math.abs(offset)/hh):hw,dy=d?hh*(1-Math.abs(offset)/hw):hh;
 if(side==='left')return [x-dx,y+offset];
 if(side==='right')return [x+dx,y+offset];
 if(side==='top')return [x+offset,y-dy];
 if(side==='bottom')return [x+offset,y+dy];
 throw Error('Unknown port side: '+side);
}
export function diamondPort(point,box,epsilon,adjacent){
 const [x,y]=point,cx=box.x+box.width/2,cy=box.y+box.height/2,hw=box.width/2,hh=box.height/2;
 const dx=x-cx,dy=y-cy;
 const sides=adjacent?(adjacent[0]===x?
  [adjacent[1]<y?'top':'bottom']:[adjacent[0]<x?'left':'right']):['top','bottom','left','right'];
 for(const side of sides){
  const vertical=side==='top'||side==='bottom',offset=vertical?dx:dy,half=vertical?hw:hh;
  if(Math.abs(offset)>half+epsilon)continue;
  const expected=shapePort(box,side,offset);
  const dist=vertical?Math.abs(expected[1]-y):Math.abs(expected[0]-x);
  if(dist<=epsilon+1e-7)return {side,dist,coord:vertical?x:y,mid:vertical?cx:cy,low:(vertical?cx:cy)-half,high:(vertical?cx:cy)+half,offset};
 }
 throw Error('접점이 마름모 테두리에 없음: '+box.id);
}
export function diamondLabelFits(text,box,pad=3){
 if(!isDiamond(box))return true;
 const cx=box.x+box.width/2,cy=box.y+box.height/2;
 const dx=Math.max(Math.abs(text.x-cx),Math.abs(text.x+text.width-cx))+pad;
 const dy=Math.max(Math.abs(text.y-cy),Math.abs(text.y+text.height-cy))+pad;
 return dx/(box.width/2)+dy/(box.height/2)<=1+1e-6;
}
// An orthogonal segment cannot pass through the *interior* of a bound
// endpoint's diamond. A rectangle bounding box is deliberately conservative
// for unrelated obstacles and labels.
export function diamondInteriorHit(path,box,pad=0.01){
 const cx=box.x+box.width/2,cy=box.y+box.height/2,hw=box.width/2-pad,hh=box.height/2-pad;
 return path.slice(1).some(([x,y],i)=>{
  const [a,b]=path[i];
  if(x===a){
   const k=1-Math.abs(x-cx)/hw;if(k<=0)return false;
   return Math.min(y,b)<cy+hh*k&&Math.max(y,b)>cy-hh*k;
  }
  if(y===b){
   const k=1-Math.abs(y-cy)/hh;if(k<=0)return false;
   return Math.min(x,a)<cx+hw*k&&Math.max(x,a)>cx-hw*k;
  }
  return true;
 });
}
// Legacy flow/hierarchy first choose sides using their existing rectangular
// grid. Project only the bound endpoint along its outgoing orthogonal ray.
export function projectDiamondEnds(path,start,end){
 const out=path.map(p=>[...p]);
 for(const [n,idx,near] of [[start,0,1],[end,out.length-1,out.length-2]]){
  if(!isDiamond(n))continue;
  const [x,y]=out[idx], [u,v]=out[near],cx=n.x+n.width/2,cy=n.y+n.height/2;
  const side=x===u?(v<y?'top':'bottom'):(u<x?'left':'right');
  out[idx]=shapePort(n,side,side==='top'||side==='bottom'?x-cx:y-cy);
 }
 return out;
}
