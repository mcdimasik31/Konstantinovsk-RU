import React,{useEffect,useRef,useState} from 'react';
import {ActivityIndicator} from 'react-native';
import {Image} from 'expo-image';
import {View} from './SurfaceUI';
import {Text} from './Typography';
import {Sheet} from './ExperienceUI';
import {useAppDialog} from './AppDialog';
import {ProButton} from './DesignUI';
import {supabase} from './backend';
import {mediaUrls} from './mediaCache';
import {useOffline} from './networkStore';
import type {Colors} from './designTheme';
export function ProfileAlbumManager({c,id,uid,onClose,onChanged}:{c:Colors;id:string;uid:string;onClose:()=>void;onChanged:(keys:string[])=>void}){
 const [keys,setKeys]=useState<string[]>([]),[urls,setUrls]=useState<Record<string,string>>({}),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const alert=useAppDialog();
 const live=useRef(true),lock=useRef(false),offline=useOffline();
 const loadUrls=async(paths:string[])=>{const values=await mediaUrls('kr-post-media',paths);if(live.current)setUrls(values);};
 const run=async(fn:()=>Promise<void>)=>{if(lock.current||!supabase)return;lock.current=true;setBusy(true);setError('');try{await fn();}catch(e){if(live.current)setError((e as {code?:string})?.code==='PGRST202'?'Установите миграцию 031_profile_album_management.sql.':(e as {message?:string})?.message||'Действие недоступно.');}finally{lock.current=false;if(live.current)setBusy(false);}};
 const load=()=>void run(async()=>{const {data,error:e}=await supabase!.rpc('kr_profile_photo_keys',{pid:id});if(e)throw e;if(!Array.isArray(data))throw Error('Альбом недоступен.');if(!live.current)return;setKeys(data);await loadUrls(data);});
 useEffect(()=>{live.current=true;load();return()=>{live.current=false;};},[id]);
 const remove=(key:string)=>alert('Удалить фотографию?','Остальные снимки останутся в записи.',[{text:'Отмена',style:'cancel'},{text:'Удалить для всех',style:'destructive',onPress:()=>void run(async()=>{const client=supabase!;const session=await client.auth.getSession();if(session.data.session?.user.id!==uid)throw Error('Аккаунт изменился.');const {data,error:e}=await client.rpc('kr_profile_photo_remove',{pid:id,object_name:key});if(e)throw e;const next=(data||[]) as string[];if(live.current){setKeys(next);onChanged(next);}try{const result=await client.storage.from('kr-post-media').remove([key]);if(result.error&&live.current)setError('Фото скрыто для всех. Очистка файла не завершена.');}catch{if(live.current)setError('Фото скрыто для всех. Очистка файла не завершена.');}await loadUrls(next);})}]);
 return <Sheet c={c} title="Фотографии записи" open onClose={()=>{if(!lock.current)onClose();}}>{keys.map((key,i)=><View key={key} style={{padding:10,borderRadius:22,backgroundColor:c.soft,gap:8,flexDirection:'row',alignItems:'center'}}>{urls[key]?<Image source={{uri:urls[key]}} cachePolicy="memory" contentFit="cover" style={{width:80,height:80,borderRadius:16}}/>:<View style={{width:80,height:80,borderRadius:16,backgroundColor:c.card}}/>}<View style={{flex:1,gap:6}}><Text style={{color:c.text}}>{i===0?'Обложка альбома':'Фото '+(i+1)}</Text><ProButton c={c} icon="trash" label="Удалить фото" danger disabled={busy||offline||keys.length<=1} onPress={()=>remove(key)}/></View></View>)}{keys.length===1&&<Text style={{color:c.muted}}>Последний снимок удаляется вместе с записью.</Text>}{busy&&<ActivityIndicator color={c.muted}/>}{!!error&&<Text style={{color:c.text}}>{error}</Text>}<ProButton c={c} label="Готово" disabled={busy} onPress={onClose}/></Sheet>;
}
