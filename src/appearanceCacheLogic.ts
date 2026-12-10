export type ChatAppearance={id:string;background:string;data_saver:boolean};
const backgrounds=new Set(['default','graphite','midnight','forest','plum']);
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function cleanAppearance(rows:unknown):ChatAppearance[]{
 if(!Array.isArray(rows))return [];const result=new Map<string,ChatAppearance>();
 for(const x of rows.slice(0,100)){if(!x||typeof x.id!=='string'||!uuid.test(x.id)||!backgrounds.has(x.background)||typeof x.data_saver!=='boolean')continue;result.set(x.id,{id:x.id,background:x.background,data_saver:x.data_saver});}
 return [...result.values()].sort((a,b)=>a.id.localeCompare(b.id));
}
export function readAppearance(raw:string|null,uid:string,now=Date.now()):ChatAppearance[]{
 try{const x=JSON.parse(raw||'null');if(!x||x.uid!==uid||typeof x.saved!=='number'||!Number.isFinite(x.saved)||now<x.saved||now-x.saved>86400000)return [];return cleanAppearance(x.rows);}catch{return [];}
}
