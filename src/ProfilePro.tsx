import React,{useEffect,useRef,useState} from 'react';
import {ActivityIndicator,Alert,AppState,Image,Modal,Pressable,ScrollView,StyleSheet,View} from 'react-native';
import {Text,TextInput} from './Typography';
import {Image as ExpoImage} from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import {manipulateAsync,SaveFormat} from 'expo-image-manipulator';
import {decode} from 'base64-arraybuffer';
import {supabase} from './backend';
import {friendAction,mediaPath,profileSections,validSearch,validStatus,validVerification} from './profileLogic';
import type {Person,Section,Visibility} from './profileLogic';
import type {Colors} from './designTheme';
import {CategoryGroup,CategoryRow} from './CategoryUI';
import {Sheet} from './ExperienceUI';
import {useAppDialog} from './AppDialog';
import {Image as ExpoImage} from 'expo-image';
import {mediaUrl,mediaUrls} from './mediaCache';
import {ProfilePosts} from './ProfilePosts';
import {Icon} from './Icons';
import {SafeAreaView} from 'react-native-safe-area-context';
import {BackButton} from './BackButton';
import {BadgeName,useBadges,ShareObject} from './GovernanceUI';
import {ProButton,Skeleton,Avatar,EmptyState,useToast} from './DesignUI';
type Extra={status:string;visibility:Visibility;discoverable:boolean;avatar:boolean;cover:boolean;verified:boolean};
type Stats={friends:number;followers:number;following:number;incoming:number;verification:string;can_review:boolean};
type Review={id:string;display_name:string;username:string;reason:string};
const initial:Extra={status:'',visibility:'members',discoverable:false,avatar:false,cover:false,verified:false};
const counts:Stats={friends:0,followers:0,following:0,incoming:0,verification:'none',can_review:false};
const bucket='kr-profile-media';
const logo=require('../assets/icon-polished.png');
const visibilityNames:Record<Visibility,string>={members:'Открытый профиль',friends:'Только друзья',private:'Закрытый профиль'};
export function ProfileMedia({id,kind,enabled,c,revision=0}:{id:string;kind:'avatar'|'cover';enabled:boolean;c:Colors;revision?:number}){
 const [url,setUrl]=useState<string|null>(null);
 useEffect(()=>{setUrl(null);if(!supabase||!enabled)return;let alive=true;
  const refresh=async(force=false)=>{try{const url=await mediaUrl(bucket,mediaPath(id,kind),force);if(alive)setUrl(url||null);}catch{if(alive)setUrl(null);}};
  void refresh(revision>0);const timer=setInterval(()=>{if(AppState.currentState==='active')void refresh(true);},45000);
  return()=>{alive=false;clearInterval(timer);};
 },[id,kind,enabled,revision]);
 if(kind==='cover')return url?<ExpoImage source={{uri:url}} cachePolicy="memory" contentFit="cover" style={s.cover}/>:<View style={[s.cover,{backgroundColor:c.line,justifyContent:'center',alignItems:'center'}]}><Text style={{color:c.muted}}>K.RU</Text></View>;
 return <ExpoImage source={url?{uri:url}:logo} cachePolicy="memory" contentFit="cover" style={s.avatar}/>;
}
export type ProfileArea='appearance'|'privacy'|'people'|'blocked'|'verification';
export function ProfilePro({uid,colors:c,area='appearance',initialSection,onOpenChat}:{uid:string;colors:Colors;area?:ProfileArea;initialSection?:Section;onOpenChat?:(id:string)=>void}){
 const alert=useAppDialog();
 const privacySelected=useRef(false);
 const [extra,setExtra]=useState<Extra>(initial),[draft,setDraft]=useState<Extra>(initial),[stats,setStats]=useState<Stats>(counts),[loaded,setLoaded]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState(''),[revision,setRevision]=useState(0),[section,setSection]=useState<Section>(initialSection||(area==='blocked'?'blocked':'friends')),[query,setQuery]=useState(''),[rows,setRows]=useState<Person[]>([]),[page,setPage]=useState(0),[more,setMore]=useState(false),[reason,setReason]=useState(''),[queue,setQueue]=useState<Review[]>([]),[reviewOpen,setReviewOpen]=useState(false),[sectionsOpen,setSectionsOpen]=useState(false),[selected,setSelected]=useState<string|null>(null);
 const badges=useBadges('profile',rows.map(p=>p.id),uid);
 const avatarKey=rows.filter(p=>p.avatar&&!p.blocked).map(p=>p.id).sort().join(','),[peopleAvatars,setPeopleAvatars]=useState<{key:string;uid:string;map:Record<string,string>}|null>(null);
 useEffect(()=>{setPeopleAvatars(null);if(!supabase||!avatarKey)return;let alive=true;const client=supabase,ids=avatarKey.split(',');const load=async()=>{if(AppState.currentState!=='active')return;try{const urls=await mediaUrls(bucket,ids.map(id=>mediaPath(id,'avatar')));if(!alive)return;setPeopleAvatars({key:avatarKey,uid,map:Object.fromEntries(ids.map(id=>[id,urls[mediaPath(id,'avatar')]||'']))});}catch{if(alive)setPeopleAvatars(null);}};void load();const timer=setInterval(()=>void load(),45000);return()=>{alive=false;clearInterval(timer);};},[uid,avatarKey]);
 const lock=useRef(false),active=useRef(true);
 useEffect(()=>{active.current=true;return()=>{active.current=false;};},[]);
 const client=supabase;
 const run=async(fn:()=>Promise<void>)=>{if(!client||lock.current)return;lock.current=true;setBusy(true);setError('');try{await fn();}catch(e){if(active.current){const x=e as {code?:string;message?:string};setError(x?.code==='42703'||x?.code==='PGRST202'?'Установите миграцию Профили PRO (002_profiles_pro.sql).':x?.message==='Фото превышает 5 МБ'?'Фото превышает 5 МБ.':'Операция не выполнена. Проверьте соединение и настройки сервера.');}}finally{lock.current=false;if(active.current)setBusy(false);}};
 async function refresh(){if(!client)return;const [p,n]=await Promise.all([client.from('kr_profiles').select('status,visibility,discoverable,avatar,cover,verified').eq('id',uid).single(),client.rpc('kr_profile_stats')]);if(p.error)throw p.error;if(n.error)throw n.error;if(!active.current)return;const v=p.data as Extra;setExtra(v);setDraft(v);setStats(n.data as Stats);setLoaded(true);}
 useEffect(()=>{void run(async()=>{if(area==='people'||area==='blocked')await Promise.all([refresh(),list(initialSection||(area==='blocked'?'blocked':'friends'))]);else await refresh();});},[uid]);
 async function list(next:Section=section,offset=0){if(!client)return;if(next==='search'&&!validSearch(query)){setRows([]);setMore(false);setPage(0);return;}const {data,error:e}=await client.rpc('kr_people',{section:next,query:query.trim(),page_offset:offset});if(e)throw e;if(!active.current)return;const items=(data||[]) as Person[];setRows(prev=>offset?Array.from(new Map(prev.concat(items).map(item=>[item.id,item])).values()):items);setPage(offset);setMore(items.length===30);}
 const changeSection=(next:Section)=>{setSection(next);setSelected(null);setSectionsOpen(false);setRows([]);setMore(false);setPage(0);void run(()=>list(next));};
 const save=()=>void run(async()=>{if(!client||!validStatus(draft.status))return;const {error:e}=await client.from('kr_profiles').update({status:draft.status.trim(),discoverable:draft.discoverable}).eq('id',uid);if(e)throw e;if(privacySelected.current&&(draft.visibility==='members'||draft.visibility==='private')){const r=await client.rpc('kr_profile_privacy_set',{mode_value:draft.visibility==='members'?'open':'closed'});if(r.error)throw r.error;privacySelected.current=false;}await refresh();await list();});
 const upload=(kind:'avatar'|'cover')=>void run(async()=>{if(!client)return;
  const picked=await ImagePicker.launchImageLibraryAsync({mediaTypes:['images'],allowsEditing:true,aspect:kind==='avatar'?[1,1]:[3,1],quality:1,exif:false});
  if(picked.canceled)return;const a=picked.assets[0];if(!a)return;
  const max=kind==='avatar'?768:1500;const longest=Math.max(a.width,a.height);const actions=longest>max?[{resize:a.width>=a.height?{width:max}:{height:max}}]:[];
  const result=await manipulateAsync(a.uri,actions,{compress:0.82,format:SaveFormat.JPEG,base64:true});
  if(!result.base64)throw Error('Фото недоступно');const bytes=decode(result.base64);if(bytes.byteLength>5242880)throw Error('Фото превышает 5 МБ');
  const {error:e}=await client.storage.from(bucket).upload(mediaPath(uid,kind),bytes,{contentType:'image/jpeg',upsert:true,cacheControl:'0'});if(e)throw e;
  const {error:p}=await client.from('kr_profiles').update({[kind]:true}).eq('id',uid);if(p)throw p;setRevision(v=>v+1);await refresh();
 });
 const remove=(kind:'avatar'|'cover')=>void run(async()=>{if(!client)return;const {error:e}=await client.from('kr_profiles').update({[kind]:false}).eq('id',uid);if(e)throw e;setRevision(v=>v+1);await refresh();const {error:p}=await client.storage.from(bucket).remove([mediaPath(uid,kind)]);if(p)throw p;});
 const act=(person:Person,operation:string)=>void run(async()=>{if(!client)return;const {error:e}=await client.rpc('kr_social_action',{target_id:person.id,operation});if(e)throw e;await Promise.all([refresh(),list()]);});
 const confirm=(p:Person)=>alert('Чёрный список','Блокировка удалит дружбу и взаимные подписки. Продолжить?',[{text:'Отмена',style:'cancel'},{text:'Заблокировать',style:'destructive',onPress:()=>act(p,'block')}]);
 const loadQueue=async()=>{if(!client)return;const {data,error:e}=await client.rpc('kr_verification_queue');if(e)throw e;setQueue((data||[]) as Review[]);};
 const review=(id:string,approve:boolean)=>void run(async()=>{if(!client)return;const {error:e}=await client.rpc('kr_review_verification',{target_id:id,approve});if(e)throw e;await loadQueue();});
 const request=()=>void run(async()=>{if(!client||!validVerification(reason))return;const {error:e}=await client.rpc('kr_request_verification',{description:reason.trim()});if(e)throw e;setReason('');await refresh();});
 const text=(v:string,muted=false)=><Text style={{color:muted?c.muted:c.text,lineHeight:20}}>{v}</Text>;
 const heading=(v:string)=><Text style={{color:c.text,fontWeight:'800',fontSize:21,marginTop:8}}>{v}</Text>;
 const button=(label:string,action:()=>void,primary=false,disabled=false)=><ProButton c={c} label={label} onPress={action} primary={primary} disabled={busy||disabled}/>;
 const input=(label:string,value:string,set:(v:string)=>void,maxLength:number,multiline=false)=><TextInput accessibilityLabel={label} placeholder={label} placeholderTextColor={c.muted} value={value} onChangeText={set} maxLength={maxLength} multiline={multiline} editable={!busy} style={[s.input,{color:c.text,borderColor:c.line,backgroundColor:c.subtle}]}/>;
 if(!loaded&&area!=='people'&&area!=='blocked')return <View style={s.group}>{heading('Профили PRO')}{busy?<Skeleton c={c} rows={1}/>:button('Загрузить профиль',()=>void run(refresh))}{!!error&&text(error,true)}</View>;
 return <View style={s.group}>
 {area==='appearance'&&<>
 <ProfileMedia id={uid} kind="cover" enabled={extra.cover} c={c} revision={revision}/>
 <View style={s.row}><ProfileMedia id={uid} kind="avatar" enabled={extra.avatar} c={c} revision={revision}/><View style={{flex:1,gap:5}}>{extra.verified&&text('✓ Подтверждённый профиль')}{text(extra.status||'Статус не установлен',true)}</View></View>
 <View style={s.row}>{button('Аватар',()=>upload('avatar'))}{button('Обложка',()=>upload('cover'))}</View>
 {extra.avatar&&button('Удалить аватар',()=>remove('avatar'))}{extra.cover&&button('Удалить обложку',()=>remove('cover'))}
 <View style={{flexDirection:'row',gap:6}}>{[['Друзья',stats.friends],['Подписчики',stats.followers],['Подписки',stats.following]].map(([label,count])=><View key={label} style={{flex:1,backgroundColor:c.soft,borderRadius:22,padding:10,alignItems:'center',gap:4}}><Text style={{color:c.text,fontSize:23,fontWeight:'900'}}>{count}</Text><Text numberOfLines={1} adjustsFontSizeToFit style={{color:c.muted,fontSize:11}}>{label}</Text></View>)}</View>
 </>}
 {area==='privacy'&&<>
 {input('Личный статус',draft.status,v=>setDraft(p=>({...p,status:v})),100)}
 <CategoryGroup c={c} title="Видимость профиля (закрытый оставляет имя и фото)">{(['members','private'] as const).map((v,i)=><CategoryRow key={v} c={c} icon="shield" label={visibilityNames[v]} selected={draft.visibility===v} disabled={busy} last={i===1} onPress={()=>{privacySelected.current=true;setDraft(p=>({...p,visibility:v}));}}/>)}</CategoryGroup>
 <CategoryGroup c={c} title="Поиск"><CategoryRow c={c} icon="search" label="Показывать меня в поиске" value={draft.discoverable?'Вкл.':'Выкл.'} selected={draft.discoverable} disabled={busy} last onPress={()=>setDraft(p=>({...p,discoverable:!p.discoverable}))}/></CategoryGroup>
 {text('Скрытый профиль не участвует в поиске. Для режима «Только друзья» в поиске видны лишь имя, ник и значок.',true)}
 {button('Сохранить настройки',save,true,!validStatus(draft.status))}
 </>}
 {(area==='people'||area==='blocked')&&<>
 {area==='people'&&<><View style={{flexDirection:'row',alignItems:'center',gap:10}}><Icon name="communities" size={25} color={c.text}/><Text style={{flex:1,color:c.text,fontSize:23,fontWeight:'800'}}>Друзья</Text></View><View style={{flexDirection:'row',alignItems:'center',gap:8}}><View style={{flex:1}}>{input('Имя или @username',query,v=>{setQuery(v);if(section==='search'){setRows([]);setMore(false);}},70)}</View><Pressable accessibilityLabel="Найти жителей" disabled={busy||!validSearch(query)} onPress={()=>{setSection('search');setSelected(null);void run(()=>list('search'));}} style={{width:44,height:44,borderRadius:22,backgroundColor:c.soft,alignItems:'center',justifyContent:'center'}}><Icon name="search" color={c.text}/></Pressable></View><CategoryGroup c={c}><CategoryRow c={c} icon="search" label="Найти жителей" detail="По имени или @адресу" disabled={busy} onPress={()=>changeSection('search')}/><CategoryRow c={c} icon="user" label="Входящие заявки" value={String(stats.incoming)} last disabled={busy} onPress={()=>changeSection('incoming')}/></CategoryGroup><View style={{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:8}}><Text style={{flex:1,fontSize:17,fontWeight:'800',color:c.text}}>{profileSections.find(([v])=>v===section)?.[1]}{section==='friends'?' '+stats.friends:section==='followers'?' '+stats.followers:section==='following'?' '+stats.following:''}</Text><ProButton c={c} label="Списки" icon="down" disabled={busy} onPress={()=>setSectionsOpen(true)}/></View><Sheet c={c} title="Списки" open={sectionsOpen} onClose={()=>setSectionsOpen(false)}>{profileSections.filter(([v])=>v!=='blocked').map(([v,label])=><CategoryRow key={v} c={c} icon={v==='search'?'search':'user'} label={label} selected={section===v} navigate={false} onPress={()=>changeSection(v)}/>)}</Sheet></>}
 {section!=='search'&&button('Обновить список',()=>void run(()=>list()))}
 {!rows.length&&!busy&&text(section==='search'?'Введите минимум два символа и нажмите поиск.':'Список пуст.',true)}
 {rows.map(p=>{const action=friendAction(p.friend_state),expanded=selected===p.id,avatarUrl=peopleAvatars?.uid===uid&&peopleAvatars.key===avatarKey?peopleAvatars.map[p.id]:'';return <View key={p.id} style={{borderBottomWidth:StyleSheet.hairlineWidth,borderColor:c.line,paddingVertical:10,gap:8}}>
 <View style={{flexDirection:'row',alignItems:'center',gap:8}}><Pressable accessibilityLabel={'Открыть профиль '+p.display_name} onPress={()=>setSelected(p.id)} style={{flex:1,flexDirection:'row',alignItems:'center',gap:12}}>{avatarUrl?<ExpoImage source={{uri:avatarUrl}} cachePolicy="none" recyclingKey={p.id} style={{width:50,height:50,borderRadius:25}}/>:<Avatar c={c} name={p.display_name} size={50}/>}<View style={{flex:1,gap:3}}><BadgeName c={c} name={p.display_name} color={badges[p.id]}/>{text('@'+p.username,true)}{!!p.status&&p.full_profile&&!p.blocked&&<Text numberOfLines={1} style={{color:c.muted,fontSize:12}}>{p.status}</Text>}</View><Icon name={expanded?'close':'arrow'} color={c.muted}/></Pressable>{p.friend_state==='friend'&&!p.blocked&&onOpenChat&&<Pressable accessibilityRole="button" accessibilityLabel={'Написать '+p.display_name} disabled={busy} onPress={()=>void run(async()=>{if(!client)return;const {data,error}=await client.rpc('kr_chat_open',{target_id:p.id});if(error)throw error;if(active.current&&typeof data==='string')onOpenChat(data);})} style={{width:40,height:40,alignItems:'center',justifyContent:'center',backgroundColor:c.soft,borderRadius:20}}><Icon name="chat" color={c.text}/></Pressable>}</View>
 {p.friend_state==='incoming'&&!p.blocked&&<View style={s.row}>{button('Принять',()=>act(p,'accept_friend'),true)}{button('Отклонить',()=>act(p,'remove_friend'))}</View>}
 {p.friend_state==='none'&&!p.blocked&&button('Добавить в друзья',()=>act(p,'request_friend'))}
 {expanded&&<Modal visible animationType="slide" onRequestClose={()=>{setSelected(null);void run(async()=>{await Promise.all([refresh(),list()]);});}}><SafeAreaView style={{flex:1,backgroundColor:c.bg}}><PublicProfileCard c={c} id={p.id} onBack={()=>{setSelected(null);void run(async()=>{await Promise.all([refresh(),list()]);});}} onOpenChat={onOpenChat?chat=>{setSelected(null);onOpenChat(chat);}:undefined}/></SafeAreaView></Modal>}
 </View>;})}
 {more&&button('Загрузить ещё',()=>void run(()=>list(section,page+30)))}
 </>}
 {area==='verification'&&<>
 {text(extra.verified?'✓ Профиль подтверждён':stats.verification==='pending'?'Заявка на рассмотрении':stats.verification==='rejected'?'Заявка отклонена. Повторная подача через 24 часа.':'Подайте заявку на проверку аккаунта.',true)}
 {!extra.verified&&stats.verification!=='pending'&&<>{input('Причина верификации (без паспортов и документов)',reason,setReason,500,true)}{button('Отправить заявку',request,true,!validVerification(reason))}</>}
 {stats.can_review&&<>{heading('Верификация · управление')}{button(reviewOpen?'Обновить заявки':'Открыть заявки',()=>{setReviewOpen(true);void run(loadQueue);})}{reviewOpen&&queue.map(v=><View key={v.id} style={[s.person,{borderColor:c.line}]}>{text(v.display_name+' @'+v.username)}{text(v.reason,true)}{button('Подтвердить',()=>alert('Верификация','Подтвердить этот профиль?',[{text:'Отмена'},{text:'Подтвердить',onPress:()=>review(v.id,true)}]),true)}{button('Отклонить',()=>review(v.id,false))}</View>)}</>}
 </>}
 {busy&&<ActivityIndicator color={c.muted}/>}
 {!!error&&<Text accessibilityLiveRegion="polite" style={{color:c.text}}>{error}</Text>}
 </View>;
}
const s=StyleSheet.create({group:{gap:10},row:{flexDirection:'row',alignItems:'center',flexWrap:'wrap',gap:10},cover:{width:'100%',height:150,borderRadius:24},avatar:{width:72,height:72,borderRadius:36},button:{minHeight:44,borderRadius:16,borderWidth:1,paddingHorizontal:12,paddingVertical:10,alignItems:'center',justifyContent:'center'},input:{borderWidth:1,borderRadius:22,padding:14,fontSize:16},person:{padding:12,borderWidth:1,borderRadius:20,gap:8}});

