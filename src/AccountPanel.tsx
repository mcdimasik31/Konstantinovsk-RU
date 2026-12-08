import React,{useEffect,useRef,useState} from 'react';
import {ActivityIndicator,Alert,AppState,Image,Pressable,StyleSheet,Text,TextInput,View} from 'react-native';
import type {Session} from '@supabase/supabase-js';
import {supabase,checkAuthConnection} from './backend';
import {explainAuth as explain} from './authErrors';
import { PushPreferences,disableDevicePush } from './push';
import { AdminPro } from './AdminPro';
import { ProfilePro } from './ProfilePro';
import {normalizeEmail,normalizeUsername,validEmail,validPassword,validCode,validProfile} from './accountValidation';
import type {Colors} from './designTheme';
import {ProButton,Skeleton,Avatar,EmptyState,useToast} from './DesignUI';
type Mode='login'|'signup'|'confirm'|'forgot'|'recover'|'newPassword';
type Profile={display_name:string;username:string;bio:string};
const blank:Profile={display_name:'',username:'',bio:''};
const logo=require('../assets/icon.png');
export function AccountPanel({colors:c}:{colors:Colors}){
 const [mode,setMode]=useState<Mode>('login'),[email,setEmail]=useState(''),[password,setPassword]=useState(''),[code,setCode]=useState(''),[show,setShow]=useState(false),[busy,setBusy]=useState(false),[loading,setLoading]=useState(!!supabase),[message,setMessage]=useState(''),[session,setSession]=useState<Session|null>(null),[profile,setProfile]=useState<Profile>(blank),[editing,setEditing]=useState(false),[profileReady,setProfileReady]=useState(false);
 const recovery=useRef(false),lock=useRef(false);
 useEffect(()=>{
  if(!supabase)return; const client=supabase;let alive=true;
  const {data:{subscription}}=client.auth.onAuthStateChange((event,next)=>{if(!alive)return; if(event==='PASSWORD_RECOVERY'){recovery.current=true;setMode('newPassword');}setSession(next);setLoading(false);});
  const update=()=>{if(AppState.currentState==='active')client.auth.startAutoRefresh();else client.auth.stopAutoRefresh();};
  update();const sub=AppState.addEventListener('change',update);
  client.auth.getSession().then(({data,error})=>{if(alive){if(error)setMessage(explain(error));setSession(data.session);setLoading(false);}}).catch(()=>{if(alive){setMessage('Не удалось восстановить сеанс.');setLoading(false);}});
  return()=>{alive=false;subscription.unsubscribe();sub.remove();client.auth.stopAutoRefresh();};
 },[]);
 const uid=session?.user.id;
 useEffect(()=>{setProfile(blank);setEditing(false);setProfileReady(false);if(!supabase||!uid)return;let alive=true;supabase.from('kr_profiles').select('display_name,username,bio').eq('id',uid).maybeSingle().then(({data,error})=>{if(!alive)return;if(error){setMessage(explain(error));return;}if(data)setProfile(data);else setEditing(true);setProfileReady(true);});return()=>{alive=false;};},[uid]);
 const switchMode=(next:Mode)=>{setMode(next);setPassword('');setCode('');setShow(false);setMessage('');};
 const perform=async(fn:()=>Promise<void>)=>{if(lock.current)return;lock.current=true;setBusy(true);setMessage('');try{await fn();}catch(e){setMessage(explain(e));}finally{lock.current=false;setBusy(false);}};
 const submit=()=>perform(async()=>{
  if(!supabase)return;const client=supabase;const address=normalizeEmail(email);
  if(mode==='newPassword'){if(!validPassword(password))return;const {error}=await client.auth.updateUser({password});if(error)throw error;recovery.current=false;switchMode('login');setMessage('Пароль изменён.');return;}
  if(!validEmail(address))return;
  if(mode==='login'){if(!validPassword(password))return;const {error}=await client.auth.signInWithPassword({email:address,password});if(error){if(error.code==='email_not_confirmed'){switchMode('confirm');setMessage('Почта не подтверждена. Введите ранее полученный код или запросите новый.');return;}throw error;}setPassword('');return;}
  if(mode==='signup'){if(!validPassword(password))return;const {data,error}=await client.auth.signUp({email:address,password});if(error)throw error;setPassword('');if(!data.session){switchMode('confirm');setMessage('Введите код из письма.');}return;}
  if(mode==='forgot'){const {error}=await client.auth.resetPasswordForEmail(address);if(error)throw error;switchMode('recover');setMessage('Если аккаунт существует, код отправлен на почту.');return;}
  if(!validCode(code))return;
  if(mode==='recover')recovery.current=true;
  const {error}=await client.auth.verifyOtp({email:address,token:code.trim(),type:mode==='recover'?'recovery':'email'});
  if(error){recovery.current=false;throw error;}
  if(mode==='recover')switchMode('newPassword');else switchMode('login');
 });
 const save=()=>perform(async()=>{if(!supabase||!uid||!profileReady||!validProfile(profile.display_name,profile.username,profile.bio))return;const next={display_name:profile.display_name.trim(),username:normalizeUsername(profile.username),bio:profile.bio.trim()};const {error}=await supabase.from('kr_profiles').upsert({id:uid,...next});if(error)throw error;setProfile(next);setEditing(false);setMessage('Профиль сохранён.');});
 const logout=()=>Alert.alert('Выход','Выйти из аккаунта на этом устройстве?',[{text:'Отмена',style:'cancel'},{text:'Выйти',onPress:()=>{void perform(async()=>{if(!supabase)return;await disableDevicePush().catch(()=>{});const {error}=await supabase.auth.signOut({scope:'local'});if(error)throw error;recovery.current=false;setSession(null);switchMode('login');});}}]);
 const text=(v:string,muted=false)=><Text style={{color:muted?c.muted:c.text,lineHeight:21}}>{v}</Text>;
 const button=(label:string,action:()=>void,primary=false,disabled=false)=><ProButton c={c} label={label} onPress={action} primary={primary} disabled={busy||disabled}/>;
 const input=(label:string,value:string,change:(v:string)=>void,options:React.ComponentProps<typeof TextInput>={})=><TextInput accessibilityLabel={label} placeholder={label} placeholderTextColor={c.muted} value={value} onChangeText={change} editable={!busy} style={[s.input,{color:c.text,borderColor:c.line,backgroundColor:c.subtle}]} {...options}/>;
 const passwordMode=mode==='login'||mode==='signup'||mode==='newPassword', codeMode=mode==='confirm'||mode==='recover';
 const canSubmit=(mode==='newPassword'||validEmail(email))&&(!passwordMode||validPassword(password))&&(!codeMode||validCode(code));
 const labels:Record<Mode,string>={login:'Вход',signup:'Регистрация',confirm:'Подтверждение почты',forgot:'Восстановление пароля',recover:'Код восстановления',newPassword:'Новый пароль'};
 return <View style={[s.card,{backgroundColor:c.card,borderColor:c.line}]}>
 {!session&&<View style={{alignItems:'center',gap:8,paddingVertical:6}}><Image source={logo} style={s.logo}/><Text style={{color:c.text,fontSize:17,fontWeight:'900'}}>КОНСТАНТИНОВСК.RU</Text><Text style={{color:c.muted,fontSize:12}}>Твоё личное пространство</Text></View>}
 {!supabase?<>{text('Гость')}{text('Аккаунты 1.0 подготовлены. Тестовый сервер ещё не настроен. Не вводите реальные персональные данные.',true)}</>:loading?<Skeleton c={c} rows={1}/>:session&&!recovery.current&&mode!=='newPassword'?<>
 <Text style={{fontWeight:'900',fontSize:26,color:c.text}}>{profile.display_name||'Мой профиль'}</Text>
 {text(session.user.email||'',true)}
 {!profileReady?text('Загрузка профиля… При ошибке откройте раздел заново.',true):editing?<>{input('Имя или псевдоним',profile.display_name,v=>setProfile(p=>({...p,display_name:v})),{maxLength:70})}{input('Имя пользователя (латиница)',profile.username,v=>setProfile(p=>({...p,username:v})),{autoCapitalize:'none',autoCorrect:false,maxLength:24})}{input('О себе',profile.bio,v=>setProfile(p=>({...p,bio:v})),{multiline:true,maxLength:300})}{button('Сохранить профиль',save,true,!validProfile(profile.display_name,profile.username,profile.bio))}</>:<>{text('@'+profile.username,true)}{text(profile.bio||'Расскажите о себе.',true)}{button('Редактировать профиль',()=>setEditing(true))}</>}
 {profileReady&&!editing&&profile.username!==''&&uid&&<ProfilePro key={uid} uid={uid} colors={c}/>}
 {uid&&profileReady&&!editing&&profile.username!==''&&<PushPreferences key={'push-'+uid} uid={uid} c={c}/>}
 {uid&&<AdminPro key={uid} uid={uid} colors={c}/>}
 {button('Выйти',logout)}
 </>:<>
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
 </View>;
}
const s=StyleSheet.create({card:{padding:16,borderWidth:1,borderRadius:24,gap:14},logo:{width:64,height:64,borderRadius:18},input:{borderWidth:1,borderRadius:16,padding:14,fontSize:16},button:{minHeight:46,borderWidth:1,borderRadius:14,alignItems:'center',justifyContent:'center',padding:10}});
