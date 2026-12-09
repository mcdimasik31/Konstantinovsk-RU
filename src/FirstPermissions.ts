import {useEffect} from 'react';
import {AppState,Platform} from 'react-native';
import * as SecureStore from 'expo-secure-store';
import * as Notifications from 'expo-notifications';
import {getRecordingPermissionsAsync,requestRecordingPermissionsAsync} from 'expo-audio';
import * as MediaLibrary from 'expo-media-library';
const key='konsta.first-permissions.v1';
let running=false;
export function useFirstPermissions(ready:boolean){
 useEffect(()=>{if(!ready||running||Platform.OS!=='android')return;
 let cancelled=false;
 const run=async()=>{if(cancelled||running||AppState.currentState!=='active')return;running=true;
 try{
  if(await SecureStore.getItemAsync(key)==='1'||cancelled)return;
  // Ask separately; denial never blocks access to the application.
  try{await Notifications.setNotificationChannelAsync('city',{name:'Городские уведомления',importance:Notifications.AndroidImportance.HIGH});const p=await Notifications.getPermissionsAsync();if(!p.granted&&p.canAskAgain&&!cancelled)await Notifications.requestPermissionsAsync();}catch{}
  if(cancelled)return;
  try{const p=await getRecordingPermissionsAsync();if(!p.granted&&p.canAskAgain)await requestRecordingPermissionsAsync();}catch{}
  if(cancelled)return;
  try{const p=await MediaLibrary.getPermissionsAsync(false,['photo','video']);if(!p.granted&&p.canAskAgain)await MediaLibrary.requestPermissionsAsync(false,['photo','video']);}catch{}
  if(!cancelled)await SecureStore.setItemAsync(key,'1');
 }catch{}finally{running=false;}};
 void run();const sub=AppState.addEventListener('change',s=>{if(s==='active')void run();});return()=>{cancelled=true;sub.remove();};
 },[ready]);
}
