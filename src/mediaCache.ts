import {AppState} from 'react-native';
import {Image} from 'expo-image';
import {supabase} from './backend';
// Only short-lived, authorized URLs and in-memory bitmaps. Never persist credentials or private photos.
type Cached={url:string;until:number};
const cache=new Map<string,Cached>(),pending=new Map<string,Promise<string>>();
let owner:string|null|undefined,epoch=0;
function prune(){const now=Date.now();for(const [k,v] of cache)if(v.until<=now)cache.delete(k);}
AppState.addEventListener('change',state=>{if(state==='active')prune();});
function reset(uid:string|null){if(owner===uid)return;owner=uid;epoch++;cache.clear();pending.clear();void Image.clearMemoryCache().catch(()=>{});}
supabase?.auth.onAuthStateChange((_event,session)=>reset(session?.user.id??null));
const key=(bucket:string,path:string)=>bucket+'\n'+path;
export async function mediaUrls(bucket:string,paths:string[],force=false):Promise<Record<string,string>>{
 if(!supabase||!paths.length)return {};
 const client=supabase,session=await client.auth.getSession(),uid=session.data.session?.user.id;
 if(!uid)return {};
 if(owner===undefined)reset(uid);
 if(owner!==uid)return {};
 const token=epoch,unique=Array.from(new Set(paths.filter(Boolean))).slice(0,100),now=Date.now();
 prune();
 const missing=unique.filter(p=>!pending.has(key(bucket,p))&&(force||!((cache.get(key(bucket,p))?.until??0)>now)));
 if(missing.length){
 const promise=(async()=>{try{const {data,error}=await client.storage.from(bucket).createSignedUrls(missing,60);if(error||token!==epoch)return {} as Record<string,string>;
 return Object.fromEntries((data||[]).filter(v=>v.path&&!v.error&&v.signedUrl).map(v=>[v.path!,v.signedUrl!])) as Record<string,string>;
 }catch{return {} as Record<string,string>;}})();
 for(const p of missing){const k=key(bucket,p);const next=promise.then(rows=>{const url=rows[p]||'';if(token!==epoch)return '';if(url){cache.set(k,{url,until:now+35000});while(cache.size>240){const first=cache.keys().next().value;if(first===undefined)break;cache.delete(first);}}else cache.delete(k);return url;});pending.set(k,next);void next.finally(()=>{if(pending.get(k)===next)pending.delete(k);});}
 }
 const rows=await Promise.all(unique.map(async p=>[p,await (pending.get(key(bucket,p))??Promise.resolve(cache.get(key(bucket,p))?.url||''))] as const));
 return token===epoch?Object.fromEntries(rows):{};
}
export async function mediaUrl(bucket:string,path:string,force=false){return (await mediaUrls(bucket,[path],force))[path]||'';}
export async function warmImages(bucket:string,paths:string[]){
 const token=epoch,rows=await mediaUrls(bucket,paths.slice(0,20));
 if(token!==epoch)return;
 const urls=paths.slice(0,8).map(p=>rows[p]).filter(Boolean);
 if(urls.length)await Image.prefetch(urls,{cachePolicy:'memory'}).catch(()=>false);
}
