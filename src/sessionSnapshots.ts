import {supabase} from './backend';
// Only authorized in-memory snapshots, scoped to the current account and bounded by TTL.
type Entry={value:unknown;until:number};
const snapshots=new Map<string,Entry>(),pending=new Map<string,Promise<unknown>>();
let owner:string|null=null,epoch=0;
supabase?.auth.onAuthStateChange((_event,session)=>{const uid=session?.user.id??null;if(uid!==owner){owner=uid;epoch++;snapshots.clear();pending.clear();}});
export function readSnapshot<T>(uid:string,key:string):T|undefined{
 if(owner!==uid)return undefined;const entry=snapshots.get(key);if(!entry)return undefined;if(entry.until<=Date.now()){snapshots.delete(key);return undefined;}return entry.value as T;
}
export function clearSnapshot(uid:string,key:string){if(owner===uid)snapshots.delete(key);}
export async function freshSnapshot<T>(uid:string,key:string,load:()=>Promise<T>,ttl=30000):Promise<T>{
 if(owner!==uid)throw Error('account changed');const token=epoch,existing=pending.get(key);if(existing)return existing as Promise<T>;
 const task=(async()=>{try{const value=await load();if(token!==epoch||owner!==uid)throw Error('account changed');snapshots.set(key,{value,until:Date.now()+Math.min(30000,Math.max(0,ttl))});while(snapshots.size>16){const first=snapshots.keys().next().value;if(first===undefined)break;snapshots.delete(first);}return value;}catch(e){if(token===epoch&&snapshots.get(key)?.until!==undefined&&snapshots.get(key)!.until<=Date.now())snapshots.delete(key);throw e;}})();
 pending.set(key,task);try{return await task;}finally{if(pending.get(key)===task)pending.delete(key);}
}
