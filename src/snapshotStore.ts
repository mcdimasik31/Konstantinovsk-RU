// In-memory, account-scoped cache. Clearing a key also invalidates requests already in flight.
type Entry={value:unknown;until:number};
export function createSnapshotStore(now:()=>number=Date.now,maxEntries=16){
 const entries=new Map<string,Entry>(),pending=new Map<string,Promise<unknown>>();
 let owner:string|null=null,epoch=0;
 function setOwner(uid:string|null){if(uid===owner)return;owner=uid;epoch++;entries.clear();pending.clear();}
 function read<T>(uid:string,key:string):T|undefined{
  if(owner!==uid)return undefined;const entry=entries.get(key);if(!entry)return undefined;
  if(entry.until<=now()){entries.delete(key);return undefined;}
  entries.delete(key);entries.set(key,entry);return entry.value as T;
 }
 function clear(uid:string,key:string){if(owner===uid){entries.delete(key);pending.delete(key);}}
 function fresh<T>(uid:string,key:string,load:()=>Promise<T>,ttl=30000):Promise<T>{
  if(owner!==uid)return Promise.reject(Error('account changed'));
  const existing=pending.get(key);if(existing)return existing as Promise<T>;
  const token=epoch;
  const task:Promise<T>=Promise.resolve().then(load).then(value=>{
   if(token!==epoch||owner!==uid||pending.get(key)!==task)throw Error('snapshot invalidated');
   const time=now();for(const [k,v] of entries)if(v.until<=time)entries.delete(k);
   entries.delete(key);entries.set(key,{value,until:time+Math.min(30000,Math.max(0,ttl))});
   while(entries.size>maxEntries){const first=entries.keys().next().value;if(first===undefined)break;entries.delete(first);}
   return value;
  }).finally(()=>{if(pending.get(key)===task)pending.delete(key);});
  pending.set(key,task);return task;
 }
 return {setOwner,read,clear,fresh};
}
