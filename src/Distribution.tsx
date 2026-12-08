import React,{useEffect,useState} from 'react';
import {useQuery} from '@tanstack/react-query';
import {z} from 'zod';
import {useOffline} from './networkStore';
import {readPublicVersion,savePublicVersion} from './publicVersionCache';
import {AppState,Linking,View} from 'react-native';
import {Text} from './Typography';
import {supabase} from './backend';
import {ProButton} from './DesignUI';
import {APP_VERSION,newerVersion,trustedDistributionLink} from './technicalLogic';
import type {Colors} from './designTheme';
const infoSchema=z.object({version:z.string().regex(/^\d{1,5}\.\d{1,5}\.\d{1,5}$/).nullable(),download_url:z.string().max(500).nullable(),channel_url:z.string().max(500).nullable()}).nullable();
export function useDistribution(){
 const offline=useOffline(),[cachedVersion,setCachedVersion]=useState<string|null>(null);
 useEffect(()=>{let alive=true;void readPublicVersion().then(v=>{if(alive)setCachedVersion(v);}).catch(()=>{});return()=>{alive=false;};},[]);
 const query=useQuery({queryKey:['public-distribution'],enabled:!!supabase,queryFn:async()=>{if(!supabase)return null;const {data,error}=await supabase.rpc('kr_distribution_info');if(error)throw error;const info=infoSchema.parse(data);const version=typeof info?.version==='string'?info.version:null;void savePublicVersion(version).catch(()=>{});return info;},staleTime:60000});
 const {refetch}=query;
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
