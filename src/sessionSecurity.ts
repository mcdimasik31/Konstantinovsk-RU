import {useEffect,useRef} from 'react';
import {AppState,Platform} from 'react-native';
import {supabase} from './backend';
import {APP_VERSION} from './technicalLogic';
import {useNetworkStore} from './networkStore';
export const sessionPlatform=()=>Platform.OS==='android'||Platform.OS==='ios'||Platform.OS==='web'?Platform.OS:'other';
export async function touchSession(){if(!supabase)return null;const {data,error}=await supabase.rpc('kr_session_touch',{platform_value:sessionPlatform(),version_value:APP_VERSION});if(error)throw error;return typeof data==='boolean'?data:null;}
export function useSessionSecurity(uid:string|null){useEffect(()=>{const client=supabase;if(!client||!uid)return;let alive=true,running=false,last=0,pending=false;
 const check=async(force=false)=>{if(!alive||AppState.currentState!=='active'||useNetworkStore.getState().offline)return;if(running){if(force)pending=true;return;}if(!force&&Date.now()-last<10000)return;running=true;
 try{const before=(await client.auth.getSession()).data.session;if(!before||before.user.id!==uid||!alive)return;
 const valid=await touchSession();last=Date.now();if(valid===false&&alive){const current=(await client.auth.getSession()).data.session;if(!alive||current?.user.id!==uid)return;if(current.access_token===before.access_token)await client.auth.signOut({scope:'local'});else pending=true;}}
 catch{/* Network failures and older servers do not sign users out. */}finally{running=false;if(pending&&alive){pending=false;void check(true);}}};
 void check(true);const timer=setInterval(()=>void check(),60000),sub=AppState.addEventListener('change',state=>{if(state==='active')void check(true);}),network=useNetworkStore.subscribe((state,prev)=>{if(prev.offline&&!state.offline)void check(true);});
 let authTimer:ReturnType<typeof setTimeout>|null=null;const auth=client.auth.onAuthStateChange((event,s)=>{if(event==='TOKEN_REFRESHED'&&s?.user.id===uid){if(authTimer!==null)clearTimeout(authTimer);authTimer=setTimeout(()=>{authTimer=null;void check(true);},0);}});
 return()=>{alive=false;clearInterval(timer);if(authTimer!==null)clearTimeout(authTimer);auth.data.subscription.unsubscribe();sub.remove();network();};
 },[uid]);}

export function useSecurityAlerts(uid:string|null,notify:(message:string)=>void){const callback=useRef(notify);callback.current=notify;useEffect(()=>{const client=supabase;if(!client||!uid)return;let alive=true,busy=false;const seen=new Set<string>();const check=async()=>{if(!alive||busy||AppState.currentState!=='active'||useNetworkStore.getState().offline)return;busy=true;try{const {data,error}=await client.rpc('kr_security_alerts');if(error||!alive)return;const session=(await client.auth.getSession()).data.session;if(!alive||session?.user.id!==uid)return;const rows=Array.isArray(data)?data:[];const fresh=rows.filter(v=>typeof v.id==='string'&&!seen.has(v.id));for(const row of fresh)seen.add(row.id);while(seen.size>256){const oldest=seen.values().next();if(oldest.done)break;seen.delete(oldest.value);}if(fresh.length)callback.current('Обнаружен новый сеанс. Проверьте раздел «Пароль и безопасность».');}catch{}finally{busy=false;}};void check();const t=setInterval(()=>void check(),60000),sub=AppState.addEventListener('change',s=>{if(s==='active')void check();}),network=useNetworkStore.subscribe((s,p)=>{if(p.offline&&!s.offline)void check();});return()=>{alive=false;clearInterval(t);sub.remove();network();};},[uid]);}
