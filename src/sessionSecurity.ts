import {useEffect} from 'react';
import {AppState,Platform} from 'react-native';
import {supabase} from './backend';
import {APP_VERSION} from './technicalLogic';
import {useNetworkStore} from './networkStore';
export const sessionPlatform=()=>Platform.OS==='android'||Platform.OS==='ios'||Platform.OS==='web'?Platform.OS:'other';
export async function touchSession(){if(!supabase)return null;const {data,error}=await supabase.rpc('kr_session_touch',{platform_value:sessionPlatform(),version_value:APP_VERSION});if(error)throw error;return typeof data==='boolean'?data:null;}
export function useSessionSecurity(uid:string|null){useEffect(()=>{const client=supabase;if(!client||!uid)return;let alive=true,running=false,last=0;
 const check=async()=>{if(!alive||running||AppState.currentState!=='active'||useNetworkStore.getState().offline||Date.now()-last<10000)return;running=true;try{const before=(await client.auth.getSession()).data.session;if(!before||before.user.id!==uid||!alive)return;const valid=await touchSession();last=Date.now();if(valid===false&&alive){const current=(await client.auth.getSession()).data.session;if(alive&&current?.user.id===uid&&current.access_token===before.access_token)await client.auth.signOut({scope:'local'});}}catch{/* Network failures and older servers do not sign users out. */}finally{running=false;}};
 void check();const timer=setInterval(()=>void check(),60000),sub=AppState.addEventListener('change',state=>{if(state==='active'){last=0;void check();}}),network=useNetworkStore.subscribe((state,prev)=>{if(prev.offline&&!state.offline){last=0;void check();}});return()=>{alive=false;clearInterval(timer);sub.remove();network();};
 },[uid]);}
