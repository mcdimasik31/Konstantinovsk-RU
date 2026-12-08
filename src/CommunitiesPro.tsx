import React,{useEffect,useRef,useState} from 'react';
import {ActivityIndicator,Alert,Image,Pressable,Text,TextInput,View,StyleSheet,ScrollView} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import {manipulateAsync,SaveFormat} from 'expo-image-manipulator';
import {decode} from 'base64-arraybuffer';
import {supabase} from './backend';
import {kinds,normalizeSlug,validCommunity,validCommunityPost,canManage,canConfigure,canPublish,communityMediaKey} from './communityLogic';
import type {CommunityKind,CommunityPrivacy,CommunityRole} from './communityLogic';
import type {Colors} from './designTheme';
import {CategoryGroup,CategoryRow} from './CategoryUI';
import {ContextActions} from './ExperienceUI';
import type {MenuAction} from './ExperienceUI';
import {ProButton,Skeleton,Avatar,EmptyState,useToast} from './DesignUI';
type Community={id:string;name:string;slug:string;description:string;kind:CommunityKind;privacy:CommunityPrivacy;avatar:boolean;cover:boolean;member_count:number;my_role:CommunityRole|null;my_state:string|null;can_read:boolean};
type Member={id:string;display_name:string;username:string;role:CommunityRole;state:string};
type Post={id:string;author_id:string|null;author_name:string;body:string;as_community:boolean;pinned:boolean;created_at:string;edited:boolean};
type Draft={name:string;slug:string;about:string;kind:CommunityKind;privacy:CommunityPrivacy};
const initial:Draft={name:'',slug:'',about:'',kind:'group',privacy:'open'};
const bucket='kr-community-media';
const roleNames:Record<CommunityRole,string>={owner:'Владелец',admin:'Администратор',moderator:'Модератор',member:'Участник'};
function Photo({id,kind,c,revision}:{id:string;kind:'avatar'|'cover';c:Colors;revision:number}){
 const [url,setUrl]=useState('');
 useEffect(()=>{let alive=true;setUrl('');const load=async()=>{if(!supabase)return;const {data,error}=await supabase.storage.from(bucket).createSignedUrl(communityMediaKey(id,kind),60);if(alive)setUrl(error?'':data?.signedUrl||'');};void load();const timer=setInterval(()=>void load().catch(()=>{}),45000);return()=>{alive=false;clearInterval(timer);};},[id,kind,revision]);
 return url?<Image source={{uri:url,cache:'reload'}} onError={()=>setUrl('')} style={kind==='cover'?s.cover:s.avatar}/>:<View style={[kind==='cover'?s.cover:s.avatar,{backgroundColor:c.line}]}/>;
}
export function CommunitiesPro({colors:c,onProfile}:{colors:Colors;onProfile:()=>void}){
 const [uid,setUid]=useState<string|null>(null),[loading,setLoading]=useState(!!supabase);
 useEffect(()=>{if(!supabase)return;let alive=true;const {data:{subscription}}=supabase.auth.onAuthStateChange((_event,session)=>{if(alive){setUid(session?.user.id||null);setLoading(false);}});return()=>{alive=false;subscription.unsubscribe();};},[]);
 if(loading)return <Skeleton c={c} rows={2}/>;
 if(!supabase||!uid)return <View style={{gap:10}}><Text style={{color:c.muted}}>Войдите и создайте профиль для участия в сообществах.</Text><Pressable onPress={onProfile} style={[s.button,{borderColor:c.line}]}><Text style={{color:c.text}}>Перейти в профиль</Text></Pressable></View>;
 return <CommunitySession key={uid} uid={uid} c={c}/>;
}
function CommunitySession({uid,c}:{uid:string;c:Colors}){
 const client=supabase!;
 const [section,setSection]=useState('all'),[query,setQuery]=useState(''),[rows,setRows]=useState<Community[]>([]),[page,setPage]=useState(0),[more,setMore]=useState(false),[active,setActive]=useState<Community|null>(null),[posts,setPosts]=useState<Post[]>([]),[postPage,setPostPage]=useState(0),[postMore,setPostMore]=useState(false),[members,setMembers]=useState<Member[]>([]),[memberSection,setMemberSection]=useState('active'),[memberPage,setMemberPage]=useState(0),[memberMore,setMemberMore]=useState(false),[showMembers,setShowMembers]=useState(false),[form,setForm]=useState<'create'|'edit'|null>(null),[draft,setDraft]=useState<Draft>(initial),[body,setBody]=useState(''),[official,setOfficial]=useState(false),[editing,setEditing]=useState<Post|null>(null),[revision,setRevision]=useState(0),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const lock=useRef(false),alive=useRef(true);
 useEffect(()=>{alive.current=true;return()=>{alive.current=false;};},[]);
 const call=async(name:string,args:Record<string,unknown>={})=>{const {data,error:e}=await client.rpc(name,args);if(e)throw e;return data;};
 const run=async(fn:()=>Promise<void>)=>{if(lock.current)return;lock.current=true;setBusy(true);setError('');try{await fn();}catch(e){if(alive.current){const x=e as {code?:string;message?:string};setError(x?.code==='PGRST202'||x?.code==='42P01'?'Установите миграцию 005_communities_pro.sql.':x?.code==='23505'?'Такой адрес сообщества уже занят.':x?.message==='size'?'Размер изображения не должен превышать 5 МБ.':'Действие недоступно. Проверьте подключение и права в сообществе.');}}finally{lock.current=false;if(alive.current)setBusy(false);}};
 const catalog=async(next=section,q=query,offset=0)=>{const a=(await call('kr_c_catalog',{section:next,query:q.trim(),page_offset:offset})||[]) as Community[];if(!alive.current)return;setRows(prev=>offset?Array.from(new Map(prev.concat(a).map(v=>[v.id,v])).values()):a);setPage(offset);setMore(a.length===30);};
 useEffect(()=>{void run(()=>catalog());},[]);
 const loadPosts=async(v:Community,offset=0)=>{const a=v.can_read?(await call('kr_c_posts',{cid:v.id,page_offset:offset})||[]) as Post[]:[];if(!alive.current)return;setPosts(prev=>offset?Array.from(new Map(prev.concat(a).map(x=>[x.id,x])).values()):a);setPostPage(offset);setPostMore(a.length===20);};
 const loadMembers=async(v:Community,state=memberSection,offset=0)=>{const a=(await call('kr_c_members',{cid:v.id,section:state,page_offset:offset})||[]) as Member[];if(!alive.current)return;setMembers(prev=>offset?Array.from(new Map(prev.concat(a).map(x=>[x.id,x])).values()):a);setMemberPage(offset);setMemberMore(a.length===40);};
 const refresh=async(v:Community)=>{const a=(await call('kr_c_catalog',{section:'all',query:v.slug,page_offset:0})||[]) as Community[];const next=a.find(x=>x.id===v.id);if(!alive.current)return;if(!next){setActive(null);setPosts([]);setMembers([]);await catalog();return;}setActive(next);await loadPosts(next);if(showMembers&&next.my_state==='active')await loadMembers(next);else {setMembers([]);setShowMembers(false);}};
 const enter=async(v:Community)=>{setActive(v);setPosts([]);setMembers([]);setShowMembers(false);setBody('');setEditing(null);setOfficial(false);setForm(null);await refresh(v);};
 const back=()=>{setActive(null);setPosts([]);setMembers([]);setForm(null);setEditing(null);setBody('');void run(()=>catalog());};
 const text=(v:string,muted=false)=><Text style={{color:muted?c.muted:c.text,lineHeight:21}}>{v}</Text>;
 const heading=(v:string)=><Text style={{color:c.text,fontSize:21,fontWeight:'800'}}>{v}</Text>;
 const button=(label:string,action:()=>void,primary=false,disabled=false)=><ProButton c={c} label={label} onPress={action} primary={primary} disabled={busy||disabled}/>;
 const input=(label:string,value:string,set:(v:string)=>void,maxLength:number,multiline=false)=><TextInput accessibilityLabel={label} placeholder={label} placeholderTextColor={c.muted} value={value} onChangeText={set} editable={!busy} maxLength={maxLength} multiline={multiline} style={[s.input,{color:c.text,borderColor:c.line,backgroundColor:c.subtle},multiline?{minHeight:80,textAlignVertical:'top'}:null]}/>;
 const card=[s.card,{backgroundColor:c.card,borderColor:c.line}];
 const submit=()=>void run(async()=>{if(!validCommunity(draft.name,draft.slug,draft.about))return;if(form==='edit'&&active){await call('kr_c_update',{cid:active.id,title_text:draft.name,about:draft.about,scope:draft.privacy});setForm(null);await refresh(active);}else{const id=await call('kr_c_create',{title_text:draft.name,handle:normalizeSlug(draft.slug),about:draft.about,category:draft.kind,scope:draft.privacy}) as string;const a=(await call('kr_c_catalog',{section:'all',query:normalizeSlug(draft.slug),page_offset:0})||[]) as Community[];const v=a.find(x=>x.id===id);setForm(null);if(v)await enter(v);else await catalog();}});
 const upload=(kind:'avatar'|'cover')=>void run(async()=>{if(!active)return;const p=await ImagePicker.launchImageLibraryAsync({mediaTypes:['images'],allowsEditing:true,aspect:kind==='avatar'?[1,1]:[3,1],quality:1,exif:false});if(p.canceled||!p.assets[0])return;const a=p.assets[0],max=kind==='avatar'?768:1500;const actions=Math.max(a.width,a.height)>max?[{resize:a.width>=a.height?{width:max}:{height:max}}]:[];const r=await manipulateAsync(a.uri,actions,{compress:.82,format:SaveFormat.JPEG,base64:true});if(!r.base64)throw Error('image');const bytes=decode(r.base64);if(bytes.byteLength>5242880)throw Error('size');const {error:e}=await client.storage.from(bucket).upload(communityMediaKey(active.id,kind),bytes,{contentType:'image/jpeg',upsert:true,cacheControl:'0'});if(e)throw e;await call('kr_c_set_media',{cid:active.id,kind,enabled:true});setRevision(v=>v+1);await refresh(active);});
 const removeMedia=(kind:'avatar'|'cover')=>void run(async()=>{if(!active)return;await call('kr_c_set_media',{cid:active.id,kind,enabled:false});await client.storage.from(bucket).remove([communityMediaKey(active.id,kind)]);await refresh(active);});
 const membership=(op:'join'|'leave')=>void run(async()=>{if(!active)return;await call('kr_c_'+op,{cid:active.id});await refresh(active);});
 const manage=(m:Member,operation:string)=>void run(async()=>{if(!active)return;await call('kr_c_manage',{cid:active.id,target_id:m.id,operation});await refresh(active);});
 const postAction=(p:Post,operation:string)=>void run(async()=>{if(!active)return;await call('kr_c_post_action',{pid:p.id,operation,content:''});await refresh(active);});
 const publish=()=>void run(async()=>{if(!active||!validCommunityPost(body))return;if(editing)await call('kr_c_post_action',{pid:editing.id,operation:'edit',content:body});else await call('kr_c_post',{cid:active.id,content:body,official});setBody('');setEditing(null);await refresh(active);});
 const confirm=(title:string,description:string,action:()=>void)=>Alert.alert(title,description,[{text:'Отмена',style:'cancel'},{text:'Подтвердить',style:'destructive',onPress:action}]);
 return <View style={{gap:12}}>
 {busy&&<ActivityIndicator color={c.muted}/>}
 {!!error&&text(error,true)}
 {form?<View style={card}>{heading(form==='create'?'Новое сообщество':'Настройки сообщества')}{input('Название',draft.name,v=>setDraft(d=>({...d,name:v})),70)}{form==='create'?input('Уникальный адрес (латиница)',draft.slug,v=>setDraft(d=>({...d,slug:v})),30):text('@'+draft.slug,true)}{input('Описание',draft.about,v=>setDraft(d=>({...d,about:v})),500,true)}
 {form==='create'&&(['group','channel','page'] as const).map(v=><View key={v}>{button((draft.kind===v?'✓ ':'')+kinds[v],()=>setDraft(d=>({...d,kind:v})),draft.kind===v)}</View>)}
 {(['open','closed'] as const).map(v=><View key={v}>{button((draft.privacy===v?'✓ ':'')+(v==='open'?'Открытое':'Закрытое'),()=>setDraft(d=>({...d,privacy:v})),draft.privacy===v)}</View>)}
 {button(form==='create'?'Создать':'Сохранить',submit,true,!validCommunity(draft.name,draft.slug,draft.about))}{button('Отмена',()=>setForm(null))}</View>:active?<>
 <View style={s.row}>{button('Каталог',back)}{button('Обновить',()=>void run(()=>refresh(active)))}</View>
 <View style={card}>{active.cover&&<Photo id={active.id} kind="cover" c={c} revision={revision}/>}<View style={s.row}>{active.avatar&&<Photo id={active.id} kind="avatar" c={c} revision={revision}/>}<View style={{flex:1}}>{heading(active.name)}{text('@'+active.slug,true)}</View></View>
 {text(kinds[active.kind]+' · '+(active.privacy==='open'?'Открытое':'Закрытое')+' · '+active.member_count+' участников',true)}{text(active.description||'Описание не добавлено')}
 {active.my_state==='active'?<>{text(roleNames[active.my_role||'member'],true)}{active.my_role!=='owner'&&button('Покинуть / отписаться',()=>membership('leave'))}</>:active.my_state==='pending'?<>{text('Заявка на рассмотрении')}{button('Отменить заявку',()=>membership('leave'))}</>:button(active.privacy==='closed'?'Подать заявку':active.kind==='group'?'Вступить':'Подписаться',()=>membership('join'),true)}
 {canConfigure(active.my_role)&&active.my_state==='active'&&<>{button('Настройки',()=>{setDraft({name:active.name,slug:active.slug,about:active.description,kind:active.kind,privacy:active.privacy});setForm('edit');})}<View style={s.row}>{button('Аватар',()=>upload('avatar'))}{button('Обложка',()=>upload('cover'))}</View>{active.avatar&&button('Удалить аватар',()=>removeMedia('avatar'))}{active.cover&&button('Удалить обложку',()=>removeMedia('cover'))}</>}
 {active.my_role==='owner'&&button('Архивировать',()=>confirm('Архивирование','Сообщество исчезнет из каталога и станет недоступным участникам.',()=>void run(async()=>{await call('kr_c_archive',{cid:active.id});setActive(null);setPosts([]);await catalog();})))}
 </View>
 {active.my_state==='active'&&<>{button(showMembers?'Скрыть участников':'Участники и заявки',()=>{if(showMembers){setShowMembers(false);return;}setShowMembers(true);setMemberSection('active');void run(()=>loadMembers(active,'active'));})}
 {showMembers&&<View style={card}>{heading('Участники')}{canManage(active.my_role)&&<View style={s.row}>{(['active','pending','banned'] as const).map((v,i)=><View key={v}>{button(['Участники','Заявки','Блокировки'][i],()=>{setMemberSection(v);setMembers([]);void run(()=>loadMembers(active,v));},memberSection===v)}</View>)}</View>}
 {members.map(m=><View key={m.id} style={[s.card,{borderColor:c.line}]}>{text(m.display_name+' @'+m.username)}{text(roleNames[m.role]+' · '+(m.state==='active'?'В сообществе':m.state==='pending'?'Заявка':'Заблокирован'),true)}
 {m.id!==uid&&m.role!=='owner'&&canManage(active.my_role)&&(active.my_role==='owner'||m.role==='member')&&<View style={s.row}>{m.state==='pending'?<>{button('Принять',()=>manage(m,'approve'),true)}{button('Отклонить',()=>manage(m,'reject'))}</>:m.state==='banned'?button('Разблокировать',()=>manage(m,'unban')):<>{button('Заблокировать',()=>confirm('Блокировка','Участник потеряет доступ к сообществу.',()=>manage(m,'ban')))}{active.my_role==='owner'&&<>{button('Администратор',()=>manage(m,'admin'))}{button('Модератор',()=>manage(m,'moderator'))}{button('Участник',()=>manage(m,'member'))}{button('Передать владение',()=>confirm('Передача прав','Вы перестанете быть владельцем.',()=>manage(m,'transfer')))}</>}</>}</View>}</View>)}
 {!members.length&&text('Список пуст',true)}{memberMore&&button('Ещё',()=>void run(()=>loadMembers(active,memberSection,memberPage+40)))}</View>}</>}
 {active.can_read?<>{heading('Публикации')}{active.my_state==='active'&&canPublish(active.kind,active.my_role)&&<View style={card}>{editing&&text('Редактирование записи',true)}{input('Что нового в сообществе?',body,setBody,3000,true)}{!editing&&canManage(active.my_role)&&button((official?'✓ ':'')+'От имени сообщества',()=>setOfficial(v=>!v),official)}{button(editing?'Сохранить':'Опубликовать',publish,true,!validCommunityPost(body))}{editing&&button('Отмена',()=>{setEditing(null);setBody('');})}</View>}
 {posts.map(p=><View key={p.id} style={card}>{p.pinned&&text('📌 Закреплено',true)}{heading(p.author_name)}{text(new Date(p.created_at).toLocaleString('ru-RU')+(p.edited?' · изменено':''),true)}{text(p.body)}{active.my_state==='active'&&<ContextActions c={c} disabled={busy} items={[...(p.author_id===uid?[{label:'Изменить',icon:'edit',onPress:()=>{setEditing(p);setBody(p.body);}} as MenuAction]:[]),...((p.author_id===uid||canManage(active.my_role))?[{label:'Удалить',icon:'trash',danger:true,onPress:()=>confirm('Удаление','Скрыть эту запись для всех?',()=>postAction(p,'delete'))} as MenuAction]:[]),...(canManage(active.my_role)?[{label:p.pinned?'Открепить':'Закрепить',icon:'pin',onPress:()=>postAction(p,p.pinned?'unpin':'pin')} as MenuAction]:[])]}/>}</View>)}{!posts.length&&text('Пока нет публикаций.',true)}{postMore&&button('Ещё записи',()=>void run(()=>loadPosts(active,postPage+20)))}</>:text('Публикации доступны после принятия заявки.',true)}
 </>:<>
 {button('Создать сообщество',()=>{setDraft(initial);setForm('create');},true)}
 <CategoryGroup c={c} title="Сообщества">{['all','mine','managed'].map((v,i)=><CategoryRow key={v} c={c} icon={i===2?'shield':'communities'} label={['Каталог','Мои сообщества','Управление'][i]} selected={section===v} disabled={busy} last={i===2} onPress={()=>{setSection(v);setRows([]);void run(()=>catalog(v));}}/>)}</CategoryGroup>
 {input('Поиск по названию или адресу',query,setQuery,100)}{button('Найти',()=>void run(()=>catalog()))}
 {rows.map(v=><Pressable key={v.id} style={card} disabled={busy} onPress={()=>void run(()=>enter(v))}><View style={s.row}>{v.avatar&&<Photo id={v.id} kind="avatar" c={c} revision={revision}/>}<View style={{flex:1}}>{heading(v.name)}{text('@'+v.slug+' · '+kinds[v.kind],true)}</View></View>{text(v.description,true)}{text((v.privacy==='open'?'Открытое':'Закрытое')+' · '+v.member_count+' участников',true)}</Pressable>)}
 {!rows.length&&!busy&&<EmptyState c={c} icon="communities" title="Сообщества не найдены" description="Измени запрос или создай собственную группу."/>}{more&&button('Загрузить ещё',()=>void run(()=>catalog(section,query,page+30)))}
 </>}
 </View>;
}
const s=StyleSheet.create({row:{flexDirection:'row',flexWrap:'wrap',alignItems:'center',gap:8},card:{borderWidth:1,borderRadius:22,padding:16,gap:12},button:{minHeight:44,borderWidth:1,borderRadius:12,padding:10,alignItems:'center',justifyContent:'center'},input:{borderWidth:1,borderRadius:16,padding:14,fontSize:16},cover:{width:'100%',height:156,borderRadius:20},avatar:{width:58,height:58,borderRadius:20}});
