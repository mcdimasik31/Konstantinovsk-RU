export type MediaMode='auto'|'wifi'|'manual';
export function validMediaMode(value:unknown):value is MediaMode{return value==='auto'||value==='wifi'||value==='manual';}
export function autoMediaAllowed(mode:MediaMode,offline:boolean,network:string,ready=true){return ready&&!offline&&(mode==='auto'||mode==='wifi'&&(network==='wifi'||network==='ethernet'));}
export function staleTemporaryFile(name:string,modified:number|null,now=Date.now()){
 return /^(?:kr-city-[0-9a-f-]{36}\.jpg|konsta-update-\d{1,5}\.\d{1,5}\.\d{1,5}\.apk|kr-export-\d+\.json|chat-[0-9a-f-]{36}\.pdf|forward-[0-9a-f-]{36}-\d+)$/.test(name)&&typeof modified==='number'&&Number.isFinite(modified)&&modified>0&&now-modified>86400000;
}

export type LinkLimit=60|120|240;
export function validLinkLimit(value:unknown):value is LinkLimit{return value===60||value===120||value===240;}
export function trimMap<K,V>(map:Map<K,V>,limit:number){while(map.size>limit){const first=map.keys().next();if(first.done)break;map.delete(first.value);}}
