// Native, grouped primitives: no bitmap dependencies, external icon packs or SVG overlays.
// Only the explicit focus class uses the accent pair. Structural details stay neutral.
export const ink='#222222', blue='#1864ab', paper='#ffffff', pale='#e7f5ff', gray='#505050', secondary='#545454';
const base={roughness:0,fillStyle:'solid',roundness:null,strokeColor:ink,strokeWidth:2.45,backgroundColor:paper};
export function glyph(pool,id,kind,cx,cy,groups,s=1){
 let part=0;
 function put(type,o){pool.push({...base,id:`mark-${id}-${++part}`,type,groupIds:groups,strokeWidth:2.45*s,...o});}
 const box=(x,y,w,h,fill=paper,r=3,stroke=ink,sw=2.45)=>put('rectangle',{x:cx+x*s,y:cy+y*s,width:w*s,height:h*s,backgroundColor:fill,strokeColor:stroke,strokeWidth:sw*s,roundness:r?{type:3,value:r*s}:null});
 const oval=(x,y,rx,ry,fill=paper,stroke=ink,sw=2.45)=>put('ellipse',{x:cx+(x-rx)*s,y:cy+(y-ry)*s,width:rx*2*s,height:ry*2*s,backgroundColor:fill,strokeColor:stroke,strokeWidth:sw*s});
 const path=(pts,col=ink,sw=2.45)=>{const [x,y]=pts[0];put('line',{x:cx+x*s,y:cy+y*s,points:pts.map(([a,b])=>[(a-x)*s,(b-y)*s]),strokeColor:col,strokeWidth:sw*s,backgroundColor:'transparent'});};
 function rack(y){box(-29,y,58,20,paper,4);box(-22,y+8,4,4,ink,1,ink,1);path([[-12,y+10],[3,y+10]],ink,2.1);path([[18,y+8],[18,y+12]],ink,2);path([[22,y+8],[22,y+12]],ink,2);}
 if(kind==='server'){rack(-23);rack(3);}
 if(kind==='mail'){
  rack(-23);rack(3);box(-2,3,35,25,paper,3,ink,2.35);
  path([[-1,5],[15.5,17],[32,5]],ink,2.2);
 }
 if(kind==='operator'){
  oval(0,-18,10,11);path([[-24,10],[-23,2],[-20,-2],[-14,-5],[-9,-5],[-4,0],[4,0],[9,-5],[14,-5],[20,-2],[23,2],[24,10]]);
  box(-22,5,44,24,paper,3);path([[-28,29],[28,29]],ink,2.8);oval(0,17,2,2,ink,ink,1);
 }
 if(kind==='workstation'){box(-30,-23,60,40,paper,4);path([[-29,8],[29,8]]);path([[0,17],[0,27]]);path([[-13,27],[13,27]]);}
 if(kind==='internet'){
  oval(0,0,27,27);oval(0,0,12,27,'transparent',ink,2.1);
  path([[-24,-10],[24,-10]],ink,2.1);path([[-24,10],[24,10]],ink,2.1);
 }
}
