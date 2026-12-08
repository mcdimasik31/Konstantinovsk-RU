import React,{useEffect,useRef,useState} from 'react';
import {ActivityIndicator,Alert,AppState,Modal,Pressable,ScrollView,StyleSheet,View} from 'react-native';
import {Text,TextInput} from './Typography';
import {supabase,checkAuthConnection} from './backend';
import {canTarget,canSetRole,ranks,roleNames,validReason,validAnnouncement} from './adminLogic';
import type {Role} from './adminLogic';
import type {Colors} from './designTheme';
import {CategoryGroup,CategoryRow} from './CategoryUI';
import type {IconName} from './Icons';
import {BadgeName,EntityReviewQueue} from './GovernanceUI';
import {badgeForRole} from './governanceLogic';
import {ProButton,Skeleton,Avatar,EmptyState,useToast} from './DesignUI';
type Status={role:Role;suspended:boolean;reason:string;expires_at:string|null};
type User={id:string;display_name:string;username:string;role:Role;verified:boolean;suspended:boolean;expires_at:string|null};
type Report={kind:'post'|'city';target_id:string;reporter:string;reason:string;preview:string;author_id:string;created_at:string};
type Content={id:string;author_id:string;headline:string;created_at:string};
type History={id:number;actor:string|null;action:string;target:string;reason:string;created_at:string};
type Announcement={id:string;title:string;body:string;created_at:string};
type Review={id:string;display_name:string;username:string;reason:string};
type Pending={label:string;args:Record<string,unknown>;rpc:string};
type Tab='stats'|'users'|'reports'|'content'|'verify'|'history'|'announcements'|'entities';
function Button({c,label,onPress,primary=false,disabled=false}:{c:Colors;label:string;onPress:()=>void;primary?:boolean;disabled?:boolean}){return <ProButton c={c} label={label} onPress={onPress} primary={primary} disabled={disabled}/>;}
export function SystemAnnouncements({colors:c}:{colors:Colors}){
 const [rows,setRows]=useState<Announcement[]>([]),[loading,setLoading]=useState(true),[error,setError]=useState(''),[uid,setUid]=useState<string|null|undefined>(undefined);
 useEffect(()=>{if(!supabase){setUid(null);return;}const {data:{subscription}}=supabase.auth.onAuthStateChange((_event,session)=>{setUid(session?.user.id||null);});return()=>subscription.unsubscribe();},[]);
 useEffect(()=>{let alive=true;setRows([]);setError('');setLoading(true);if(!uid||!supabase){if(uid!==undefined)setLoading(false);return;}const client=supabase;const load=async()=>{try{const {data,error:e}=await client.rpc('kr_announcements');if(e)throw e;if(alive){setRows((data||[]) as Announcement[]);setError('');}}catch{if(alive){setRows([]);setError('Системные объявления пока недоступны.');}}finally{if(alive)setLoading(false);}};void load();const sub=AppState.addEventListener('change',state=>{if(state==='active')void load();});return()=>{alive=false;sub.remove();};},[uid]);
 return <View style={{gap:10,maxHeight:320}}>{loading?<Skeleton c={c} rows={1}/>:<ScrollView>{rows.map(a=><View key={a.id} style={[s.card,{borderColor:c.line}]}><Text style={{color:c.text,fontWeight:'800'}}>{a.title}</Text><Text style={{color:c.text}}>{a.body}</Text><Text style={{color:c.muted,fontSize:12}}>{new Date(a.created_at).toLocaleString('ru-RU')}</Text></View>)}{!rows.length&&<Text style={{color:c.muted}}>{error||'Новых системных объявлений нет.'}</Text>}</ScrollView>}<Text style={{color:c.muted,fontSize:12}}>Push-уведомления пока не подключены.</Text></View>;
}
export function AdminPro({uid,colors:c}:{uid:string;colors:Colors}){
 const [status,setStatus]=useState<Status|null>(null),[open,setOpen]=useState(false),[error,setError]=useState('');
 useEffect(()=>{if(!supabase)return;const client=supabase;let alive=true;const refresh=async()=>{try{const {data,error:e}=await client.rpc('kr_account_status');if(e)throw e;if(alive){setStatus(data as Status);setError('');if((data as Status).suspended||(data as Status).role==='member')setOpen(false);}}catch{if(alive){setStatus(null);setOpen(false);setError('Не удалось проверить статус аккаунта.');}}};void refresh();const timer=setInterval(()=>{if(AppState.currentState==='active')void refresh();},15000);const sub=AppState.addEventListener('change',v=>{if(v==='active')void refresh();});return()=>{alive=false;clearInterval(timer);sub.remove();};},[uid]);
 if(status?.suspended)return <View style={[s.card,{borderColor:c.line}]}><Text style={{color:c.text,fontWeight:'800',fontSize:18}}>Аккаунт ограничен</Text><Text style={{color:c.text}}>{status.reason}</Text><Text style={{color:c.muted}}>{status.expires_at?'До '+new Date(status.expires_at).toLocaleString('ru-RU'):'Бессрочно'}</Text></View>;
 if(!status||status.role==='member')return error?<Text style={{color:c.muted,fontSize:12}}>{error}</Text>:null;
 return <View style={{gap:8}}><CategoryGroup c={c} title="Управление"><CategoryRow c={c} icon="shield" label="Администрирование" detail={roleNames[status.role]} last onPress={()=>setOpen(true)}/></CategoryGroup>
 <Modal visible={open} animationType="slide" onRequestClose={()=>setOpen(false)}><View style={{flex:1,paddingTop:32,backgroundColor:c.bg}}><Panel uid={uid} role={status.role} c={c} close={()=>setOpen(false)}/></View></Modal></View>;
}
function Panel({uid,role,c,close}:{uid:string;role:Role;c:Colors;close:()=>void}){
 const client=supabase!;
 const [menu,setMenu]=useState(true),[tab,setTab]=useState<Tab>('stats'),[query,setQuery]=useState(''),[kind,setKind]=useState<'post'|'city'|'community'|'community_post'|'comment'>('post'),[stats,setStats]=useState<Record<string,number|string>>({}),[users,setUsers]=useState<User[]>([]),[reports,setReports]=useState<Report[]>([]),[content,setContent]=useState<Content[]>([]),[reviews,setReviews]=useState<Review[]>([]),[history,setHistory]=useState<History[]>([]),[announcements,setAnnouncements]=useState<Announcement[]>([]),[page,setPage]=useState(0),[more,setMore]=useState(false),[pending,setPending]=useState<Pending|null>(null),[reason,setReason]=useState(''),[title,setTitle]=useState(''),[body,setBody]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState(''),[diagnostic,setDiagnostic]=useState(''),[contentEdit,setContentEdit]=useState<{id:string;title:string;body:string}|null>(null),[editReason,setEditReason]=useState('');
 const lock=useRef(false),alive=useRef(true);
 useEffect(()=>{alive.current=true;return()=>{alive.current=false;};},[]);
 const call=async(name:string,args:Record<string,unknown>={})=>{const {data,error:e}=await client.rpc(name,args);if(e)throw e;return data;};
 const run=async(fn:()=>Promise<void>)=>{if(lock.current)return;lock.current=true;setBusy(true);setError('');try{await fn();}catch(e){if(alive.current){const x=e as {code?:string};setError(x?.code==='42501'?'Недостаточно прав или аккаунт ограничен.':x?.code==='PGRST202'?'Установите миграцию 007_admin_pro.sql.':'Операция не выполнена. Проверьте соединение и актуальность данных.');}}finally{lock.current=false;if(alive.current)setBusy(false);}};
 async function load(next:Tab=tab,offset=0,nextKind=kind,q=query){setPage(offset);setMore(false);
 if(next==='stats'){setStats((await call('kr_admin_stats')||{}) as Record<string,number|string>);return;}
 if(next==='users'){const a=(await call('kr_admin_users',{query:q.trim(),page_offset:offset})||[]) as User[];setUsers(a);setMore(a.length===30);}
 if(next==='reports'){const a=(await call('kr_admin_reports',{page_offset:offset})||[]) as Report[];setReports(a);setMore(a.length===40);}
 if(next==='content'){const a=(await call('kr_admin_content',{content_kind:nextKind,query:q.trim(),page_offset:offset})||[]) as Content[];setContent(a);setMore(a.length===30);}
 if(next==='verify')setReviews((await call('kr_verification_queue')||[]) as Review[]);
 if(next==='history'){const a=(await call('kr_admin_history',{page_offset:offset})||[]) as History[];setHistory(a);setMore(a.length===40);}
 if(next==='announcements')setAnnouncements((await call('kr_announcements')||[]) as Announcement[]);
 }
 useEffect(()=>{void run(()=>load('stats'));},[]);
 const text=(v:string,muted=false)=><Text style={{color:muted?c.muted:c.text,lineHeight:21}}>{v}</Text>;
 const heading=(v:string)=><Text style={{color:c.text,fontSize:20,fontWeight:'800'}}>{v}</Text>;
 const btn=(label:string,action:()=>void,primary=false,disabled=false)=><Button c={c} label={label} onPress={action} primary={primary} disabled={disabled||busy}/>;
 const input=(label:string,value:string,set:(v:string)=>void,maxLength:number,multiline=false)=><TextInput accessibilityLabel={label} placeholder={label} placeholderTextColor={c.muted} value={value} onChangeText={set} maxLength={maxLength} editable={!busy} multiline={multiline} style={[s.input,{color:c.text,borderColor:c.line,backgroundColor:c.subtle},multiline?{minHeight:80,textAlignVertical:'top'}:null]}/>;
 const card=[s.card,{borderColor:c.line,backgroundColor:c.card}];
 const ask=(label:string,rpc:string,args:Record<string,unknown>)=>{setReason('');setPending({label,rpc,args});};
 const userAction=(u:User,operation:string,days:number|null=null)=>ask(operation==='suspend'?'Ограничить '+u.display_name:operation==='unsuspend'?'Снять ограничение':operation==='unverify'?'Снять верификацию':'Назначить роль '+roleNames[operation as Role],'kr_admin_user_action',{target_id:u.id,operation,days});
 const tabs:[Tab,string][]=[['stats','Обзор'],['users','Пользователи'],['reports','Жалобы'],['content','Контент'],['entities','Верификация организаций'],...(ranks[role]>=2?[['verify','Верификация'],['history','Журнал'],['announcements','Объявления']] as [Tab,string][]:[])];
 const labels:Record<string,string>={profiles:'Профили',new_week:'Новые за 7 дней',posts:'Публикации',communities:'Сообщества',city:'Городские записи',suspended:'Ограниченные аккаунты',reports:'Нерассмотренные жалобы',server_time:'Время сервера'};
 return <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{padding:14,gap:12,paddingBottom:30}}>
 <View style={s.row}>{heading('Администрирование PRO')}{btn('Закрыть',close)}</View>{text(roleNames[role],true)}
 {menu?<CategoryGroup c={c} title="Разделы управления">{tabs.map(([v,label],i)=><CategoryRow key={v} c={c} icon={(({stats:'grid',users:'communities',reports:'flag',content:'image',verify:'check',entities:'check',history:'refresh',announcements:'bell'}) as Record<Tab,IconName>)[v]} label={label} last={i===tabs.length-1} disabled={busy} onPress={()=>{setTab(v);setQuery('');setPending(null);setMenu(false);void run(()=>load(v,0,kind,''));}}/>)}</CategoryGroup>:<>{btn('Разделы управления',()=>{setMenu(true);setPending(null);setContentEdit(null);})}{heading(tabs.find(([v])=>v===tab)?.[1]||'Управление')}</>}
 {busy&&<ActivityIndicator color={c.muted}/>} {!!error&&text(error,true)}
 {!menu&&(pending?<View style={card}>{heading(pending.label)}{input('Причина действия (обязательно)',reason,setReason,500,true)}{btn('Подтвердить',()=>void run(async()=>{await call(pending.rpc,{...pending.args,reason_text:reason.trim()});setPending(null);await load();}),true,!validReason(reason))}{btn('Отмена',()=>setPending(null))}</View>:<>
 {btn('Обновить',()=>void run(()=>load()))}
 {tab==='stats'&&<>{Object.entries(stats).map(([k,v])=><View style={card} key={k}>{text(labels[k]||k,true)}{heading(String(v))}</View>)}{btn('Проверить Auth API',()=>void run(async()=>setDiagnostic(await checkAuthConnection())))}{!!diagnostic&&text(diagnostic,true)}</>}
 {(tab==='users'||tab==='content')&&<>{input('Поиск',query,setQuery,100)}{btn('Найти',()=>void run(()=>load()),true)}</>}
 {tab==='users'&&users.map(u=><View key={u.id} style={card}><BadgeName c={c} name={u.display_name} color={badgeForRole(u.role)} size={20}/>{text('@'+u.username+' · '+roleNames[u.role],true)}{u.suspended&&text('Ограничен '+(u.expires_at?'до '+new Date(u.expires_at).toLocaleString('ru-RU'):'бессрочно'))}
 {ranks[role]>=2&&canTarget(role,u.role,u.id===uid)&&<View style={s.row}>{u.suspended?btn('Разблокировать',()=>userAction(u,'unsuspend')):<>{btn('1 день',()=>userAction(u,'suspend',1))}{btn('7 дней',()=>userAction(u,'suspend',7))}{btn('30 дней',()=>userAction(u,'suspend',30))}{btn('Бессрочно',()=>userAction(u,'suspend'))}</>}{u.verified&&btn('Снять галочку',()=>userAction(u,'unverify'))}</View>}
 {canSetRole(role,u.role,u.id===uid)&&<View style={s.row}>{(['member','moderator','admin'] as const).filter(v=>v!==u.role).map(v=><View key={v}>{btn(roleNames[v],()=>userAction(u,v))}</View>)}</View>}</View>)}
 {tab==='reports'&&reports.map(r=><View key={r.kind+r.target_id+r.reporter} style={card}>{heading(r.kind==='post'?'Публикация':'Городская запись')}{text(r.preview)}{text('Жалоба: '+r.reason)}{text(new Date(r.created_at).toLocaleString('ru-RU'),true)}<View style={s.row}>{(['hide','dismiss'] as const).map(v=><View key={v}>{btn(v==='hide'?'Скрыть запись':'Отклонить жалобу',()=>ask(v==='hide'?'Скрытие записи':'Отклонение жалобы','kr_admin_resolve',{report_kind:r.kind,item_id:r.target_id,reporter_id:r.reporter,outcome_text:v}))}</View>)}</View></View>)}
 {tab==='content'&&<>{contentEdit&&<View style={card}>{heading('Редактирование публичного контента')}{(kind==='city'||kind==='community')&&input('Название',contentEdit.title,v=>setContentEdit(x=>x?{...x,title:v}:x),kind==='community'?70:100)}{input('Текст',contentEdit.body,v=>setContentEdit(x=>x?{...x,body:v}:x),kind==='community'?500:3000,true)}{input('Причина изменения',editReason,setEditReason,500,true)}{btn('Сохранить',()=>void run(async()=>{if(!contentEdit)return;await call('kr_admin_public_edit',{content_kind:kind,item_id:contentEdit.id,title_text:contentEdit.title,body_text:contentEdit.body,reason_text:editReason});setContentEdit(null);await load();}),true,!validReason(editReason))}{btn('Отмена',()=>setContentEdit(null))}</View>}<View style={s.row}>{(['post','city','community','community_post','comment'] as const).map((v,i)=><View key={v}>{btn(['Публикации','Сервисы','Сообщества','Записи сообществ','Комментарии'][i],()=>{setKind(v);setContentEdit(null);setContent([]);void run(()=>load('content',0,v));},kind===v)}</View>)}</View>{content.map(v=><View key={v.id} style={card}>{text(v.headline||'Запись без текста')}{text(new Date(v.created_at).toLocaleString('ru-RU'),true)}{btn('Скрыть',()=>ask('Скрыть запись','kr_admin_hide',{content_kind:kind,item_id:v.id}))}{ranks[role]>=2&&kind!=='comment'&&btn('Редактировать',()=>void run(async()=>{const d=await call('kr_admin_public_detail',{content_kind:kind,item_id:v.id}) as {title:string;body:string};setContentEdit({id:v.id,title:d.title,body:d.body});setEditReason('');}))}</View>)}</>}
 {tab==='entities'&&<EntityReviewQueue c={c}/>}
 {tab==='verify'&&reviews.map(v=><View key={v.id} style={card}>{heading(v.display_name)}{text('@'+v.username,true)}{text(v.reason)}{[true,false].map(approve=><View key={String(approve)}>{btn(approve?'Подтвердить':'Отклонить',()=>Alert.alert('Верификация',approve?'Подтвердить профиль?':'Отклонить заявку?',[{text:'Отмена',style:'cancel'},{text:'Подтвердить',onPress:()=>void run(async()=>{await call('kr_review_verification',{target_id:v.id,approve});await load();})}]),approve)}</View>)}</View>)}
 {tab==='history'&&history.map(v=><View key={v.id} style={card}>{heading(v.action)}{text('Цель: '+v.target,true)}{text('Администратор: '+(v.actor||'Удалённый аккаунт'),true)}{!!v.reason&&text(v.reason)}{text(new Date(v.created_at).toLocaleString('ru-RU'),true)}</View>)}
 {tab==='announcements'&&<><View style={card}>{input('Заголовок',title,setTitle,100)}{input('Текст объявления',body,setBody,2000,true)}{btn('Опубликовать',()=>void run(async()=>{await call('kr_admin_announce',{title_text:title,body_text:body});setTitle('');setBody('');await load();}),true,!validAnnouncement(title,body))}</View>{announcements.map(v=><View key={v.id} style={card}>{heading(v.title)}{text(v.body)}{btn('Снять с публикации',()=>Alert.alert('Объявление','Снять с публикации?',[{text:'Отмена'},{text:'Снять',onPress:()=>void run(async()=>{await call('kr_admin_retract',{item_id:v.id});await load();})}]))}</View>)}</>}
 {tab!=='stats'&&<View style={s.row}>{page>0&&btn('Назад',()=>void run(()=>load(tab,Math.max(0,page-(tab==='users'||tab==='content'?30:40)))))}{more&&btn('Далее',()=>void run(()=>load(tab,page+(tab==='users'||tab==='content'?30:40))))}</View>}
 </>)}
 </ScrollView>;
}
const s=StyleSheet.create({row:{flexDirection:'row',flexWrap:'wrap',alignItems:'center',gap:8},card:{borderWidth:1,borderRadius:22,padding:16,gap:12},button:{minHeight:44,borderWidth:1,borderRadius:12,padding:10,alignItems:'center',justifyContent:'center'},input:{borderWidth:1,borderRadius:16,padding:14,fontSize:16}});
