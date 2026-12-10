// Shared dimensions in density-independent pixels. Keep controls accessible at large font sizes.
export const ui={gap:8,sectionGap:12,cardPadding:16,cardRadius:28,buttonRadius:20,buttonHeight:48,iconButton:44,iconRadius:17,icon:22,buttonIcon:18,body:15,bodyLine:22,caption:12,title:21,sheetRadius:32,sheetMaxWidth:600} as const;
export function rowColumns(width:number,fontScale:number,count:number){
 const n=Math.max(1,Math.min(3,Math.floor(count)||1));
 const scale=Math.max(1,Number.isFinite(fontScale)?fontScale:1);
 const available=Number.isFinite(width)?Math.max(0,width):0;
 return Math.min(n,Math.max(1,Math.floor((available+ui.gap)/(104*scale+ui.gap))));
}
export function sheetMetrics(width:number,height:number,top:number,bottom:number){
 const w=Number.isFinite(width)?Math.max(0,width):0,h=Number.isFinite(height)?Math.max(0,height):0;
 const safe=Math.max(0,top||0)+Math.max(0,bottom||0);
 return {width:Math.min(w,ui.sheetMaxWidth),maxHeight:Math.max(0,h-safe-12)};
}
export function squirclePath(width:number,height:number,radius:number,topOnly=false,inset=0){
 if(!Number.isFinite(width)||!Number.isFinite(height)||width<=0||height<=0)return '';
 const i=Math.max(0,Math.min(Number.isFinite(inset)?inset:0,width/2,height/2)),x=i,y=i,w=width-i,h=height-i;
 const r=Math.max(0,Math.min((Number.isFinite(radius)?radius:22)-i,(w-x)/2,(h-y)/2)),k=r*.72;
 return topOnly?`M ${x+r} ${y} H ${w-r} C ${w-r+k} ${y} ${w} ${y+r-k} ${w} ${y+r} V ${h} H ${x} V ${y+r} C ${x} ${y+r-k} ${x+r-k} ${y} ${x+r} ${y} Z`:`M ${x+r} ${y} H ${w-r} C ${w-r+k} ${y} ${w} ${y+r-k} ${w} ${y+r} V ${h-r} C ${w} ${h-r+k} ${w-r+k} ${h} ${w-r} ${h} H ${x+r} C ${x+r-k} ${h} ${x} ${h-r+k} ${x} ${h-r} V ${y+r} C ${x} ${y+r-k} ${x+r-k} ${y} ${x+r} ${y} Z`;
}
