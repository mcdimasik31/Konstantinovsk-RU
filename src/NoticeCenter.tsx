import React,{useEffect,useRef,useState} from 'react';
import {Alert,AppState,ScrollView,View} from 'react-native';
import {Text} from './Typography';
import {supabase} from './backend';
import {ProButton,Skeleton,EmptyState} from './DesignUI';
import {Icon} from './Icons';
import {FilterStrip} from './CategoryUI';
import {shareUrl} from './governanceLogic';
import type {Colors} from './designTheme';
import type {IconName} from './Icons';
type Notice={id:string;kind:'message'|'comment'|'reaction'|'system';title:string;body:string;created_at:string;is_read:boolean};
export function useNoticeCenter(open:boolean){
 const [uid,setUid]=useState<string|null>(null),[rows,setRows]=useState<Notice[]>([]),[count,setCount]=useState(0),[busy,setBusy]=useState(false),[error,setError]=useState(''),[page,setPage]=useState(0),[more,setMore]=useState(false);
 const user=useRef<string|null>(null),epoch=useRef(0),lock=useRef(false),pending=useRef(false),visible=useRef(open),loadRef=useRef<()=>void>(()=>{}),alive=useRef(true);
 visible.current=open;
 useEffect(()=>{alive.current=true;if(!supabase)return;const {data:{subscription}}=supabase.auth.onAuthStateChange((_event,session)=>{const next=session?.user.id||null;if(next!==user.current){user.current=next;epoch.current++;setUid(next);setRows([]);setCount(0);setPage(0);setMore(false);setError('');}});return()=>{alive.current=false;epoch.current++;subscription.unsubscribe();};},[]);
 async function refresh(offset=0,force=false){if(!supabase||!user.current||!alive.current||AppState.currentState!=='active')return;
 if(lock.current){pending.current=true;return;}lock.current=true;const e=epoch.current;if(force)setBusy(true);
 try{const c=await supabase.rpc('kr_notice_count');if(c.error)throw c.error;if(e!==epoch.current||!alive.current)return;setCount(Number(c.data)||0);
 if(visible.current||force){const r=await supabase.rpc('kr_notice_list',{page_offset:offset});if(r.error)throw r.error;if(e!==epoch.current||!alive.current)return;const items=(r.data||[]) as Notice[];setRows(items);setPage(offset);setMore(items.length===30);}
 setError('');
 }catch(x){if(e===epoch.current&&alive.current){setRows([]);setCount(0);setError((x as {code?:string})?.code==='PGRST202'?'Установите миграцию 008_technical_pro.sql.':'Не удалось обновить уведомления.');}}
 finally{lock.current=false;if(alive.current)setBusy(false);if(pending.current&&alive.current){pending.current=false;loadRef.current();}}
 }
 loadRef.current=()=>void refresh();
 useEffect(()=>{if(!uid||!supabase)return;const client=supabase;let timer:ReturnType<typeof setTimeout>|null=null;const notify=()=>{if(timer)clearTimeout(timer);timer=setTimeout(()=>{timer=null;loadRef.current();},500);};const channel=client.channel('kr-notice-'+uid).on('postgres_changes',{event:'*',schema:'public',table:'kr_notice_signal',filter:'user_id=eq.'+uid},notify).on('postgres_changes',{event:'UPDATE',schema:'public',table:'kr_public_signal',filter:'id=eq.1'},(payload)=>{const before=payload.old as {announcement_version?:number},after=payload.new as {announcement_version?:number};if(before.announcement_version!==after.announcement_version)notify();}).subscribe(s=>{if(s==='SUBSCRIBED')notify();});loadRef.current();const poll=setInterval(()=>loadRef.current(),20000);const sub=AppState.addEventListener('change',s=>{if(s==='active')loadRef.current();});return()=>{if(timer)clearTimeout(timer);clearInterval(poll);sub.remove();void client.removeChannel(channel);};},[uid]);
 useEffect(()=>{if(open&&uid)void refresh(0,true);},[open,uid]);
 const read=async(item:Notice|null)=>{if(!supabase||!user.current||lock.current)return;const e=epoch.current;lock.current=true;setBusy(true);try{const {error:x}=await supabase.rpc('kr_notice_read',{item:item?.id||null,system_notice:item?.kind==='system'});if(x)throw x;}catch{if(e===epoch.current&&alive.current)setError('Не удалось отметить уведомление.');}finally{lock.current=false;if(alive.current)setBusy(false);if(e===epoch.current&&alive.current)void refresh(0,true);}};
 const dismiss=async(item:Notice|null)=>{if(!supabase||!user.current||lock.current)return;const e=epoch.current;lock.current=true;setBusy(true);try{const r=await supabase.rpc('kr_notice_dismiss',{item:item?.id||null,system_notice:item?.kind==='system'});if(r.error)throw r.error;}catch{if(e===epoch.current)setError('Не удалось очистить уведомления.');}finally{lock.current=false;if(alive.current)setBusy(false);if(e===epoch.current&&alive.current)void refresh(0,true);}};
 return {uid,rows,count,busy,error,page,more,refresh,read,dismiss};
}
export function NoticeCenter({c,center,go,onLink}:{c:Colors;center:ReturnType<typeof useNoticeCenter>;go:(where:'Чаты'|'Главная',target?:string)=>void;onLink?:(url:string)=>void}){
 const {uid,rows,count,busy,error,page,more,refresh,read,dismiss}=center;const [filter,setFilter]=useState<Notice['kind']|'all'|'unread'>('all');const [openError,setOpenError]=useState('');
 const shown=rows.filter(n=>filter==='all'||(filter==='unread'?!n.is_read:n.kind===filter));
 const openTarget=async(n:Notice)=>{if(!supabase)return;setOpenError('');try{const r=await supabase.rpc('kr_notice_target',{item:n.id});if(r.error||!r.data)throw Error('target');if(r.data.chat){go('Чаты',String(r.data.chat));}else if(r.data.post&&onLink){const s=await supabase.rpc('kr_share_create',{entity_kind:'post',item:r.data.post});if(s.error||!s.data)throw Error('post');onLink(shareUrl(String(s.data)));}else go('Главная');}catch{setOpenError('Объект больше недоступен.');}};
 const icons:Record<Notice['kind'],IconName>={message:'chat',comment:'chat',reaction:'help',system:'bell'};
 if(!uid)return <EmptyState c={c} icon="bell" title="Уведомления" description="Войдите в аккаунт, чтобы получать уведомления."/>;
 return <View style={{gap:10}}><View style={{flexDirection:'row',flexWrap:'wrap',gap:6}}><ProButton c={c} label="Обновить" disabled={busy} onPress={()=>void refresh(0,true)}/><ProButton c={c} label="Прочитать всё" disabled={busy||count===0} onPress={()=>void read(null)}/><ProButton c={c} label="Очистить всё" disabled={busy} onPress={()=>Alert.alert('Очистить уведомления?','История будет скрыта только для вашего аккаунта.',[{text:'Отмена'},{text:'Очистить',onPress:()=>void dismiss(null)}])}/></View><FilterStrip c={c} items={(['all','unread','message','comment','reaction','system'] as const).map((key,i)=>({key,label:['Все','Новые','Сообщения','Комментарии','Реакции','Система'][i],selected:filter===key,onPress:()=>setFilter(key)}))}/>{!!openError&&<Text style={{color:c.muted}}>{openError}</Text>}
 {!!error&&<Text accessibilityLiveRegion="polite" style={{color:c.muted}}>{error}</Text>}
 <ScrollView style={{maxHeight:340}} contentContainerStyle={{gap:8}}>
 {busy&&!rows.length?<Skeleton c={c} rows={2}/>:!shown.length?<EmptyState c={c} icon="bell" title="Пока всё тихо" description="Новые сообщения, реакции и объявления появятся здесь."/>:shown.map((n,i)=><React.Fragment key={n.kind+n.id}>{(i===0||new Date(shown[i-1].created_at).toLocaleDateString('ru-RU',{timeZone:'Europe/Moscow'})!==new Date(n.created_at).toLocaleDateString('ru-RU',{timeZone:'Europe/Moscow'}))&&<Text style={{color:c.muted,fontWeight:'700',fontSize:12}}>{new Date(n.created_at).toLocaleDateString('ru-RU',{timeZone:'Europe/Moscow',day:'numeric',month:'long',year:'numeric'})}</Text>}<View style={{padding:13,gap:8,borderRadius:18,backgroundColor:n.is_read?c.subtle:c.soft,borderWidth:1,borderColor:c.line}}><View style={{flexDirection:'row',alignItems:'center',gap:10}}><Icon name={icons[n.kind]} color={c.text}/><Text style={{flex:1,color:c.text,fontWeight:'800'}}>{n.title}</Text>{!n.is_read&&<View style={{width:8,height:8,borderRadius:4,backgroundColor:c.accent}}/>}</View><Text style={{color:c.text,lineHeight:20}}>{n.body}</Text><Text style={{color:c.muted,fontSize:12}}>{new Date(n.created_at).toLocaleString('ru-RU')}</Text><View style={{flexDirection:'row',gap:6,flexWrap:'wrap'}}>{!n.is_read&&<ProButton c={c} label="Прочитано" disabled={busy} onPress={()=>void read(n)}/>}{n.kind!=='system'&&<ProButton c={c} label="Открыть" onPress={()=>void openTarget(n)}/>}<ProButton c={c} label="Убрать" disabled={busy} onPress={()=>void dismiss(n)}/></View></View></React.Fragment>)}
 </ScrollView><View style={{flexDirection:'row',gap:8}}>{page>0&&<ProButton c={c} label="Назад" disabled={busy} onPress={()=>void refresh(Math.max(0,page-30),true)}/>}{more&&<ProButton c={c} label="Далее" disabled={busy} onPress={()=>void refresh(page+30,true)}/>}</View></View>;
}
