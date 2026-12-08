import React,{useEffect,useRef,useState} from 'react';
import {AppState,Platform,View} from 'react-native';
import {Text} from './Typography';
import * as SecureStore from 'expo-secure-store';
import * as Notifications from 'expo-notifications';
import {supabase} from './backend';
import {ProButton} from './DesignUI';
import type {Colors} from './designTheme';
export const pushConfigured=Platform.OS==='android'&&process.env.EXPO_PUBLIC_FCM_ENABLED==='1';
const preference='konsta.push.account',tokenKey='konsta.push.device';
let serial:Promise<unknown>=Promise.resolve(),generation=0;
const sequence=<T,>(fn:()=>Promise<T>):Promise<T>=>{const p=serial.catch(()=>{}).then(fn);serial=p.catch(()=>{});return p;};
if(pushConfigured)Notifications.setNotificationHandler({handleNotification:async()=>({shouldPlaySound:true,shouldSetBadge:false,shouldShowBanner:true,shouldShowList:true})});
async function register(uid:string,ask:boolean){
 const ticket=generation;return sequence(async()=>{
 if(!pushConfigured||!supabase||ticket!==generation)return false;
 const check=async()=>{const {data}=await supabase!.auth.getSession();return ticket===generation&&data.session?.user.id===uid;};
 if(!await check())return false;
 await Notifications.setNotificationChannelAsync('city',{name:'Городские уведомления',importance:Notifications.AndroidImportance.HIGH});
 let p=await Notifications.getPermissionsAsync();if(!p.granted&&ask)p=await Notifications.requestPermissionsAsync();
 if(!p.granted){const old=await SecureStore.getItemAsync(tokenKey);await SecureStore.deleteItemAsync(preference);if(old&&await check()){const result=await supabase.rpc('kr_push_unregister',{device_token:old});if(result.error)throw result.error;await SecureStore.deleteItemAsync(tokenKey);}return false;}
 const native=await Notifications.getDevicePushTokenAsync();if(typeof native.data!=='string'||!await check())return false;
 const previous=await SecureStore.getItemAsync(tokenKey);
 if(previous&&previous!==native.data){const r=await supabase.rpc('kr_push_unregister',{device_token:previous});if(r.error)throw r.error;}
 if(!await check())return false;
 const {error}=await supabase.rpc('kr_push_register',{device_token:native.data});if(error)throw error;
 await SecureStore.setItemAsync(tokenKey,native.data);await SecureStore.setItemAsync(preference,uid);return true;
 });
}
export async function disableDevicePush(){
 generation++;return sequence(async()=>{const token=await SecureStore.getItemAsync(tokenKey);await SecureStore.deleteItemAsync(preference);if(token&&supabase){const {error}=await supabase.rpc('kr_push_unregister',{device_token:token});if(error)throw error;}await SecureStore.deleteItemAsync(tokenKey);});
}
export function usePushOpen(onOpen:()=>void){const fn=useRef(onOpen);fn.current=onOpen;useEffect(()=>{if(!pushConfigured)return;let alive=true;const handle=(response:Notifications.NotificationResponse|null)=>{if(alive&&response?.notification.request.content.data?.kr_notice==='1'){fn.current();void Notifications.clearLastNotificationResponseAsync().catch(()=>{});}};const sub=Notifications.addNotificationResponseReceivedListener(handle);void Notifications.getLastNotificationResponseAsync().then(handle).catch(()=>{});return()=>{alive=false;sub.remove();};},[]);}
export function PushPreferences({uid,c}:{uid:string;c:Colors}){
 const [enabled,setEnabled]=useState(false),[busy,setBusy]=useState(false),[message,setMessage]=useState('');const alive=useRef(true);
 useEffect(()=>{alive.current=true;if(!pushConfigured)return;const sync=async()=>{try{if(await SecureStore.getItemAsync(preference)===uid){const ok=await register(uid,false);if(alive.current)setEnabled(ok);}}catch{if(alive.current)setMessage('Не удалось обновить регистрацию Push.');}};void sync();const sub=AppState.addEventListener('change',v=>{if(v==='active')void sync();});return()=>{alive.current=false;sub.remove();};},[uid]);
 const change=async()=>{if(busy)return;setBusy(true);setMessage('');try{if(enabled){await disableDevicePush();setEnabled(false);setMessage('Push отключены.');}else{const ok=await register(uid,true);setEnabled(ok);setMessage(ok?'Устройство зарегистрировано. Доставка зависит от настройки серверного отправителя.':'Разрешите уведомления в настройках Android.');}}catch{setMessage('Не удалось изменить Push. Проверьте сеть и настройки Firebase.');}finally{setBusy(false);}};
 return <View style={{gap:8,padding:12,borderRadius:18,backgroundColor:c.soft}}><Text style={{color:c.text,fontWeight:'800'}}>Push-уведомления</Text><Text style={{color:c.muted,fontSize:12,lineHeight:19}}>{pushConfigured?'На экране блокировки не показывается текст сообщений.':'Firebase ещё не подключён к этой сборке. Уведомления внутри приложения работают отдельно.'}</Text>{pushConfigured&&<ProButton c={c} label={enabled?'Отключить Push':'Включить Push'} disabled={busy} primary={!enabled} onPress={()=>void change()}/>}{!!message&&<Text style={{color:c.text,fontSize:13}}>{message}</Text>}</View>;
}
