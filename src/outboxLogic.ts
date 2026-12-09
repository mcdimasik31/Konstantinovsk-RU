export type PendingText={id:string;chat:string;body:string;reply:string|null;created:number;failed?:boolean};
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const outboxLifetime=24*60*60*1000;
export function parseOutbox(raw:string|null):PendingText[]{
 if(!raw)return [];
 const value:unknown=JSON.parse(raw);
 if(!Array.isArray(value)||value.length>20)throw Error('Invalid outbox');
 const ids=new Set<string>();
 for(const x of value){if(!x||!uuid.test(x.id)||!uuid.test(x.chat)||typeof x.body!=='string'||!x.body.trim()||x.body.length>4000||!(x.reply===null||typeof x.reply==='string'&&uuid.test(x.reply))||!Number.isFinite(x.created)||x.failed!==undefined&&typeof x.failed!=='boolean'||ids.has(x.id))throw Error('Invalid outbox');ids.add(x.id);}
 return value as PendingText[];
}
export function eligibleText(items:PendingText[],now:number){return items.find(x=>!x.failed&&now>=x.created&&now-x.created<outboxLifetime);}
export function expireTexts(items:PendingText[],now:number){return items.map(x=>!x.failed&&(now<x.created||now-x.created>=outboxLifetime)?{...x,failed:true}:x);}
export function retryableTextError(error:unknown){const e=error as {code?:string;message?:string;status?:number};return !!e&&(!e.code||['503','502','504','429','57014','PGRST000','PGRST001','PGRST002','PGRST003'].includes(e.code)||typeof e.status==='number'&&(e.status>=500||e.status===429)||/network|fetch failed|timed? out/i.test(e.message||''));}
