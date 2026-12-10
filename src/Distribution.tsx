import React,{useEffect,useRef,useState} from 'react';
import {useQuery} from '@tanstack/react-query';
import {z} from 'zod';
import {useOffline} from './networkStore';
import {readPublicVersion,savePublicVersion} from './publicVersionCache';
import {AppState,Linking,Modal,Platform,ActivityIndicator} from 'react-native';
import {View} from './SurfaceUI';
import {Text} from './Typography';
import * as FileSystem from 'expo-file-system/legacy';
import * as IntentLauncher from 'expo-intent-launcher';
import {SafeAreaView} from 'react-native-safe-area-context';
import {supabase} from './backend';
import {ProButton} from './DesignUI';
import {APP_VERSION,newerVersion,trustedDistributionLink,trustedApkLink,validApkSize,validApkHeader,sameUpdateTarget} from './technicalLogic';
import type {Colors} from './designTheme';
const infoSchema=z.object({version:z.string().regex(/^\d{1,5}\.\d{1,5}\.\d{1,5}$/).nullable(),download_url:z.string().max(500).nullable(),channel_url:z.string().max(500).nullable()}).nullable();
export function useDistribution(){
 const offline=useOffline(),[cachedVersion,setCachedVersion]=useState<string|null>(null);
 useEffect(()=>{let alive=true;void readPublicVersion().then(v=>{if(alive)setCachedVersion(v);}).catch(()=>{});return()=>{alive=false;};},[]);
 const query=useQuery({queryKey:['public-distribution'],enabled:!!supabase,queryFn:async()=>{if(!supabase)return null;const {data,error}=await supabase.rpc('kr_distribution_info');if(error)throw error;const info=infoSchema.parse(data);const version=typeof info?.version==='string'?info.version:null;void savePublicVersion(version).catch(()=>{});return info;},staleTime:60000,refetchInterval:60000,refetchIntervalInBackground:false});
 const {refetch}=query;
 useEffect(()=>{if(query.isSuccess)setCachedVersion(query.data?.version??null);},[query.isSuccess,query.dataUpdatedAt]);
 const refresh=async()=>{if(supabase)await refetch({cancelRefetch:false});};
 useEffect(()=>{const sub=AppState.addEventListener('change',state=>{if(state==='active'&&supabase)void refetch({cancelRefetch:false});});return()=>sub.remove();},[refetch]);
 return {info:query.data??null,busy:query.isFetching,error:query.isError,refresh,offline,cachedVersion};
}
export function Distribution({c,data,compact=false}:{c:Colors;data:ReturnType<typeof useDistribution>;compact?:boolean}){
 const {info,error,busy,refresh,offline,cachedVersion}=data;
 const update=!offline&&!error&&!!info&&newerVersion(info.version)&&trustedDistributionLink(info.download_url);
 const open=(url:unknown)=>{if(trustedDistributionLink(url))void Linking.openURL(url).catch(()=>{});};
 if(compact&&!update)return null;
 return <View style={{gap:9,padding:14,borderRadius:20,backgroundColor:c.soft,borderColor:c.line,borderWidth:1}}>
 <Text style={{color:c.text,fontWeight:'800'}}>{update?'Доступна версия '+info?.version:'Обновления и канал MAX'}</Text>
 {update&&<ProButton c={c} label="Открыть официальную страницу" primary onPress={()=>open(info?.download_url)}/>}
 {!compact&&<><Text style={{color:c.muted,fontSize:12}}>{offline?(cachedVersion?'Нет интернета. Последняя проверенная версия: '+cachedVersion:'Нет интернета. Проверка обновлений недоступна.'):error?'Не удалось проверить обновления.':busy?'Проверяем…':info?.version?'Установлена версия '+APP_VERSION+'.':'Официальный выпуск ещё не опубликован.'}</Text><ProButton c={c} label="Проверить обновления" disabled={busy||offline} onPress={()=>void refresh()}/>{trustedDistributionLink(info?.channel_url)&&<ProButton c={c} label="Канал разработки MAX" onPress={()=>open(info?.channel_url)}/>}</>}
 </View>;
}

