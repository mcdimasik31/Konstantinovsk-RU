import React,{useState,useRef} from 'react';
import {View,Pressable} from './SurfaceUI';
import {Image} from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import {manipulateAsync,SaveFormat} from 'expo-image-manipulator';
import {decode} from 'base64-arraybuffer';
import {File} from 'expo-file-system';
import {Text,TextInput} from './Typography';
import {ProButton} from './DesignUI';
import {Sheet} from './ExperienceUI';
import {supabase} from './backend';
import {mediaKey,validMediaSize,maxMediaBytes} from './publicationLogic';
import type {Colors} from './designTheme';
type Asset=ImagePicker.ImagePickerAsset;
export function PersonalComposer({c,uid,onPublished,section='all'}:{c:Colors;uid:string;onPublished:(kind:'none'|'image'|'video')=>void;section?:'all'|'image'|'video'}){
 const [open,setOpen]=useState(false),[body,setBody]=useState(''),[assets,setAssets]=useState<Asset[]>([]),[busy,setBusy]=useState(false),[error,setError]=useState(''),[progress,setProgress]=useState('');
 const lock=useRef(false);
 const run=async(fn:()=>Promise<void>)=>{if(lock.current||!supabase)return;lock.current=true;setBusy(true);setError('');try{await fn();}catch(e){const x=e as {code?:string;message?:string};setError(x.code==='PGRST202'?'Установите миграцию 025_personal_posts.sql.':x.message||'Не удалось выполнить действие.');}finally{lock.current=false;setBusy(false);setProgress('');}};
 const pick=(kind:'image'|'video',showComposer=false)=>void run(async()=>{const p=await ImagePicker.launchImageLibraryAsync({mediaTypes:kind==='image'?['images']:['videos'],quality:1,exif:false,allowsMultipleSelection:kind==='image',selectionLimit:kind==='image'?5:1});if(!p.canceled&&p.assets.length){if(kind==='video'&&(p.assets[0].mimeType&&p.assets[0].mimeType!=='video/mp4'||(p.assets[0].fileSize||0)>maxMediaBytes))throw Error('Выберите MP4 до 20 МБ.');setAssets(p.assets.slice(0,kind==='image'?5:1).map(a=>({...a,type:kind})));if(showComposer){setBody('');setOpen(true);}}});
 const publish=()=>void run(async()=>{const client=supabase!;const session=await client.auth.getSession();if(session.data.session?.user.id!==uid)throw Error('Аккаунт изменился.');const kind=assets.length?(assets[0].type==='video'?'video':'image'):'none';if(!body.trim()&&!assets.length)return;
 let pid:string|null=null;const paths:string[]=[];let published=false;
 try{const r=await client.rpc('kr_profile_post_create',{content:body.trim(),kind});if(r.error)throw r.error;pid=r.data as string;if(kind==='none')published=true;
 if(kind!=='none'){if(kind==='image'&&assets.length>1){const g=await client.rpc('kr_post_gallery_prepare',{pid,extra:assets.length-1});if(g.error)throw g.error;}
 for(let i=0;i<assets.length;i++){setProgress('Загрузка '+(i+1)+' из '+assets.length);const a=assets[i];let bytes:ArrayBuffer;
 if(kind==='image'){const actions=Math.max(a.width,a.height)>1600?[{resize:a.width>=a.height?{width:1600}:{height:1600}}]:[];const img=await manipulateAsync(a.uri,actions,{compress:.83,format:SaveFormat.JPEG,base64:true});if(!img.base64)throw Error('Фото недоступно');bytes=decode(img.base64);}else{const f=new File(a.uri);if(!validMediaSize(f.size))throw Error('Видео до 20 МБ');bytes=await f.arrayBuffer();}
 if(!validMediaSize(bytes.byteLength))throw Error('Файл слишком большой');const key=i===0?mediaKey(uid,pid!,kind):uid+'/'+pid+'/gallery-'+i+'.jpg';paths.push(key);const u=await client.storage.from('kr-post-media').upload(key,bytes,{contentType:kind==='image'?'image/jpeg':'video/mp4',upsert:false,cacheControl:'0'});if(u.error)throw u.error;}
 const p=await client.rpc('kr_post_publish',{pid});if(p.error)throw p.error;published=true;}
 }catch(e){if(pid&&!published){await client.rpc('kr_post_delete',{pid});if(paths.length)await client.storage.from('kr-post-media').remove(paths);}throw e;}
 setOpen(false);setBody('');setAssets([]);onPublished(kind);});
 return <><ProButton c={c} label={section==='image'?'Добавить фотографии':section==='video'?'Добавить видео':'Создать публикацию'} icon={section==='image'?'image':section==='video'?'video':'plus'} primary disabled={busy} onPress={()=>{if(section==='all'){setAssets([]);setBody('');setError('');setOpen(true);}else pick(section,true);}}/><Sheet c={c} title={section==='image'?'Новые фотографии':section==='video'?'Новое видео':'Личная публикация'} open={open} onClose={()=>{if(!busy)setOpen(false);}}><TextInput value={body} onChangeText={setBody} multiline maxLength={3000} editable={!busy} placeholder="Что нового?" placeholderTextColor={c.muted} style={{color:c.text,borderColor:c.line,borderWidth:1,borderRadius:24,minHeight:100,padding:14,textAlignVertical:'top'}}/><View style={{flexDirection:'row',gap:8}}>{section!=='video'&&<ProButton c={c} style={{flex:1}} label="Фото" icon="image" disabled={busy} onPress={()=>pick('image')}/>}{section!=='image'&&<ProButton c={c} style={{flex:1}} label="Видео" icon="video" disabled={busy} onPress={()=>pick('video')}/>}</View>{assets.length>0&&<View style={{gap:8}}>{assets[0].type==='video'?<Text style={{color:c.text}}>Видео MP4 · {assets[0].fileName||'Выбрано'}</Text>:<View style={{flexDirection:'row',flexWrap:'wrap',gap:6}}>{assets.map((a,i)=><Pressable key={i} accessibilityLabel="Убрать фотографию" disabled={busy} onPress={()=>setAssets(v=>v.filter((_,n)=>n!==i))}><Image source={{uri:a.uri}} style={{width:68,height:68,borderRadius:20}} contentFit="cover"/></Pressable>)}</View>}<ProButton c={c} label="Убрать вложения" disabled={busy} onPress={()=>setAssets([])}/></View>}{!!progress&&<Text style={{color:c.muted}}>{progress}</Text>}{!!error&&<Text style={{color:c.text}}>{error}</Text>}<View style={{flexDirection:'row',gap:8}}><ProButton c={c} style={{flex:1}} label="Опубликовать" primary disabled={busy||(!assets.length&&(section!=='all'||!body.trim()))} onPress={publish}/><ProButton c={c} style={{flex:1}} label="Отмена" disabled={busy} onPress={()=>setOpen(false)}/></View><Text style={{color:c.muted,fontSize:12}}>Только в вашем профиле. До 5 фотографий или одно видео MP4 до 20 МБ. Видимость определяется настройками профиля.</Text></Sheet>{!open&&!!error&&<Text accessibilityLiveRegion="polite" style={{color:c.text}}>{error}</Text>}</>;
}
