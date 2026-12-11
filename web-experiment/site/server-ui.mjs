import {SERVER_CONFIG} from './server-config.mjs';
import {createBackend,avatarPath,safeAssetPath} from './backend.mjs';
import {isId,canPublishCommunity,publicationOperation} from './social.mjs';
import {createMessenger} from './messenger-ui.mjs';
import {createCity} from './city-ui.mjs';
import {isCategory} from './city.mjs';
import {native,sessionStore,imageBlob,pickMedia} from './native.mjs';
import {preparePhoto,MAX_PHOTOS,fingerprint,postVideoPath} from './publication-media.mjs';
const backend=createBackend(SERVER_CONFIG,{sessionStore});
const messenger=createMessenger(backend);
const city=createCity(backend);
export const serverConfigured=()=>backend.enabled;
let selected='feed',sequence=0,host=null,lastError='',busy=false,activeOwner=null;
let section='friends',filter='all',page=0,search='',person=null,community=null,notice='',request=null;
const drafts=new Map();let photoDraft=null,playingVideo=null,videoBusy=false,videoSequence=0;
function clearPhotos(){if(photoDraft){for(const a of photoDraft.assets)URL.revokeObjectURL(a.preview);photoDraft=null;}}
const tabs=[['feed','Новости'],['profile','Профиль'],['people','Друзья'],['chats','Чаты'],['communities','Сообщества'],['notices','Уведомления']];
const el=(tag,cls='',text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=String(text);return n;};
const group=(cls,...children)=>{const n=el('div',cls);n.append(...children);return n;};
const button=(text,action,cls='')=>{const b=el('button',cls,text);b.type='button';b.addEventListener('click',action);return b;};
const card=(...children)=>group('card',...children);
const message=s=>el('p','muted',s);
const field=(label,max,area=false)=>{const n=el(area?'textarea':'input');n.placeholder=label;n.setAttribute('aria-label',label);n.maxLength=max;return n;};
const chip=(label,on,fn)=>{const b=button(label,fn);b.setAttribute('aria-pressed',String(on));return b;};
const choose=(values,current,fn)=>group('chips',...values.map(([k,label])=>chip(label,k===current,()=>fn(k))));
function clearPostVideo(){videoSequence++;if(playingVideo){playingVideo.node.pause();playingVideo.node.removeAttribute('src');playingVideo.node.load();URL.revokeObjectURL(playingVideo.url);if(playingVideo.frame.isConnected)playingVideo.frame.replaceChildren(playingVideo.button);playingVideo=null;}}
function resetSocial(){clearPostVideo();messenger.reset();city.reset();person=null;community=null;page=0;search='';filter='all';section='friends';drafts.clear();clearPhotos();request=null;notice='';}
function openTab(key){selected=key;person=null;community=null;page=0;search='';filter='all';notice='';mount();}
function imageNode(name,cls='avatar'){return el('div',cls,String(name||'К').slice(0,1));}
function imageInto(node,url){if(!url||!node.isConnected)return;const img=el('img','server-avatar');img.alt='';img.decoding='async';img.src=url;node.replaceChildren(img);}
function fillImages(list,e){for(const bucket of new Set(list.map(x=>x.bucket))){const rows=list.filter(x=>x.bucket===bucket&&x.path);for(let i=0;i<rows.length;i+=8){const batch=rows.slice(i,i+8);void backend.images(bucket,batch.map(x=>x.path),{priority:i===0?2:0,onImage:(path,url)=>{if(sequence!==e||!backend.uid())return;for(const x of batch)if(x.path===path)imageInto(x.node,url);}}).catch(()=>{});}}}
function avatar(r,images,bucket='kr-profile-media',id=r.id){const node=imageNode(r.display_name||r.author_name||r.name||r.title);if(r.avatar!==false&&isId(id))images.push({bucket,path:avatarPath(id),node});return node;}
function photos(row,images,bucket){const keys=row.photo_keys||row.media_keys||(row.media_key?[row.media_key]:[]);if(row.media==='video'){
 const frame=group('server-media'),e=sequence,uid=backend.uid();
 const play=button('Открыть видео',async()=>{if(videoBusy||!frame.isConnected||!postVideoPath(row))return;videoBusy=true;play.disabled=true;play.textContent='Загрузка…';clearPostVideo();const v=videoSequence;
 try{const blob=await backend.postVideo(row,bucket);if(sequence!==e||videoSequence!==v||backend.uid()!==uid||!frame.isConnected)return;const url=URL.createObjectURL(blob),node=el('video','server-avatar');node.controls=true;node.preload='metadata';node.src=url;playingVideo={url,node,frame,button:play};frame.replaceChildren(node);}
 catch(err){if(frame.isConnected&&sequence===e)play.textContent=String(err.message||'Ошибка загрузки')+' · Повторить';}
 finally{videoBusy=false;play.disabled=false;if(play.textContent==='Загрузка…')play.textContent='Открыть видео';}});
 if(!postVideoPath(row))return message('Видео недоступно');frame.append(play);return frame;
 }if(row.media!=='image'||!Array.isArray(keys))return group('stack');const g=group('server-gallery');for(const path of keys.filter(safeAssetPath).slice(0,5)){const frame=el('div','server-media','Фото');g.append(frame);images.push({bucket,path,node:frame});}return g;}