export function UpdateGate({c,data,ready}:{c:Colors;data:ReturnType<typeof useDistribution>;ready:boolean}){
 const {info,offline,error}=data,version=info?.version||'',url=info?.download_url;
 const [dismissed,setDismissed]=useState(''),[progress,setProgress]=useState<number|null>(null),[busy,setBusy]=useState(false),[message,setMessage]=useState(''),[downloaded,setDownloaded]=useState<{version:string;url:string;uri:string}|null>(null);
 const lock=useRef(false),alive=useRef(true),targetRef=useRef({version,url});targetRef.current={version,url};
 useEffect(()=>{alive.current=true;return()=>{alive.current=false;};},[]);
 const available=ready&&!offline&&!error&&newerVersion(version)&&trustedDistributionLink(url);
 const visible=busy||available&&dismissed!==version;
 const install=async(uri:string)=>{const contentUri=await FileSystem.getContentUriAsync(uri);await IntentLauncher.startActivityAsync('android.intent.action.VIEW',{data:contentUri,type:'application/vnd.android.package-archive',flags:1});};
 const checkFile=async(uri:string)=>{const file=await FileSystem.getInfoAsync(uri);if(!file.exists||file.isDirectory||!('size' in file)||!validApkSize(file.size))return false;return validApkHeader(await FileSystem.readAsStringAsync(uri,{encoding:FileSystem.EncodingType.Base64,position:0,length:4}));};
 const download=async()=>{
 if(lock.current||!trustedApkLink(url)||!newerVersion(version)||!FileSystem.cacheDirectory||Platform.OS!=='android')return;
 lock.current=true;setBusy(true);setMessage('');setProgress(null);
 const target={version,url};const uri=FileSystem.cacheDirectory+'konsta-update-'+version+'.apk';let verified=false;
 try{
 if(downloaded&&sameUpdateTarget(downloaded,target)){if(await checkFile(downloaded.uri)&&alive.current&&sameUpdateTarget(target,targetRef.current)){verified=true;setProgress(1);await install(downloaded.uri);return;}setDownloaded(null);}
 await FileSystem.deleteAsync(uri,{idempotent:true});
 const task=FileSystem.createDownloadResumable(url,uri,{},p=>{if(alive.current&&p.totalBytesExpectedToWrite>0)setProgress(Math.max(0,Math.min(1,p.totalBytesWritten/p.totalBytesExpectedToWrite)));});
 const result=await task.downloadAsync();
 if(!result||result.status!==200||!await checkFile(uri)||!alive.current||!sameUpdateTarget(target,targetRef.current))throw Error('download');
 verified=true;setDownloaded({version,url,uri});setProgress(1);setMessage('Обновление скачано. Подтвердите установку в Android.');await install(uri);
 }catch{if(!verified){await FileSystem.deleteAsync(uri,{idempotent:true}).catch(()=>{});if(alive.current){setDownloaded(null);setProgress(null);}}if(alive.current)setMessage('Не удалось скачать или открыть установщик. Проверьте сеть и разрешение Android на установку приложений из этого источника.');}
 finally{lock.current=false;if(alive.current)setBusy(false);}
 };
 return <Modal visible={!!visible} transparent animationType="fade" onRequestClose={()=>{if(!busy)setDismissed(version);}}><SafeAreaView style={{flex:1,justifyContent:'center',padding:24,backgroundColor:'#0009'}}><View style={{backgroundColor:c.card,borderRadius:28,padding:22,gap:14}}><Text style={{color:c.text,fontSize:24,fontWeight:'800'}}>Доступно обновление</Text><Text style={{color:c.muted}}>Версия {APP_VERSION} → {version}</Text><Text style={{color:c.text}}>Скачайте новую версию КОНСТАНТИНОВСК.RU. Android проверит подпись и попросит подтвердить установку.</Text>{(busy||progress!==null)&&<><View style={{height:9,borderRadius:5,backgroundColor:c.soft,overflow:'hidden'}}>{progress!==null?<View style={{height:9,width:(Math.round(progress*100)+'%') as `${number}%`,backgroundColor:c.accent,borderRadius:5}}/>:<ActivityIndicator color={c.accent}/>}</View><Text style={{color:c.muted}}>{progress===null?'Подключение…':Math.round(progress*100)+'%'}</Text></>}{!!message&&<Text style={{color:c.text}}>{message}</Text>}{trustedApkLink(url)&&Platform.OS==='android'&&<ProButton c={c} label={busy?'Загрузка…':downloaded&&sameUpdateTarget(downloaded,{version,url})?'Установить обновление':'Скачать обновление'} primary disabled={busy||offline} onPress={()=>void download()}/>}<ProButton c={c} label="Официальная страница" disabled={busy} onPress={()=>{if(trustedDistributionLink(url))void Linking.openURL(url).catch(()=>{});}}/><ProButton c={c} label="Позже" disabled={busy} onPress={()=>setDismissed(version)}/></View></SafeAreaView></Modal>;
}
