// Bounded batching: only callers sharing the same authorization generation and bucket can join a batch.
export function createBatchQueue(load:(group:string,keys:string[])=>Promise<Record<string,string>>,delay=12,maxBatch=100,maxConcurrent=3){
 type Batch={group:string;keys:Map<string,((value:string)=>void)[]>};
 const waiting=new Map<string,Batch>(),ready:Batch[]=[];
 let timer:ReturnType<typeof setTimeout>|null=null,running=0;
 const drain=()=>{while(running<maxConcurrent&&ready.length){const batch=ready.shift()!;running++;void Promise.resolve().then(()=>load(batch.group,Array.from(batch.keys.keys()))).catch(()=>({} as Record<string,string>)).then(rows=>{for(const [key,callbacks] of batch.keys)for(const cb of callbacks)cb(rows[key]||'');}).finally(()=>{running--;drain();});}};
 const flush=()=>{timer=null;for(const batch of waiting.values()){let part:Batch={group:batch.group,keys:new Map()};for(const [key,callbacks] of batch.keys){if(part.keys.size>=maxBatch){ready.push(part);part={group:batch.group,keys:new Map()};}part.keys.set(key,callbacks);}if(part.keys.size)ready.push(part);}waiting.clear();drain();};
 const enqueue=(group:string,key:string)=>new Promise<string>(resolve=>{let batch=waiting.get(group);if(!batch){batch={group,keys:new Map()};waiting.set(group,batch);}const callbacks=batch.keys.get(key)||[];callbacks.push(resolve);batch.keys.set(key,callbacks);if(timer===null)timer=setTimeout(flush,delay);});
 const clear=()=>{if(timer!==null)clearTimeout(timer);timer=null;for(const batch of [...waiting.values(),...ready])for(const callbacks of batch.keys.values())for(const cb of callbacks)cb('');waiting.clear();ready.length=0;};
 return {enqueue,clear};
}
export function chatPollDelay(connected:boolean,open:boolean){return connected?(open?12000:30000):(open?4000:10000);}
export function createForegroundPoll(run:()=>void,delay:()=>number,allowed:()=>boolean){
 let timer:ReturnType<typeof setTimeout>|null=null,stopped=true;
 const pause=()=>{stopped=true;if(timer!==null)clearTimeout(timer);timer=null;};
 const schedule=()=>{if(stopped||!allowed()||timer!==null)return;timer=setTimeout(()=>{timer=null;if(stopped||!allowed())return;try{run();}finally{schedule();}},delay());};
 const resume=()=>{pause();stopped=false;schedule();};
 return {pause,resume};
}
export function recentPrefetch(urls:string[],known:Map<string,number>,now:number,ttl=30000,max=64){
 for(const [key,until] of known)if(until<=now)known.delete(key);
 const missing=Array.from(new Set(urls.filter(Boolean))).filter(url=>!known.has(url)).slice(0,8);
 for(const url of missing){known.set(url,now+ttl);while(known.size>max){const first=known.keys().next().value;if(first===undefined)break;known.delete(first);}}
 return missing;
}
