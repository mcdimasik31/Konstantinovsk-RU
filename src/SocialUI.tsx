import {ProfilePhotoCarousel} from './ProfileGallery';
import type {PhotoActions,PhotoLink} from './PhotoViewerPro';
import {mediaUrls} from './mediaCache';
import {Image as ExpoImage} from 'expo-image';
import PagerView from 'react-native-pager-view';
import React,{useEffect,useRef,useState} from 'react';
import {ActivityIndicator,Alert,Image,ScrollView} from 'react-native';
import {Pressable,View} from './SurfaceUI';
import {Text,TextInput} from './Typography';
import {supabase} from './backend';
import {ProButton} from './DesignUI';
import {CommentRow} from './CommentUI';
import {SquircleBackground} from './Squircle';
import {Sheet,PhotoViewer} from './ExperienceUI';
import type {Colors} from './designTheme';
import {CameraView,useCameraPermissions} from 'expo-camera';
import {parseShare} from './governanceLogic';
export async function socialRpc(name:string,args:Record<string,unknown>={}){if(!supabase)throw Error('Сервер недоступен');const {data,error}=await supabase.rpc(name,args);if(error)throw error;return data;}
export function QRScanner({c,onClose,onScan}:{c:Colors;onClose:()=>void;onScan:(v:string)=>void}){
 const [permission,request]=useCameraPermissions(),[error,setError]=useState(''),[paused,setPaused]=useState(false),locked=useRef(false);
 return <Sheet c={c} title="Сканировать QR-код" open onClose={onClose}><Text style={{color:c.muted}}>Наведите камеру на QR-код КОНСТАНТИНОВСК.RU. Камера не записывает и не отправляет видео.</Text>{permission?.granted?<View style={{height:320,overflow:'hidden',borderRadius:18,backgroundColor:'#111'}}>{!paused&&<CameraView style={{flex:1}} facing="back" barcodeScannerSettings={{barcodeTypes:['qr']}} onBarcodeScanned={e=>{if(locked.current)return;locked.current=true;setPaused(true);if(parseShare(e.data)){onScan(e.data);}else setError('Это не ссылка КОНСТАНТИНОВСК.RU.');}}/>}</View>:<ProButton c={c} label="Разрешить камеру" onPress={()=>void request().catch(()=>setError('Не удалось получить разрешение'))}/>}{!!error&&<Text style={{color:c.text}}>{error}</Text>}{paused&&<ProButton c={c} label="Сканировать снова" onPress={()=>{locked.current=false;setPaused(false);setError('');}}/>}</Sheet>;
}
type Comment={id:string;author_id:string;author_name:string;body:string;created_at:string};
export function CommunityDiscussion({c,id,uid,member,manage,onClose}:{c:Colors;id:string;uid:string;member:boolean;manage:boolean;onClose:()=>void}){
 const [rows,setRows]=useState<Comment[]>([]),[body,setBody]=useState(''),[page,setPage]=useState(0),[busy,setBusy]=useState(false),[error,setError]=useState('');const lock=useRef(false);
 const load=async(offset=0)=>{setRows((await socialRpc('kr_c_comments_list',{item:id,page_offset:offset})||[]) as Comment[]);setPage(offset);};
 const run=async(fn:()=>Promise<void>)=>{if(lock.current)return;lock.current=true;setBusy(true);setError('');try{await fn();}catch(e){setError((e as {message?:string})?.message||'Действие недоступно');}finally{lock.current=false;setBusy(false);}};
 useEffect(()=>{void run(()=>load());},[]);
 return <Sheet c={c} title="Обсуждение" open onClose={()=>{if(!busy)onClose();}}>{member&&<><TextInput value={body} onChangeText={setBody} placeholder="Комментарий" placeholderTextColor={c.muted} maxLength={500} multiline style={{borderWidth:1,borderColor:c.line,borderRadius:12,padding:12,color:c.text}}/><ProButton c={c} label="Отправить" primary disabled={busy||!body.trim()} onPress={()=>void run(async()=>{await socialRpc('kr_c_comment',{item:id,content:body});setBody('');await load();})}/></>}{rows.map(r=><CommentRow key={r.id} c={c} item={r} busy={busy} onDelete={manage||r.author_id===uid?()=>void run(async()=>{await socialRpc('kr_c_comment_hide',{item:r.id});await load(page);}):undefined}/>)}{!rows.length&&!busy&&<Text style={{color:c.muted}}>Нет комментариев.</Text>}{page>0&&<ProButton c={c} label="Назад" disabled={busy} onPress={()=>void run(()=>load(Math.max(0,page-30)))}/>}{rows.length===30&&<ProButton c={c} label="Далее" disabled={busy} onPress={()=>void run(()=>load(page+30))}/>}{busy&&<ActivityIndicator color={c.muted}/>}{!!error&&<Text style={{color:c.text}}>{error}</Text>}</Sheet>;
}
export function CommunityStats({c,id}:{c:Colors;id:string}){const [stats,setStats]=useState<Record<string,number>|null>(null),[error,setError]=useState('');const load=()=>void socialRpc('kr_c_stats',{cid_value:id}).then(v=>{setStats(v as Record<string,number>);setError('');}).catch(()=>setError('Статистика недоступна.'));return <View style={{gap:6}}><ProButton c={c} label="Статистика сообщества" onPress={load}/>{stats&&<View style={{backgroundColor:c.soft,padding:12,borderRadius:14,gap:5}}>{[['members','Участники'],['pending','Заявки'],['posts','Публикации'],['comments','Комментарии'],['views','Открытия обсуждений'],['likes','Реакции'],['posts7','Записи за 7 дней'],['polls','Опросы']].filter(([k])=>stats[k]!==undefined).map(([k,label])=><View key={k} style={{flexDirection:'row',justifyContent:'space-between',alignItems:'center',gap:8}}><Text style={{color:c.muted,flex:1}}>{label}</Text><Text style={{color:c.text,fontWeight:'800',fontSize:18}}>{stats[k]||0}</Text></View>)}</View>}{!!error&&<Text style={{color:c.muted}}>{error}</Text>}</View>;}
export function PostGallery({c,id,children,allowSave=false,providedKeys,storageBucket='kr-post-media',coverKey,actions,link,onComments}:{c:Colors;id:string;children?:React.ReactNode;allowSave?:boolean;providedKeys?:string[];storageBucket?:string;coverKey?:string;actions?:PhotoActions;link?:PhotoLink;onComments?:(key:string)=>void}){
 const [fetchedKeys,setKeys]=useState<string[]>([]);useEffect(()=>{if(providedKeys)return;let alive=true;setKeys([]);void socialRpc('kr_post_gallery',{pid:id}).then(v=>{if(alive)setKeys((v||[]) as string[]);}).catch(()=>{});return()=>{alive=false;};},[id,providedKeys!==undefined]);
 const keys=Array.from(new Set([coverKey,...(providedKeys??fetchedKeys)].filter((v):v is string=>!!v)));
 if(coverKey)return <ProfilePhotoCarousel c={c} keys={keys} bucket={storageBucket} allowSave={allowSave} actions={actions} link={link} onComments={onComments}/>;
 return <View>{children}{keys.length>0&&<ProfilePhotoCarousel c={c} keys={keys} bucket={storageBucket} allowSave={allowSave}/>}</View>;
}
