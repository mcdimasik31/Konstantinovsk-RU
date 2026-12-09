import {AppState} from 'react-native';
import * as Crypto from 'expo-crypto';
import {create} from 'zustand';
import {secureStorage,supabase} from './backend';
import {useNetworkStore} from './networkStore';
import {parseOutbox,eligibleText,expireTexts,retryableTextError} from './outboxLogic';
import type {PendingText} from './outboxLogic';
import type {AcceptedText} from './chatPresentation';
import {acknowledgeAccepted} from './chatPresentation';
type State={owner:string|null;ready:boolean;items:PendingText[];sending:string|null;error:string;lastDelivery:string|null;accepted:AcceptedText[]};
export const useOutbox=create<State>(()=>({owner:null,ready:false,items:[],sending:null,error:'',lastDelivery:null,accepted:[]}));
let owner:string|null=null,generation=0,serial=Promise.resolve(),flushing=false,retryAt=0,delay=2000;
const key=(uid:string)=>'konsta.outbox.'+uid;
const serially=<T,>(fn:()=>Promise<T>)=>{const next=serial.then(fn,fn);serial=next.then(()=>{},()=>{});return next;};
async function persist(uid:string,items:PendingText[]){if(items.length)await secureStorage.setItem(key(uid),JSON.stringify(items));else await secureStorage.removeItem(key(uid));}
function changeOwner(uid:string|null){
 if(uid===owner&&useOutbox.getState().ready)return;
 if(uid===owner&&uid!==null)return;
 const previous=owner,token=++generation;owner=uid;retryAt=0;delay=2000;
 useOutbox.setState({owner:uid,ready:false,items:[],sending:null,error:'',lastDelivery:null,accepted:[]});
 void serially(async()=>{if(previous&&previous!==uid)await secureStorage.removeItem(key(previous)).catch(()=>{});if(!uid||token!==generation)return;
 try{const items=expireTexts(parseOutbox(await secureStorage.getItem(key(uid))),Date.now());if(token===generation)useOutbox.setState({items,ready:true});}
 catch{if(token===generation)useOutbox.setState({error:'Не удалось прочитать защищённую очередь. Текст пока не отправляется.',ready:false});}
 }).then(()=>void flushOutbox()).catch(()=>{});
}
export async function enqueueText(uid:string,chat:string,body:string,reply:string|null){
 const token=generation;
 await serially(async()=>{const state=useOutbox.getState();if(owner!==uid||token!==generation||!state.ready)throw Error('outbox-not-ready');
 const next=[...state.items,{id:Crypto.randomUUID(),chat,body:body.trim(),reply,created:Date.now()}];
 if(next.length>20||JSON.stringify(next).length>24000)throw Error('outbox-full');parseOutbox(JSON.stringify(next));
 await persist(uid,next);if(token!==generation||owner!==uid)throw Error('outbox-account');useOutbox.setState({items:next,error:''});});
 void flushOutbox();
}
export async function retryFailedText(uid:string,id:string){
 await serially(async()=>{const s=useOutbox.getState(),item=s.items.find(x=>x.id===id&&x.failed);if(owner!==uid||!s.ready||!item||!eligibleText([{...item,failed:false}],Date.now()))return;const token=generation,next=s.items.map(x=>x.id===id?{...x,failed:false}:x);await persist(uid,next);if(token===generation){retryAt=0;delay=2000;useOutbox.setState({items:next,error:''});}});void flushOutbox();
}
export async function removeFailedText(uid:string,id:string){
 await serially(async()=>{const s=useOutbox.getState();if(owner!==uid||!s.ready||!s.items.some(x=>x.id===id&&x.failed))return;const token=generation,next=s.items.filter(x=>x.id!==id);await persist(uid,next);if(token===generation)useOutbox.setState({items:next});});
}
export async function flushOutbox(){
 if(flushing||!supabase||!owner||useNetworkStore.getState().offline||AppState.currentState!=='active'||Date.now()<retryAt)return;
 const uid=owner,token=generation;flushing=true;let again=false;
 try{
 const item=await serially(async()=>{const state=useOutbox.getState();if(token!==generation||!state.ready)return undefined;const next=expireTexts(state.items,Date.now());if(next.some((x,i)=>x!==state.items[i])){await persist(uid,next);if(token!==generation)return undefined;useOutbox.setState({items:next});}return eligibleText(next,Date.now());});
 if(!item||token!==generation||AppState.currentState!=='active'||useNetworkStore.getState().offline)return;
 useOutbox.setState({sending:item.id});
 const {data:messageId,error}=await supabase.rpc('kr_chat_send_once',{cid:item.chat,content:item.body,reply:item.reply,request_id:item.id,sender_id:uid});
 if(token!==generation)return;
 if(error&&retryableTextError(error)){retryAt=Date.now()+delay;delay=Math.min(60000,delay*2);return;}
 await serially(async()=>{if(token!==generation)return;const s=useOutbox.getState();const next=error?s.items.map(x=>x.id===item.id?{...x,failed:true}:x):s.items.filter(x=>x.id!==item.id);await persist(uid,next);if(token===generation)useOutbox.setState({items:next,accepted:error?s.accepted:[...s.accepted.filter(x=>Date.now()-x.acceptedAt<30000&&x.id!==item.id),{...item,messageId:String(messageId),acceptedAt:Date.now()}].slice(-20),lastDelivery:error?s.lastDelivery:item.id,error:error?(error.code==='PGRST202'?'Установите миграцию 026_speed_outbox.sql.':'Сообщение не отправлено. Проверьте доступ к чату.'):''});});
 retryAt=0;delay=2000;again=true;
 }catch{if(token===generation){retryAt=Date.now()+delay;delay=Math.min(60000,delay*2);}}
 finally{flushing=false;if(token===generation){useOutbox.setState({sending:null});if(again&&eligibleText(useOutbox.getState().items,Date.now()))void flushOutbox();}else if(owner&&useOutbox.getState().ready)void flushOutbox();}
}
export function startOutbox(){
 const auth=supabase?.auth.onAuthStateChange((_event,session)=>changeOwner(session?.user.id??null));
 const sub=AppState.addEventListener('change',s=>{if(s==='active')void flushOutbox();});
 const network=useNetworkStore.subscribe((s,prev)=>{if(prev.offline&&!s.offline){retryAt=0;void flushOutbox();}});
 const timer=setInterval(()=>void flushOutbox(),3000);
 return()=>{auth?.data.subscription.unsubscribe();sub.remove();network();clearInterval(timer);};
}

export function acknowledgeChat(uid:string,chat:string,ids:ReadonlySet<string>,started:number){if(owner!==uid)return;useOutbox.setState(s=>({accepted:acknowledgeAccepted(s.accepted,chat,ids,started)}));}
