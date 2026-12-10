import {AppState} from 'react-native';
import {Image} from 'expo-image';
import {supabase} from './backend';
import {recordMediaBatch,recordMediaHits,recordPrefetch} from './performanceStats';
import {createBatchQueue,recentPrefetch,createPrefetchBudget,signedCacheDeadline} from './performanceLogic';
import {trimMap} from './mediaPolicyLogic';
import {mayAutoLoad,useMediaSettings} from './mediaSettings';
import {useNetworkStore} from './networkStore';
// Only short-lived, authorized URLs and in-memory bitmaps. Never persist credentials or private photos.
type Cached={url:string;until:number};
const cache=new Map<string,Cached>(),pending=new Map<string,Promise<string>>();
let owner:string|null|undefined,epoch=0;
const prefetched=new Map<string,number>(),prefetchBudget=createPrefetchBudget(2);
let sessionCheck:ReturnType<NonNullable<typeof supabase>['auth']['getSession']>|null=null;
function currentSession(){if(!supabase)return null;if(!sessionCheck){const task=supabase.auth.getSession();sessionCheck=task;void task.then(()=>{if(sessionCheck===task)sessionCheck=null;},()=>{if(sessionCheck===task)sessionCheck=null;});}return sessionCheck;}
useMediaSettings.subscribe((state,previous)=>{if(state.limit!==previous.limit)trimMap(cache,state.limit);});
const signing=createBatchQueue(async(group,paths)=>{const index=group.indexOf('\n'),token=Number(group.slice(0,index)),bucket=group.slice(index+1);if(token!==epoch||!owner||!supabase||useNetworkStore.getState().offline)return {};recordMediaBatch(paths.length);const {data,error}=await supabase.storage.from(bucket).createSignedUrls(paths,60);if(error||token!==epoch)return {};return Object.fromEntries((data||[]).filter(v=>v.path&&!v.error&&v.signedUrl).map(v=>[v.path!,v.signedUrl!]));});
function prune(){const now=Date.now();for(const [k,v] of cache)if(v.until<=now)cache.delete(k);}
AppState.addEventListener('change',state=>{if(state==='active')prune();});
function reset(uid:string|null){if(owner===uid)return;owner=uid;epoch++;sessionCheck=null;cache.clear();pending.clear();prefetched.clear();signing.clear();void Image.clearMemoryCache().catch(()=>{});}
supabase?.auth.onAuthStateChange((_event,session)=>reset(session?.user.id??null));
const key=(bucket:string,path:string)=>bucket+'\n'+path;
export async function mediaUrls(bucket:string,paths:string[],force=false):Promise<Record<string,string>>{
 if(!supabase||!paths.length)return {};
 const before=epoch,check=currentSession();if(!check)return {};const session=await check,uid=session.data.session?.user.id;
 if(!uid||before!==epoch&&owner!==uid)return {};
 if(owner===undefined)reset(uid);
 if(owner!==uid)return {};
 const token=epoch,unique=Array.from(new Set(paths.filter(Boolean))).slice(0,100),now=Date.now();
 prune();
 const missing=unique.filter(p=>!pending.has(key(bucket,p))&&(force||!((cache.get(key(bucket,p))?.until??0)>now)));
 recordMediaHits(unique.filter(p=>!force&&(cache.get(key(bucket,p))?.until??0)>now).length);
 if(missing.length&&!useNetworkStore.getState().offline){
 for(const p of missing){const k=key(bucket,p),requestedAt=Date.now();const next=signing.enqueue(token+'\n'+bucket,p).then(url=>{if(token!==epoch)return '';const at=Date.now(),until=signedCacheDeadline(requestedAt,at);if(url&&until>at){cache.set(k,{url,until});trimMap(cache,useMediaSettings.getState().limit);return url;}cache.delete(k);return '';});pending.set(k,next);void next.finally(()=>{if(pending.get(k)===next)pending.delete(k);});}
 }
 for(const p of unique){const k=key(bucket,p),v=cache.get(k);if(v){cache.delete(k);cache.set(k,v);}}
 const rows=await Promise.all(unique.map(async p=>[p,await (pending.get(key(bucket,p))??Promise.resolve(cache.get(key(bucket,p))?.url||''))] as const));
 return token===epoch?Object.fromEntries(rows):{};
}
export async function mediaUrl(bucket:string,path:string,force=false){return (await mediaUrls(bucket,[path],force))[path]||'';}
export async function warmImages(bucket:string,paths:string[]){
 if(AppState.currentState!=='active'||useNetworkStore.getState().offline||(!['kr-profile-media','kr-community-media'].includes(bucket)&&!mayAutoLoad()))return;
 const token=epoch,unique=Array.from(new Set(paths.filter(Boolean))).slice(0,8),rows=await mediaUrls(bucket,unique);
 if(token!==epoch||AppState.currentState!=='active'||useNetworkStore.getState().offline)return;
 const release=prefetchBudget.tryAcquire();if(!release)return;
 try{const urls=recentPrefetch(unique.map(p=>rows[p]),prefetched,Date.now());
 if(urls.length){recordPrefetch(urls.length);const ok=await Image.prefetch(urls,{cachePolicy:'memory'}).catch(()=>false);if(token!==epoch)void Image.clearMemoryCache().catch(()=>{});else if(!ok)for(const url of urls)prefetched.delete(url);}}finally{release();}
}

// Batch avatars mounted together into one Storage request; never carry a queued request across accounts.
type AvatarBatch={token:number;paths:Map<string,((url:string)=>void)[]>};
let avatars:AvatarBatch|null=null;
export function queuedAvatar(path:string):Promise<string>{
 if(!owner)return Promise.resolve('');
 const token=epoch;
 if(!avatars||avatars.token!==token){
  const batch:AvatarBatch={token,paths:new Map()};avatars=batch;
  setTimeout(()=>{if(avatars===batch)avatars=null;
   const finish=(rows:Record<string,string>)=>{for(const [p,callbacks] of batch.paths)for(const cb of callbacks)cb(batch.token===epoch?rows[p]||'':'');};
   if(batch.token!==epoch){finish({});return;}
   const paths=Array.from(batch.paths.keys());
   void Promise.all(paths.reduce<string[][]>((groups,p,i)=>{if(i%100===0)groups.push([]);groups[groups.length-1].push(p);return groups;},[]).map(group=>mediaUrls('kr-profile-media',group))).then(groups=>finish(Object.assign({},...groups))).catch(()=>finish({}));
  },12);
 }
 const batch=avatars;
 return new Promise(resolve=>{const list=batch.paths.get(path)||[];list.push(resolve);batch.paths.set(path,list);});
}

export function mediaCacheInfo(){prune();return {links:cache.size,pending:pending.size,prefetched:prefetched.size};}
export async function clearMediaCache(){epoch++;sessionCheck=null;cache.clear();pending.clear();prefetched.clear();signing.clear();await Image.clearMemoryCache();await Image.clearDiskCache();}
