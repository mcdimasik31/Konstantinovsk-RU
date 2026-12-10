import React,{useEffect,useState} from 'react';
import {AppState,Image,ActivityIndicator} from 'react-native';
import {View} from './SurfaceUI';
import {Text} from './Typography';
import {supabase} from './backend';
import {mediaUrl} from './mediaCache';
import {useNetworkStore} from './networkStore';
import {Avatar,ProButton} from './DesignUI';
import type {Colors} from './designTheme';
import * as ImagePicker from 'expo-image-picker';
import {manipulateAsync,SaveFormat} from 'expo-image-manipulator';
import {decode} from 'base64-arraybuffer';
type Branding={avatar:boolean;cover:boolean;revision:number};
const bucket='kr-business-branding';
function Photo({id,kind,revision,c}:{id:string;kind:'avatar'|'cover';revision:number;c:Colors}){
 const [url,setUrl]=useState('');
 useEffect(()=>{setUrl('');const client=supabase;if(!client)return;let alive=true;const load=()=>{if(AppState.currentState!=='active'||useNetworkStore.getState().offline)return;void mediaUrl(bucket,id+'/'+kind+'.jpg',revision>0).then(url=>{if(alive)setUrl(url);}).catch(()=>{if(alive)setUrl('');});};load();const t=setInterval(load,45000);return()=>{alive=false;clearInterval(t);};},[id,kind,revision]);
 return url?<Image source={{uri:url,cache:'reload'}} onError={()=>setUrl('')} style={kind==='cover'?{width:'100%',height:140,borderRadius:24}:{width:76,height:76,borderRadius:38}}/>:null;
}
export function BusinessBranding({c,id,title,owner}:{c:Colors;id:string;title:string;owner:boolean}){
 const [data,setData]=useState<Branding|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const load=async()=>{if(!supabase)return;const r=await supabase.rpc('kr_business_branding_get',{item:id});if(r.error)throw r.error;setData(r.data as Branding|null);};
 useEffect(()=>{void load().catch(()=>{});},[id]);
 const run=async(fn:()=>Promise<void>)=>{if(busy)return;setBusy(true);setError('');try{await fn();await load();}catch(e){setError((e as {message?:string})?.message||'Действие недоступно');}finally{setBusy(false);}};
 const change=(kind:'avatar'|'cover',enabled:boolean)=>void run(async()=>{if(!supabase)return;const path=id+'/'+kind+'.jpg';if(enabled){const p=await ImagePicker.launchImageLibraryAsync({mediaTypes:['images'],quality:1,exif:false});if(p.canceled||!p.assets[0])return;const a=p.assets[0],actions=Math.max(a.width,a.height)>1600?[{resize:a.width>=a.height?{width:1600}:{height:1600}}]:[];const img=await manipulateAsync(a.uri,actions,{compress:.82,format:SaveFormat.JPEG,base64:true});if(!img.base64)throw Error('Фото недоступно');const b=decode(img.base64);if(b.byteLength>5242880)throw Error('Фото больше 5 МБ');const upload=await supabase.storage.from(bucket).upload(path,b,{upsert:true,contentType:'image/jpeg',cacheControl:'0'});if(upload.error)throw upload.error;}const r=await supabase.rpc('kr_business_branding_set',{item:id,kind_value:kind,enabled});if(r.error)throw r.error;if(!enabled)await supabase.storage.from(bucket).remove([path]);});
 if(!data)return null;
 return <View style={{gap:10}}>{data.cover&&<Photo id={id} kind="cover" revision={data.revision} c={c}/>}<View style={{flexDirection:'row',alignItems:'center',gap:12,marginTop:data.cover?-24:0}}>{data.avatar?<Photo id={id} kind="avatar" revision={data.revision} c={c}/>:<Avatar c={c} name={title} size={76}/>}<Text style={{color:c.text,fontSize:20,fontWeight:'800',flex:1}}>{title}</Text></View>{owner&&<><ProButton c={c} label="Аватар / логотип" disabled={busy} onPress={()=>change('avatar',true)}/><ProButton c={c} label="Обложка" disabled={busy} onPress={()=>change('cover',true)}/>{data.avatar&&<ProButton c={c} label="Удалить логотип" disabled={busy} onPress={()=>change('avatar',false)}/>}{data.cover&&<ProButton c={c} label="Удалить обложку" disabled={busy} onPress={()=>change('cover',false)}/>}</>}{busy&&<ActivityIndicator color={c.muted}/>}{!!error&&<Text style={{color:c.text}}>{error}</Text>}</View>;
}