type PublicPerson={id:string;display_name:string;username:string;bio:string;status:string;avatar:boolean;cover:boolean;full_profile:boolean;verified:boolean;following:boolean;friend_state:Person['friend_state'];friends:number|null;followers:number|null;following_count:number|null};
export function PublicProfileCard({id,c,onBack,onOpenChat}:{id:string;c:Colors;onBack:()=>void;onOpenChat?:(id:string)=>void}){
 const alert=useAppDialog();
 const [p,setP]=useState<PublicPerson|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState(''),[share,setShare]=useState(false),[connections,setConnections]=useState<'friends'|'followers'|'following'|null>(null),[people,setPeople]=useState<{id:string;display_name:string;username:string;avatar:boolean}[]>([]),[page,setPage]=useState(0),[more,setMore]=useState(false),[personId,setPersonId]=useState<string|null>(null);
 const live=useRef(true),lock=useRef(false);
 const load=async()=>{if(!supabase)return;const {data,error:e}=await supabase.rpc('kr_public_profile',{target_id:id});if(e)throw e;if(live.current)setP(data as PublicPerson|null);};
 useEffect(()=>{live.current=true;setP(null);setError('');setBusy(true);void load().catch(()=>{if(live.current)setError('Не удалось открыть профиль. Проверьте подключение и миграцию 022.');}).finally(()=>{if(live.current)setBusy(false);});return()=>{live.current=false;};},[id]);
 const run=async(fn:()=>Promise<void>)=>{if(lock.current||!supabase)return;lock.current=true;setBusy(true);setError('');try{await fn();}catch{if(live.current)setError('Действие недоступно. Проверьте настройки доступа.');}finally{lock.current=false;if(live.current)setBusy(false);}};
 const act=(operation:string)=>void run(async()=>{const {error:e}=await supabase!.rpc('kr_social_action',{target_id:id,operation});if(e)throw e;await load();});
 const chat=()=>void run(async()=>{const {data,error:e}=await supabase!.rpc('kr_chat_open',{target_id:id});if(e)throw e;if(live.current&&typeof data==='string')onOpenChat?.(data);});
 const loadConnections=(section:'friends'|'followers'|'following',offset=0)=>void run(async()=>{const {data,error:e}=await supabase!.rpc('kr_profile_connections',{target_id:id,section_value:section,page_offset:offset});if(e)throw e;if(live.current){const rows=(data||[]) as typeof people;setConnections(section);setPage(offset);setMore(rows.length===30);setPeople(rows);}});
 const icon=(name:React.ComponentProps<typeof Icon>['name'],label:string,action:()=>void,primary=false)=><Pressable accessibilityRole="button" accessibilityLabel={label} disabled={busy} onPress={action} style={{minWidth:58,maxWidth:78,alignItems:'center',gap:5,opacity:busy?.5:1}}><View style={{width:48,height:48,borderRadius:17,backgroundColor:primary?c.accent:c.soft,alignItems:'center',justifyContent:'center',elevation:2}}><Icon name={name} size={25} color={primary?c.inverse:c.text}/></View><Text style={{color:c.muted,fontSize:10,textAlign:'center'}}>{label}</Text></Pressable>;
 return <><View style={{padding:14,flexDirection:'row',alignItems:'center',gap:12}}><BackButton c={c} onPress={onBack}/><Text style={{color:c.text,fontSize:19,fontWeight:'800'}}>Профиль пользователя</Text></View><ScrollView contentContainerStyle={{padding:16,gap:12}}>{p?<><View style={{borderRadius:32,borderCurve:'continuous',backgroundColor:c.card,overflow:'hidden',paddingBottom:18}}>{p.cover&&<ProfileMedia id={p.id} kind="cover" enabled c={c}/>}<View style={{alignItems:'center',gap:8,marginTop:p.cover?-38:18,paddingHorizontal:16}}><View style={{borderRadius:48,borderWidth:4,borderColor:c.card,backgroundColor:c.card}}>{p.avatar?<ProfileMedia id={p.id} kind="avatar" enabled c={c}/>:<Avatar c={c} name={p.display_name} size={72}/>}</View><BadgeName c={c} name={p.display_name} color={p.verified?'blue':undefined} size={23}/><Text style={{color:c.muted}}>@{p.username}</Text>{!!p.bio&&<Text style={{color:c.text,textAlign:'center',lineHeight:22}}>{p.bio}</Text>}{!!p.status&&<Text style={{color:c.muted,textAlign:'center'}}>{p.status}</Text>}{p.full_profile?<View style={{flexDirection:'row',width:'100%',backgroundColor:c.soft,borderRadius:20,paddingVertical:14,marginTop:8}}>{[['Друзья',p.friends],['Подписчики',p.followers],['Подписки',p.following_count]].map(([label,count],i)=><Pressable accessibilityRole="button" onPress={()=>loadConnections((['friends','followers','following'] as const)[i])} key={String(label)} style={{flex:1,alignItems:'center',gap:4}}><Text style={{color:c.text,fontWeight:'800',fontSize:20}}>{count??'—'}</Text><Text style={{color:c.muted,fontSize:11}}>{label}</Text></Pressable>)}</View>:<Text style={{color:c.muted}}>Данные ограничены настройками приватности.</Text>}<View style={{flexDirection:'row',justifyContent:'center',flexWrap:'wrap',gap:12,paddingTop:8}}>{p.full_profile&&p.friend_state==='friend'&&onOpenChat&&icon('chat','Написать',chat,true)}{p.full_profile&&icon('share','Поделиться',()=>setShare(true))}{p.friend_state==='none'&&icon('userPlus','В друзья',()=>act('request_friend'))}{p.friend_state==='incoming'&&icon('userPlus','Принять заявку',()=>act('accept_friend'),true)}{p.friend_state!=='none'&&icon('userMinus',p.friend_state==='friend'?'Удалить':'Отменить',()=>alert('Подтверждение',p.friend_state==='friend'?'Удалить из друзей?':'Отменить заявку?',[{text:'Отмена',style:'cancel'},{text:'Подтвердить',onPress:()=>act('remove_friend')}]))}{icon(p.following?'check':'plus',p.following?'Отписаться':'Подписаться',()=>act(p.following?'unfollow':'follow'))}</View></View></View><Sheet c={c} title={connections==='friends'?'Друзья':connections==='followers'?'Подписчики':'Подписки'} open={!!connections} onClose={()=>{setConnections(null);setPeople([]);}}>{people.map(v=><CategoryRow key={v.id} c={c} icon="user" label={v.display_name} detail={'@'+v.username} onPress={()=>{setConnections(null);setPersonId(v.id);}}/>)}{!people.length&&!busy&&<Text style={{color:c.muted}}>Нет доступных пользователей.</Text>}<View style={{flexDirection:'row',gap:8}}>{page>0&&connections&&<ProButton c={c} label="Назад" disabled={busy} onPress={()=>loadConnections(connections,page-30)}/>}{more&&connections&&<ProButton c={c} label="Далее" disabled={busy} onPress={()=>loadConnections(connections,page+30)}/>}</View></Sheet><Modal visible={!!personId} animationType="slide" onRequestClose={()=>setPersonId(null)}>{personId&&<SafeAreaView style={{flex:1,backgroundColor:c.bg}}><PublicProfileCard key={personId} id={personId} c={c} onBack={()=>setPersonId(null)} onOpenChat={onOpenChat}/></SafeAreaView>}</Modal>{p.full_profile&&<ProfilePosts key={p.id} c={c} id={p.id}/>}<ShareObject c={c} kind="profile" id={p.id} open={share} onClose={()=>setShare(false)}/><ProButton c={c} label="Заблокировать" icon="ban" disabled={busy} onPress={()=>alert('Блокировка','Дружба и взаимные подписки будут удалены.',[{text:'Отмена',style:'cancel'},{text:'Заблокировать',style:'destructive',onPress:()=>act('block')}])}/></>:!busy&&<Text style={{color:c.muted}}>Профиль недоступен.</Text>}{busy&&<ActivityIndicator color={c.muted}/>} {!!error&&<Text style={{color:c.text}}>{error}</Text>}</ScrollView></>;
}
