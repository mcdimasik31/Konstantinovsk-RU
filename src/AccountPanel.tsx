import {beginRecovery,clearRecovery,recoveryPending} from './recoveryFlow';
import {SupportCenter} from './SupportCenter';
import {MfaSettings} from './MfaSecurity';
import {DeviceLockSettings} from './DeviceLock';
import {useForm,useWatch} from 'react-hook-form';
import {useMediaSettings,setMediaMode,setLinkLimit} from './mediaSettings';
import {mediaCacheInfo,clearMediaCache} from './mediaCache';
import {cleanTemporaryFiles} from './tempCache';
import {performanceReport} from './performanceStats';
import {PermissionDiagnostics} from './PermissionDiagnostics';
import {diagnosticsConfigured,sendDiagnosticTest} from './diagnostics';
import React,{useEffect,useRef,useState} from 'react';
import {ActivityIndicator,Alert,AppState,BackHandler,Image,Keyboard,StyleSheet} from 'react-native';
import {Pressable,View} from './SurfaceUI';
import {Text,TextInput} from './Typography';
import {MotionPanel} from './MotionUI';
import type {Session} from '@supabase/supabase-js';
import {supabase,checkAuthConnection} from './backend';
import {explainAuth as explain} from './authErrors';
import { PushPreferences,disableDevicePush } from './push';
import {BackButton} from './BackButton';
import {Sheet} from './ExperienceUI';
import {Icon} from './Icons';
import {clearEventReminders} from './eventReminders';
import {AccountSecurity} from './ControlUI';
import { AdminPro } from './AdminPro';
import {ProfilePosts} from './ProfilePosts';
import {ProfilePro,ProfileMedia} from './ProfilePro';
import type {ProfileArea} from './ProfilePro';
import {CategoryGroup,CategoryRow} from './CategoryUI';
import {APP_VERSION_LABEL,isNetworkError} from './technicalLogic';
import {readSnapshot} from './sessionSnapshots';
import {loadOwnProfile,saveOwnProfile,clearOwnProfile} from './ownProfileCache';
import {useOffline} from './networkStore';
import {BadgeName,useStaff,ShareObject} from './GovernanceUI';
import {badgeForRole} from './governanceLogic';
import {normalizeEmail,normalizeUsername,validEmail,validPassword,validCode,validProfile} from './accountValidation';
import type {Colors} from './designTheme';
import {ui} from './designTokens';
import {ProButton,Skeleton,Avatar,EmptyState,useToast} from './DesignUI';
type Mode='login'|'signup'|'confirm'|'forgot'|'recover'|'newPassword';
type Profile={display_name:string;username:string;bio:string};
const blank:Profile={display_name:'',username:'',bio:''};
const logo=require('../assets/icon.png');
type Page='root'|'edit'|ProfileArea|'security'|'notifications'|'theme'|'updates'|'about'|'help';
const pageTitles:Record<Page,string>={root:'Профиль',edit:'Управление профилем',appearance:'Фото и обложка',privacy:'Конфиденциальность',people:'Друзья и подписчики',blocked:'Чёрный список',verification:'Верификация',security:'Пароль и безопасность',notifications:'Уведомления',theme:'Оформление',updates:'Обновления и MAX',about:'О приложении',help:'Помощь'};
export function AccountPanel({colors:c,visible,themeLabel,themeContent,distributionContent,onNotices,onHome,onPageChange,peopleRequest=0,onOpenChat}:{colors:Colors;peopleRequest?:number;onOpenChat?:(id:string)=>void;visible:boolean;themeLabel:string;themeContent:React.ReactNode;distributionContent:React.ReactNode;onNotices:()=>void;onHome:()=>void;onPageChange:()=>void}){
 const {control,setValue}=useForm({defaultValues:{email:'',password:'',code:''}});
 const email=useWatch({control,name:'email'}),password=useWatch({control,name:'password'}),code=useWatch({control,name:'code'});
 const setEmail=(v:string)=>setValue('email',v),setPassword=(v:string)=>setValue('password',v),setCode=(v:string)=>setValue('code',v);
 const [mode,setMode]=useState<Mode>('login'),[show,setShow]=useState(false),[busy,setBusy]=useState(false),[loading,setLoading]=useState(!!supabase),[message,setMessage]=useState(''),[session,setSession]=useState<Session|null>(null),[profile,setProfile]=useState<Profile>(blank),[editing,setEditing]=useState(false),[profileUid,setProfileUid]=useState<string|null>(null),[cachedOwn,setCachedOwn]=useState<{uid:string;profile:Profile}|null>(null);
 const [incomingRequest,setIncomingRequest]=useState(0),lastPeopleRequest=useRef(0);
 const [bioOpen,setBioOpen]=useState(false),[bioDraft,setBioDraft]=useState('');
 const mediaMode=useMediaSettings(s=>s.mode),linkLimit=useMediaSettings(s=>s.limit);
 const [page,setPage]=useState<Page>('root'),[avatar,setAvatar]=useState(false),[cover,setCover]=useState(false),[status,setStatus]=useState(''),[counts,setCounts]=useState({friends:0,followers:0,following:0}),[verified,setVerified]=useState(false);
 const recovery=useRef(false),lock=useRef(false);
 const savedProfile=useRef<Profile>(blank);
 useEffect(()=>{
  if(!supabase)return; const client=supabase;let alive=true;
  const {data:{subscription}}=client.auth.onAuthStateChange((event,next)=>{if(!alive)return; if(event==='PASSWORD_RECOVERY'){if(next?.user.email)beginRecovery(next.user.email);recovery.current=true;setMode('newPassword');}else if(next&&recoveryPending(next.user.email)){recovery.current=true;setMode('newPassword');}else if(event==='SIGNED_OUT'||next&&recovery.current){clearRecovery();recovery.current=false;setMode('login');}setSession(next);setLoading(false);});
  const update=()=>{if(AppState.currentState==='active')client.auth.startAutoRefresh();else client.auth.stopAutoRefresh();};
  update();const sub=AppState.addEventListener('change',update);
  client.auth.getSession().then(({data,error})=>{if(alive){if(error)setMessage(explain(error));if(data.session&&recoveryPending(data.session.user.email)){recovery.current=true;setMode('newPassword');}setSession(data.session);setLoading(false);}}).catch(()=>{if(alive){setMessage('Не удалось восстановить сеанс.');setLoading(false);}});
  return()=>{alive=false;subscription.unsubscribe();sub.remove();client.auth.stopAutoRefresh();};
 },[]);
 const uid=session?.user.id;
 const offline=useOffline(),profileReady=!!uid&&profileUid===uid;
 const shownProfile=profileReady?profile:cachedOwn&&cachedOwn.uid===uid?cachedOwn.profile:blank;
 const cacheRead=useRef(0);
 const role=useStaff(uid,visible),[share,setShare]=useState(false);
 useEffect(()=>setShare(false),[uid]);
 useEffect(()=>{if(visible)onPageChange();},[page,visible]);
 useEffect(()=>{if(visible&&peopleRequest>lastPeopleRequest.current){lastPeopleRequest.current=peopleRequest;setIncomingRequest(peopleRequest);setPage('people');}},[visible,peopleRequest]);
 useEffect(()=>{setPage('root');setAvatar(false);setCover(false);setStatus('');setCounts({friends:0,followers:0,following:0});setVerified(false);savedProfile.current=blank;},[uid]);
 useEffect(()=>{if(!supabase||!uid||!visible||page!=='root')return;const cached=readSnapshot<{avatar:boolean;cover:boolean;verified:boolean;status:string}>(uid,'own-profile-meta');if(cached){setAvatar(!!cached.avatar);setCover(!!cached.cover);setVerified(!!cached.verified);setStatus(cached.status||'');}let alive=true;Promise.resolve(supabase.from('kr_profiles').select('avatar,cover,verified,status').eq('id',uid).maybeSingle()).then(({data,error})=>{if(alive){setAvatar(!error&&!!data?.avatar);setCover(!error&&!!data?.cover);setStatus(!error?data?.status||'':'');setVerified(!error&&!!data?.verified);}}).catch(()=>{if(alive){setAvatar(false);setCover(false);setVerified(false);}});void Promise.resolve(supabase.rpc('kr_profile_stats')).then(({data,error})=>{if(alive&&!error&&data)setCounts(data as typeof counts);}).catch(()=>{});return()=>{alive=false;};},[uid,visible,page]);
 const back=()=>{if(lock.current||busy)return;Keyboard.dismiss();setBioOpen(false);setShare(false);setPassword('');setShow(false);setMessage('');if(page==='edit'){setProfile(savedProfile.current);setEditing(!savedProfile.current.username);}setPage('root');};
 useEffect(()=>{if(!visible)return;const sub=BackHandler.addEventListener('hardwareBackPress',()=>{if(page==='root'){if(!lock.current)onHome();}else back();return true;});return()=>sub.remove();},[visible,page,busy,onHome]);
 useEffect(()=>{setProfile(blank);setEditing(false);setProfileUid(null);setCachedOwn(null);const ticket=++cacheRead.current;if(!uid)return;let alive=true;void loadOwnProfile(uid).then(p=>{if(alive&&ticket===cacheRead.current&&p)setCachedOwn({uid,profile:p});});return()=>{alive=false;};},[uid]);
 useEffect(()=>{if(!supabase||!uid||offline||profileReady)return;let alive=true;void Promise.resolve(supabase.from('kr_profiles').select('display_name,username,bio').eq('id',uid).maybeSingle()).then(({data,error})=>{if(!alive)return;if(error){if(!isNetworkError(error)){cacheRead.current++;setCachedOwn(null);setProfileUid(null);void clearOwnProfile(uid).catch(()=>{});}setMessage(explain(error));return;}cacheRead.current++;if(data){setProfile(data);savedProfile.current=data;void saveOwnProfile(uid,data).catch(()=>{});}else{setCachedOwn(null);void clearOwnProfile(uid).catch(()=>{});setEditing(true);}setProfileUid(uid);}).catch(e=>{if(alive)setMessage(explain(e));});return()=>{alive=false;};},[uid,offline]);
 const switchMode=(next:Mode)=>{setMode(next);setPassword('');setCode('');setShow(false);setMessage('');};
 const perform=async(fn:()=>Promise<void>)=>{if(lock.current)return;lock.current=true;setBusy(true);setMessage('');try{await fn();}catch(e){setMessage(explain(e));}finally{lock.current=false;setBusy(false);}};
 const submit=()=>perform(async()=>{
  if(!supabase)return;const client=supabase;const address=normalizeEmail(email);
  if(mode==='newPassword'){if(!validPassword(password))return;const current=await client.auth.getSession();if(!current.data.session||!recoveryPending(current.data.session.user.email)){clearRecovery();recovery.current=false;switchMode('login');throw Error('Сеанс восстановления завершён');}const {error}=await client.auth.updateUser({password});if(error)throw error;recovery.current=false;clearRecovery();switchMode('login');setMessage('Пароль изменён.');return;}
  if(!validEmail(address))return;
  if(mode==='login'){if(!validPassword(password))return;const {error}=await client.auth.signInWithPassword({email:address,password});if(error){if(error.code==='email_not_confirmed'){switchMode('confirm');setMessage('Почта не подтверждена. Введите ранее полученный код или запросите новый.');return;}throw error;}setPassword('');return;}
  if(mode==='signup'){if(!validPassword(password))return;const {data,error}=await client.auth.signUp({email:address,password});if(error)throw error;setPassword('');if(!data.session){switchMode('confirm');setMessage('Введите код из письма.');}return;}
  if(mode==='forgot'){const {error}=await client.auth.resetPasswordForEmail(address);if(error)throw error;switchMode('recover');setMessage('Если аккаунт существует, код отправлен на почту.');return;}
  if(!validCode(code))return;
  if(mode==='recover'){recovery.current=true;beginRecovery(address);}
  const {error}=await client.auth.verifyOtp({email:address,token:code.trim(),type:mode==='recover'?'recovery':'email'});
  if(error){recovery.current=false;clearRecovery();throw error;}
  if(mode==='recover')switchMode('newPassword');else switchMode('login');
 });
 const save=()=>perform(async()=>{if(!supabase||!uid||!profileReady||!validProfile(profile.display_name,profile.username,profile.bio))return;const next={display_name:profile.display_name.trim(),username:normalizeUsername(profile.username),bio:profile.bio.trim()};const {error}=await supabase.from('kr_profiles').upsert({id:uid,...next});if(error)throw error;setProfile(next);savedProfile.current=next;void saveOwnProfile(uid,next).catch(()=>{});setEditing(false);setPage('root');setMessage('Профиль сохранён.');});
 const logout=()=>Alert.alert('Выход','Выйти из аккаунта на этом устройстве?',[{text:'Отмена',style:'cancel'},{text:'Выйти',onPress:()=>{void perform(async()=>{if(!supabase)return;await clearEventReminders().catch(()=>{});await disableDevicePush().catch(()=>{});const {error}=await supabase.auth.signOut({scope:'local'});if(error)throw error;recovery.current=false;clearRecovery();setSession(null);switchMode('login');});}}]);
 const text=(v:string,muted=false)=><Text style={{color:muted?c.muted:c.text,lineHeight:21}}>{v}</Text>;
 const button=(label:string,action:()=>void,primary=false,disabled=false)=><ProButton c={c} label={label} onPress={action} primary={primary} disabled={busy||disabled}/>;
 const input=(label:string,value:string,change:(v:string)=>void,options:React.ComponentProps<typeof TextInput>={})=><TextInput accessibilityLabel={label} placeholder={label} placeholderTextColor={c.muted} value={value} onChangeText={change} editable={!busy} style={[s.input,{color:c.text,borderColor:c.line,backgroundColor:c.subtle}]} {...options}/>;
 const passwordMode=mode==='login'||mode==='signup'||mode==='newPassword', codeMode=mode==='confirm'||mode==='recover';
 const canSubmit=(mode==='newPassword'||validEmail(email))&&(!passwordMode||validPassword(password))&&(!codeMode||validCode(code));
 const labels:Record<Mode,string>={login:'Вход',signup:'Регистрация',confirm:'Подтверждение почты',forgot:'Восстановление пароля',recover:'Код восстановления',newPassword:'Новый пароль'};
 const signedIn=!!session&&!recovery.current&&mode!=='newPassword';
 const open=(p:Page)=>{if(lock.current)return;Keyboard.dismiss();if(p==='people')setIncomingRequest(0);setMessage('');setPassword('');setShow(false);setPage(p);if(p==='edit')setEditing(true);};
 const saveBio=()=>perform(async()=>{if(!supabase||!uid||!profileReady||bioDraft.length>500)return;const {error}=await supabase.from('kr_profiles').update({bio:bioDraft.trim()}).eq('id',uid);if(error)throw error;const next={...savedProfile.current,bio:bioDraft.trim()};savedProfile.current=next;setProfile(next);void saveOwnProfile(uid,next).catch(()=>{});setBioOpen(false);});
 const editForm=<View style={[s.card,{backgroundColor:c.card,borderColor:c.line}]}>{text('Имя и @адрес можно менять не чаще одного раза в 7 дней.',true)}{input('Имя или псевдоним',profile.display_name,v=>setProfile(p=>({...p,display_name:v})),{maxLength:70})}{input('Имя пользователя (латиница)',profile.username,v=>setProfile(p=>({...p,username:v})),{autoCapitalize:'none',autoCorrect:false,maxLength:24})}{input('О себе',profile.bio,v=>setProfile(p=>({...p,bio:v})),{multiline:true,maxLength:500})}{button('Сохранить профиль',save,true,!validProfile(profile.display_name,profile.username,profile.bio))}</View>;
 if(signedIn&&session&&uid)return <View style={{gap:16}}>
 <View style={{display:page==='root'?'flex':'none',gap:16}}> <>
 <MotionPanel enabled={visible&&page==='root'} revision={uid} style={[s.card,{backgroundColor:c.card,borderColor:c.line,gap:12}]}><Pressable accessibilityLabel="Изменить обложку" disabled={!profileReady} onPress={()=>open('appearance')}><ProfileMedia key={uid+'-cover'} id={uid} kind="cover" enabled={visible&&page==='root'&&profileReady&&cover} c={c}/></Pressable><Pressable accessibilityLabel="Изменить аватар" disabled={!profileReady} onPress={()=>open('appearance')} style={{alignSelf:'center',marginTop:-44,borderRadius:48,borderWidth:4,borderColor:c.card,backgroundColor:c.card}}>{profileReady&&avatar?<ProfileMedia key={uid+'-summary'} id={uid} kind="avatar" enabled={visible&&page==='root'} c={c}/>:<Avatar c={c} name={shownProfile.display_name||'Профиль'} size={84}/>}</Pressable><View style={{alignItems:'center',gap:5}}><BadgeName c={c} size={23} name={shownProfile.display_name||'Мой профиль'} color={badgeForRole(role)}/>{text(shownProfile.username?'@'+shownProfile.username:session.user.email||'',true)}<Pressable accessibilityLabel="Изменить статус" disabled={!profileReady} onPress={()=>open('privacy')}><Text style={{color:c.muted,textAlign:'center'}}>{profileReady?(status||'Установить статус'):''}</Text></Pressable><Pressable accessibilityLabel="Редактировать описание профиля" disabled={!profileReady} onPress={()=>{setBioDraft(profile.bio);setBioOpen(true);}} style={{flexDirection:'row',alignItems:'center',gap:8}}><Text style={{color:shownProfile.bio?c.text:c.muted,flexShrink:1,textAlign:'center'}}>{shownProfile.bio||'Добавить описание'}</Text><Icon name="edit" color={c.muted}/></Pressable><Sheet c={c} title="Описание профиля" open={bioOpen} onClose={()=>{if(!busy)setBioOpen(false);}}>{input('О себе',bioDraft,setBioDraft,{multiline:true,maxLength:500})}{text(bioDraft.length+' / 500',true)}{button('Сохранить',saveBio,true)}{!!message&&text(message,true)}</Sheet></View><View style={{flexDirection:'row',borderRadius:24,backgroundColor:c.soft,padding:12}}>{([['Друзья',counts.friends],['Подписчики',counts.followers],['Подписки',counts.following]] as const).map(([label,n])=><Pressable key={label} onPress={()=>open('people')} style={{flex:1,alignItems:'center',gap:4}}><Text style={{color:c.text,fontSize:21,fontWeight:'800'}}>{profileReady?n:'—'}</Text><Text numberOfLines={1} adjustsFontSizeToFit style={{color:c.muted,fontSize:11}}>{label}</Text></Pressable>)}</View></MotionPanel>{profileReady&&<ProfilePosts key={uid} c={c} id={uid} authorName={shownProfile.display_name||'Мой профиль'} hasAvatar={avatar} own visible={visible&&page==='root'}/>}
 {!profileReady?text(cachedOwn?.uid===uid?'Показан сохранённый профиль. Изменения доступны после проверки сервером.':offline?'Нет подключения. Профиль ещё не загружен.':'Загрузка профиля…',true):editing&&!savedProfile.current.username?editForm:<>
 <CategoryGroup c={c} title="Аккаунт"><CategoryRow c={c} icon="share" label="Ссылка и QR-код профиля" onPress={()=>setShare(true)}/><CategoryRow c={c} icon="user" label="Управление профилем" onPress={()=>open('edit')}/><CategoryRow c={c} icon="shield" label="Пароль и безопасность" onPress={()=>open('security')}/><CategoryRow c={c} icon="communities" label="Друзья и подписчики" onPress={()=>open('people')}/><CategoryRow c={c} icon="lock" label="Конфиденциальность" onPress={()=>open('privacy')}/><CategoryRow c={c} icon="ban" label="Чёрный список" onPress={()=>open('blocked')}/><CategoryRow c={c} icon="check" label="Верификация" value={verified?'Подтверждён':undefined} last onPress={()=>open('verification')}/></CategoryGroup>
 </>}
 <CategoryGroup c={c} title="Настройки"><CategoryRow c={c} icon="bell" label="Уведомления" onPress={()=>open('notifications')}/><CategoryRow c={c} icon="moon" label="Тема" value={themeLabel} onPress={()=>open('theme')}/><CategoryRow c={c} icon="refresh" label="Обновления и MAX" last onPress={()=>open('updates')}/></CategoryGroup>
 <CategoryGroup c={c} title="Поддержка"><CategoryRow c={c} icon="info" label="О приложении" onPress={()=>open('about')}/><CategoryRow c={c} icon="helpCircle" label="Помощь" last onPress={()=>open('help')}/></CategoryGroup>
 {visible&&page==='root'&&<AdminPro key={uid} uid={uid} colors={c}/> }
 <CategoryGroup c={c}><CategoryRow c={c} icon="logout" label="Выйти из аккаунта" last danger navigate={false} disabled={busy} onPress={logout}/></CategoryGroup>
 </></View>{page!=='root'&&<>
 <BackButton c={c} onPress={back} disabled={busy} label="Назад в профиль"/><Text accessibilityRole="header" style={{fontSize:26,fontWeight:'800',color:c.text}}>{pageTitles[page]}</Text>
 {page==='edit'&&editForm}
 {(['appearance','privacy','people','blocked','verification'] as Page[]).includes(page)&&<View style={[s.card,{backgroundColor:c.card,borderColor:c.line}]}><ProfilePro key={uid+page+(page==='people'?incomingRequest:0)} uid={uid} colors={c} area={page as ProfileArea} onOpenChat={onOpenChat} initialSection={page==='people'&&incomingRequest?'incoming':undefined}/></View>}
 {page==='security'&&<View style={[s.card,{backgroundColor:c.card,borderColor:c.line}]}>{text('Изменение пароля')}{input('Новый пароль (от 10 символов)',password,setPassword,{secureTextEntry:!show,autoCapitalize:'none',autoCorrect:false,maxLength:128})}{button(show?'Скрыть пароль':'Показать пароль',()=>setShow(v=>!v))}{button('Сохранить новый пароль',()=>void perform(async()=>{if(!supabase||!validPassword(password))return;const {error}=await supabase.auth.updateUser({password});if(error)throw error;setPassword('');setShow(false);setMessage('Пароль изменён.');}),true,!validPassword(password))}{text('Если сервер требует повторной авторизации, выйдите и воспользуйтесь восстановлением пароля.',true)}</View>}
 {page==='security'&&uid&&<><DeviceLockSettings c={c}/><MfaSettings c={c} uid={uid}/><AccountSecurity key={uid} c={c} uid={uid}/></>}
 {page==='notifications'&&<CategoryGroup c={c} title="В приложении"><CategoryRow c={c} icon="bell" label="Центр уведомлений" last onPress={onNotices}/></CategoryGroup>}
 {page==='theme'&&themeContent}{page==='updates'&&distributionContent}
 {page==='about'&&<View style={[s.card,{backgroundColor:c.card,borderColor:c.line}]}><Image source={logo} style={s.logo}/>{text('КОНСТАНТИНОВСК.RU')}{text('Один город. Тысячи историй.')}{text('Версия '+APP_VERSION_LABEL+' · тестовая сборка',true)}{text('Городская социальная сеть: публикации, общение, сообщества и сервисы.')}</View>}
 {page==='help'&&<View style={{gap:12}}><PermissionDiagnostics c={c}/>{uid&&<SupportCenter key={uid} c={c} uid={uid}/>}<CategoryGroup c={c} title="Быстрые действия"><CategoryRow c={c} icon="home" label="Вернуться к ленте" onPress={onHome}/><CategoryRow c={c} icon="refresh" label="Проверить подключение" last navigate={false} disabled={busy} onPress={()=>void perform(async()=>setMessage(await checkAuthConnection()))}/></CategoryGroup>{button('Производительность приложения',()=>{const m=mediaCacheInfo();setMessage(performanceReport()+'\nСсылок в кэше: '+m.links+' / '+linkLimit+'\nОжидают: '+m.pending+'\nНедавние предзагрузки: '+m.prefetched);})}<CategoryGroup c={c} title="Автозагрузка фотографий">{(['auto','wifi','manual'] as const).map((mode,i)=><CategoryRow key={mode} c={c} icon={mediaMode===mode?'check':'image'} label={['Любая сеть','Только Wi-Fi','Вручную'][i]} last={i===2} navigate={false} disabled={busy} onPress={()=>void perform(async()=>{await setMediaMode(mode);setMessage('Настройки загрузки сохранены на устройстве.');})}/>)}</CategoryGroup>{text('Видео всегда открывается вручную. Аватары и обложки загружаются отдельно.',true)}<CategoryGroup c={c} title="Лимит кэша ссылок">{([60,120,240] as const).map((limit,i)=><CategoryRow key={limit} c={c} icon={linkLimit===limit?'check':'image'} label={limit+' ссылок'} last={i===2} navigate={false} disabled={busy} onPress={()=>void perform(async()=>{await setLinkLimit(limit);setMessage('Лимит кэша ссылок сохранён.');})}/>)}</CategoryGroup>{text('Лимит относится к временным ссылкам, а не к объёму памяти в МБ.',true)}{button('Очистить кэш медиа',()=>void perform(async()=>{await clearMediaCache();const result=cleanTemporaryFiles();setMessage('Кэш изображений очищен. Удалено старых временных файлов: '+result.count+' ('+Math.round(result.bytes/1024)+' КБ). Аккаунт, черновики и очередь сообщений сохранены.');}))}{diagnosticsConfigured&&button('Отправить тест диагностики',()=>Alert.alert('Отправить тест?', 'Будет отправлено тестовое событие и версия приложения в Sentry. Сервис также получает сетевой IP-адрес. Пароли, сообщения и данные аккаунта не отправляются.',[{text:'Отмена',style:'cancel'},{text:'Отправить',onPress:()=>void perform(async()=>setMessage(await sendDiagnosticTest()?'Тест передан SDK диагностики.':'Не удалось завершить отправку.'))}]))}{text('Жалобы на контент доступны в меню соответствующей публикации или городской записи. Не передавайте пароли и коды подтверждения другим людям.',true)}</View>}
 </>}
 <View style={{display:page==='notifications'&&profileReady&&!!savedProfile.current.username?'flex':'none'}}>{profileReady&&!!savedProfile.current.username&&<PushPreferences key={'push-'+uid} uid={uid} c={c} admin={role==='admin'||role==='super_admin'}/>}</View>
 {share&&<ShareObject c={c} kind="profile" id={uid} open onClose={()=>setShare(false)}/>}
 {busy&&<ActivityIndicator color={c.muted}/>} {!!message&&<Text accessibilityLiveRegion="polite" style={{color:c.text,lineHeight:20}}>{message}</Text>}
 </View>;
 return <View style={{gap:16}}><View style={[s.card,{backgroundColor:c.card,borderColor:c.line}]}>
 {!session&&<View style={{alignItems:'center',gap:8,paddingVertical:6}}><Image source={logo} style={s.logo}/><Text style={{color:c.text,fontSize:17,fontWeight:'900'}}>КОНСТАНТИНОВСК.RU</Text><Text style={{color:c.muted,fontSize:12}}>Твоё личное пространство</Text></View>}
 {!supabase?<>{text('Гость')}{text('Аккаунты 1.0 подготовлены. Тестовый сервер ещё не настроен. Не вводите реальные персональные данные.',true)}</>:loading?<Skeleton c={c} rows={1}/>:<>
 <Text style={{fontSize:28,fontWeight:'900',color:c.text}}>{labels[mode]}</Text>
 {mode!=='newPassword'&&input('Электронная почта',email,setEmail,{keyboardType:'email-address',autoCapitalize:'none',autoCorrect:false,maxLength:254})}
 {passwordMode&&<>{input('Пароль (от 10 символов)',password,setPassword,{secureTextEntry:!show,autoCapitalize:'none',autoCorrect:false,maxLength:128})}{button(show?'Скрыть пароль':'Показать пароль',()=>setShow(v=>!v))}</>}
 {codeMode&&input('Код из письма',code,setCode,{keyboardType:'number-pad',maxLength:10})}
 {button(mode==='login'?'Войти':mode==='signup'?'Создать аккаунт':mode==='forgot'?'Отправить код':mode==='newPassword'?'Сохранить пароль':'Подтвердить код',submit,true,!canSubmit)}
 {mode==='login'?<>{button('Регистрация',()=>switchMode('signup'))}{button('Забыли пароль?',()=>switchMode('forgot'))}{button('Подтвердить почту',()=>switchMode('confirm'))}</>:mode==='newPassword'?button('Отменить и выйти',logout):button('Вернуться ко входу',()=>switchMode('login'))}
 {mode==='confirm'&&button('Отправить новый код',()=>{void perform(async()=>{if(!supabase)return;const {error}=await supabase.auth.resend({type:'signup',email:normalizeEmail(email)});if(error)throw error;setMessage('Код запрошен.');});},false,!validEmail(email))}
 {mode==='recover'&&button('Запросить код повторно',()=>switchMode('forgot'))}
 </>}
 {!session&&supabase&&button('Проверить подключение к серверу',()=>{void perform(async()=>setMessage(await checkAuthConnection()));})}
 {busy&&<ActivityIndicator color={c.muted}/>}
 {!!message&&<Text accessibilityLiveRegion="polite" style={{color:c.text,lineHeight:20}}>{message}</Text>}
 </View>{!session&&!loading&&<>{themeContent}{distributionContent}</>}</View>;
}
const s=StyleSheet.create({card:{padding:ui.cardPadding,borderWidth:1,borderRadius:ui.cardRadius,borderCurve:'continuous',gap:ui.sectionGap},logo:{width:64,height:64,borderRadius:24},input:{borderWidth:1,borderRadius:24,borderCurve:'continuous',padding:14,fontSize:16},button:{minHeight:ui.buttonHeight,borderWidth:1,borderRadius:ui.buttonRadius,alignItems:'center',justifyContent:'center',padding:10}});
