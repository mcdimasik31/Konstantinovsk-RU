import {SERVER_CONFIG} from './server-config.mjs';
import {createBackend,avatarPath,safeAssetPath} from './backend.mjs';
const backend=createBackend(SERVER_CONFIG);
let selected='feed',sequence=0,host=null,lastError='',busy=false;
const tabs=[['feed','Новости'],['profile','Профиль'],['chats','Чаты'],['communities','Сообщества'],['notices','Уведомления']];
const el=(tag,cls='',text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=String(text);return n;};
const group=(cls,...children)=>{const n=el('div',cls);n.append(...children);return n;};
const button=(text,action,cls='')=>{const b=el('button',cls,text);b.type='button';b.addEventListener('click',action);return b;};
const card=(...children)=>group('card',...children);
const message=s=>el('p','muted',s);
function imageNode(name){const box=el('div','avatar',String(name||'К').slice(0,1));return box;}
function imageInto(node,url){if(!url||!node.isConnected)return;const img=el('img','server-avatar');img.alt='';img.decoding='async';img.src=url;node.replaceChildren(img);}
function renderData(container,key,data,e){
 if(!host?.isConnected||sequence!==e||!backend.uid())return;
 container.replaceChildren();if(key==='notices'){container.append(card(el('h2','',String(Number(data)||0)),message('Непрочитанные уведомления')));return;}
 const rows=Array.isArray(data)?data:[];if(!rows.length){container.append(card(message('Нет данных')));return;}
 const images=[];
 for(const r of rows.slice(0,30)){
  const name=key==='feed'?r.author_name:key==='profile'?r.display_name:key==='chats'?r.title:r.name;
  const avatar=imageNode(name);const info=group('stack',el('h3','',name||'Без названия'));
  const detail=key==='feed'?r.body:key==='profile'?r.status:key==='chats'?r.last_body:r.description;
  const meta=key==='profile'?'@'+(r.username||''):key==='chats'?String(r.unread||0)+' непрочитанных':key==='communities'?String(r.member_count||0)+' участников':'Городская публикация';
  info.append(message(meta));const c=card(group('row',avatar,info));if(detail)c.append(el('p','body',detail));container.append(c);
  const path=key==='feed'?avatarPath(r.author_id):key==='profile'&&r.avatar?avatarPath(r.id):key==='communities'&&r.avatar?avatarPath(r.id):null;
  if(path)images.push({bucket:key==='communities'?'kr-community-media':'kr-profile-media',path,node:avatar});
  if(key==='feed'&&r.media==='image'&&safeAssetPath(r.media_key)){const frame=el('div','server-media', 'Фото');c.append(frame);images.push({bucket:'kr-post-media',path:r.media_key,node:frame});}
 }
 for(const bucket of new Set(images.map(x=>x.bucket))){const list=images.filter(x=>x.bucket===bucket);void backend.images(bucket,list.map(x=>x.path)).then(urls=>{if(sequence!==e||!backend.uid())return;for(const x of list)imageInto(x.node,urls[x.path]);}).catch(()=>{});}
}
async function loadTab(container,force=false){const e=++sequence,key=selected,old=backend.peek(key);if(old)renderData(container,key,old.data,e);else container.replaceChildren(card(message('Загружаем данные…')));try{const rows=await backend.read(key,{force});if(sequence===e&&host?.isConnected&&(!old||old.data!==rows))renderData(container,key,rows,e);}catch(err){if(sequence!==e||!host?.isConnected)return;if(!backend.uid()){lastError=String(err.message||'Сеанс завершён');mount();return;}container.append(card(message('Не удалось обновить: '+String(err.message||'ошибка сети')),button('Повторить',()=>loadTab(container,true))));}}
function mount(){
 if(!host?.isConnected)return;sequence++;host.replaceChildren();
 host.append(card(el('h2','','BACKEND PRO · 0.3.0'),message('Только отдельный тестовый сервер. Чтение данных; запись публикаций и сообщений пока отключена.')));
 if(!backend.enabled){host.append(card(message('Тестовый Supabase не настроен. Добавьте отдельные переменные сборки WEB_LAB_SUPABASE_URL и WEB_LAB_SUPABASE_PUBLISHABLE_KEY. Рабочий сервер не используется.')));return;}
 if(!backend.uid()){
  const email=el('input');email.type='email';email.placeholder='Email тестового аккаунта';email.setAttribute('aria-label','Email тестового аккаунта');email.autocomplete='username';
  const password=el('input');password.type='password';password.placeholder='Пароль';password.setAttribute('aria-label','Пароль');password.autocomplete='current-password';
  const enter=button('Войти в тестовый аккаунт',async()=>{if(busy)return;busy=true;enter.disabled=true;lastError='';const secret=password.value;password.value='';try{await backend.login(email.value.trim(),secret);void backend.prefetch();}catch(err){lastError=String(err.message||'Ошибка входа');}finally{busy=false;mount();}},'primary');
  host.append(card(email,password,enter,...(lastError?[message(lastError)]:[]),message('Сеанс хранится только в памяти. После закрытия приложения может потребоваться повторный вход.')));return;
 }
 const bar=group('chips'),container=group('stack');for(const [key,label] of tabs){const b=button(label,()=>{selected=key;mount();});b.setAttribute('aria-pressed',String(selected===key));bar.append(b);}
 host.append(card(group('row spread',el('h3','','Тестовый аккаунт'),button('Выйти',()=>{lastError='';void backend.logout();mount();})),bar,button('Обновить',()=>loadTab(container,true))),container);void loadTab(container);
}
export function serverPage(){host=group('stack');queueMicrotask(mount);return host;}
export function suspendServerView(){sequence++;host=null;}
export async function checkServerOnResume(){if(!backend.uid())return;try{await backend.guard(true);if(host?.isConnected)mount();}catch(err){lastError=String(err.message||'Сеанс завершён');if(host?.isConnected)mount();}}
