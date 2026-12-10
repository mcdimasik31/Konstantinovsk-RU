import React,{useEffect,useRef,useState} from 'react';
import {AppState,Platform} from 'react-native';
import {View} from './SurfaceUI';
import {Text,TextInput} from './Typography';
import {CategoryGroup,CategoryRow} from './CategoryUI';
import * as SecureStore from 'expo-secure-store';
import * as Notifications from 'expo-notifications';
import notifee,{AndroidImportance,AndroidVisibility,AuthorizationStatus} from '@notifee/react-native';
import {supabase} from './backend';
import {useNetworkStore} from './networkStore';
import {ProButton} from './DesignUI';
import type {Colors} from './designTheme';
export const pushConfigured=Platform.OS==='android'&&process.env.EXPO_PUBLIC_FCM_ENABLED==='1';
const preference='konsta.push.account',tokenKey='konsta.push.device';
let serial:Promise<unknown>=Promise.resolve(),generation=0;
const sequence=<T,>(fn:()=>Promise<T>):Promise<T>=>{const p=serial.catch(()=>{}).then(fn);serial=p.catch(()=>{});return p;};
Notifications.setNotificationHandler({handleNotification:async()=>({shouldPlaySound:true,shouldSetBadge:false,shouldShowBanner:true,shouldShowList:true})});
async function register(uid:string,ask:boolean,requireOptIn=false){
 const ticket=generation;return sequence(async()=>{
 if(!pushConfigured||!supabase||ticket!==generation)return false;
 if(requireOptIn&&await SecureStore.getItemAsync(preference)!==uid)return false;
 const check=async()=>{const {data}=await supabase!.auth.getSession();return ticket===generation&&data.session?.user.id===uid;};
 if(!await check())return false;
 await Notifications.setNotificationChannelAsync('city',{name:'Городские уведомления',importance:Notifications.AndroidImportance.HIGH,lockscreenVisibility:Notifications.AndroidNotificationVisibility.PRIVATE});
 await registerPushActions().catch(()=>{});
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
// Re-register only an already opted-in device. No permission prompts in background.
export function usePushRegistration(uid:string|null){
 useEffect(()=>{if(!uid||!pushConfigured||!supabase)return;let alive=true,running=false,last=0;
 const sync=async(force=false)=>{if(!alive||running||AppState.currentState!=='active'||useNetworkStore.getState().offline||!force&&Date.now()-last<60000)return;running=true;try{if(await SecureStore.getItemAsync(preference)!==uid||!alive)return;await register(uid,false,true);last=Date.now();}catch{}finally{running=false;}};
 void sync(true);const app=AppState.addEventListener('change',v=>{if(v==='active')void sync();});const network=useNetworkStore.subscribe((s,prev)=>{if(prev.offline&&!s.offline)void sync(true);});const token=Notifications.addPushTokenListener(()=>{void sync(true);});return()=>{alive=false;app.remove();network();token.remove();};},[uid]);
}
export async function disableDevicePush(){
 generation++;return sequence(async()=>{const token=await SecureStore.getItemAsync(tokenKey);await SecureStore.deleteItemAsync(preference);if(token&&supabase){const {error}=await supabase.rpc('kr_push_unregister',{device_token:token});if(error)throw error;}await SecureStore.deleteItemAsync(tokenKey);});
}
const friendCategory='kr_friend_request';
async function registerPushActions(){
 await Notifications.setNotificationCategoryAsync(friendCategory,[{identifier:'kr_friend_accept',buttonTitle:'Добавить',options:{opensAppToForeground:true}},{identifier:'kr_friend_reject',buttonTitle:'Отклонить',options:{opensAppToForeground:true,isDestructive:true}}]);
}
export function usePushOpen(onOpen:(noticeId?:string)=>void){
 const fn=useRef(onOpen);fn.current=onOpen;
 useEffect(()=>{if(!pushConfigured)return;let alive=true;const handled=new Set<string>();
 void registerPushActions().catch(()=>{});
 const handle=async(response:Notifications.NotificationResponse|null)=>{
 if(!response||!alive)return;
 const content=response.notification.request.content,raw=content.data||{},nested=typeof raw.body==='string'?(()=>{try{return JSON.parse(raw.body as string) as Record<string,unknown>;}catch{return {};}})():{};
 const d={...nested,...raw};
 if(d.kr_notice!=='1')return;
 const event=response.notification.request.identifier+':'+response.actionIdentifier;
 if(handled.has(event))return;handled.add(event);
 try{
 const {data}=await supabase!.auth.getSession();if(!alive)return;
 if(!data.session||typeof d.recipient_id==='string'&&d.recipient_id!==data.session.user.id){return;}
 const id=typeof d.notice_id==='string'&&/^[0-9a-f-]{36}$/i.test(d.notice_id)?d.notice_id:undefined;
 if(id&&d.event_kind==='friend_request'&&['kr_friend_accept','kr_friend_reject'].includes(response.actionIdentifier)){
 const r=await supabase!.rpc('kr_notice_friend_reply',{item:id,accept_value:response.actionIdentifier==='kr_friend_accept'});
 if(alive)fn.current();if(r.error)throw r.error;
 }else if(alive)fn.current(id);
 }catch{if(alive)fn.current();}finally{void Notifications.clearLastNotificationResponseAsync().catch(()=>{});}
 };
 const sub=Notifications.addNotificationResponseReceivedListener(v=>void handle(v));void Notifications.getLastNotificationResponseAsync().then(v=>handle(v)).catch(()=>{});return()=>{alive=false;sub.remove();};},[]);
}

async function testLocalNotification(){
 if(Platform.OS!=='android')throw Error('platform');
 const settings=await notifee.getNotificationSettings();if(settings.authorizationStatus<AuthorizationStatus.AUTHORIZED)throw Error('permission');
 const channelId=await notifee.createChannel({id:'kr-diagnostics',name:'Диагностика уведомлений',importance:AndroidImportance.DEFAULT,visibility:AndroidVisibility.PRIVATE});
 await notifee.displayNotification({id:'kr-local-test',title:'КОНСТАНТИНОВСК.RU',body:'Проверка локальных уведомлений',android:{channelId,pressAction:{id:'default'},autoCancel:true,visibility:AndroidVisibility.PRIVATE}});
}
export function PushPreferences({uid,c,admin=false}:{uid:string;c:Colors;admin?:boolean}){
 const [enabled,setEnabled]=useState(false),[busy,setBusy]=useState(false),[message,setMessage]=useState('');const alive=useRef(true);
 useEffect(()=>{alive.current=true;if(!pushConfigured)return;const sync=async()=>{try{if(await SecureStore.getItemAsync(preference)===uid){const ok=await register(uid,false,true);if(alive.current)setEnabled(ok);}}catch{if(alive.current)setMessage('Не удалось обновить регистрацию Push.');}};void sync();const sub=AppState.addEventListener('change',v=>{if(v==='active')void sync();});return()=>{alive.current=false;sub.remove();};},[uid]);
 const serverTest=async()=>{if(busy||!admin||!supabase)return;setBusy(true);setMessage('');try{if(!await register(uid,true))throw Error('Разрешите Push на устройстве.');setEnabled(true);const token=await SecureStore.getItemAsync(tokenKey);if(!token)throw Error('Устройство не зарегистрировано.');const {error}=await supabase.rpc('kr_admin_push_test',{device_token:token});if(error)throw error;setMessage('Тест поставлен в серверную очередь. Проверьте шторку Android и центр уведомлений.');}catch(e){const x=e as {code?:string;message?:string};setMessage(x.code==='PGRST202'||x.code==='42883'?'В Supabase отсутствует функция тестового Push. Примените миграции до 019_social_design.sql и обновите кэш PostgREST.':x.message||'Тест не отправлен.');}finally{setBusy(false);}};
 const change=async()=>{if(busy)return;setBusy(true);setMessage('');try{if(enabled){await disableDevicePush();setEnabled(false);setMessage('Push отключены.');}else{const ok=await register(uid,true);setEnabled(ok);setMessage(ok?'Устройство зарегистрировано. Доставка зависит от настройки серверного отправителя.':'Разрешите уведомления в настройках Android.');}}catch{setMessage('Не удалось изменить Push. Проверьте сеть и настройки Firebase.');}finally{setBusy(false);}};
 return <View style={{gap:8,padding:12,borderRadius:18,backgroundColor:c.soft}}><Text style={{color:c.text,fontWeight:'800'}}>Push-уведомления</Text><Text style={{color:c.muted,fontSize:12,lineHeight:19}}>{pushConfigured?'Текст переписки не передаётся в Push. Имена отправителей и названия чатов видны в уведомлениях; видимость на экране блокировки регулируется Android.':'Firebase ещё не подключён к этой сборке. Уведомления внутри приложения работают отдельно.'}</Text>{pushConfigured&&<ProButton c={c} label={enabled?'Отключить Push':'Включить Push'} disabled={busy} primary={!enabled} onPress={()=>void change()}/>}{!!message&&<Text style={{color:c.text,fontSize:13}}>{message}</Text>}{pushConfigured&&<PushCategories key={uid} c={c} uid={uid}/>} {admin&&pushConfigured&&<ProButton c={c} label="Проверить серверный Push" primary disabled={busy} onPress={()=>void serverTest()}/>} {Platform.OS==='android'&&<ProButton c={c} label="Проверить локальное уведомление" disabled={busy} onPress={()=>{setBusy(true);void testLocalNotification().then(()=>setMessage('Локальное уведомление создано. Проверьте шторку Android.')).catch(()=>setMessage('Локальное уведомление недоступно. Проверьте разрешения Android.')).finally(()=>setBusy(false));}}/>}</View>;
}

type Settings={messages:boolean;comments:boolean;reactions:boolean;friends:boolean;communities:boolean;releases:boolean;quiet:boolean;quiet_start:number;quiet_end:number};
function PushCategories({c,uid}:{c:Colors;uid:string}){
 const [open,setOpen]=useState(false),[data,setData]=useState<Settings|null>(null),[start,setStart]=useState('22'),[end,setEnd]=useState('8'),[busy,setBusy]=useState(false),[status,setStatus]=useState('');
 const load=async()=>{if(!supabase||busy)return;setBusy(true);setStatus('');try{const r=await supabase.rpc('kr_push_pref_get_v2');if(r.error||!r.data)throw Error('settings');const p=r.data as Settings;setData(p);setStart(String(p.quiet_start));setEnd(String(p.quiet_end));setOpen(true);}catch{setStatus('Не удалось загрузить настройки Push.');}finally{setBusy(false);}};
 const valid=/^\d{1,2}$/.test(start)&&/^\d{1,2}$/.test(end)&&Number(start)<24&&Number(end)<24&&Number(start)!==Number(end);
 const save=async()=>{if(!supabase||!data||busy||!valid)return;setBusy(true);setStatus('');try{const {error}=await supabase.rpc('kr_push_pref_set_v2',{messages_value:data.messages,comments_value:data.comments,reactions_value:data.reactions,quiet_value:data.quiet,start_hour:Number(start),end_hour:Number(end),friends_value:data.friends,communities_value:data.communities,releases_value:data.releases});if(error)throw error;setStatus('Настройки сохранены.');setOpen(false);}catch{setStatus('Не удалось сохранить настройки.');}finally{setBusy(false);}};
 return <View style={{gap:8}}><ProButton c={c} label={open?'Закрыть настройки категорий':'Категории Push и тихие часы'} disabled={busy} onPress={()=>open?setOpen(false):void load()}/>{open&&data&&<><CategoryGroup c={c} title="Push по категориям">{(['messages','comments','reactions','friends','communities','releases','quiet'] as const).map((key,i)=><CategoryRow key={key} c={c} icon="bell" label={['Сообщения','Комментарии','Реакции','Друзья','Сообщества','Обновления','Тихие часы'][i]} selected={data[key]} last={i===6} disabled={busy} onPress={()=>setData(p=>p?{...p,[key]:!p[key]}:p)}/>)}</CategoryGroup>{data.quiet&&<><Text style={{color:c.muted}}>Часы по Москве (0–23). Уведомления остаются внутри приложения, пропущенные Push не догоняют позже.</Text><TextInput value={start} onChangeText={setStart} accessibilityLabel="Начало тихих часов" placeholder="Начало" keyboardType="number-pad" maxLength={2} style={{color:c.text,borderColor:c.line,borderWidth:1,padding:12,borderRadius:12}}/><TextInput value={end} onChangeText={setEnd} accessibilityLabel="Конец тихих часов" placeholder="Конец" keyboardType="number-pad" maxLength={2} style={{color:c.text,borderColor:c.line,borderWidth:1,padding:12,borderRadius:12}}/></>}<ProButton c={c} label="Сохранить настройки" primary disabled={busy||!valid} onPress={()=>void save()}/></>}{!!status&&<Text style={{color:c.muted}}>{status}</Text>}</View>;
}
