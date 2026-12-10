import React,{createContext,useContext,useEffect,useRef,useState} from 'react';
import {AppState,ActivityIndicator} from 'react-native';
import {View} from './SurfaceUI';
import * as LocalAuthentication from 'expo-local-authentication';
import * as SecureStore from 'expo-secure-store';
import {SafeAreaView} from 'react-native-safe-area-context';
import {Text} from './Typography';
import {ActionRow,ProButton} from './DesignUI';
import type {Colors} from './designTheme';
import {lockDelay,shouldRelock} from './deviceLockLogic';
import type {LockDelay} from './deviceLockLogic';
const key='konsta.device-lock.v1',delayKey='konsta.device-lock-delay.v1';
type LockSettings={enabled:boolean;busy:boolean;message:string;toggle:()=>void;delay:LockDelay;changeDelay:(value:LockDelay)=>void};
const Context=createContext<LockSettings|null>(null);
async function authenticate(){
 const level=await LocalAuthentication.getEnrolledLevelAsync();
 if(level===LocalAuthentication.SecurityLevel.NONE)throw Error('not-enrolled');
 return (await LocalAuthentication.authenticateAsync({promptMessage:'Подтвердите доступ к КОНСТАНТИНОВСК.RU',cancelLabel:'Отмена',disableDeviceFallback:false})).success;
}
export function DeviceLockGate({c,children}:{c:Colors;children:React.ReactNode}){
 const [ready,setReady]=useState(false),[enabled,setEnabled]=useState(false),[locked,setLocked]=useState(true),[busy,setBusy]=useState(false),[message,setMessage]=useState(''),[delay,setDelay]=useState<LockDelay>(0);
 const enabledRef=useRef(false),working=useRef(false),alive=useRef(true),delayRef=useRef<LockDelay>(0),leftAt=useRef<number|null>(null);
 const load=async()=>{if(working.current)return;working.current=true;setBusy(true);setMessage('');try{const [value,rawDelay]=await Promise.all([SecureStore.getItemAsync(key),SecureStore.getItemAsync(delayKey)]);if(!alive.current)return;const on=value==='1';enabledRef.current=on;delayRef.current=lockDelay(rawDelay);setDelay(delayRef.current);setEnabled(on);setLocked(on);setReady(true);}catch{if(alive.current)setMessage('Не удалось прочитать настройки защиты. Повторите попытку.');}finally{working.current=false;if(alive.current)setBusy(false);}};
 useEffect(()=>{alive.current=true;void load();const sub=AppState.addEventListener('change',state=>{if(state==='background'&&enabledRef.current&&!working.current){leftAt.current=Date.now();if(delayRef.current===0){setLocked(true);setMessage('');}}else if(state==='active'&&enabledRef.current&&!working.current){if(shouldRelock(delayRef.current,leftAt.current,Date.now())){setLocked(true);setMessage('');}leftAt.current=null;}});return()=>{alive.current=false;sub.remove();};},[]);
 const unlock=async()=>{if(working.current)return;working.current=true;setBusy(true);setMessage('');try{if(await authenticate()){if(alive.current){leftAt.current=null;setLocked(AppState.currentState!=='active');}}else if(alive.current)setMessage('Подтверждение отменено.');}catch{if(alive.current)setMessage('Проверьте PIN-код или биометрию в настройках устройства.');}finally{working.current=false;if(alive.current)setBusy(false);}};
 const toggle=async()=>{if(working.current)return;working.current=true;setBusy(true);setMessage('');try{if(!await authenticate()){if(alive.current)setMessage('Изменение отменено.');return;}const next=!enabledRef.current;await SecureStore.setItemAsync(key,next?'1':'0');enabledRef.current=next;if(alive.current){setEnabled(next);if(next&&AppState.currentState!=='active')setLocked(true);setMessage(next?'Защита включена.':'Защита отключена.');}}catch{if(alive.current)setMessage('Настройте защиту экрана в Android.');}finally{working.current=false;if(alive.current)setBusy(false);}};
 const changeDelay=async(value:LockDelay)=>{if(working.current||!enabledRef.current)return;working.current=true;setBusy(true);setMessage('');try{if(!await authenticate())return;await SecureStore.setItemAsync(delayKey,String(value));delayRef.current=value;if(alive.current){setDelay(value);setMessage('Время автоблокировки сохранено.');if(AppState.currentState!=='active')setLocked(true);}}catch{if(alive.current)setMessage('Не удалось изменить автоблокировку.');}finally{working.current=false;if(alive.current)setBusy(false);}};
 if(!ready||locked)return <SafeAreaView style={{flex:1,backgroundColor:c.bg,justifyContent:'center',padding:24,gap:16}}><Text style={{color:c.text,fontSize:26,fontWeight:'800',textAlign:'center'}}>КОНСТАНТИНОВСК.RU</Text><Text style={{color:c.muted,textAlign:'center'}}>{ready?'Приложение защищено. Подтвердите личность.':'Проверяем настройки защиты.'}</Text>{busy?<ActivityIndicator color={c.accent}/>:<ProButton c={c} label={ready?'Разблокировать':'Повторить'} primary onPress={()=>void(ready?unlock():load())}/>} {!!message&&<Text accessibilityLiveRegion="polite" style={{color:c.muted,textAlign:'center'}}>{message}</Text>}</SafeAreaView>;
 return <Context.Provider value={{enabled,busy,message,toggle:()=>void toggle(),delay,changeDelay:value=>void changeDelay(value)}}>{children}</Context.Provider>;
}
export function DeviceLockSettings({c}:{c:Colors}){
 const settings=useContext(Context);if(!settings)return null;
 return <View style={{padding:14,gap:8,borderRadius:18,backgroundColor:c.soft}}><Text style={{color:c.text,fontWeight:'800'}}>Защита приложения</Text><Text style={{color:c.muted,fontSize:12}}>Системная биометрия или код устройства. Защита действует на этом смартфоне; при новом запуске подтверждение требуется всегда.</Text><ProButton c={c} label={settings.enabled?'Отключить защиту':'Включить защиту'} disabled={settings.busy} onPress={settings.toggle}/>{settings.enabled&&<><Text style={{color:c.muted,fontSize:12}}>Автоблокировка после ухода в фон</Text><ActionRow maxColumns={2}>{([0,30,60,300] as const).map((value,i)=><ProButton key={value} c={c} label={['Сразу','30 секунд','1 минута','5 минут'][i]} primary={settings.delay===value} disabled={settings.busy} onPress={()=>settings.changeDelay(value)}/>)}</ActionRow></>}{!!settings.message&&<Text style={{color:c.muted}}>{settings.message}</Text>}</View>;
}
