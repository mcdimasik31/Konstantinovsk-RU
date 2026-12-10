import {secureStorage,supabase} from './backend';
import {cleanAppearance,readAppearance} from './appearanceCacheLogic';
import type {ChatAppearance} from './appearanceCacheLogic';
// Only appearance and data-saver preferences. Never cache names, message bodies, URLs or access permissions.
const key='konsta.chat-appearance-v1';
let owner:string|null|undefined,epoch=0,last='',lastSaved=0,serial=Promise.resolve();
const serially=<T,>(fn:()=>Promise<T>)=>{const task=serial.then(fn,fn);serial=task.then(()=>{},()=>{});return task;};
supabase?.auth.onAuthStateChange((_event,session)=>{const uid=session?.user.id??null;if(uid===owner)return;const previous=owner;owner=uid;epoch++;last='';lastSaved=0;if(!uid||previous!==undefined&&previous!==uid)void serially(()=>secureStorage.removeItem(key)).catch(()=>{});});
export function loadChatAppearance(uid:string):Promise<ChatAppearance[]>{const token=epoch;return serially(async()=>{if(uid!==owner||token!==epoch)return [];try{const raw=await secureStorage.getItem(key);if(token!==epoch||owner!==uid)return [];return readAppearance(raw,uid);}catch{return [];}});}
export function saveChatAppearance(uid:string,rows:unknown){const token=epoch,clean=cleanAppearance(rows),encoded=JSON.stringify(clean);return serially(async()=>{if(owner!==uid||token!==epoch)return;const now=Date.now();if(last===encoded&&now-lastSaved<3600000)return;await secureStorage.setItem(key,JSON.stringify({uid,saved:now,rows:clean}));if(token===epoch){last=encoded;lastSaved=now;}});}
