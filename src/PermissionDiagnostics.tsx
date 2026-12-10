import React,{useEffect,useRef,useState} from 'react';
import {AppState,Linking,Platform} from 'react-native';
import NetInfo from '@react-native-community/netinfo';
import * as Notifications from 'expo-notifications';
import * as ImagePicker from 'expo-image-picker';
import {getRecordingPermissionsAsync} from 'expo-audio';
import {View} from './SurfaceUI';
import {Text} from './Typography';
import {ProButton,ActionRow} from './DesignUI';
import {checkAuthConnection} from './backend';
import type {Colors} from './designTheme';
type Item={name:string;value:string};
export function PermissionDiagnostics({c}:{c:Colors}){
 const [rows,setRows]=useState<Item[]>([]),[busy,setBusy]=useState(false),[message,setMessage]=useState(''),lock=useRef(false),alive=useRef(true);
 const check=async(probe=false)=>{if(lock.current)return;lock.current=true;setBusy(true);try{
 const results=await Promise.allSettled([NetInfo.refresh(),Notifications.getPermissionsAsync(),ImagePicker.getCameraPermissionsAsync(),getRecordingPermissionsAsync()]);
 const n=results[0],notifications=results[1],camera=results[2],microphone=results[3];
 const permission=(r:PromiseSettledResult<{granted:boolean;canAskAgain:boolean}>)=>r.status==='rejected'?'Не удалось проверить':r.value.granted?'Разрешено':r.value.canAskAgain?'Не разрешено':'Изменить в настройках Android';
 const data:Item[]=[{name:'Тип сети',value:n.status==='fulfilled'?n.value.type:'Не определён'},{name:'Доступ к интернету',value:n.status!=='fulfilled'||n.value.isInternetReachable===null?'Не определён':n.value.isInternetReachable?'Есть':'Нет'},{name:'Уведомления',value:permission(notifications)},{name:'Камера',value:permission(camera)},{name:'Микрофон',value:permission(microphone)}];
 if(alive.current)setRows(data);
 if(probe){const start=Date.now(),result=await checkAuthConnection();if(alive.current)setMessage(result+'\nВремя проверки: '+(Date.now()-start)+' мс. Это время HTTP-проверки Auth, не задержка доставки сообщений.');}
 }catch{if(alive.current)setMessage('Не удалось выполнить диагностику.');}finally{lock.current=false;if(alive.current)setBusy(false);}};
 useEffect(()=>{alive.current=true;void check();const sub=AppState.addEventListener('change',v=>{if(v==='active')void check();});return()=>{alive.current=false;sub.remove();};},[]);
 return <View style={{gap:10,padding:12,borderRadius:22,backgroundColor:c.card}}><Text style={{color:c.text,fontSize:17,fontWeight:'800'}}>Сеть и разрешения</Text>{rows.map(r=><View key={r.name} style={{flexDirection:'row',alignItems:'center',gap:12}}><Text style={{flex:1,color:c.muted}}>{r.name}</Text><Text style={{flex:1,color:c.text,textAlign:'right',fontWeight:'600'}}>{r.value}</Text></View>)}<ActionRow maxColumns={2}><ProButton c={c} label="Проверить" icon="refresh" disabled={busy} onPress={()=>void check(true)}/>{Platform.OS==='android'&&<ProButton c={c} label="Настройки Android" onPress={()=>void Linking.openSettings().catch(()=>setMessage('Не удалось открыть настройки.'))}/>}</ActionRow><Text style={{color:c.muted,fontSize:12}}>Проверка не запрашивает новые разрешения. Выбор фото использует системный интерфейс; доступ к сохранению файлов проверяется при использовании соответствующей функции.</Text>{!!message&&<Text style={{color:c.text}}>{message}</Text>}</View>;
}
