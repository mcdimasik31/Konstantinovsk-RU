export function replySwipe(dx:number,dy:number):boolean{return dx>=65&&Math.abs(dx)>Math.abs(dy)*1.6;}
export function horizontalIntent(dx:number,dy:number):boolean{return dx>14&&Math.abs(dx)>Math.abs(dy)*1.6;}
export function nextHeaderHidden(hidden:boolean,y:number,anchor:number):boolean{if(y<=12)return false;const delta=y-anchor;return hidden?delta>=-24:delta>32;}
export function longText(value:string){return value.length>340||value.split('\n').length>6;}
