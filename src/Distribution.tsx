import React,{useEffect,useState} from 'react';
import {AppState,Linking,View} from 'react-native';
import {Text} from './Typography';
import {supabase} from './backend';
import {ProButton} from './DesignUI';
import {APP_VERSION,newerVersion,trustedDistributionLink} from './technicalLogic';
import type {Colors} from './designTheme';
type Info={version:string|null;download_url:string|null;channel_url:string|null};
export function useDistribution(){
 const [info,setInfo]=useState<Info|null>(null),[error,setError]=useState(false),[busy,setBusy]=useState(false);
 const refresh=async()=>{if(!supabase)return;setBusy(true);try{const {data,error:e}=await supabase.rpc('kr_distribution_info');if(e)throw e;setInfo(data as Info|null);setError(false);}catch{setError(true);}finally{setBusy(false);}};
 useEffect(()=>{void refresh();const sub=AppState.addEventListener('change',s=>{if(s==='active')void refresh();});return()=>sub.remove();},[]);
 return {info,busy,error,refresh};
}
export function Distribution({c,data,compact=false}:{c:Colors;data:ReturnType<typeof useDistribution>;compact?:boolean}){
 const {info,error,busy,refresh}=data;
 const update=!!info&&newerVersion(info.version)&&trustedDistributionLink(info.download_url);
 const open=(url:unknown)=>{if(trustedDistributionLink(url))void Linking.openURL(url).catch(()=>{});};
 if(compact&&!update)return null;
 return <View style={{gap:9,padding:14,borderRadius:20,backgroundColor:c.soft,borderColor:c.line,borderWidth:1}}>
 <Text style={{color:c.text,fontWeight:'800'}}>{update?'Доступна версия '+info?.version:'Обновления и канал MAX'}</Text>
 {update&&<ProButton c={c} label="Открыть официальную страницу" primary onPress={()=>open(info?.download_url)}/>}
 {!compact&&<><Text style={{color:c.muted,fontSize:12}}>{error?'Не удалось проверить обновления.':busy?'Проверяем…':info?.version?'Установлена версия '+APP_VERSION+'.':'Официальный выпуск ещё не опубликован.'}</Text><ProButton c={c} label="Проверить обновления" disabled={busy} onPress={()=>void refresh()}/>{trustedDistributionLink(info?.channel_url)&&<ProButton c={c} label="Канал разработки MAX" onPress={()=>open(info?.channel_url)}/>}</>}
 </View>;
}
