import React,{useEffect,useState} from 'react';
import {AppState,Image,ActivityIndicator} from 'react-native';
import {View} from './SurfaceUI';
import {Text,TextInput} from './Typography';
import {supabase} from './backend';
import {Avatar,ProButton} from './DesignUI';
import {Sheet} from './ExperienceUI';
import type {Colors} from './designTheme';
import * as ImagePicker from 'expo-image-picker';
import {manipulateAsync,SaveFormat} from 'expo-image-manipulator';
import {decode} from 'base64-arraybuffer';
export type ChatDesign={id:string;description:string;rules:string;handle:string|null;avatar:boolean;cover:boolean;revision:number;can_manage:boolean};
const bucket='kr-chat-design';
export function ChatPicture({c,id,name,design,cover=false,size=52}:{c:Colors;id:string;name:string;design?:ChatDesign;cover?:boolean;size?:number}){
 const enabled=cover?design?.cover:design?.avatar,kind=cover?'cover':'avatar',[url,setUrl]=useState('');
 useEffect(()=>{setUrl('');if(!enabled||!supabase)return;let alive=true;const client=supabase;const load=()=>{if(AppState.currentState!=='active')return;void client.storage.from(bucket).createSignedUrl(id+'/'+kind+'.jpg',120).then(({data,error})=>{if(alive)setUrl(error?'':data?.signedUrl||'');}).catch(()=>{if(alive)setUrl('');});};load();const timer=setInterval(load,100000);return()=>{alive=false;clearInterval(timer);};},[id,kind,enabled,design?.revision]);
 return url?<Image source={{uri:url,cache:'reload'}} onError={()=>setUrl('')} style={cover?{width:'100%',height:140,borderRadius:24}:{width:size,height:size,borderRadius:size/2}}/>:cover?null:<Avatar c={c} name={name} size={size}/>;
}
export function ChatDesignPanel({c,id,title,design,onClose,onSaved}:{c:Colors;id:string;title:string;design?:ChatDesign;onClose:()=>void;onSaved:()=>Promise<void>}){
 const [name,setName]=useState(title),[description,setDescription]=useState(design?.description||''),[rules,setRules]=useState(design?.rules||''),[handle,setHandle]=useState(design?.handle||''),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const run=async(fn:()=>Promise<void>)=>{if(busy)return;setBusy(true);setError('');try{await fn();await onSaved();}catch(e){setError((e as {message?:string})?.message||'Действие недоступно');}finally{setBusy(false);}};
 const rpc=async(n:string,args:Record<string,unknown>)=>{if(!supabase)throw Error('Сервер недоступен');const {error}=await supabase.rpc(n,args);if(error)throw error;};
 const upload=(kind:'avatar'|'cover')=>void run(async()=>{if(!supabase)return;const p=await ImagePicker.launchImageLibraryAsync({mediaTypes:['images'],quality:1,exif:false});if(p.canceled||!p.assets[0])return;const a=p.assets[0],actions=Math.max(a.width,a.height)>1600?[{resize:a.width>=a.height?{width:1600}:{height:1600}}]:[];const image=await manipulateAsync(a.uri,actions,{compress:.82,format:SaveFormat.JPEG,base64:true});if(!image.base64)throw Error('Не удалось обработать фото');const bytes=decode(image.base64);if(bytes.byteLength>5242880)throw Error('Фото больше 5 МБ');const {error}=await supabase.storage.from(bucket).upload(id+'/'+kind+'.jpg',bytes,{contentType:'image/jpeg',upsert:true,cacheControl:'0'});if(error)throw error;await rpc('kr_chat_design_media',{cid:id,kind_value:kind,enabled:true});});
 const remove=(kind:'avatar'|'cover')=>void run(async()=>{await rpc('kr_chat_design_media',{cid:id,kind_value:kind,enabled:false});await supabase?.storage.from(bucket).remove([id+'/'+kind+'.jpg']);});
 const field=(label:string,value:string,set:(v:string)=>void,max:number,multi=false)=><TextInput accessibilityLabel={label} placeholder={label} placeholderTextColor={c.muted} value={value} onChangeText={set} maxLength={max} multiline={multi} editable={!busy} style={{padding:14,minHeight:48,borderRadius:20,borderWidth:1,borderColor:c.line,backgroundColor:c.soft,color:c.text}}/>;
 return <Sheet c={c} title="О чате" open onClose={()=>{if(!busy)onClose();}}><ChatPicture c={c} id={id} name={name} design={design} cover/><View style={{alignItems:'center',gap:7,marginTop:design?.cover?-40:0}}><ChatPicture c={c} id={id} name={name} design={design} size={80}/><Text style={{color:c.text,fontSize:21,fontWeight:'800'}}>{title}</Text>{!!design?.handle&&<Text style={{color:c.muted}}>@{design.handle}</Text>}</View>{design?.can_manage?<>{field('Название',name,setName,70)}{field('@адрес чата',handle,setHandle,31)}{field('Описание',description,setDescription,1000,true)}{field('Правила',rules,setRules,1000,true)}<ProButton c={c} label="Сохранить оформление" primary disabled={busy||name.trim().length<2} onPress={()=>void run(()=>rpc('kr_chat_design_save',{cid:id,title_value:name,description_value:description,rules_value:rules,handle_value:handle}))}/><ProButton c={c} label="Аватар чата" disabled={busy} onPress={()=>upload('avatar')}/><ProButton c={c} label="Обложка чата" disabled={busy} onPress={()=>upload('cover')}/>{design.avatar&&<ProButton c={c} label="Удалить аватар" disabled={busy} onPress={()=>remove('avatar')}/>}{design.cover&&<ProButton c={c} label="Удалить обложку" disabled={busy} onPress={()=>remove('cover')}/>}</>:<><Text style={{color:c.text}}>{design?.description||'Описание не указано'}</Text>{!!design?.rules&&<Text style={{color:c.text}}>Правила: {design.rules}</Text>}</>}{busy&&<ActivityIndicator color={c.muted}/>}{!!error&&<Text style={{color:c.text}}>{error}</Text>}</Sheet>;
}
