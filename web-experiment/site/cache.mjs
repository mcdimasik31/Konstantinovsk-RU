// Session-scoped, memory-only stale-while-revalidate cache.
export function createCache({now=()=>Date.now(),ttl=30000,max=24}={}){
 let generation=0;const entries=new Map(),pending=new Map();
 function clear(){generation++;entries.clear();pending.clear();}
 function peek(key){const e=entries.get(key);return e?{data:e.data,fresh:now()-e.at<ttl}:null;}
 function read(key,loader,{force=false}={}){
  const old=peek(key);if(!force&&old?.fresh)return Promise.resolve(old.data);
  if(pending.has(key))return pending.get(key);
  const started=generation;let task;
  task=Promise.resolve().then(loader).then(data=>{
   if(started!==generation)throw Error('Сеанс изменился');
   entries.delete(key);entries.set(key,{data,at:now()});while(entries.size>max)entries.delete(entries.keys().next().value);return data;
  }).finally(()=>{if(pending.get(key)===task)pending.delete(key);});
  pending.set(key,task);return task;
 }
 return {peek,read,clear};
}
export function createPool(limit=3){
 let active=0;const queue=[];
 function pump(){while(active<limit&&queue.length){const job=queue.shift();active++;Promise.resolve().then(job.work).then(job.resolve,job.reject).finally(()=>{active--;pump();});}}
 return work=>new Promise((resolve,reject)=>{queue.push({work,resolve,reject});pump();});
}
