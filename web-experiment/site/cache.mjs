// Session-scoped LRU with bounded entries, duplicate request coalescing and invalidation.
export function createCache({now=()=>Date.now(),ttl=30000,max=24}={}){
 let generation=0,hits=0,misses=0,joined=0;const entries=new Map(),pending=new Map();
 function clear(){generation++;entries.clear();pending.clear();}
 function peek(key){const e=entries.get(key);if(!e)return null;entries.delete(key);entries.set(key,e);return {data:e.data,fresh:now()-e.at<ttl};}
 function read(key,loader,{force=false}={}){
  const old=peek(key);if(!force&&old?.fresh){hits++;return Promise.resolve(old.data);}
  if(pending.has(key)){joined++;return pending.get(key);}
  misses++;const started=generation;let task;
  task=Promise.resolve().then(loader).then(data=>{
   if(started!==generation)throw Error('Сеанс изменился');
   entries.delete(key);entries.set(key,{data,at:now()});while(entries.size>max)entries.delete(entries.keys().next().value);return data;
  }).finally(()=>{if(pending.get(key)===task)pending.delete(key);});
  pending.set(key,task);return task;
 }
 return {peek,read,clear,stats:()=>({entries:entries.size,hits,misses,joined,pending:pending.size})};
}
export function createPool(limit=3){
 let active=0,peak=0;const queue=[];
 function pump(){while(active<limit&&queue.length){const job=queue.shift();active++;peak=Math.max(peak,active);Promise.resolve().then(job.work).then(job.resolve,job.reject).finally(()=>{active--;pump();});}}
 const run=(work,{priority=0}={})=>new Promise((resolve,reject)=>{const job={work,resolve,reject,priority};const i=queue.findIndex(x=>x.priority<priority);if(i<0)queue.push(job);else queue.splice(i,0,job);pump();});
 run.stats=()=>({active,queued:queue.length,peak});return run;
}
