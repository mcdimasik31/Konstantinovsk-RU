import {secureStorage,supabase} from './backend';
import {validProfile} from './accountValidation';
export type OwnProfile={display_name:string;username:string;bio:string};
const key='konsta.own-profile-cache';
let owner:string|null|undefined,epoch=0,serial=Promise.resolve();
const serially=<T,>(fn:()=>Promise<T>)=>{const next=serial.then(fn,fn);serial=next.then(()=>{},()=>{});return next;};
supabase?.auth.onAuthStateChange((_event,session)=>{const uid=session?.user.id??null;if(uid===owner)return;const previous=owner;owner=uid;epoch++;if(!uid||previous!==undefined&&previous!==uid)void serially(()=>secureStorage.removeItem(key)).catch(()=>{});});
export function loadOwnProfile(uid:string):Promise<OwnProfile|null>{
 const token=epoch;return serially(async()=>{if(uid!==owner)return null;try{const raw=await secureStorage.getItem(key);if(!raw||token!==epoch)return null;const item=JSON.parse(raw),p=item?.profile,age=Date.now()-item?.saved;
 if(item.uid!==uid||!Number.isFinite(age)||age<0||age>86400000||!p||typeof p.display_name!=='string'||typeof p.username!=='string'||typeof p.bio!=='string'||!validProfile(p.display_name,p.username,p.bio))return null;
 return {display_name:p.display_name,username:p.username,bio:p.bio};}catch{return null;}});
}
export function saveOwnProfile(uid:string,profile:OwnProfile){const token=epoch;return serially(async()=>{if(owner!==uid||token!==epoch||!validProfile(profile.display_name,profile.username,profile.bio))return;await secureStorage.setItem(key,JSON.stringify({uid,saved:Date.now(),profile:{display_name:profile.display_name,username:profile.username,bio:profile.bio}}));});}
export function clearOwnProfile(uid:string){const token=epoch;return serially(async()=>{if(owner===uid&&token===epoch)await secureStorage.removeItem(key);});}
