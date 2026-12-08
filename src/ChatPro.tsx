import React,{useEffect,useRef,useState} from 'react';
import {ActivityIndicator,Alert,AppState,Image,Modal,Pressable,ScrollView,StyleSheet,Text,TextInput,View} from 'react-native';
import {useAudioRecorder,RecordingPresets,requestRecordingPermissionsAsync,setAudioModeAsync,useAudioPlayer,useAudioPlayerStatus} from 'expo-audio';
import * as ImagePicker from 'expo-image-picker';
import {manipulateAsync,SaveFormat} from 'expo-image-manipulator';
import {File} from 'expo-file-system';
import {useVideoPlayer,VideoView} from 'expo-video';
import {decode} from 'base64-arraybuffer';
import {supabase} from './backend';
import {validMessage,validGroupTitle,validChatBytes,chatMediaKey,chatMime,chatKindLabel,mergeMessages} from './chatLogic';
import type {ChatKind} from './chatLogic';
import type {Colors} from './designTheme';
import {CategoryGroup,CategoryRow,SectionHeading} from './CategoryUI';
import {ProButton,Skeleton,Avatar,EmptyState,useToast} from './DesignUI';
type Chat={id:string;kind:'direct'|'group';title:string;owner_id:string;unread:number;last_body:string;last_kind:string;last_at:string|null;member_count:number};
type Message={id:string;seq:number;sender_id:string;sender_name:string;body:string;kind:ChatKind;media_key:string;reply_body:string|null;reply_name:string|null;sent_at:string;edited:boolean;read_by:number};
type Person={id:string;display_name:string;username:string;is_owner?:boolean};
type Invitation={id:string;title:string;inviter_name:string};
type Attachment={kind:Exclude<ChatKind,'text'>;uri:string;asset?:ImagePicker.ImagePickerAsset};
const bucket='kr-chat-media';
function Action({c,label,onPress,primary=false,disabled=false}:{c:Colors;label:string;onPress:()=>void;primary?:boolean;disabled?:boolean}){return <ProButton c={c} label={label} onPress={onPress} primary={primary} disabled={disabled}/>;}
function Audio({url,c}:{url:string;c:Colors}){const player=useAudioPlayer(url);const status=useAudioPlayerStatus(player);return <Action c={c} label={status.playing?'Пауза':'▶ Голосовое сообщение'} onPress={()=>{if(status.playing)player.pause();else{if(status.didJustFinish)void player.seekTo(0);player.play();}}}/>;}
function Video({url}:{url:string}){const player=useVideoPlayer(url);return <VideoView player={player} nativeControls fullscreenOptions={{enable:true}} contentFit="contain" style={s.media}/>;}
function MessageMedia({message,c}:{message:Message;c:Colors}){const [url,setUrl]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState(false);
 const open=async()=>{if(!supabase||busy)return;setBusy(true);setError(false);try{const {data,error:e}=await supabase.storage.from(bucket).createSignedUrl(message.media_key,120);if(e||!data?.signedUrl)throw e||Error('media');setUrl(data.signedUrl);}catch{setError(true);}finally{setBusy(false);}};
 return <View style={{gap:6}}>{url&&(message.kind==='voice'?<Audio url={url} c={c}/>:message.kind==='video'?<Video url={url}/>:<Image source={{uri:url,cache:'reload'}} resizeMode="contain" style={s.media} onError={()=>{setUrl('');setError(true);}}/>)}<Action c={c} label={busy?'Загрузка…':url?'Закрыть вложение':error?'Повторить загрузку':chatKindLabel(message.kind)} disabled={busy} onPress={()=>url?setUrl(''):void open()}/></View>;
}
function VoiceRecorder({c,onDone,onError,disabled}:{c:Colors;onDone:(uri:string)=>void;onError:()=>void;disabled:boolean}){
 const recorder=useAudioRecorder(RecordingPresets.HIGH_QUALITY);
 const [recording,setRecording]=useState(false),[working,setWorking]=useState(false);
 const active=useRef(false),timer=useRef<ReturnType<typeof setTimeout>|null>(null),alive=useRef(true);
 const stop=async(keep:boolean)=>{if(!active.current)return;active.current=false;if(timer.current)clearTimeout(timer.current);timer.current=null;setWorking(true);try{await recorder.stop();const uri=recorder.uri;await setAudioModeAsync({allowsRecording:false});if(keep&&uri&&alive.current)onDone(uri);}catch{if(alive.current)onError();}finally{if(alive.current){setRecording(false);setWorking(false);}}};
 useEffect(()=>{alive.current=true;const sub=AppState.addEventListener('change',state=>{if(state!=='active')void stop(false);});return()=>{alive.current=false;sub.remove();if(timer.current)clearTimeout(timer.current);if(active.current){active.current=false;void recorder.stop().catch(()=>{}).finally(()=>{void setAudioModeAsync({allowsRecording:false}).catch(()=>{});});}};},[recorder]);
 const start=async()=>{if(working||active.current)return;setWorking(true);try{const p=await requestRecordingPermissionsAsync();if(!p.granted)throw Error('mic');await setAudioModeAsync({allowsRecording:true,playsInSilentMode:true});await recorder.prepareToRecordAsync();if(!alive.current||AppState.currentState!=='active'){await recorder.stop().catch(()=>{});await setAudioModeAsync({allowsRecording:false});return;}recorder.record();active.current=true;setRecording(true);timer.current=setTimeout(()=>void stop(true),60000);}catch{await setAudioModeAsync({allowsRecording:false}).catch(()=>{});if(alive.current)onError();}finally{if(alive.current)setWorking(false);}};
 return <View style={s.row}>{recording?<><Text style={{color:c.text}}>● Запись (до 60 сек.)</Text><Action c={c} label="Готово" disabled={working} onPress={()=>void stop(true)} primary/><Action c={c} label="Отменить" disabled={working} onPress={()=>void stop(false)}/></>:<Action c={c} label="Записать голосовое" disabled={disabled||working} onPress={()=>void start()}/>}</View>;
}
export function ChatPro({colors:c,onProfile}:{colors:Colors;onProfile:()=>void}){
 const [uid,setUid]=useState<string|null>(null),[loading,setLoading]=useState(!!supabase);
 useEffect(()=>{if(!supabase)return;let alive=true;const {data:{subscription}}=supabase.auth.onAuthStateChange((_event,session)=>{if(alive){setUid(session?.user.id||null);setLoading(false);}});return()=>{alive=false;subscription.unsubscribe();};},[]);
 if(loading)return <Skeleton c={c} rows={3}/>;
 if(!supabase||!uid)return <View style={{gap:10}}><Text style={{color:c.muted}}>Войдите в аккаунт и создайте профиль, чтобы общаться.</Text><Action c={c} label="Перейти в профиль" onPress={onProfile} primary/></View>;
 return <ChatSession key={uid} uid={uid} c={c}/>;
}
function ChatSession({uid,c}:{uid:string;c:Colors}){
 const client=supabase!;
 const [chats,setChats]=useState<Chat[]>([]),[invitations,setInvitations]=useState<Invitation[]>([]),[friends,setFriends]=useState<Person[]>([]),[active,setActive]=useState<Chat|null>(null),[messages,setMessages]=useState<Message[]>([]),[older,setOlder]=useState(false),[roster,setRoster]=useState<Person[]>([]),[typing,setTyping]=useState<string[]>([]),[body,setBody]=useState(''),[attachment,setAttachment]=useState<Attachment|null>(null),[reply,setReply]=useState<Message|null>(null),[edit,setEdit]=useState<Message|null>(null),[groupTitle,setGroupTitle]=useState(''),[setup,setSetup]=useState(false),[membersOpen,setMembersOpen]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState(''),[connected,setConnected]=useState(false);
 const lock=useRef(false),live=useRef(true),activeRef=useRef<Chat|null>(null),request=useRef(0),lastTyping=useRef(0),scroll=useRef<ScrollView>(null),refreshLock=useRef(false),refreshPending=useRef(false),realtimeReady=useRef(false);
 useEffect(()=>{live.current=true;return()=>{live.current=false;request.current++;};},[]);
 const text=(v:string,muted=false)=><Text style={{color:muted?c.muted:c.text,lineHeight:21}}>{v}</Text>;
 const button=(label:string,action:()=>void,primary=false,disabled=false)=><Action c={c} label={label} onPress={action} primary={primary} disabled={disabled||busy}/>;
 const input=(label:string,value:string,set:(v:string)=>void,maxLength:number,multiline=false)=><TextInput accessibilityLabel={label} placeholder={label} placeholderTextColor={c.muted} value={value} onChangeText={set} editable={!busy} maxLength={maxLength} multiline={multiline} style={[s.input,{color:c.text,borderColor:c.line,backgroundColor:c.subtle}]}/>;
 const errorMessage=(e:unknown)=>{const x=e as {code?:string;message?:string};return x.code==='PGRST202'||x.code==='42P01'?'Установите миграцию 004_messenger_pro.sql.':x.message==='media-size'?'Размер вложения должен быть до 20 МБ.':'Действие недоступно. Проверьте подключение, дружбу и права в чате.';};
 const call=async(name:string,args:Record<string,unknown>={})=>{const {data,error:e}=await client.rpc(name,args);if(e)throw e;return data;};
 const run=async(fn:()=>Promise<void>)=>{if(lock.current)return;lock.current=true;setBusy(true);setError('');try{await fn();}catch(e){if(live.current)setError(errorMessage(e));}finally{lock.current=false;if(live.current)setBusy(false);}};
 const close=()=>{request.current++;activeRef.current=null;setActive(null);setMessages([]);setRoster([]);setTyping([]);setBody('');setAttachment(null);setReply(null);setEdit(null);setMembersOpen(false);};
 async function list(){const [a,b]=await Promise.all([call('kr_chat_list'),call('kr_chat_invitations')]);if(!live.current)return [] as Chat[];const items=(a||[]) as Chat[];setChats(items);setInvitations((b||[]) as Invitation[]);return items;}
 async function loadMessages(chat:Chat,before?:number,reset=false){const token=request.current;const raw=await call('kr_chat_messages',{cid:chat.id,before_seq:before??null});if(!live.current||token!==request.current||activeRef.current?.id!==chat.id)return;
 const items=(raw||[]) as Message[];
 // Replace the newest page on refresh so server-side removals are reflected; older pages are loaded on demand.
 setMessages(prev=>before?mergeMessages(prev,items):mergeMessages(reset?[]:prev.filter(m=>items.length===40&&m.seq<items[items.length-1].seq),items));
 if(before||reset||items.length<40)setOlder(items.length===40);
 if(!before&&items.length&&AppState.currentState==='active')await call('kr_chat_read',{cid:chat.id,through_seq:items[0].seq});
 }
 async function refresh(){if(!live.current||AppState.currentState!=='active')return;if(refreshLock.current){refreshPending.current=true;return;}refreshLock.current=true;try{const items=await list();const chat=activeRef.current;if(chat){const updated=items.find(x=>x.id===chat.id);if(!updated){close();return;}activeRef.current=updated;setActive(updated);await loadMessages(updated,undefined,true);const names=await call('kr_chat_typing_names',{cid:chat.id});if(live.current&&activeRef.current?.id===chat.id)setTyping((names||[]).map((x:{display_name:string})=>x.display_name));}}catch(e){if(live.current){setError(errorMessage(e));close();setChats([]);setInvitations([]);}}finally{refreshLock.current=false;if(refreshPending.current&&live.current){refreshPending.current=false;void refresh();}}}
 useEffect(()=>{void refresh();const channel=client.channel('kr-chat-'+uid).on('postgres_changes',{event:'*',schema:'public',table:'kr_chat_signal',filter:'user_id=eq.'+uid},()=>{void refresh();}).subscribe(status=>{realtimeReady.current=status==='SUBSCRIBED';if(live.current)setConnected(realtimeReady.current);if(realtimeReady.current)void refresh();});let tick=0;const timer=setInterval(()=>{tick++;if(activeRef.current||!realtimeReady.current||tick%6===0)void refresh();},5000);const sub=AppState.addEventListener('change',state=>{if(state==='active')void refresh();});return()=>{clearInterval(timer);sub.remove();void client.removeChannel(channel);};},[uid]);
 const loadFriends=async()=>{const result:Person[]=[];for(let page=0;page<10;page++){const data=(await call('kr_people',{section:'friends',query:'',page_offset:page*30})||[]) as Person[];result.push(...data);if(data.length<30)break;}if(live.current)setFriends(result);};
 const enter=async(chat:Chat)=>{request.current++;activeRef.current=chat;setActive(chat);setMessages([]);setOlder(false);setBody('');setAttachment(null);setReply(null);setEdit(null);setTyping([]);setSetup(false);setMembersOpen(false);await loadMessages(chat,undefined,true);};
 const enterId=async(id:string)=>{const items=await list();const chat=items.find(v=>v.id===id);if(!chat)throw Error('chat');await enter(chat);};
 const choose=async(kind:'image'|'video')=>{const p=await ImagePicker.launchImageLibraryAsync({mediaTypes:kind==='image'?['images']:['videos'],quality:1,exif:false});if(p.canceled||!p.assets[0])return;const a=p.assets[0];if(kind==='video'&&a.mimeType&&a.mimeType!=='video/mp4')throw Error('format');if(kind==='video'&&a.fileSize&&!validChatBytes(a.fileSize))throw Error('media-size');setAttachment({kind,uri:a.uri,asset:a});};
 const send=()=>void run(async()=>{if(!active)return;const chat=active;const kind=attachment?.kind||'text';if(edit){await call('kr_chat_edit',{mid:edit.id,content:body});setEdit(null);setBody('');await loadMessages(chat,undefined,true);return;}if(!validMessage(body,kind))return;let bytes:ArrayBuffer|null=null;
 if(attachment?.kind==='image'&&attachment.asset){const a=attachment.asset;const resize=Math.max(a.width,a.height)>1600?[{resize:a.width>=a.height?{width:1600}:{height:1600}}]:[];const r=await manipulateAsync(a.uri,resize,{compress:.83,format:SaveFormat.JPEG,base64:true});if(!r.base64)throw Error('image');bytes=decode(r.base64);}
 else if(attachment){const f=new File(attachment.uri);if(!validChatBytes(f.size))throw Error('media-size');bytes=await f.arrayBuffer();}
 if(bytes&&!validChatBytes(bytes.byteLength))throw Error('media-size');
 const mid=await call('kr_chat_send',{cid:chat.id,content:body,media_kind:kind,reply:reply?.id||null}) as string;
 if(bytes){const key=chatMediaKey(uid,mid,kind);try{const {error:e}=await client.storage.from(bucket).upload(key,bytes,{contentType:chatMime(kind),upsert:false,cacheControl:'0'});if(e)throw e;await call('kr_chat_publish',{mid});}catch(e){await client.rpc('kr_chat_delete',{mid});await client.storage.from(bucket).remove([key]);throw e;}}
 setBody('');setReply(null);setAttachment(null);await loadMessages(chat,undefined,true);await list();});
 const typeBody=(v:string)=>{setBody(v);const chat=activeRef.current;if(chat&&v.trim()&&Date.now()-lastTyping.current>3000){lastTyping.current=Date.now();void client.rpc('kr_chat_set_typing',{cid:chat.id}).then(()=>{});}};
 const remove=(m:Message)=>Alert.alert('Удаление','Удалить сообщение для всех участников?',[{text:'Отмена',style:'cancel'},{text:'Удалить',style:'destructive',onPress:()=>void run(async()=>{await call('kr_chat_delete',{mid:m.id});if(m.media_key)await client.storage.from(bucket).remove([m.media_key]);if(active)await loadMessages(active,undefined,true);})}]);
 const showMembers=()=>void run(async()=>{if(!active)return;const data=await call('kr_chat_roster',{cid:active.id});setRoster((data||[]) as Person[]);if(active.owner_id===uid)await loadFriends();setMembersOpen(true);});
 const card=[s.card,{backgroundColor:c.card,borderColor:c.line}];
 return <View style={{gap:12}}>
 {text(connected?'Синхронизация подключена':'Проверка новых сообщений каждые 5 секунд',true)}
 <CategoryGroup c={c} title="Общение"><CategoryRow c={c} icon="plus" label="Новый чат" detail="Личный диалог или группа" disabled={busy} onPress={()=>void run(async()=>{await loadFriends();setSetup(true);})}/><CategoryRow c={c} icon="refresh" label="Обновить" last navigate={false} disabled={busy} onPress={()=>void run(async()=>{await list();})}/></CategoryGroup>
 {busy&&<ActivityIndicator color={c.muted}/>} {!!error&&text(error,true)}
 {!!invitations.length&&<SectionHeading c={c} title="Приглашения"/>}
 {invitations.map(i=><View key={i.id} style={card}>{text('Приглашение: '+i.title)}{text('От '+i.inviter_name,true)}<View style={s.row}>{button('Принять',()=>void run(async()=>{await call('kr_chat_invitation_answer',{cid:i.id,accept:true});await enterId(i.id);}),true)}{button('Отклонить',()=>void run(async()=>{await call('kr_chat_invitation_answer',{cid:i.id,accept:false});await list();}))}</View></View>)}
 <SectionHeading c={c} title="Мои диалоги"/>
 {!chats.length&&!busy&&<EmptyState c={c} icon="chat" title="Пока нет диалогов" description="Добавь земляков в друзья и начни общение."/>}
 {chats.map(chat=><Pressable key={chat.id} style={card} disabled={busy} onPress={()=>void run(()=>enter(chat))}><View style={{flexDirection:'row',gap:12,alignItems:'center'}}><Avatar c={c} name={chat.title} size={50}/><View style={{flex:1,gap:5}}><Text numberOfLines={1} style={{color:c.text,fontSize:16,fontWeight:'800'}}>{chat.title}</Text><Text numberOfLines={2} style={{color:c.muted,fontSize:13,lineHeight:18}}>{chat.last_body||(chat.last_kind?chatKindLabel(chat.last_kind):'Пока нет сообщений')}</Text>{chat.kind==='group'&&text('Участников: '+chat.member_count,true)}</View>{chat.unread>0&&<View style={{backgroundColor:c.accent,borderRadius:14,minWidth:26,padding:6,alignItems:'center'}}><Text style={{color:c.inverse,fontSize:12,fontWeight:'800'}}>{chat.unread>99?'99+':chat.unread}</Text></View>}</View></Pressable>)}
 <Modal visible={setup} animationType="slide" onRequestClose={()=>{if(!busy)setSetup(false);}}><View style={[s.modal,{backgroundColor:c.bg}]}><ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={s.pad}>{text('Новый диалог · друзья')}{friends.map(f=><View key={f.id}>{button(f.display_name+' @'+f.username,()=>void run(async()=>enterId(await call('kr_chat_open',{target_id:f.id}) as string)))}</View>)}{text('Новая группа')}{input('Название группы',groupTitle,setGroupTitle,70)}{button('Создать группу',()=>void run(async()=>{const id=await call('kr_chat_create',{title_text:groupTitle}) as string;setGroupTitle('');await enterId(id);}),true,!validGroupTitle(groupTitle))}{!!error&&text(error,true)}{button('Закрыть',()=>setSetup(false))}</ScrollView></View></Modal>
 <Modal visible={!!active} animationType="slide" onRequestClose={()=>{if(!busy)close();}}><View style={[s.modal,{backgroundColor:c.bg}]}>
 <View style={[s.pad,{gap:6}]}><Text style={{color:c.text,fontWeight:'800',fontSize:24}}>{active?.title}</Text><View style={s.row}>{button('Назад',close)}{active?.kind==='group'&&button('Участники',showMembers)}{active?.kind==='group'&&button('Выйти из группы',()=>Alert.alert('Выход','Покинуть группу?',[{text:'Отмена'},{text:'Выйти',onPress:()=>void run(async()=>{if(active)await call('kr_chat_leave',{cid:active.id});close();await list();})}]))}</View>{typing.length>0&&text(typing.join(', ')+' печатает…',true)}</View>
 <ScrollView ref={scroll} style={{flex:1}} keyboardShouldPersistTaps="handled" contentContainerStyle={{paddingHorizontal:14,gap:10,paddingBottom:16}}>
 {older&&button('Предыдущие сообщения',()=>void run(async()=>{if(active&&messages.length)await loadMessages(active,messages[0].seq);}))}
 {messages.map(m=><View key={m.id} style={[card,{alignSelf:m.sender_id===uid?'flex-end':'flex-start',maxWidth:'90%',minWidth:'44%',backgroundColor:m.sender_id===uid?c.soft:c.card,borderBottomRightRadius:m.sender_id===uid?6:22,borderBottomLeftRadius:m.sender_id===uid?22:6}]}>{text(m.sender_name,true)}{!!m.reply_name&&text('↳ '+m.reply_name+': '+(m.reply_body||'Вложение'),true)}{!!m.body&&text(m.body)}{m.kind!=='text'&&<MessageMedia message={m} c={c}/>}
 {text(new Date(m.sent_at).toLocaleTimeString('ru-RU',{hour:'2-digit',minute:'2-digit'})+(m.edited?' · изменено':'')+(m.sender_id===uid?(m.read_by>0?' · Прочитано: '+m.read_by:' · Отправлено'):''),true)}
 <View style={s.row}>{button('Ответить',()=>{setEdit(null);setReply(m);})}{m.sender_id===uid&&button('Изменить',()=>{setReply(null);setAttachment(null);setEdit(m);setBody(m.body);})}{m.sender_id===uid&&button('Удалить',()=>remove(m))}</View></View>)}
 </ScrollView>
 <View style={[s.pad,{borderTopWidth:1,borderColor:c.line,gap:6}]}>
 {reply&&<View style={s.row}>{text('Ответ: '+reply.sender_name,true)}{button('Отмена',()=>setReply(null))}</View>}{edit&&<View style={s.row}>{text('Редактирование',true)}{button('Отмена',()=>{setEdit(null);setBody('');})}</View>}
 {attachment&&<View style={s.row}>{text(chatKindLabel(attachment.kind),true)}{button('Убрать',()=>setAttachment(null))}</View>}
 {input('Сообщение',body,typeBody,4000,true)}
 {!edit&&<View style={s.row}>{button('Фото',()=>void run(()=>choose('image')))}{button('Видео',()=>void run(()=>choose('video')))}{active&&<VoiceRecorder key={active.id} c={c} disabled={busy} onDone={uri=>setAttachment({kind:'voice',uri})} onError={()=>setError('Не удалось записать голосовое сообщение. Проверьте разрешение микрофона.')}/>}</View>}
 {button(edit?'Сохранить':'Отправить',send,true,edit?body.length>4000||edit.kind==='text'&&!body.trim():!validMessage(body,attachment?.kind||'text'))}
 {button('К последним сообщениям',()=>scroll.current?.scrollToEnd({animated:true}))}
 {!!error&&text(error,true)}{busy&&<ActivityIndicator color={c.muted}/>}
 </View></View></Modal>
 <Modal visible={membersOpen&&!!active} animationType="slide" onRequestClose={()=>setMembersOpen(false)}><View style={[s.modal,{backgroundColor:c.bg}]}><ScrollView contentContainerStyle={s.pad}>{text('Участники группы')}{roster.map(p=><View key={p.id} style={card}>{text(p.display_name+(p.is_owner?' · Владелец':''))}{active?.owner_id===uid&&p.id!==uid&&button('Удалить участника',()=>void run(async()=>{if(!active)return;await call('kr_chat_leave',{cid:active.id,target_id:p.id});setRoster((await call('kr_chat_roster',{cid:active.id})||[]) as Person[]);}))}</View>)}{active?.owner_id===uid&&<>{text('Пригласить друзей')}{friends.filter(f=>!roster.some(r=>r.id===f.id)).map(f=><View key={f.id}>{button('Пригласить '+f.display_name,()=>void run(async()=>{if(active){await call('kr_chat_invite',{cid:active.id,target_id:f.id});Alert.alert('Приглашение отправлено');}}))}</View>)}</>}{!!error&&text(error,true)}{button('Закрыть',()=>setMembersOpen(false))}</ScrollView></View></Modal>
 </View>;
}
const s=StyleSheet.create({row:{flexDirection:'row',flexWrap:'wrap',alignItems:'center',gap:7},card:{borderWidth:1,borderRadius:22,padding:16,gap:12},button:{minHeight:42,borderWidth:1,borderRadius:12,paddingVertical:9,paddingHorizontal:12,alignItems:'center',justifyContent:'center'},input:{borderWidth:1,borderRadius:16,padding:14,fontSize:16,maxHeight:110},modal:{flex:1,paddingTop:30},pad:{padding:14,gap:10},media:{width:'100%',height:220,borderRadius:18,backgroundColor:'#151515'}});
