import React,{createContext,useContext,useEffect,useRef,useState} from 'react';
import {AppState,ActivityIndicator} from 'react-native';
import {View} from './SurfaceUI';
import * as LocalAuthentication from 'expo-local-authentication';
import * as SecureStore from 'expo-secure-store';
import {SafeAreaView} from 'react-native-safe-area-context';
import {Text} from './Typography';
import {ProButton} from './DesignUI';
import type {Colors} from './designTheme';
const key='konsta.device-lock.v1';
type LockSettings={enabled:boolean;busy:boolean;message:string;toggle:()=>void};
const Context=createContext<LockSettings|null>(null);
async function authenticate(){
 const level=await LocalAuthentication.getEnrolledLevelAsync();
 if(level===LocalAuthentication.SecurityLevel.NONE)throw Error('not-enrolled');
 return (await LocalAuthentication.authenticateAsync({promptMessage:'Подтвердите доступ к КОНСТАНТИНОВСК.RU',cancelLabel:'Отмена',disableDeviceFallback:false})).success;
}
export function DeviceLockGate({c,children}:{c:Colors;children:React.ReactNode}){
 const [ready,setReady]=useState(false),[enabled,setEnabled]=useState(false),[locked,setLocked]=useState(true),[busy,setBusy]=useState(false),[message,setMessage]=useState('');
 const enabledRef=useRef(false),working=useRef(false),alive=useRef(true);
 const load=async()=>{if(working.current)return;working.current=true;setBusy(true);setMessage('');try{const value=await SecureStore.getItemAsync(key);if(!alive.current)return;const on=value==='1';enabledRef.current=on;setEnabled(on);setLocked(on);setReady(true);}catch{if(alive.current)setMessage('Не удалось прочитать настройки защиты. Повторите попытку.');}finally{working.current=false;if(alive.current)setBusy(false);}};
 useEffect(()=>{alive.current=true;void load();const sub=AppState.addEventListener('change',state=>{if(state==='background'&&enabledRef.current&&!working.current){setLocked(true);setMessage('');}});return()=>{alive.current=false;sub.remove();};},[]);
 const unlock=async()=>{if(working.current)return;working.current=true;setBusy(true);setMessage('');try{if(await authenticate()){if(alive.current)setLocked(AppState.currentState!=='active');}else if(alive.current)setMessage('Подтверждение отменено.');}catch{if(alive.current)setMessage('Проверьте PIN-код или биометрию в настройках устройства.');}finally{working.current=false;if(alive.current)setBusy(false);}};
 const toggle=async()=>{if(working.current)return;working.current=true;setBusy(true);setMessage('');try{if(!await authenticate()){if(alive.current)setMessage('Изменение отменено.');return;}const next=!enabledRef.current;await SecureStore.setItemAsync(key,next?'1':'0');enabledRef.current=next;if(alive.current){setEnabled(next);if(next&&AppState.currentState!=='active')setLocked(true);setMessage(next?'Защита включена.':'Защита отключена.');}}catch{if(alive.current)setMessage('Настройте защиту экрана в Android.');}finally{working.current=false;if(alive.current)setBusy(false);}};
 if(!ready||locked)return <SafeAreaView style={{flex:1,backgroundColor:c.bg,justifyContent:'center',padding:24,gap:16}}><Text style={{color:c.text,fontSize:26,fontWeight:'800',textAlign:'center'}}>КОНСТАНТИНОВСК.RU</Text><Text style={{color:c.muted,textAlign:'center'}}>{ready?'Приложение защищено. Подтвердите личность.':'Проверяем настройки защиты.'}</Text>{busy?<ActivityIndicator color={c.accent}/>:<ProButton c={c} label={ready?'Разблокировать':'Повторить'} primary onPress={()=>void(ready?unlock():load())}/>} {!!message&&<Text accessibilityLiveRegion="polite" style={{color:c.muted,textAlign:'center'}}>{message}</Text>}</SafeAreaView>;
 return <Context.Provider value={{enabled,busy,message,toggle:()=>void toggle()}}>{children}</Context.Provider>;
}
export function DeviceLockSettings({c}:{c:Colors}){
 const settings=useContext(Context);if(!settings)return null;
 return <View style={{padding:14,gap:8,borderRadius:18,backgroundColor:c.soft}}><Text style={{color:c.text,fontWeight:'800'}}>Защита приложения</Text><Text style={{color:c.muted,fontSize:12}}>Системная биометрия или код устройства при возвращении из фона. Настройка действует на всё приложение на этом смартфоне.</Text><ProButton c={c} label={settings.enabled?'Отключить защиту':'Включить защиту'} disabled={settings.busy} onPress={settings.toggle}/>{!!settings.message&&<Text style={{color:c.muted}}>{settings.message}</Text>}</View>;
}
