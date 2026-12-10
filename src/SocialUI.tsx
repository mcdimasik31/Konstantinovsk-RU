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
export function CommunityStats({c,id}:{c:Colors;id:string}){const [stats,setStats]=useState<Record<string,number>|null>(null),[error,setError]=useState('');const load=()=>void socialRpc('kr_c_stats',{cid_value:id}).then(v=>{setStats(v as Record<string,number>);setError('');}).catch(()=>setError('Статистика недоступна.'));return <View style={{gap:6}}><ProButton c={c} label="Статистика сообщества" onPress={load}/>{stats&&<View style={{backgroundColor:c.soft,padding:12,borderRadius:14,gap:5}}>{[['members','Участники'],['pending','Заявки'],['posts','Публикации'],['comments','Комментарии']].map(([k,label])=><Text key={k} style={{color:c.text}}>{label}: {stats[k]||0}</Text>)}</View>}{!!error&&<Text style={{color:c.muted}}>{error}</Text>}</View>;}
export function PostGallery({c,id,children,allowSave=false,providedKeys,storageBucket='kr-post-media'}:{c:Colors;id:string;children?:React.ReactNode;allowSave?:boolean;providedKeys?:string[];storageBucket?:string}){
 const [fetchedKeys,setKeys]=useState<string[]>([]),[urls,setUrls]=useState<string[]>([]),[selected,setSelected]=useState(''),[page,setPage]=useState(0),[loaded,setLoaded]=useState(false),[error,setError]=useState('');
 const keys=providedKeys??fetchedKeys;
 useEffect(()=>{if(providedKeys)return;let alive=true;void socialRpc('kr_post_gallery',{pid:id}).then(v=>{if(alive)setKeys((v||[]) as string[]);}).catch(()=>{});return()=>{alive=false;};},[id]);
 const load=async()=>{if(!supabase)return;setError('');try{const results=await mediaUrls(storageBucket,keys,true);if(keys.some(k=>!results[k]))throw Error('media');setUrls(keys.map(k=>results[k]));setPage(0);setLoaded(true);}catch{setError('Не удалось загрузить фотографии.');}};
 return <View style={{gap:8}}>{children&&<View>{children}{keys.length>0&&<Pressable accessibilityRole="button" accessibilityLabel={'Всего фото: '+(keys.length+1)} onPress={()=>void load()} style={{position:'absolute',right:8,top:8,width:42,height:42,alignItems:'center',justifyContent:'center'}}><SquircleBackground color="#161616DD" radius={20}/><Text style={{color:'#FFFFFF',fontWeight:'800'}}>{keys.length+1}</Text></Pressable>}</View>}{keys.length>0&&<ProButton c={c} label={loaded?'Обновить фотографии':'Галерея · ещё '+keys.length+' фото'} onPress={()=>void load()}/>}{loaded&&<View style={{gap:6}}><PagerView key={urls.join('|')} style={{height:220,width:'100%'}} initialPage={0} onPageSelected={e=>setPage(e.nativeEvent.position)}>{urls.map((url,i)=><View key={i} collapsable={false} style={{flex:1}}><Pressable style={{flex:1}} accessibilityLabel={'Фото '+(i+2)} onPress={()=>setSelected(url)}><ExpoImage source={{uri:url}} cachePolicy="memory" contentFit="contain" recyclingKey={url} style={{width:'100%',height:'100%',borderRadius:12,backgroundColor:c.soft}}/></Pressable></View>)}</PagerView><Text style={{color:c.muted,textAlign:'center',fontSize:12}}>{Math.min(page+1,urls.length)} / {urls.length} · Листайте влево или вправо</Text></View>}{!!error&&<Text style={{color:c.muted}}>{error}</Text>}<PhotoViewer c={c} url={selected} allowSave={allowSave} open={!!selected} onClose={()=>setSelected('')}/></View>;
}