function pageBar(count,size){return group('row spread',button('← Назад',()=>{page=Math.max(0,page-size);mount();}),message('Страница '+(Math.floor(page/size)+1)),...(count>=size&&page+size<=2000?[button('Далее →',()=>{page+=size;mount();})]:[]));}
function openPerson(id){if(!isId(id))return;selected='people';person=id;community=null;page=0;filter='all';notice='';mount();}
function openCommunity(id){if(!isId(id))return;selected='communities';community=id;person=null;page=0;filter='all';notice='';mount();}
function safeRefresh(e){if(host?.isConnected&&sequence===e)mount();}
async function action(key,params,e){if(busy)return;busy=true;notice='';try{await backend.act(key,params);notice='Действие выполнено';}catch(err){notice=String(err.message||'Ошибка сервера');}finally{busy=false;safeRefresh(e);}}
function personActions(r,e){if(!r||r.id===backend.uid())return group('row');const buttons=[];if(r.blocked){buttons.push(button('Разблокировать',()=>action('personAction',{id:r.id,operation:'unblock'},e)));return group('actions',...buttons);}buttons.push(button(r.following?'Отписаться':'Подписаться',()=>action('personAction',{id:r.id,operation:r.following?'unfollow':'follow'},e)));const s=r.friend_state;buttons.push(button(s==='friend'?'Удалить из друзей':s==='incoming'?'Принять заявку':s==='outgoing'?'Отменить заявку':'В друзья',()=>action('personAction',{id:r.id,operation:s==='friend'||s==='outgoing'?'remove_friend':s==='incoming'?'accept_friend':'request_friend'},e)));if(s==='incoming')buttons.push(button('Отклонить',()=>action('personAction',{id:r.id,operation:'remove_friend'},e)));buttons.push(button('Заблокировать',()=>{if(confirm('Заблокировать пользователя?'))void action('personAction',{id:r.id,operation:'block'},e);}));return group('actions',...buttons);}
function composer(scope,id,e,officialAllowed=false,profileSection='post'){
 const key=scope+':'+id+(profileSection==='post'?'':':'+profileSection),uid=backend.uid(),box=field('Текст публикации',3000,true),saved=drafts.get(key)||{body:'',official:false};box.value=saved.body;
 const official=el('input');official.type='checkbox';official.checked=officialAllowed&&saved.official;const label=el('label','row','От имени сообщества');label.append(official);
 const update=()=>drafts.set(key,{body:box.value,official:official.checked});box.addEventListener('input',update);official.addEventListener('change',update);
 const status=el('p','muted','');status.setAttribute('role','status');
 const gallery=group('draft-gallery'),photos=()=>photoDraft?.key===key?photoDraft.assets:[];
 const current=()=>sequence===e&&backend.uid()===uid&&c.isConnected;
 const requestKey=op=>op.scope+':'+(op.scope==='community'?op.payload.community:uid)+(op.payload.section&&op.payload.section!=='post'?':'+op.payload.section:'');
 const pick=button('Добавить фото',async()=>{
  if(busy||request||!current())return;if(photoDraft&&photoDraft.key!==key){status.textContent='Завершите или очистите предыдущий черновик с фотографиями.';return;}
  if(photos().length>=MAX_PHOTOS||photos().some(a=>a.blob.type==='video/mp4'))return;
  busy=true;pick.disabled=true;submit.disabled=true;
  try{const source=imageBlob(await native.call('pickImage'));const a=await preparePhoto(source);if(!current())return;
   if(!photoDraft)photoDraft={key,assets:[]};photoDraft.assets.push({...a,preview:URL.createObjectURL(a.blob)});status.textContent='';draw();
  }catch(err){if(current())status.textContent=String(err.message||'Не удалось выбрать фото');}
  finally{busy=false;if(current())draw();}
 });
 const pickVideo=button('Добавить видео',async()=>{
  if(busy||request||!current()||photos().length)return;if(photoDraft&&photoDraft.key!==key){status.textContent='Завершите предыдущий черновик с медиа.';return;}
  busy=true;draw();try{const blob=await pickMedia('video'),hash=await fingerprint(blob);if(!current())return;photoDraft={key,assets:[{blob,hash,preview:URL.createObjectURL(blob)}]};status.textContent='Видео выбрано';}
  catch(err){if(current())status.textContent=err.message;}finally{busy=false;if(current())draw();}
 });
 function draw(){
  gallery.replaceChildren();
  for(const [i,a] of photos().entries()){const video=a.blob.type==='video/mp4',img=el(video?'video':'img');img.src=a.preview;if(video){img.controls=true;img.preload='metadata';}else img.alt='Фото '+(i+1);const remove=button('Убрать',()=>{if(busy||request)return;const removed=photoDraft.assets.splice(i,1)[0];URL.revokeObjectURL(removed.preview);if(!photoDraft.assets.length)photoDraft=null;draw();});remove.disabled=!!request||busy;gallery.append(group('draft-photo',img,remove));}
  pick.disabled=!!request||busy||photos().length>=MAX_PHOTOS||photos().some(a=>a.blob.type==='video/mp4');pickVideo.disabled=!!request||busy||photos().length>0;
  submit.disabled=busy||!!request&&requestKey(request)!==key;
 }
 function success(op){if(backend.uid()!==uid||request!==op)return;request=null;const originalKey=requestKey(op);drafts.delete(originalKey);if(photoDraft?.key===originalKey)clearPhotos();notice='Публикация подтверждена сервером';if(sequence===e)page=0;safeRefresh(e);}
 const submit=button('Опубликовать',async()=>{
  if(busy||!current())return;const assets=photos();
  try{request=publicationOperation(request,scope,{id,body:box.value,official:official.checked,section:profileSection,kind:assets.length?(assets[0].blob.type==='video/mp4'?'video':'image'):'none',count:assets.length,fingerprints:assets.map(a=>a.hash)});}catch(err){status.textContent=err.message;return;}
  const op=request;busy=true;box.disabled=true;official.disabled=true;draw();status.textContent='Отправляем…';
  try{await backend.publish(op,assets.map(a=>a.blob),(n,total)=>{if(current())status.textContent='Загрузка файла '+n+' из '+total;});success(op);}
  catch(err){if(backend.uid()!==uid||request!==op)return;if(err.phase==='begin'&&['23514','42501','P0001','22P02'].includes(err.code)){request=null;status.textContent='Сервер отклонил публикацию. Проверьте текст и права доступа.';}else{status.textContent=String(err.message||'Ошибка отправки')+' · Повторите исходную запись или проверьте состояние.';if(current()&&!c.querySelector('.retry-status'))c.append(statusButton());}}
  finally{busy=false;if(current()){box.disabled=!!request;official.disabled=!!request;draw();}}
 },'primary');
 const statusButton=()=>button('Проверить отправку',async()=>{if(busy||!request)return;busy=true;const original=request;try{const result=await backend.publicationStatus(original);if(request!==original||backend.uid()!==uid)return;if(result?.published)success(original);else if(result){status.textContent='Осталось загрузить файлов: '+result.missing.length+'. Повторите отправку исходной записи.';}else status.textContent='Сервер пока не подтверждает отправку. Повторите исходную запись с тем же номером операции.';}catch(err){if(current())status.textContent=String(err.message||'Не удалось проверить отправку');}finally{busy=false;if(current())draw();}},'retry-status');
 const c=card(el('h3','',profileSection==='image'?'Добавить фотографии':profileSection==='video'?'Добавить видео':'Новая публикация'),box,...(officialAllowed?[label]:[]),...(native.available?[gallery,...(profileSection!=='video'?[pick]:[]),...(profileSection!=='image'?[pickVideo]:[]),message('До 5 фото или одно MP4 до 20 МБ. Фото сжимаются на устройстве.')]:[]),submit,status);
 if(request){c.append(message('Есть неподтверждённая отправка. Повторите её в исходном разделе или проверьте состояние.'),statusButton());if(requestKey(request)===key){box.value=request.payload.body;official.checked=request.payload.official===true;}box.disabled=true;official.disabled=true;}
 draw();return c;
}
async function load(container,key,params,e,render,force=false){
 const cached=key==='base'?backend.peek(params.key):backend.peekSocial(key,params);
 const current=()=>host?.isConnected&&container.isConnected&&sequence===e&&!!backend.uid();
 if(cached&&cached.fresh&&current())render(cached.data);
 else if(current())container.replaceChildren(card(message('Загружаем данные…')));
 try{const data=key==='base'?await backend.read(params.key,{force}):await backend.query(key,params,{force});if(current()&&(!cached?.fresh||cached.data!==data))render(data);}
 catch(err){if(!current()){if(!backend.uid()&&host?.isConnected&&sequence===e)mount();return;}container.replaceChildren(card(message('Не удалось загрузить: '+String(err.message||'ошибка сети')),button('Повторить',()=>mount(true))));}
}
function listBase(container,key,rows,e){const images=[];container.replaceChildren();if(key==='notices'){container.append(card(el('h2','',String(Number(rows)||0)),message('Непрочитанные уведомления')));return;}for(const r of Array.isArray(rows)?rows:[]){const name=key==='feed'?r.author_name:r.title;const a=avatar(r,images,'kr-profile-media',r.author_id||null);const c=card(group('row',a,group('stack',el('h3','',name||'Без названия'),message(key==='chats'?String(r.unread||0)+' непрочитанных':'Городская публикация'))),el('p','body',key==='feed'?r.body||'':r.last_body||''));if(key==='feed'){if(isId(r.author_id))c.append(button('Профиль автора',()=>openPerson(r.author_id)));c.append(photos(r,images,'kr-post-media'));}container.append(c);}if(!container.children.length)container.append(card(message('Нет данных')));fillImages(images,e);}
function showPeople(container,e,force){
 const q=field('Имя или @username',70);q.value=search;const searchBar=group('row',q,button('Найти',()=>{if(q.value.trim().replace(/^@+/,'').length<2){notice='Введите не менее двух символов';mount();return;}search=q.value.trim();section='search';page=0;mount();}));const rows=group('stack');
 container.replaceChildren(choose([['friends','Друзья'],['incoming','Заявки'],['outgoing','Исходящие'],['followers','Подписчики'],['following','Подписки'],['blocked','Чёрный список']],section,k=>{section=k;search='';page=0;mount();}),card(searchBar),rows);
 void load(rows,'people',{section,query:search,offset:page},e,data=>{const images=[];rows.replaceChildren();for(const r of data){const c=card(group('row',avatar(r,images),group('stack',el('h3','',r.display_name),message('@'+r.username))),button('Открыть профиль',()=>openPerson(r.id)),personActions(r,e));rows.append(c);}if(!data.length)rows.append(card(message('Нет пользователей')));rows.append(pageBar(data.length,30));fillImages(images,e);},force);
}
function showProfile(container,e,force){
 const uid=backend.uid(),id=person||uid,own=id===uid;
 void load(container,'person',{id},e,r=>{
  if(!r){container.replaceChildren(card(message('Профиль недоступен')));return;}
  const images=[],cover=el('div','cover');if(r.cover)images.push({bucket:'kr-profile-media',path:avatarPath(id,'cover'),node:cover});const profile=group('card profile-card',cover,group('row profile-line',avatar(r,images),group('stack',el('h2','',r.display_name),message('@'+r.username))),...(r.status?[el('p','',r.status)]:[]),...(r.bio?[el('p','body',r.bio)]:[]),...(!own?[personActions(r,e)]:[]));container.replaceChildren(...(!own?[button('← К жителям',()=>openTab('people'))]:[]),profile);
  if(r.full_profile!==true&&!own){container.append(card(message('Профиль закрыт')));fillImages(images,e);return;}
  const posts=group('stack');container.append(choose([['all','Публикации'],['image','Фото'],['video','Видео']],filter,k=>{filter=k;page=0;mount();}),...(own&&(filter==='all'||['image','video'].includes(filter)&&native.available)?[composer('profile',id,e,false,filter==='all'?'post':filter)]:[]),posts);fillImages(images,e);
  void load(posts,'profilePosts',{id,section:filter,offset:page},e,data=>{const imgs=[];posts.replaceChildren();for(const p of data)posts.append(card(el('p','body',p.body||''),photos(p,imgs,'kr-post-media'),message(p.published_at?new Date(p.published_at).toLocaleString('ru-RU'):'')));if(!data.length)posts.append(card(message('Нет записей в этом разделе')));posts.append(pageBar(data.length,20));fillImages(imgs,e);},force);
 },force);
}
function showCatalog(container,e,force){
 const q=field('Поиск сообществ',70);q.value=search;const rows=group('stack');
 container.replaceChildren(card(group('row',q,button('Найти',()=>{search=q.value.trim();page=0;mount();}))),rows);
 void load(rows,'catalog',{query:search,offset:page},e,data=>{const images=[];rows.replaceChildren();for(const r of data)rows.append(card(group('row',avatar(r,images,'kr-community-media'),group('stack',el('h3','',r.name),message(String(r.member_count||0)+' участников'))),el('p','body',r.description||''),button('Открыть',()=>openCommunity(r.id))));if(!data.length)rows.append(card(message('Сообщества не найдены')));rows.append(pageBar(data.length,20));fillImages(images,e);},force);
}
function showCommunity(container,e,force){
 const id=community;void load(container,'community',{id},e,data=>{
  const c=data.find(r=>r.id===id);if(!c){container.replaceChildren(card(message('Сообщество недоступно')));return;}const images=[],cover=el('div','cover');if(c.cover)images.push({bucket:'kr-community-media',path:avatarPath(id,'cover'),node:cover});
  const actions=[];if(!c.my_state)actions.push(button('Вступить',()=>action('join',{id},e),'primary'));else if(c.my_role!=='owner'&&['active','pending'].includes(c.my_state))actions.push(button(c.my_state==='pending'?'Отменить заявку':'Покинуть',()=>{if(confirm('Подтвердите действие'))void action('leave',{id},e);}));
  container.replaceChildren(button('← К сообществам',()=>openTab('communities')),group('card profile-card',cover,group('row profile-line',avatar(c,images,'kr-community-media'),group('stack',el('h2','',c.name),message(String(c.member_count||0)+' участников'))),el('p','body',c.description||''),group('actions',...actions)));fillImages(images,e);
  if(!c.can_read){container.append(card(message('Публикации доступны участникам')));return;}
  const controls=group('stack'),posts=group('stack');container.append(choose([['all','Записи'],['image','Фото'],['video','Видео']],filter,k=>{filter=k;page=0;mount();}),controls,posts);
  const current=()=>sequence===e&&controls.isConnected&&backend.uid();
  if(filter==='all'&&c.my_state==='active')void Promise.all([backend.query('communityPolicy',{id},{force}),backend.query('communityRestrictions',{id},{force})]).then(([policy,restrictions])=>{if(current()&&canPublishCommunity(c,policy[0],restrictions,backend.uid()))controls.replaceChildren(composer('community',id,e,['owner','admin','moderator'].includes(c.my_role)));}).catch(()=>{if(current())controls.replaceChildren(message('Не удалось проверить права публикации'));});
  void load(posts,'communityPosts',{id,section:filter,offset:page},e,rows=>{const imgs=[];posts.replaceChildren();for(const p of rows){const a=avatar(p,imgs,p.as_community?'kr-community-media':'kr-profile-media',p.as_community?id:p.author_id||null);posts.append(card(group('row',a,el('h3','',p.author_name||'Автор')),el('p','body',p.body||''),photos(p,imgs,'kr-community-post-media'),message(String(p.likes||0)+' реакций · '+String(p.views||0)+' просмотров')));}if(!rows.length)posts.append(card(message('Нет публикаций')));posts.append(pageBar(rows.length,20));fillImages(imgs,e);},force);
 },force);
}
function mount(force=false){clearPostVideo();messenger.stop();city.stop();
 if(!host?.isConnected)return;const e=++sequence,owner=backend.uid();if(owner!==activeOwner){resetSocial();activeOwner=owner;}
 host.replaceChildren();host.append(card(el('h2','','REALTIME PRO · 0.9.2'),message('Отдельный тестовый сервер. Реальные действия выполняются только на нём.')));
 if(!backend.enabled){host.append(card(message('Тестовый Supabase не настроен. Добавьте WEB_LAB_SUPABASE_URL и WEB_LAB_SUPABASE_PUBLISHABLE_KEY.')));return;}
 if(!owner){
  const email=field('Email тестового аккаунта',254);email.type='email';email.autocomplete='username';const password=field('Пароль',300);password.type='password';password.autocomplete='current-password';
  const remember=el('input');remember.type='checkbox';const rememberLabel=el('label','row','Сохранить вход на этом устройстве');rememberLabel.append(remember);const nativeOptions=group('stack');
  const enter=button('Войти',async()=>{if(busy)return;busy=true;enter.disabled=true;lastError='';const secret=password.value;password.value='';try{await backend.login(email.value.trim(),secret,{remember:remember.checked});void backend.prefetch();}catch(err){lastError=String(err.message||'Ошибка входа');}finally{busy=false;if(host?.isConnected)mount();}},'primary');
  if(native.available)void native.call('info').then(info=>{if(sequence!==e||!nativeOptions.isConnected)return;if(info.secure)nativeOptions.append(rememberLabel);if(info.saved){const resume=button('Восстановить вход',async()=>{if(busy)return;busy=true;resume.disabled=true;try{await backend.restore();lastError='';void backend.prefetch();}catch(err){lastError=String(err.message||'Ошибка восстановления');}finally{busy=false;if(host?.isConnected)mount();}},'primary');nativeOptions.append(resume,button('Удалить сохранённый вход',async()=>{if(busy)return;busy=true;try{await backend.forget();lastError='';}catch(err){lastError=String(err.message||'Ошибка Android');}finally{busy=false;mount();}}));}if(!info.secure)nativeOptions.append(message('Для сохранения входа настройте PIN или пароль Android.'));}).catch(()=>{});
  host.append(card(email,password,nativeOptions,enter,...(lastError?[message(lastError)]:[]),message('Пароль не сохраняется. В браузере сеанс только в памяти; в Android можно сохранить зашифрованный токен и восстановить вход после системного подтверждения.')));return;
 }
 const bar=choose(tabs,selected,openTab),container=group('stack');host.append(card(group('row spread',el('h3','','Тестовый аккаунт'),button('Выйти',async()=>{if(busy)return;busy=true;lastError='';try{await backend.logout();}catch(err){lastError=String(err.message||'Не удалось очистить сохранённый вход');}finally{busy=false;resetSocial();mount();}})),bar,button('Обновить',()=>mount(true)),...(notice?[message(notice)]:[]),...(backend.storageWarning()?[message(backend.storageWarning())]:[])),container);
 if(selected==='profile'||selected==='people'&&person)showProfile(container,e,force);
 else if(selected==='people')showPeople(container,e,force);
 else if(selected==='communities')community?showCommunity(container,e,force):showCatalog(container,e,force);
 else if(selected==='chats')messenger.show(container,{force,onExpired:()=>mount()});
 else if(isCategory(selected))city.show(container,selected,{force,onExpired:()=>mount()});
 else void load(container,'base',{key:selected},e,data=>listBase(container,selected,data,e),force);
}
export function serverPage(initial){if(initial==='search'){initial='people';section='search';person=null;page=0;}if(initial&&initial!==selected){selected=initial;person=null;community=null;page=0;filter='all';search='';}host=group('stack');queueMicrotask(()=>mount());return host;}
export function suspendServerView(){clearPostVideo();messenger.stop();city.stop();sequence++;host=null;}
export async function checkServerOnResume(){if(!backend.uid())return;try{await backend.guard(true);if(host?.isConnected&&!busy&&selected!=='chats'&&!isCategory(selected))mount(true);}catch(err){lastError=String(err.message||'Сеанс завершён');if(host?.isConnected)mount();}}

export const serverDiagnostics=()=>backend.diagnostics();
