export type Format='bold'|'italic'|'underline'|'strike'|'code'|'quote';
const markers:Record<Format,[string,string]>={bold:['**','**'],italic:['*','*'],underline:['__','__'],strike:['~~','~~'],code:['`','`'],quote:['> ','']};
export function formatSelection(body:string,start:number,end:number,format:Format){
 const a=Math.max(0,Math.min(body.length,start)),b=Math.max(a,Math.min(body.length,end)),[left,right]=markers[format];
 const next=body.slice(0,a)+left+body.slice(a,b)+right+body.slice(b);
 return next.length<=4000?{body:next,start:a+left.length,end:b+left.length}:{body,start:a,end:b};
}
export function externalLink(value:string):{url:string;host:string;path:string}|null{
 try{if(value.length>2000||/[\s\u0000-\u001f\u007f]/.test(value))return null;const u=new URL(value);if(!['http:','https:'].includes(u.protocol)||!u.hostname||u.username||u.password)return null;return {url:u.href,host:u.host,path:u.pathname==='/'?'':u.pathname.slice(0,100)};}catch{return null;}
}
export type ChatSpan={text:string;format?:Format;url?:string};
export function chatSpans(body:string):ChatSpan[]{
 const out:ChatSpan[]=[];const re=/https?:\/\/[^\s<>"`]+|\*\*[^*\n]+\*\*|__[^_\n]+__|~~[^~\n]+~~|`[^`\n]+`|\*[^*\n]+\*|^> [^\n]+/gm;
 let last=0;
 for(const m of body.matchAll(re)){const i=m.index??0,v=m[0];if(i>last)out.push({text:body.slice(last,i)});if(/^https?:\/\//i.test(v)){const value=v.replace(/[.,!?;)]+$/,'');const link=externalLink(value);out.push(link?{text:value,url:link.url}:{text:value});if(value.length<v.length)out.push({text:v.slice(value.length)});}else{const found=(Object.entries(markers) as [Format,[string,string]][]).find(([,p])=>v.startsWith(p[0])&&v.endsWith(p[1]));if(found){const [format,[left,right]]=found;out.push({format,text:v.slice(left.length,right.length?-right.length:undefined)});}else out.push({text:v});}last=i+v.length;}
 if(last<body.length)out.push({text:body.slice(last)});return out;
}
