// No account IDs, URLs, text, tokens or persisted telemetry.
export function createMetrics(now=()=>performance.now()){
 const groups=new Map();
 function record(key,ms,ok=true){if(!['request','navigation','image','chat'].includes(key)||!Number.isFinite(ms)||ms<0)return;const g=groups.get(key)||{count:0,errors:0,samples:[]};g.count++;if(!ok)g.errors++;g.samples.push(ms);if(g.samples.length>120)g.samples.shift();groups.set(key,g);}
 function snapshot(){return Object.fromEntries([...groups].map(([key,g])=>{const a=[...g.samples].sort((a,b)=>a-b);return [key,{count:g.count,errors:g.errors,samples:a.length,p50:Math.round(a[Math.floor((a.length-1)*.5)]||0),p95:Math.round(a[Math.ceil((a.length-1)*.95)]||0)}];}));}
 return {record,snapshot,now};
}
export const metrics=createMetrics();
export function createImageCache({now=()=>Date.now(),maxBytes=24*1024*1024,maxItems=48,ttl=30000,dispose=()=>{}}={}){
 const entries=new Map();let bytes=0;
 function remove(k){const v=entries.get(k);if(!v)return;entries.delete(k);bytes-=v.size;dispose(v.url);}
 function get(k){const v=entries.get(k);if(!v)return null;if(now()-v.at>=ttl){remove(k);return null;}entries.delete(k);entries.set(k,v);return v;}
 function set(k,url,size){if(!Number.isFinite(size)||size<=0||size>maxBytes){dispose(url);return false;}remove(k);entries.set(k,{url,size,at:now()});bytes+=size;while(bytes>maxBytes||entries.size>maxItems)remove(entries.keys().next().value);return true;}
 function clear(){for(const k of [...entries.keys()])remove(k);}
 return {get,set,clear,stats:()=>({bytes,entries:entries.size,maxBytes})};
}
export function pollDelay(base,failures){return Math.min(60000,base*Math.pow(2,Math.min(4,Math.max(0,failures))));}
export function messageContentKey(r){const {read_by,...rest}=r;return JSON.stringify(rest);}
