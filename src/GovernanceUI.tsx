import React,{useEffect,useRef,useState} from 'react';
import {AppState,Linking,Share,View,ScrollView,Pressable,StyleSheet,ActivityIndicator} from 'react-native';
import {Text,TextInput} from './Typography';
import Svg,{Path,Defs,LinearGradient,Stop} from 'react-native-svg';
import QRCode from 'react-native-qrcode-svg';
import {File,Paths} from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import {decode} from 'base64-arraybuffer';
import {supabase} from './backend';
import {ProButton} from './DesignUI';
import {Sheet} from './ExperienceUI';
import {badgeForRole,parseShare,shareUrl,validReviewReason} from './governanceLogic';
import type {BadgeColor,ShareKind} from './governanceLogic';
import type {Colors} from './designTheme';
import type {Role} from './adminLogic';
export function VerifiedBadge({color,size=19}:{color?:BadgeColor;size?:number}){
 if(!color)return null;
 return <View accessibilityLabel={color==='blue'?'Администратор':color==='yellow'?'Модератор':'Проверенная организация или сообщество'} style={{width:size,height:size,justifyContent:'center',alignItems:'center'}}><Svg width={size} height={size} viewBox="0 0 100 100"><Defs><LinearGradient id="badge" x1="0" x2="1" y1="0" y2="0"><Stop offset="0" stopColor={color==='blue'?'#86E8F0':color==='yellow'?'#FFC107':'#69DC9A'}/><Stop offset="1" stopColor={color==='blue'?'#72A8F5':color==='yellow'?'#FFBF00':'#25B66B'}/></LinearGradient></Defs><Path d="M50 8 C58 4 63 -1 70 3 C77 7 76 16 81 17 C89 18 98 18 98 27 C98 34 94 36 96 39 C102 44 103 50 98 56 C94 60 93 61 95 69 C98 78 92 83 82 83 C77 83 78 93 70 97 C63 101 57 96 50 92 C43 96 37 101 30 97 C22 93 23 83 18 83 C8 83 2 78 5 69 C7 61 6 60 2 56 C-3 50 -2 44 4 39 C6 36 2 34 2 27 C2 18 11 18 19 17 C24 16 23 7 30 3 C37 -1 42 4 50 8Z" fill="url(#badge)"/><Path d="M34 50 L45 61 L66 40" fill="none" stroke="#101010" strokeWidth="8" strokeLinecap="round" strokeLinejoin="round"/></Svg></View>;
}
export function BadgeName({name,color,c,size=16}:{name:string;color?:BadgeColor;c:Colors;size?:number}){return <View style={{flexDirection:'row',alignItems:'center',gap:5,flexShrink:1}}><Text style={{color:c.text,fontSize:size,fontWeight:'800',flexShrink:1}}>{name}</Text><VerifiedBadge color={color} size={Math.min(23,size+3)}/></View>;}
export function useStaff(uid:string|null|undefined,enabled=true){
 const [state,setState]=useState<{uid:string;role:Role}|null>(null);
 useEffect(()=>{setState(null);if(!uid||!supabase||!enabled)return;const client=supabase;let alive=true;
 const load=async()=>{try{const {data,error}=await client.rpc('kr_account_status');if(alive)setState(!error&&!data?.suspended?{uid,role:data.role as Role}:null);}catch{if(alive)setState(null);}};
 void load();const timer=setInterval(()=>void load(),15000);const sub=AppState.addEventListener('change',s=>{if(s==='active')void load();});
 return()=>{alive=false;clearInterval(timer);sub.remove();};},[uid,enabled]);
 return state&&state.uid===uid?state.role:'member';
}
export function useBadges(kind:'profile'|'community'|'city',ids:string[],uid:string|null|undefined){
 const key=Array.from(new Set(ids.filter(Boolean))).slice(0,100).sort().join(','),[state,setState]=useState<{key:string;uid:string;map:Record<string,BadgeColor>}|null>(null);
 useEffect(()=>{setState(null);if(!supabase||!key||!uid)return;let alive=true;const client=supabase;
 const load=async()=>{try{const {data,error}=await client.rpc('kr_badges',{entity_kind:kind,items:key.split(',')});if(alive){const map:Record<string,BadgeColor>={};if(!error)for(const v of (data||[]) as {id:string;badge:BadgeColor}[])map[v.id]=v.badge;setState({key,uid,map});}}catch{if(alive)setState(null);}};
 void load();const timer=setInterval(()=>{if(AppState.currentState==='active')void load();},20000);return()=>{alive=false;clearInterval(timer);};},[kind,key,uid]);
 return state?.key===key&&state.uid===uid?state.map:{};
}
type EntityStatus={verified:boolean;can_request:boolean;state:string;reason:string};
export function EntityVerification({kind,id,c}:{kind:'community'|'city';id:string;c:Colors}){
 const [status,setStatus]=useState<EntityStatus|null>(null),[reason,setReason]=useState(''),[busy,setBusy]=useState(false),[message,setMessage]=useState('');
 const load=async()=>{if(!supabase)return;const {data,error}=await supabase.rpc('kr_entity_status',{entity_kind:kind,item:id});if(error)throw error;setStatus(data as EntityStatus|null);};
 useEffect(()=>{setStatus(null);setReason('');setMessage('');let alive=true;const client=supabase;if(client)void client.rpc('kr_entity_status',{entity_kind:kind,item:id}).then(({data,error})=>{if(alive&&!error)setStatus(data as EntityStatus|null);});return()=>{alive=false;};},[id,kind]);
 const request=async()=>{if(!supabase||busy||reason.trim().length<10)return;setBusy(true);setMessage('');try{const {error}=await supabase.rpc('kr_entity_request',{entity_kind:kind,item:id,description:reason});if(error)throw error;setReason('');await load();}catch(e){setMessage((e as {message?:string})?.message||'Не удалось отправить заявку.');}finally{setBusy(false);}};
 if(!status)return null;
 return <View style={{gap:8,padding:12,borderRadius:16,backgroundColor:c.soft}}><BadgeName c={c} name="Верификация" color={status.verified?'green':undefined}/><Text style={{color:c.text,fontSize:13}}>{status.verified?'Подтверждена':status.state==='pending'?'На рассмотрении':status.state==='rejected'?'Отклонена. Повторная подача через 24 часа.':status.state==='revoked'?'Верификация снята':'Не подтверждена'}</Text>{!!status.reason&&<Text style={{color:c.muted}}>Причина: {status.reason}</Text>}{status.can_request&&<><TextInput value={reason} onChangeText={setReason} placeholder="Обоснование (без личных документов)" placeholderTextColor={c.muted} maxLength={500} multiline style={[s.input,{color:c.text,borderColor:c.line}]}/><ProButton c={c} label="Подать заявку" primary disabled={busy||reason.trim().length<10} onPress={()=>void request()}/></>}{!!message&&<Text style={{color:c.muted}}>{message}</Text>}<ProButton c={c} label="Обновить статус" disabled={busy} onPress={()=>void load().catch(()=>setMessage('Не удалось обновить статус.'))}/></View>;
}
type Review={kind:'community'|'city';target_id:string;title:string;owner_name:string;state:string;request_text:string;review_reason:string};
export function EntityReviewQueue({c}:{c:Colors}){
 const [rows,setRows]=useState<Review[]>([]),[busy,setBusy]=useState(false),[error,setError]=useState(''),[selected,setSelected]=useState<Review|null>(null),[reason,setReason]=useState(''),[page,setPage]=useState(0),[more,setMore]=useState(false);
 const load=async(offset=0)=>{if(!supabase)return;const {data,error}=await supabase.rpc('kr_entity_queue',{page_offset:offset});if(error)throw error;const list=(data||[]) as Review[];setRows(list);setMore(list.length===40);setPage(offset);};
 useEffect(()=>{void load().catch(()=>setError('Не удалось загрузить заявки.'));},[]);
 const review=async(decision:'approved'|'rejected'|'revoked')=>{if(!supabase||!selected||busy||(decision!=='approved'&&!validReviewReason(reason)))return;setBusy(true);setError('');try{const {error}=await supabase.rpc('kr_entity_review',{entity_kind:selected.kind,item:selected.target_id,decision,reason_text:reason});if(error)throw error;setSelected(null);await load(page);}catch(e){setError((e as {message?:string})?.message||'Не удалось обработать заявку.');}finally{setBusy(false);}};
 return <View style={{gap:10}}><Text style={{color:c.text,fontSize:19,fontWeight:'800'}}>Сообщества и организации</Text><ProButton c={c} label="Обновить заявки" disabled={busy} onPress={()=>void load(page).catch(()=>setError('Не удалось загрузить заявки.'))}/>{rows.map(v=><View key={v.kind+v.target_id} style={[s.box,{backgroundColor:c.card,borderColor:c.line}]}><BadgeName c={c} name={v.title} color={v.state==='approved'?'green':undefined}/><Text style={{color:c.muted}}>Владелец: {v.owner_name}</Text><Text style={{color:c.text}}>{v.request_text}</Text><ProButton c={c} label={v.state==='approved'?'Управление верификацией':'Рассмотреть'} disabled={busy} onPress={()=>{setSelected(v);setReason('');setError('');}}/></View>)}{!rows.length&&<Text style={{color:c.muted}}>Нет заявок.</Text>}{page>0&&<ProButton c={c} label="Назад" onPress={()=>void load(Math.max(0,page-40)).catch(()=>setError('Не удалось загрузить заявки.'))}/>}{more&&<ProButton c={c} label="Далее" onPress={()=>void load(page+40).catch(()=>setError('Не удалось загрузить заявки.'))}/>}
 <Sheet c={c} title={selected?.title||'Верификация'} open={!!selected} onClose={()=>{if(!busy)setSelected(null);}}><TextInput value={reason} onChangeText={setReason} placeholder="Причина (обязательна для отказа или снятия)" placeholderTextColor={c.muted} maxLength={500} multiline style={[s.input,{color:c.text,borderColor:c.line}]}/>{selected?.state==='pending'?<><ProButton c={c} label="Одобрить" primary disabled={busy} onPress={()=>void review('approved')}/><ProButton c={c} label="Отклонить" disabled={busy||!validReviewReason(reason)} onPress={()=>void review('rejected')}/></>:<ProButton c={c} label="Снять верификацию" disabled={busy||!validReviewReason(reason)} onPress={()=>void review('revoked')}/>}{!!error&&<Text style={{color:c.text}}>{error}</Text>}</Sheet>{!!error&&!selected&&<Text style={{color:c.muted}}>{error}</Text>}</View>;
}
export function ShareObject({c,kind,id,label='Поделиться',open:external,onClose}:{c:Colors;kind:ShareKind;id:string;label?:string;open?:boolean;onClose?:()=>void}){
 const [local,setLocal]=useState(false),open=external??local,[link,setLink]=useState(''),[error,setError]=useState(''),[busy,setBusy]=useState(false);
 const qr=useRef<{toDataURL:(fn:(data:string)=>void)=>void}|null>(null);
 const close=()=>{setLocal(false);onClose?.();};
 useEffect(()=>{if(!open)return;setLink('');setError('');let alive=true;const client=supabase;if(!client)return;void client.rpc('kr_share_create',{entity_kind:kind,item:id}).then(({data,error})=>{if(alive){if(error||!data)setError('Объект недоступен для ссылки.');else setLink(shareUrl(String(data)));}});return()=>{alive=false;};},[kind,id,open]);
 const shareQR=async()=>{if(!qr.current||busy||!link)return;setBusy(true);let file:File|null=null;try{if(!await Sharing.isAvailableAsync())throw Error('sharing');const data=await new Promise<string>(resolve=>qr.current!.toDataURL(resolve));file=new File(Paths.cache,'kr-qr-'+Date.now()+'.png');file.create({overwrite:true});file.write(new Uint8Array(decode(data)));await Sharing.shareAsync(file.uri,{mimeType:'image/png',dialogTitle:'Поделиться QR-кодом'});}catch{setError('Не удалось поделиться QR-кодом.');}finally{try{file?.delete();}catch{}setBusy(false);}};
 return <>{external===undefined&&<ProButton c={c} label={label} icon="share" onPress={()=>setLocal(true)}/>}<Sheet c={c} title="Ссылка и QR-код" open={open} onClose={close}>{link?<><View style={{alignSelf:'center',padding:16,backgroundColor:'#FFFFFF',borderRadius:14}}><QRCode value={link} size={220} quietZone={12} getRef={v=>{qr.current=v as unknown as typeof qr.current;}}/></View><Text selectable style={{color:c.text,textAlign:'center'}}>{link}</Text><ProButton c={c} label="Поделиться ссылкой" primary onPress={()=>void Share.share({message:link}).catch(()=>setError('Не удалось поделиться ссылкой.'))}/><ProButton c={c} label="Поделиться QR-кодом" disabled={busy} onPress={()=>void shareQR()}/><Text style={{color:c.muted,fontSize:12}}>Ссылка не отменяет настройки приватности. До подключения сайта её можно открыть через приложение.</Text></>:!error?<ActivityIndicator color={c.muted}/>:null}{!!error&&<Text style={{color:c.muted}}>{error}</Text>}</Sheet></>;
}
type Preview={kind:ShareKind;id:string;title:string;subtitle:string;body:string;category?:string};
export function ShareResolver({c,open,onClose,url,onNavigate}:{c:Colors;open:boolean;onClose:()=>void;url:string;onNavigate:(p:Preview)=>void}){
 const [value,setValue]=useState(url),[result,setResult]=useState<Preview|null>(null),[error,setError]=useState(''),[busy,setBusy]=useState(false);
 const load=async(raw:string)=>{const token=parseShare(raw);setResult(null);setError('');if(!token){setError('Вставьте ссылку КОНСТАНТИНОВСК.RU.');return;}if(!supabase){setError('Сервер не подключён.');return;}setBusy(true);try{const {data,error}=await supabase.rpc('kr_share_resolve',{link:token});if(error||!data)throw Error('access');setResult(data as Preview);}catch{setError('Объект недоступен. Проверьте ссылку и войдите в аккаунт.');}finally{setBusy(false);}};
 useEffect(()=>{if(open){setValue(url);setResult(null);setError('');if(url)void load(url);}},[open,url]);
 return <Sheet c={c} title="Открыть ссылку" open={open} onClose={onClose}><TextInput value={value} onChangeText={setValue} placeholder="https://konstantinovsk.ru/…" placeholderTextColor={c.muted} autoCapitalize="none" autoCorrect={false} style={[s.input,{color:c.text,borderColor:c.line}]}/><ProButton c={c} label="Открыть" primary disabled={busy} onPress={()=>void load(value)}/>{result&&<View style={[s.box,{backgroundColor:c.soft,borderColor:c.line}]}><Text style={{color:c.text,fontSize:20,fontWeight:'800'}}>{result.title}</Text><Text style={{color:c.muted}}>{result.subtitle}</Text><Text style={{color:c.text,lineHeight:22}}>{result.body}</Text>{result.kind!=='profile'&&<ProButton c={c} label="Перейти в раздел" onPress={()=>onNavigate(result)}/>}</View>}{!!error&&<Text style={{color:c.text}}>{error}</Text>}</Sheet>;
}
const s=StyleSheet.create({input:{borderWidth:1,borderRadius:14,padding:12,minHeight:48},box:{borderWidth:1,borderRadius:18,padding:13,gap:8}});
