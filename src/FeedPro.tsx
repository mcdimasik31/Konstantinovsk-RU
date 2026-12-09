import React,{useEffect,useRef,useState} from 'react';
import {ActivityIndicator,Alert,AppState,Modal,Pressable,ScrollView,StyleSheet,View} from 'react-native';
import {Text,TextInput} from './Typography';
import {Image as ExpoImage} from 'expo-image';
import {stableSnapshot} from './technicalLogic';
import {useOffline} from './networkStore';
import * as ImagePicker from 'expo-image-picker';
import {manipulateAsync,SaveFormat} from 'expo-image-manipulator';
import {File} from 'expo-file-system';
import {useVideoPlayer,VideoView} from 'expo-video';
import {decode} from 'base64-arraybuffer';
import {supabase} from './backend';
import {isNetworkError} from './technicalLogic';
import {useAppDialog} from './AppDialog';
import {FilterStrip} from './CategoryUI';
import {ContextActions,CompactAction,PhotoViewer,tactile,Sheet} from './ExperienceUI';
import type {MenuAction} from './ExperienceUI';
import {longText} from './experienceLogic';
import {useStaff,useBadges,BadgeName,ShareObject} from './GovernanceUI';
import {canPublishHome} from './governanceLogic';
import {PostGallery} from './SocialUI';
import {mediaUrl,warmImages} from './mediaCache';
import {postReactions} from './publicationLogic';
import {newsCategories,alertCategories} from './cityProLogic';
import {CityAlerts} from './CityProUI';
import {SafeAreaView} from 'react-native-safe-area-context';
import {BackButton} from './BackButton';
import type {NewsKind} from './cityProLogic';
import {parsePoll,validPoll,validPost,mediaKey,validComment,validMediaSize,maxMediaBytes,textParts} from './publicationLogic';
import type {Audience,MediaKind} from './publicationLogic';
import type {Colors} from './designTheme';
import {ProButton,Skeleton,Avatar,EmptyState,useToast} from './DesignUI';
type Entry={id:string;author_id:string;author_name:string;username:string;verified:boolean;body:string;audience:Audience;media:MediaKind;media_key:string;poll:string[];original_id:string|null;original_body:string|null;original_author:string|null;published_at:string;edited:boolean;reactions:number;comments:number;my_reaction:string|null;saved:boolean;my_vote:number|null;votes:number[];news_category:NewsKind;news_pinned:boolean;news_poll_closes_at:string|null};
type Comment={id:string;author_id:string;author_name:string;body:string;created_at:string};
type Section='all'|'following'|'mine'|'saved';
type Draft={body:string;audience:Audience;poll:string;asset:ImagePicker.ImagePickerAsset|null;extras:ImagePicker.ImagePickerAsset[];editing:Entry|null;original:Entry|null;news:NewsKind;pin:boolean};
const empty:Draft={body:'',audience:'members',poll:'',asset:null,extras:[],editing:null,original:null,news:'general',pin:false};
const sections:[Section,string][]=[['all','Все'],['following','Подписки'],['mine','Мои'],['saved','Сохранённые']];
const bucket='kr-post-media';
function kindOf(a:ImagePicker.ImagePickerAsset|null):MediaKind{return a?(a.type==='video'?'video':'image'):'none';}
function Rich({value,c}:{value:string;c:Colors}){const [expanded,setExpanded]=useState(false);const lengthy=longText(value);return <View style={{gap:5}}><Text numberOfLines={lengthy&&!expanded?6:undefined} style={{color:c.text,fontSize:16,lineHeight:24}}>{textParts(value).map((p,i)=><Text key={i} style={{fontWeight:p.bold?'700':'400'}}>{p.text}</Text>)}</Text>{lengthy&&<Pressable accessibilityRole="button" accessibilityState={{expanded}} onPress={()=>setExpanded(v=>!v)} hitSlop={8}><Text style={{color:c.muted,fontWeight:'700',paddingVertical:6}}>{expanded?'Свернуть':'Читать полностью'}</Text></Pressable>}</View>;}
function Movie({url}:{url:string}){const player=useVideoPlayer(url);return <VideoView player={player} nativeControls fullscreenOptions={{enable:true}} style={s.media} contentFit="contain"/>;}
export function Attachment({entry,c}:{entry:Pick<Entry,'media'|'media_key'>;c:Colors}){
 const [url,setUrl]=useState(''),[viewer,setViewer]=useState(false),[loading,setLoading]=useState(false),[error,setError]=useState(false);
 const serial=useRef(0);
 const load=async(force=false)=>{const ticket=++serial.current;setLoading(true);setError(false);try{const signed=await mediaUrl(bucket,entry.media_key,force);if(ticket!==serial.current)return;if(!signed)throw Error('media');setUrl(signed);}catch{if(ticket===serial.current){setError(true);setUrl('');}}finally{if(ticket===serial.current)setLoading(false);}};
 useEffect(()=>{setUrl('');setViewer(false);setLoading(false);setError(false);if(entry.media==='image'){void load();const t=setInterval(()=>{if(AppState.currentState==='active')void load(true);},45000);return()=>{serial.current++;clearInterval(t);};}return()=>{serial.current++;};},[entry.media,entry.media_key]);
 return <View style={{gap:6}}>{url?(entry.media==='image'?<Pressable accessibilityRole="button" accessibilityLabel="Фото на весь экран" onPress={()=>setViewer(true)}><ExpoImage source={{uri:url}} cachePolicy="memory" contentFit="contain" recyclingKey={url} style={s.media} onError={()=>{setUrl('');setError(true);}}/></Pressable>:<Movie url={url}/>):null}
 <Pressable onPress={()=>{if(url){serial.current++;setUrl('');setLoading(false);}else void load(true);}} disabled={loading} style={[s.button,{borderColor:c.line}]}><Text style={{color:c.text,fontWeight:'600'}}>{loading?'Загрузка…':url?'Закрыть вложение':error?'Повторить загрузку':entry.media==='image'?'Открыть фотографию':'Смотреть видео'}</Text></Pressable><PhotoViewer url={url} c={c} open={viewer} onClose={()=>setViewer(false)}/></View>;
}
export function FeedPro({colors:c,visible,composeRequest,searchRequest,refreshRequest,onRefreshDone,onProfile}:{colors:Colors;visible:boolean;composeRequest:number;searchRequest:number;refreshRequest:number;onRefreshDone:()=>void;onProfile:()=>void}){
 const alert=useAppDialog();
 const client=supabase;
 const offline=useOffline();
 const offlineRef=useRef(offline);offlineRef.current=offline;
 const wasOffline=useRef(offline);
 const [uid,setUid]=useState<string|null>(null),[authLoading,setAuthLoading]=useState(!!client),[ready,setReady]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState(''),[section,setSection]=useState<Section>('all'),[query,setQuery]=useState(''),[search,setSearch]=useState(false),[rows,setRows]=useState<Entry[]>([]),[more,setMore]=useState(false),[offset,setOffset]=useState(0),[draft,setDraft]=useState<Draft|null>(null),[commentPost,setCommentPost]=useState<Entry|null>(null),[comments,setComments]=useState<Comment[]>([]),[comment,setComment]=useState(''),[commentOffset,setCommentOffset]=useState(0),[commentMore,setCommentMore]=useState(false),[report,setReport]=useState<Entry|null>(null),[reason,setReason]=useState('');
 const [filtersOpen,setFiltersOpen]=useState(false),[composeOpen,setComposeOpen]=useState(false),[attachmentsOpen,setAttachmentsOpen]=useState(false),[alertView,setAlertView]=useState(false),[alertCategory,setAlertCategory]=useState(''),[alertRequest,setAlertRequest]=useState(0);
 const role=useStaff(uid,visible),canPost=canPublishHome(role),badges=useBadges('profile',visible?rows.map(p=>p.author_id):[],uid),[sharePost,setSharePost]=useState<string|null>(null),[newsFilter,setNewsFilter]=useState<NewsKind|''>('');
 const quietRefresh=useRef<()=>void>(()=>{}),refreshPending=useRef(false),quietLock=useRef(false),loadVersion=useRef(0);
 const lock=useRef(false),epoch=useRef(0),lastCompose=useRef(0),lastSearch=useRef(0),lastPull=useRef(0),userRef=useRef<string|null>(null);
 useEffect(()=>{if(!client)return;let alive=true;const {data:{subscription}}=client.auth.onAuthStateChange((_event,session)=>{if(!alive)return;const next=session?.user.id||null;if(next!==userRef.current){userRef.current=next;epoch.current++;setUid(next);setReady(false);setRows([]);setDraft(null);setCommentPost(null);setReport(null);setSharePost(null);setComments([]);setError('');}setAuthLoading(false);});return()=>{alive=false;subscription.unsubscribe();};},[client]);
 const run=async(fn:()=>Promise<void>)=>{if(!client||lock.current)return;const token=epoch.current;loadVersion.current++;lock.current=true;setBusy(true);setError('');try{await fn();}catch(e){if(token===epoch.current){const x=e as {code?:string;message?:string};setError(x?.code==='PGRST202'||x?.code==='42P01'?'Установите миграцию 003_publications_pro.sql.':x?.message==='Медиа слишком большое'?'Допустимый размер файла — до 20 МБ.':x?.message==='Только MP4'?'Для видео выберите файл MP4.':'Не удалось выполнить действие. Проверьте подключение, профиль и настройки доступа.');}}finally{lock.current=false;setBusy(false);if(refreshPending.current){refreshPending.current=false;quietRefresh.current();}}};
 async function load(next:Section=section,q=query,start=0,quiet=false,filter=newsFilter){if(!client||!userRef.current)return;const token=epoch.current,version=++loadVersion.current;const {data,error:e}=await client.rpc('kr_news_feed',{section:next,query:q.trim(),page_offset:start,news_kind:filter});if(e)throw e;if(token!==epoch.current||version!==loadVersion.current||(quiet&&lock.current))return;const items=(data||[]) as Entry[];void warmImages(bucket,items.filter(p=>p.media==='image'&&p.media_key).map(p=>p.media_key)).catch(()=>{});setRows(prev=>stableSnapshot(prev,start?Array.from(new Map(prev.concat(items).map(x=>[x.id,x])).values()):items));setOffset(start);setMore(items.length===20);setReady(true);}
 useEffect(()=>{if(visible&&uid)void run(()=>load());},[uid,visible]);
 useEffect(()=>{if(refreshRequest===lastPull.current)return;lastPull.current=refreshRequest;if(!uid||!visible){onRefreshDone();return;}void run(()=>load()).finally(onRefreshDone);},[refreshRequest]);
 quietRefresh.current=()=>{if(!visible||!uid||offlineRef.current||AppState.currentState!=='active')return;if(lock.current||quietLock.current){refreshPending.current=true;return;}const token=epoch.current,version=loadVersion.current+1;quietLock.current=true;void load(section,query,0,true).then(()=>{if(token===epoch.current&&version===loadVersion.current&&!lock.current)setError('');}).catch(e=>{if(token===epoch.current&&version===loadVersion.current&&!lock.current){if(!isNetworkError(e)){setRows([]);setReady(false);}setError(isNetworkError(e)?'Нет связи с сервером. Показаны ранее загруженные записи текущего сеанса.':'Не удалось обновить ленту.');}}).finally(()=>{quietLock.current=false;if(refreshPending.current&&!lock.current){refreshPending.current=false;quietRefresh.current();}});};
 useEffect(()=>{if(!visible||!uid||!client)return;let timer:ReturnType<typeof setTimeout>|null=null;const request=()=>{if(timer)clearTimeout(timer);timer=setTimeout(()=>{timer=null;quietRefresh.current();},700);};const channel=client.channel('kr-feed-'+uid).on('postgres_changes',{event:'UPDATE',schema:'public',table:'kr_public_signal',filter:'id=eq.1'},payload=>{const before=payload.old as {feed_version?:number},after=payload.new as {feed_version?:number};if(before.feed_version!==after.feed_version)request();}).subscribe(status=>{if(status==='SUBSCRIBED')request();});const poll=setInterval(()=>quietRefresh.current(),20000);const sub=AppState.addEventListener('change',state=>{if(state==='active')request();});return()=>{if(timer)clearTimeout(timer);clearInterval(poll);sub.remove();void client.removeChannel(channel);};},[visible,uid,client]);
 useEffect(()=>{const recovered=wasOffline.current&&!offline;wasOffline.current=offline;if(recovered)quietRefresh.current();},[offline]);
 useEffect(()=>{if(composeRequest===lastCompose.current)return;lastCompose.current=composeRequest;if(uid&&canPost){setComposeOpen(true);}else if(!uid)onProfile();},[composeRequest,uid,onProfile]);
 useEffect(()=>{if(searchRequest===lastSearch.current)return;lastSearch.current=searchRequest;setSearch(v=>!v);},[searchRequest]);
 const button=(label:string,action:()=>void,primary=false,disabled=false)=><ProButton c={c} label={label} onPress={action} primary={primary} disabled={busy||disabled}/>;
 const text=(v:string,muted=false)=><Text style={{color:muted?c.muted:c.text,lineHeight:20}}>{v}</Text>;
 const input=(label:string,value:string,onChangeText:(v:string)=>void,maxLength:number,multiline=false)=><TextInput accessibilityLabel={label} placeholder={label} placeholderTextColor={c.muted} value={value} onChangeText={onChangeText} maxLength={maxLength} editable={!busy} multiline={multiline} style={[s.input,{color:c.text,borderColor:c.line,backgroundColor:c.subtle},multiline?{minHeight:80,textAlignVertical:'top'}:null]}/>;
 const choose=(kind:'image'|'video')=>void run(async()=>{const picked=await ImagePicker.launchImageLibraryAsync({mediaTypes:kind==='image'?['images']:['videos'],quality:1,exif:false,allowsMultipleSelection:kind==='image',selectionLimit:kind==='image'?5:1});if(!picked.canceled&&picked.assets[0]){const a=picked.assets[0];if(kind==='video'&&a.mimeType&&a.mimeType!=='video/mp4')throw Error('Только MP4');if(kind==='video'&&a.fileSize&&a.fileSize>maxMediaBytes)throw Error('Медиа слишком большое');setDraft(d=>d?{...d,asset:a,extras:kind==='image'?picked.assets.slice(1,5):[]}:d);}});
 const publish=()=>void run(async()=>{if(!client||!uid||!draft||!canPost)return;const d=draft;const poll=parsePoll(d.poll),kind=kindOf(d.asset);if(d.editing){const {error:e}=await client.rpc('kr_news_edit',{pid:d.editing.id,content:d.body,scope:d.audience,news_kind:d.news,pin:d.pin});if(e)throw e;setDraft(null);await load();return;}
 if(!validPost(d.body,kind,poll,d.original?.id))return;
 let bytes:ArrayBuffer|null=null;
 if(d.asset&&kind==='image'){const a=d.asset,max=1600,actions=Math.max(a.width,a.height)>max?[{resize:a.width>=a.height?{width:max}:{height:max}}]:[];const image=await manipulateAsync(a.uri,actions,{compress:0.83,format:SaveFormat.JPEG,base64:true});if(!image.base64)throw Error('image');bytes=decode(image.base64);}
 if(d.asset&&kind==='video'){const f=new File(d.asset.uri);if(!validMediaSize(f.size))throw Error('Медиа слишком большое');bytes=await f.arrayBuffer();}
 if(bytes&&!validMediaSize(bytes.byteLength))throw Error('Медиа слишком большое');
 const {data,error:e}=await client.rpc('kr_news_create',{content:d.body,scope:'members',kind,options:poll,source_id:d.original?.id||null,news_kind:d.news,pin:d.pin});if(e)throw e;const id=data as string;
 if(bytes){const key=mediaKey(uid,id,kind);try{const {error:u}=await client.storage.from(bucket).upload(key,bytes,{contentType:kind==='image'?'image/jpeg':'video/mp4',upsert:false,cacheControl:'0'});if(u)throw u;if(kind==='image'&&d.extras.length){const prepared=await client.rpc('kr_post_gallery_prepare',{pid:id,extra:d.extras.length});if(prepared.error)throw prepared.error;for(let i=0;i<d.extras.length;i++){const a=d.extras[i],actions=Math.max(a.width,a.height)>1600?[{resize:a.width>=a.height?{width:1600}:{height:1600}}]:[];const image=await manipulateAsync(a.uri,actions,{compress:.83,format:SaveFormat.JPEG,base64:true});if(!image.base64)throw Error('image');const b=decode(image.base64);if(!validMediaSize(b.byteLength))throw Error('Медиа слишком большое');const extra=await client.storage.from(bucket).upload(uid+'/'+id+'/gallery-'+(i+1)+'.jpg',b,{contentType:'image/jpeg',upsert:false,cacheControl:'0'});if(extra.error)throw extra.error;}}const {error:p}=await client.rpc('kr_post_publish',{pid:id});if(p)throw p;}catch(e){await client.rpc('kr_post_delete',{pid:id});await client.storage.from(bucket).remove([key,...[1,2,3,4].map(n=>uid+'/'+id+'/gallery-'+n+'.jpg')]);throw e;}}
 setDraft(null);setSection('all');setQuery('');setNewsFilter('');await load('all','',0,false,'');
 });
 async function action(p:Entry,operation:string,value=''){if(!client)return;const {error:e}=await client.rpc('kr_post_action',{pid:p.id,operation,value});if(e)throw e;await load();}
 const act=(p:Entry,operation:string,value='')=>void run(()=>action(p,operation,value));
 const remove=(p:Entry)=>alert('Удаление','Удалить публикацию?',[{text:'Отмена',style:'cancel'},{text:'Удалить',style:'destructive',onPress:()=>void run(async()=>{if(!client)return;const {error:e}=await client.rpc('kr_post_delete',{pid:p.id});if(e)throw e;if(p.media_key)await client.storage.from(bucket).remove([p.media_key,...[1,2,3,4].map(n=>p.author_id+'/'+p.id+'/gallery-'+n+'.jpg')]);await load();})}]);
 async function loadComments(p:Entry,start=0){if(!client)return;const token=epoch.current;const {data,error:e}=await client.rpc('kr_post_comments',{pid:p.id,page_offset:start});if(e)throw e;if(token!==epoch.current)return;const items=(data||[]) as Comment[];setComments(prev=>start?Array.from(new Map(prev.concat(items).map(x=>[x.id,x])).values()):items);setCommentOffset(start);setCommentMore(items.length===30);}
 const openComments=(p:Entry)=>{setCommentPost(p);setComments([]);setComment('');setCommentMore(false);void run(()=>loadComments(p));};
 const boxStyle=[s.card,{backgroundColor:c.card,borderColor:c.line}];
 if(!visible)return null;
 if(authLoading)return <Skeleton c={c} rows={2}/>;
 if(!client||!uid)return <View style={boxStyle}>{text('Городская лента')}{text('Войдите в аккаунт и создайте профиль, чтобы читать и публиковать записи. Тестовая сеть не предназначена для реальных персональных данных.',true)}{button('Перейти в профиль',onProfile,true)}</View>;
 return <View style={{gap:12}}>
 <View style={{flexDirection:'row',alignItems:'center',gap:8}}>{canPost&&<View style={{flex:1}}><ProButton c={c} label="Создать публикацию" primary icon="plus" onPress={()=>setComposeOpen(true)}/></View>}<ProButton c={c} label="Фильтры" icon="filter" onPress={()=>setFiltersOpen(true)}/></View>
 <Sheet c={c} title="Создание публикации" open={composeOpen} onClose={()=>setComposeOpen(false)}><ProButton c={c} label="Новая публикация" primary icon="edit" onPress={()=>{setComposeOpen(false);setDraft({...empty});}}/><ProButton c={c} label="Городское оповещение" icon="bell" onPress={()=>{setComposeOpen(false);setAlertRequest(v=>v+1);}}/></Sheet>
 <Sheet c={c} title="Фильтры главной" open={filtersOpen} onClose={()=>setFiltersOpen(false)}><ProButton c={c} label="Городские оповещения" primary={alertView&&!alertCategory} onPress={()=>{setAlertView(true);setAlertCategory('');setFiltersOpen(false);}}/>{Object.entries(alertCategories).map(([key,label])=><ProButton key={key} c={c} label={label} primary={alertView&&alertCategory===key} onPress={()=>{setAlertView(true);setAlertCategory(key);setFiltersOpen(false);}}/>)}{text('Темы публикаций',true)}
 <FilterStrip c={c} disabled={busy} items={(['',...Object.keys(newsCategories)] as (NewsKind|'')[]).map(key=>({key,label:key?newsCategories[key]:'Все темы',selected:newsFilter===key,onPress:()=>{setAlertView(false);setFiltersOpen(false);setNewsFilter(key);setRows([]);void run(()=>load(section,query,0,false,key));}}))}/>
 <FilterStrip c={c} disabled={busy} items={sections.map(([key,label])=>({key,label,selected:section===key,onPress:()=>{setAlertView(false);setFiltersOpen(false);setSection(key);setRows([]);setMore(false);void run(()=>load(key));}}))}/>
 </Sheet><CityAlerts c={c} visible={alertView} composeRequest={alertRequest} category={alertCategory}/>{!alertView&&<>
 <View style={s.row}>{button(search?'Скрыть поиск':'Поиск',()=>setSearch(v=>!v))}{button('Обновить',()=>void run(()=>load()))}</View>
 {search&&<>{input('Поиск записей и авторов',query,setQuery,100)}{button('Найти',()=>void run(()=>load(section,query)),true)}</>}
 {busy&&(!rows.length?<Skeleton c={c} rows={2}/>:<ActivityIndicator color={c.muted}/>)}
 {!!error&&text(error,true)}
 {ready&&!rows.length&&!busy&&<EmptyState c={c} icon="chat" title="Здесь пока тихо" description="Поделись первой историей или загляни в городские сообщества."/>}
 {!ready&&!busy&&button('Загрузить ленту',()=>void run(()=>load()))}
 {rows.map(p=><View key={p.id} style={boxStyle}>
 <View style={s.row}><Avatar c={c} name={p.author_name}/><View style={{flex:1}}><BadgeName c={c} name={p.author_name} color={badges[p.author_id]}/>{text('@'+p.username+' · '+new Date(p.published_at).toLocaleString('ru-RU'),true)}{p.edited&&text('Изменено',true)}</View></View>
 {text((p.news_pinned?'Закреплено · ':'')+(newsCategories[p.news_category]||'Общее'),true)}{!!p.body&&<Rich value={p.body} c={c}/>}
 {!!p.original_id&&<View style={[s.card,{borderColor:c.line}]}>{text('Репост · '+(p.original_author||''),true)}<Rich value={p.original_body||'Медиа или опрос в исходной записи'} c={c}/></View>}
 {p.media!=='none'&&<Attachment entry={p} c={c}/>}{p.media==='image'&&<PostGallery c={c} id={p.id}/>}
 {!!p.poll.length&&<View style={{gap:6}}>{text('Опрос · '+p.votes.reduce((a,b)=>a+Number(b),0)+' голосов'+(p.news_poll_closes_at&&new Date(p.news_poll_closes_at).getTime()<=Date.now()?' · завершён':''),true)}{p.poll.map((opt,i)=><View key={i}>{button((p.my_vote===i+1?'✓ ':'')+opt+' · '+(p.votes[i]||0),()=>act(p,'vote',String(i+1)),p.my_vote===i+1,!!p.news_poll_closes_at&&new Date(p.news_poll_closes_at).getTime()<=Date.now())}</View>)}</View>}
 <View style={{flexDirection:'row',alignItems:'center',gap:2,flexWrap:'wrap'}}>{postReactions.map(r=><CompactAction key={r.key} c={c} label={r.label} value={r.emoji} disabled={busy} selected={p.my_reaction===r.key} onPress={()=>{tactile();act(p,p.my_reaction===r.key?'unreact':'react',r.key);}}/>)}{text(String(p.reactions),true)}</View>
 <ContextActions c={c} disabled={busy} leading={<View style={{flexDirection:'row',alignItems:'center',gap:4,flexWrap:'wrap'}}><CompactAction c={c} icon="chat" label="Комментарии" value={String(p.comments)} disabled={busy} onPress={()=>openComments(p)}/><CompactAction c={c} icon="save" label={p.saved?'Убрать из сохранённых':'Сохранить'} selected={p.saved} disabled={busy} onPress={()=>act(p,p.saved?'unsave':'save')}/></View>} items={[...(canPost&&!p.original_id&&p.audience==='members'?[{label:'Репост',icon:'reply',onPress:()=>setDraft({...empty,original:p})} as MenuAction]:[]),...([{label:'Поделиться',icon:'share',onPress:()=>setSharePost(p.id)}] as MenuAction[]),...(p.author_id===uid?[...(canPost?[{label:'Изменить',icon:'edit',onPress:()=>setDraft({...empty,body:p.body,audience:p.audience,editing:p,news:p.news_category||'general',pin:!!p.news_pinned})} as MenuAction]:[]),{label:'Удалить',icon:'trash',danger:true,onPress:()=>remove(p)}] as MenuAction[]:[{label:'Жалоба',icon:'flag',onPress:()=>{setReport(p);setReason('');}}] as MenuAction[])]}/>
 </View>)}
 {more&&button('Загрузить ещё',()=>void run(()=>load(section,query,offset+20)))}</>}
 {sharePost&&<ShareObject c={c} kind="post" id={sharePost} open onClose={()=>setSharePost(null)}/>}
 <Modal visible={!!draft&&canPost} animationType="slide" onRequestClose={()=>{if(!busy){setAttachmentsOpen(false);setDraft(null);}}}><SafeAreaView style={{flex:1,backgroundColor:c.bg}}><ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{padding:20,gap:12}}>
 <View style={{flexDirection:'row',alignItems:'center',gap:10}}><BackButton c={c} onPress={()=>{if(!busy){setAttachmentsOpen(false);setDraft(null);}}}/><Text style={{color:c.text,fontSize:24,fontWeight:'800'}}>{draft?.editing?'Редактирование':draft?.original?'Репост':'Новая публикация'}</Text></View>
 {draft&&<>{input('Расскажите свою историю…',draft.body,v=>setDraft(d=>d?{...d,body:v}:d),3000,true)}
 {button('Добавить жирный текст',()=>setDraft(d=>d?{...d,body:(d.body+' **текст**').slice(0,3000)}:d))}
 {text('Категория новости',true)}<FilterStrip c={c} disabled={busy} items={(Object.keys(newsCategories) as NewsKind[]).map(key=>({key,label:newsCategories[key],selected:draft.news===key,onPress:()=>setDraft(d=>d?{...d,news:key}:d)}))}/>{draft.audience==='members'&&button(draft.pin?'Открепить публикацию':'Закрепить публикацию',()=>setDraft(d=>d?{...d,pin:!d.pin}:d),draft.pin)}
 {!draft.editing&&text('Публикация доступна всем зарегистрированным пользователям.',true)}
 {!draft.editing&&!draft.original&&<><View style={s.row}><ProButton c={c} icon="attachment" label="Вложения" disabled={busy} onPress={()=>setAttachmentsOpen(true)}/></View>{draft.asset&&<>{text(draft.extras.length?'Выбрано фото: '+(draft.extras.length+1):draft.asset.fileName||'Вложение выбрано',true)}{button('Убрать вложение',()=>setDraft(d=>d?{...d,asset:null,extras:[]}:d))}</>}{input('Опрос: 2–5 вариантов, каждый с новой строки',draft.poll,v=>setDraft(d=>d?{...d,poll:v}:d),505,true)}{!validPoll(parsePoll(draft.poll))&&text('Нужны 2–5 различных вариантов до 100 символов.',true)}</>}
 {draft.editing&&text('Можно изменить текст. Прежняя аудитория, вложения и варианты опроса сохраняются.',true)}
 <View style={{flexDirection:'row',gap:8}}><View style={{flex:1}}>{button(draft.editing?'Сохранить':'Опубликовать',publish,true,draft.editing?false:!validPost(draft.body,kindOf(draft.asset),parsePoll(draft.poll),draft.original?.id))}</View><View style={{flex:1}}>{button('Отмена',()=>{setAttachmentsOpen(false);setDraft(null);})}</View></View>
 </>}{!!error&&text(error,true)}{busy&&<ActivityIndicator color={c.muted}/>}</ScrollView><Sheet c={c} title="Вложения" open={!!draft&&attachmentsOpen} onClose={()=>setAttachmentsOpen(false)}><ProButton c={c} icon="image" label="Фото (до 5)" onPress={()=>{setAttachmentsOpen(false);choose('image');}}/><ProButton c={c} icon="video" label="Видео MP4" onPress={()=>{setAttachmentsOpen(false);choose('video');}}/></Sheet></SafeAreaView></Modal>
 <Modal visible={!!commentPost} animationType="slide" onRequestClose={()=>{if(!busy)setCommentPost(null);}}><SafeAreaView style={{flex:1,backgroundColor:c.bg}}><ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{padding:20,gap:12}}>
 <View style={{flexDirection:'row',alignItems:'center',gap:10}}><BackButton c={c} onPress={()=>{if(!busy)setCommentPost(null);}}/><Text style={{color:c.text,fontSize:24,fontWeight:'800'}}>Комментарии</Text></View>
 {input('Комментарий',comment,setComment,500,true)}
 {button('Отправить',()=>void run(async()=>{if(!commentPost||!client)return;const {error:e}=await client.rpc('kr_post_action',{pid:commentPost.id,operation:'comment',value:comment});if(e)throw e;setComment('');await loadComments(commentPost);await load();}),true,!validComment(comment))}
 {comments.map(v=><View key={v.id} style={boxStyle}>{text(v.author_name,true)}{text(v.body)}{(v.author_id===uid||commentPost?.author_id===uid)&&button('Удалить',()=>void run(async()=>{if(!client||!commentPost)return;const {error:e}=await client.rpc('kr_comment_delete',{cid:v.id});if(e)throw e;await loadComments(commentPost);await load();}))}</View>)}
 {commentMore&&button('Ещё комментарии',()=>void run(async()=>{if(commentPost)await loadComments(commentPost,commentOffset+30);}))}
 {!!error&&text(error,true)}</ScrollView></SafeAreaView></Modal>
 <Modal visible={!!report} animationType="slide" onRequestClose={()=>{if(!busy)setReport(null);}}><View style={[s.modal,{backgroundColor:c.bg,padding:20,gap:12}]}>{text('Причина жалобы')}{input('Опишите нарушение',reason,setReason,500,true)}{button('Отправить жалобу',()=>void run(async()=>{if(!client||!report)return;const {error:e}=await client.rpc('kr_post_action',{pid:report.id,operation:'report',value:reason});if(e)throw e;setReport(null);alert('Жалоба принята');}),true,reason.trim().length<5)}{!!error&&text(error,true)}{button('Отмена',()=>setReport(null))}</View></Modal>
 </View>;
}
const s=StyleSheet.create({card:{borderWidth:1,borderRadius:26,padding:16,gap:12},row:{flexDirection:'row',flexWrap:'wrap',alignItems:'center',gap:7},button:{minHeight:44,borderWidth:1,borderRadius:16,paddingHorizontal:12,paddingVertical:10,alignItems:'center',justifyContent:'center'},input:{borderWidth:1,borderRadius:22,padding:14,fontSize:16},media:{width:'100%',height:260,borderRadius:24,backgroundColor:'#151515'},modal:{flex:1,paddingTop:36}});
