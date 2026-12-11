import {createCache,createPool} from './cache.mjs';
import {createRealtime} from './realtime.mjs';
import {createImageCache,metrics} from './performance.mjs';
import {verifyAssets,validateStatus,postVideoPath} from './publication-media.mjs';
import {chatUploadPath,verifyChatAttachment} from './chat-attachment.mjs';
import {socialRead,socialWrite,publicationPayload,validPublication} from './social.mjs';
import {chatRead,chatWrite,sendArgs,mediaPath} from './messenger.mjs';
import {cityRead,cityWrite} from './city.mjs';
export const uuid=v=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
export function validConfig(c){return !!c&&typeof c.url==='string'&&/^https:\/\/[a-z0-9]{20}\.supabase\.co$/.test(c.url)&&typeof c.key==='string'&&/^sb_publishable_[A-Za-z0-9_-]+$/.test(c.key);}
const readCalls={feed:['kr_news_feed',{section:'all',query:'',page_offset:0,news_kind:''}],chats:['kr_chat_list',{}],communities:['kr_c_catalog',{section:'all',query:'',page_offset:0}],notices:['kr_notice_count',{}]};
const buckets=new Set(['kr-profile-media','kr-community-media','kr-post-media','kr-community-post-media','kr-chat-media','kr-city-media']);
export function avatarPath(id,kind='avatar'){return uuid(id)&&['avatar','cover'].includes(kind)?id+'/'+kind+'.jpg':null;}
export function safeAssetPath(path){return typeof path==='string'&&path.length<=240&&/^[a-zA-Z0-9_-]+(?:\/[a-zA-Z0-9_-]+)*\.(?:jpg|jpeg|png)$/i.test(path)&&!path.includes('..');}
export function signedAssetUrl(origin,raw){
 if(typeof raw!=='string'||raw.length>2000||/[\\\s]/.test(raw))return null;
 try{const u=new URL(raw.startsWith('/object/sign/')?'/storage/v1'+raw:raw,origin);return u.origin===origin&&u.pathname.startsWith('/storage/v1/object/sign/')&&u.searchParams.has('token')&&!u.username&&!u.password&&!u.hash?u.href:null;}catch{return null;}
}
export function createBackend(config,{fetcher=globalThis.fetch,now=()=>Date.now(),makeBlob=URL.createObjectURL.bind(URL),dropBlob=URL.revokeObjectURL.bind(URL),sessionStore=null}={}){
 const enabled=validConfig(config),cache=createCache({now,max:48}),pool=createPool(3),mediaPool=createPool(2),bytePool=createPool(2),media=createImageCache({now,dispose:dropBlob}),mediaPending=new Map();
 let remember=false,storageWarning='',session=null,epoch=0,refreshTask=null,guardTask=null,guardAt=0,authBusy=false;const controllers=new Set(),realtimeStops=new Set();
 const assertEpoch=e=>{if(e!==epoch)throw Error('Сеанс изменился');};
 function clear(){for(const stop of [...realtimeStops])stop();epoch++;remember=false;session=null;guardAt=0;guardTask=null;refreshTask=null;cache.clear();for(const c of controllers)c.abort();controllers.clear();media.clear();mediaPending.clear();}
 async function request(path,{method='POST',body,token,blob=false,mediaKind='image',upload=false}={}){
  if(!enabled)throw Error('Тестовый сервер не настроен');
  const target=new URL(path,config.url);if(target.origin!==config.url)throw Error('Недопустимый адрес');
  const c=new AbortController();controllers.add(c);const timer=setTimeout(()=>c.abort(),upload?90000:12000),started=metrics.now();let success=false;
  try{
   const headers=blob?{}:{apikey:config.key,Accept:'application/json'};
   if(token)headers.Authorization='Bearer '+token;if(upload){headers['Content-Type']=body.type;headers['x-upsert']='false';headers['cache-control']='max-age=0';}else if(body!==undefined)headers['Content-Type']='application/json';
   const r=await fetcher(target.href,{method,headers,body:upload?body:body===undefined?undefined:JSON.stringify(body),signal:c.signal,cache:'no-store',credentials:'omit',redirect:'error',referrerPolicy:'no-referrer'});
   if(!r.ok){const e=Error(r.status===401?'Сеанс истёк':r.status===403?'Доступ ограничен':r.status===429?'Слишком много запросов':'Сервер ответил HTTP '+r.status);e.status=r.status;if(!blob){try{const detail=await r.json();if(typeof detail?.code==='string'&&/^[A-Z0-9]{5,8}$/.test(detail.code))e.code=detail.code;}catch{}}throw e;}
   if(blob){const limit=(mediaKind==='image'?5:20)*1024*1024;const types=mediaKind==='image'?/^image\/(jpeg|png|webp)$/:mediaKind==='video'?/^video\/mp4$/:/^audio\/(mp4|m4a|x-m4a|aac)$/;const n=Number(r.headers.get('content-length'));if(n>limit)throw Error('Файл слишком большой');const b=await r.blob();if(!types.test(b.type)||b.size>limit)throw Error('Недопустимый файл');success=true;return b;}
   if(r.status===204){success=true;return null;}const data=await r.json();success=true;return data;
  }finally{metrics.record(blob?'image':'request',metrics.now()-started,success);clearTimeout(timer);controllers.delete(c);}
 }
 function parseSession(v){if(!uuid(v?.user?.id)||typeof v.access_token!=='string'||!v.access_token||typeof v.refresh_token!=='string'||!v.refresh_token||!Number.isFinite(Number(v.expires_in))||Number(v.expires_in)<=0)throw Error('Некорректный ответ авторизации');return {uid:v.user.id,access:v.access_token,refresh:v.refresh_token,until:now()+Number(v.expires_in)*1000};}
 async function persist(e){
  if(!remember||!sessionStore||!session)return;
  assertEpoch(e);try{await sessionStore.save({uid:session.uid,refresh:session.refresh});assertEpoch(e);}catch(err){if(e!==epoch)throw err;remember=false;storageWarning='Не удалось сохранить вход; сеанс доступен только в памяти.';await sessionStore.clear().catch(()=>{});}
 }
 async function forget(){remember=false;if(sessionStore)await sessionStore.clear();}
 async function access(){if(!session)throw Error('Войдите в тестовый аккаунт');if(session.until>now()+30000)return session.access;if(refreshTask)return refreshTask;const e=epoch,old=session;let task;task=request('/auth/v1/token?grant_type=refresh_token',{body:{refresh_token:old.refresh}}).then(async v=>{assertEpoch(e);const next=parseSession(v);if(next.uid!==old.uid)throw Error('Аккаунт изменился');session=next;guardAt=0;await persist(e);assertEpoch(e);return next.access;}).catch(err=>{if(e===epoch)clear();throw err;}).finally(()=>{if(refreshTask===task)refreshTask=null;});refreshTask=task;return task;}
 async function rpcRaw(name,args,token){return request('/rest/v1/rpc/'+name,{body:args,token});}
 async function guard(force=false){if(!session)throw Error('Войдите в тестовый аккаунт');if(!force&&guardAt&&now()-guardAt<15000&&session.until>now()+30000)return;if(guardTask)return guardTask;const e=epoch;let task;task=(async()=>{const token=await access();assertEpoch(e);const mfa=await rpcRaw('kr_mfa_required',{},token);if(mfa!==false)throw Error('Для этого аккаунта требуется MFA. Web Lab пока не поддерживает второй фактор.');const ok=await rpcRaw('kr_session_touch',{platform_value:'android',version_value:'0.9.2'},token);assertEpoch(e);if(ok!==true)throw Error('Сеанс не подтверждён сервером');guardAt=now();})().catch(err=>{if(e===epoch)clear();throw err;}).finally(()=>{if(guardTask===task)guardTask=null;});guardTask=task;return task;}
 async function login(email,password,options={}){
  if(authBusy)throw Error('Вход уже выполняется');authBusy=true;clear();storageWarning='';const e=epoch;
  try{await forget();assertEpoch(e);const v=await request('/auth/v1/token?grant_type=password',{body:{email,password}});assertEpoch(e);session=parseSession(v);await guard(true);assertEpoch(e);remember=!!sessionStore&&options.remember===true;await persist(e);assertEpoch(e);return session.uid;}catch(err){if(e===epoch)clear();throw err;}finally{authBusy=false;}
 }
 async function restore(){
  if(authBusy||session||!sessionStore||!enabled)throw Error('Восстановление недоступно');authBusy=true;clear();storageWarning='';const e=epoch;
  try{const saved=await sessionStore.load();assertEpoch(e);if(!uuid(saved?.uid)||typeof saved.refresh!=='string'||!saved.refresh)throw Error('Нет сохранённого входа');
   const v=await request('/auth/v1/token?grant_type=refresh_token',{body:{refresh_token:saved.refresh}});assertEpoch(e);const next=parseSession(v);if(next.uid!==saved.uid)throw Error('Аккаунт изменился');session=next;await guard(true);assertEpoch(e);remember=true;await persist(e);assertEpoch(e);return session.uid;
  }catch(err){if(e===epoch){clear();if(err.status===400||err.status===401)await sessionStore.clear().catch(()=>{});}throw err;}finally{authBusy=false;}
 }
 async function logout(){const token=session?.access;clear();try{await forget();}finally{if(token)await request('/auth/v1/logout?scope=local',{token}).catch(()=>{});}}
 async function read(key,{force=false,priority=1}={}){if(!session)throw Error('Войдите в тестовый аккаунт');const e=epoch;return cache.read(key,()=>pool(async()=>{assertEpoch(e);await guard(force);assertEpoch(e);const token=await access();assertEpoch(e);try{const result=key==='profile'?await request('/rest/v1/kr_profiles?select=id,display_name,username,status,avatar,cover&id=eq.'+session.uid,{method:'GET',token}):readCalls[key]?await rpcRaw(...readCalls[key],token):null;if(key!=='notices'&&!Array.isArray(result))throw Error('Некорректный ответ сервера');assertEpoch(e);return result;}catch(err){if(e===epoch&&(err.status===401||err.status===403))clear();throw err;}},{priority}),{force});}
 async function images(bucket,paths,{onImage,priority=1}={}){
  if(!session||!buckets.has(bucket))return {};
  const e=epoch,unique=[...new Set(paths.filter(safeAssetPath))].slice(0,12),result={};
  // Deliver cache hits immediately; each newly downloaded file resolves separately.
  const missing=unique.filter(p=>!media.get(bucket+'/'+p)&&!mediaPending.has(bucket+'/'+p));
  if(missing.length){
   const signed=mediaPool(async()=>{
    assertEpoch(e);await guard();const token=await access();assertEpoch(e);
    const rows=await request('/storage/v1/object/sign/'+bucket,{body:{paths:missing,expiresIn:60},token});
    assertEpoch(e);return Array.isArray(rows)?rows:[];
   },{priority});
   for(const p of missing){
    const key=bucket+'/'+p;let task;
    task=signed.then(rows=>bytePool(async()=>{
     assertEpoch(e);const r=rows.find(x=>x.path===p);const u=signedAssetUrl(config.url,r?.signedURL||r?.signedUrl);
     if(!u||new URL(u).pathname!=='/storage/v1/object/sign/'+bucket+'/'+p)return null;
     const blob=await request(u,{method:'GET',blob:true});assertEpoch(e);
     const url=makeBlob(blob);return media.set(key,url,blob.size)?url:null;
    },{priority})).finally(()=>{if(mediaPending.get(key)===task)mediaPending.delete(key);});
    mediaPending.set(key,task);
   }
  }
  await Promise.allSettled(unique.map(async p=>{
   const key=bucket+'/'+p,existing=media.get(key);const url=existing?.url||await mediaPending.get(key);
   assertEpoch(e);if(url&&media.get(key)?.url===url){result[p]=url;if(onImage)onImage(p,url);}
  }));assertEpoch(e);return result;
 }
 function peek(key){return session?cache.peek(key):null;}
 function socialKey(key,params={}){return 'social:'+JSON.stringify(socialRead(key,params));}
 function peekSocial(key,params={}){return session?cache.peek(socialKey(key,params)):null;}
 async function query(key,params={},options={}){
  if(!session)throw Error('Войдите в тестовый аккаунт');
  const spec=socialRead(key,params),e=epoch;
  return cache.read(socialKey(key,params),()=>pool(async()=>{
   assertEpoch(e);await guard(options.force===true);const token=await access();assertEpoch(e);
   const result=await rpcRaw(spec[0],spec[1],token);assertEpoch(e);
   if(spec[2]==='array'&&!Array.isArray(result)||spec[2]==='object'&&result!==null&&(!result||typeof result!=='object'||Array.isArray(result)))throw Error('Некорректный ответ сервера');
   return result;
  },{priority:options.priority??1}),options);
 }
 let writeTask=null;
 async function mutation(fn){
  if(!session)throw Error('Войдите в тестовый аккаунт');
  if(writeTask)throw Error('Дождитесь завершения предыдущего действия');
  const e=epoch;let task;
  task=(async()=>{await guard(true);const token=await access();assertEpoch(e);const result=await fn(token,e);assertEpoch(e);return result;})().finally(()=>{if(e===epoch)cache.clear();if(writeTask===task)writeTask=null;});
  writeTask=task;return task;
 }
 async function act(key,params={}){const [name,args]=socialWrite(key,params);return mutation(token=>rpcRaw(name,args,token));}
 async function publish(op,assets=[],progress=()=>{}){
  if(!op||!uuid(op.id)||!session)throw Error('Некорректная операция');
  const e0=epoch,uid=session.uid,payload=await verifyAssets(op,assets);assertEpoch(e0);
  return mutation(async(token,e)=>{
   let r;try{r=await rpcRaw('kr_publication_begin',{request_value:op.id,scope_value:op.scope,payload_value:payload},token);}catch(err){err.phase='begin';throw err;}
   assertEpoch(e);r=validateStatus(r,op,uid);const postId=r.id;
   if(r.published)return postId;
   const keys=[...r.keys],bucket=r.bucket;
   for(let i=0;i<keys.length;i++){
    const key=keys[i];if(!r.missing.includes(key))continue;
    assertEpoch(e);progress(i+1,keys.length);
    const freshToken=await access();assertEpoch(e);
    try{await request('/storage/v1/object/'+bucket+'/'+key,{body:assets[i],token:freshToken,upload:true});}
    catch(err){assertEpoch(e);const statusToken=await access();assertEpoch(e);r=validateStatus(await rpcRaw('kr_publication_status',{request_value:op.id},statusToken),op,uid,postId);assertEpoch(e);if(r.published)return postId;if(r.missing.includes(key))throw err;}
    assertEpoch(e);
   }
   const finishToken=await access();assertEpoch(e);r=validateStatus(await rpcRaw('kr_publication_finish',{request_value:op.id},finishToken),op,uid,postId);assertEpoch(e);
   if(!validPublication(r))throw Error('Публикация не подтверждена сервером');
   return postId;
  });
 }
 function prefetch(){
  if(!session)return Promise.resolve([]);
  const e=epoch;
  // Queue critical first-page data before secondary data. Image work is not awaited by navigation.
  const tasks=['feed','profile','chats','communities','notices'].map(k=>read(k,{priority:0}).then(rows=>{
   if(e!==epoch||!session||!Array.isArray(rows))return rows;
   if(k==='feed'){
    void images('kr-profile-media',rows.slice(0,8).map(r=>avatarPath(r.author_id)).filter(Boolean),{priority:0}).catch(()=>{});
    void images('kr-post-media',rows.filter(r=>r.media==='image').slice(0,4).map(r=>r.media_key),{priority:0}).catch(()=>{});
   }else if(k==='profile'){
    const p=rows[0];if(p?.avatar)void images('kr-profile-media',[avatarPath(p.id)].filter(Boolean),{priority:0}).catch(()=>{});
   }else if(k==='communities'){
    void images('kr-community-media',rows.filter(r=>r.avatar).slice(0,6).map(r=>avatarPath(r.id)).filter(Boolean),{priority:0}).catch(()=>{});
   }
   return rows;
  }));
  return Promise.allSettled(tasks);
 }
 async function publicationStatus(op){
  if(!session||!op||!uuid(op.id))throw Error('Недопустимая операция');
  const e=epoch;await guard(true);const token=await access();assertEpoch(e);
  const r=await rpcRaw('kr_publication_status',{request_value:op.id},token);assertEpoch(e);
  if(r!==null)validateStatus(r,op,session.uid);
  if(r?.published)cache.clear();
  return r;
 }
 async function chatQuery(key,params={},options={}){
  if(!session)throw Error('Войдите в тестовый аккаунт');
  const spec=chatRead(key,params),e=epoch,cacheKey='chat:'+JSON.stringify(spec);
  const load=()=>pool(async()=>{assertEpoch(e);await guard();const token=await access();assertEpoch(e);try{const result=await rpcRaw(spec[0],spec[1],token);assertEpoch(e);if(!Array.isArray(result))throw Error('Некорректный ответ чата');return result;}catch(err){if(e===epoch&&err.status===401)clear();throw err;}});
  return key==='typing'?load():cache.read(cacheKey,load,options);
 }
 function peekChat(key,params={}){return session?cache.peek('chat:'+JSON.stringify(chatRead(key,params))):null;}
 async function chatAct(key,params={}){
  const [name,args]=chatWrite(key,params);
  if(['typing','read'].includes(key)){
   if(!session)throw Error('Сеанс завершён');const e=epoch;await guard();const token=await access();assertEpoch(e);const result=await rpcRaw(name,args,token);assertEpoch(e);return result;
  }
  return mutation(token=>rpcRaw(name,args,token));
 }
 async function chatSend(op){const args=sendArgs(op,session?.uid);return mutation(async(token,e)=>{const mid=await rpcRaw('kr_chat_send_once',args,token);assertEpoch(e);if(!uuid(mid))throw Error('Сервер не подтвердил сообщение');return mid;});}
 async function chatSendMedia(op,progress=()=>{}){
  const uid=session?.uid,e0=epoch;await verifyChatAttachment(op,uid);assertEpoch(e0);
  if(op.uncertain&&!op.mid)throw Error('Номер черновика не получен. Автоматический повтор недоступен.');
  return mutation(async(token,e)=>{
   if(!op.mid){
    op.uncertain=true;progress('Подготовка сообщения…');
    try{const mid=await rpcRaw('kr_chat_send',{cid:op.chat,content:op.body,media_kind:op.kind,reply:op.reply},token);assertEpoch(e);if(!uuid(mid))throw Error('Сервер не подтвердил черновик');op.mid=mid;op.uncertain=false;}
    catch(err){if(err.status>=400&&err.status<500&&['42501','P0001','22023','22P02','23514'].includes(err.code))op.uncertain=false;throw err;}
   }
   const path=chatUploadPath(op);
   if(!op.uploaded){
    progress('Загрузка вложения…');const uploadToken=await access();assertEpoch(e);
    try{await request('/storage/v1/object/kr-chat-media/'+path,{body:op.blob,token:uploadToken,upload:true});assertEpoch(e);op.uploaded=true;}
    catch(err){assertEpoch(e);const confirmToken=await access();assertEpoch(e);
     // A lost upload response may still mean the object exists. Publish checks it server-side.
     try{await rpcRaw('kr_chat_publish',{mid:op.mid},confirmToken);assertEpoch(e);op.uploaded=true;return op.mid;}catch{assertEpoch(e);throw err;}
    }
   }
   progress('Подтверждение отправки…');const finishToken=await access();assertEpoch(e);await rpcRaw('kr_chat_publish',{mid:op.mid},finishToken);assertEpoch(e);return op.mid;
  });
 }
 async function postVideo(row,bucket){
  const path=postVideoPath(row);
  if(!session||!path||!['kr-post-media','kr-community-post-media'].includes(bucket))throw Error('Видео недоступно');
  const e=epoch;return bytePool(async()=>{assertEpoch(e);await guard();const token=await access();assertEpoch(e);
   const rows=await request('/storage/v1/object/sign/'+bucket,{body:{paths:[path],expiresIn:60},token});assertEpoch(e);
   const r=Array.isArray(rows)?rows.find(x=>x.path===path):null;
   const u=signedAssetUrl(config.url,r?.signedURL||r?.signedUrl);
   if(!u||new URL(u).pathname!=='/storage/v1/object/sign/'+bucket+'/'+path)throw Error('Видео недоступно');
   const blob=await request(u,{method:'GET',blob:true,mediaKind:'video'});assertEpoch(e);return blob;
  },{priority:2});
 }
 async function chatMedia(row){
  const path=mediaPath(row);if(!path||!session)throw Error('Файл недоступен');
  const e=epoch;return bytePool(async()=>{assertEpoch(e);await guard();const token=await access();assertEpoch(e);
   const rows=await request('/storage/v1/object/sign/kr-chat-media',{body:{paths:[path],expiresIn:60},token});
   const r=Array.isArray(rows)?rows.find(x=>x.path===path):null;
   const u=signedAssetUrl(config.url,r?.signedURL||r?.signedUrl);if(!u||new URL(u).pathname!=='/storage/v1/object/sign/kr-chat-media/'+path)throw Error('Файл недоступен');
   const data=await request(u,{method:'GET',blob:true,mediaKind:row.kind});assertEpoch(e);return data;
  });
 }
 function cityKey(key,params={}){return 'city:'+JSON.stringify(cityRead(key,params));}
 function peekCity(key,params={}){return session?cache.peek(cityKey(key,params)):null;}
 async function cityQuery(key,params={},options={}){
  if(!session)throw Error('Войдите в тестовый аккаунт');
  const spec=cityRead(key,params),e=epoch;
  return cache.read(cityKey(key,params),()=>pool(async()=>{assertEpoch(e);await guard();const token=await access();assertEpoch(e);try{const result=await rpcRaw(spec[0],spec[1],token);assertEpoch(e);if(spec[2]==='array'&&!Array.isArray(result)||spec[2]==='object'&&result!==null&&(!result||typeof result!=='object'||Array.isArray(result)))throw Error('Некорректный ответ сервера');return result;}catch(err){if(e===epoch&&err.status===401)clear();throw err;}}),options);
 }
 async function cityAct(key,params={}){const [name,args]=cityWrite(key,params);return mutation(async(token,e)=>{const r=await rpcRaw(name,args,token);assertEpoch(e);if(key==='write'&&!uuid(r))throw Error('Сохранение не подтверждено');return r;});}
 function watchChats(onSignal,onState){if(!session||!enabled)return ()=>{};const e=epoch,uid=session.uid;const channel=createRealtime({origin:config.url,key:config.key,uid,token:async()=>{assertEpoch(e);const jwt=await access();assertEpoch(e);return jwt;},onSignal:()=>{if(e===epoch)onSignal();},onState:v=>{if(e===epoch)onState(v);}});const stop=()=>{realtimeStops.delete(stop);channel.stop();};realtimeStops.add(stop);channel.start();return stop;}
 return {enabled,watchChats,uid:()=>session?.uid||null,login,logout,restore,forget,storageWarning:()=>storageWarning,clear,guard,read,peek,prefetch,images,query,peekSocial,act,publish,publicationStatus,chatQuery,peekChat,chatAct,chatSend,chatSendMedia,chatMedia,postVideo,cityQuery,peekCity,cityAct,diagnostics:()=>({cache:cache.stats(),images:media.stats(),network:pool.stats(),downloads:bytePool.stats(),timings:metrics.snapshot()})};
}
