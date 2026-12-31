// Native Excalidraw open-arrow head: max 25 scene units; native mask: 5.
// The extra unit covers stroke, and 10 units leave a readable shaft.
export const LABEL_HEAD=25,LABEL_PAD=6,LABEL_SHAFT=10;
export function labelRunGap(extent,directed=true){
 if(!Number.isFinite(extent)||extent<0)throw Error('Invalid label extent');
 return Math.ceil(extent)+2*(LABEL_PAD+LABEL_SHAFT+(directed?LABEL_HEAD:0))+1;
}
// Native arrow labels wrap at max(0.7*width, 11*fontSize).
export function nativeLabelWidth(width,fontSize){
 return width>11*fontSize?Math.ceil(width/.7)+2:0;
}
export function horizontalLabelGap(width,fontSize,directed=true){
 return Math.max(labelRunGap(width,directed),nativeLabelWidth(width,fontSize));
}
