import {isId} from './social.mjs';
import {native,imageBlob,pickMedia,recordVoice} from './native.mjs';
import {preparePhoto} from './publication-media.mjs';
import {chatAttachment} from './chat-attachment.mjs';
import {pollDelay,messageContentKey,metrics} from './performance.mjs';
import {sendOperation,normalizeMessages,olderPage,latestPage,seq,mediaPath,pollAllowed} from './messenger.mjs';
const el=(tag,cls='',value)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(value!==undefined)n.textContent=String(value);return n;};
const group=(cls,...children)=>{const n=el('div',cls);n.append(...children);return n;};
const button=(text,action,cls='')=>{const b=el('button',cls,text);b.type='button';b.addEventListener('click',action);return b;};
const card=(...children)=>group('card',...children);
const msg=s=>el('p','muted',s);
export function createMessenger(backend){
 let dispose=()=>{},owner=null,selected=null,archived=false;
 const drafts=new Map(),pending=new Map(),attachments=new Map();
 function stop(){dispose();dispose=()=>{};}
 function reset(){stop();owner=null;selected=null;archived=false;drafts.clear();pending.clear();attachments.clear();}
 function show(host,{onExpired=()=>{},force=false}={}){
  stop();const uid=backend.uid();if(uid!==owner){reset();owner=uid;}
  let alive=true,timer=null,loading=false,sending=false,urls=new Set(),lastRead=null,lastTyping=0,failures=0,urgent=false;const nodes=new Map();
  let threadRows=[],reply=null,editing=null,hasMore=true,historyLoaded=false,historyBusy=false,live=false,stopLive=null,listUrgent=false;
  const current=()=>alive&&host.isConnected&&backend.uid()===uid;
  const status=msg(''),connection=msg('Резервная синхронизация');status.setAttribute('role','status');
  const canPoll=()=>current()&&pollAllowed({visible:document.visibilityState==='visible',online:navigator.onLine!==false,active:true});
  function clearUrls(){for(const url of urls)URL.revokeObjectURL(url);urls.clear();}
  function exit(){alive=false;if(stopLive)stopLive();stopLive=null;clearTimeout(timer);clearUrls();document.removeEventListener('visibilitychange',wake);window.removeEventListener('online',wake);window.removeEventListener('offline',wake);nodes.clear();}
  dispose=exit;
  function setStatus(s){if(current())status.textContent=s;}
  function fail(err){if(!backend.uid()){if(alive&&host.isConnected)onExpired();return;}if(current())setStatus(String(err.message||'Ошибка связи'));}
  function schedule(fn,ms){clearTimeout(timer);if(canPoll())timer=setTimeout(fn,pollDelay(ms,failures));}
  function open(id,title){if(!isId(id))return;selected={id,title:title||'Диалог'};show(host,{onExpired});}
  function back(){selected=null;show(host,{onExpired,force:true});}
  function connectLive(){if(!canPoll()||stopLive)return;stopLive=backend.watchChats(()=>{if(!canPoll())return;clearTimeout(timer);void tick(true);},v=>{live=v;if(current())connection.textContent=v?'Realtime подключён':'Резервная синхронизация';});}
  function wake(){clearTimeout(timer);if(canPoll()){failures=0;connectLive();void tick(true);}else if(stopLive){stopLive();stopLive=null;live=false;}}
  document.addEventListener('visibilitychange',wake);window.addEventListener('online',wake);window.addEventListener('offline',wake);
  let tick=async()=>{};
  async function act(key,p,after){if(sending||!current())return;sending=true;setStatus('Выполняем…');try{const value=await backend.chatAct(key,p);if(current()){setStatus('');if(after)after(value);}}catch(err){fail(err);}finally{sending=false;}}
  if(!uid)return;
  if(!selected){
   const list=group('stack'),inv=group('stack'),switcher=button(archived?'Все чаты':'Архив',()=>{archived=!archived;show(host,{onExpired});});
   const create=button('Новый диалог или группа',async()=>{if(sending)return;sending=true;try{const people=await backend.query('people',{section:'friends',offset:0});if(!current())return;const title=el('input');title.placeholder='Название группы';title.maxLength=70;const choices=[];const panel=card(el('h3','','Выберите друга или участников'),title);for(const p of people){const check=el('input');check.type='checkbox';const label=el('label','row',p.display_name||p.username);label.append(check);choices.push({id:p.id,check});panel.append(group('row spread',label,button('Диалог',()=>void act('open',{id:p.id},id=>open(id,p.display_name)))));}panel.append(button('Создать группу',()=>void act('create',{title:title.value,people:choices.filter(p=>p.check.checked).map(p=>p.id)},id=>open(id,title.value)),'primary'));if(!people.length)panel.append(msg('Сначала добавьте друзей.'));host.prepend(panel);}catch(err){fail(err);}finally{sending=false;}});
   host.replaceChildren(card(el('h2','','Мессенджер'),group('row',create,switcher),connection,status),inv,list);
   let listKey='',invKey='';const renderList=(rows,ids)=>{if(!current())return;const next=JSON.stringify([rows,ids,archived]);if(next===listKey)return;listKey=next;const set=new Set(ids);list.replaceChildren();for(const r of rows.filter(r=>set.has(r.id)===archived)){const c=card(group('row',el('div','avatar',String(r.title||'Ч').slice(0,1)),group('stack',el('h3','',r.title||'Диалог'),msg((Number(r.unread)||0)+' непрочитанных'))),el('p','body',r.last_body||r.last_kind||''),button('Открыть',()=>open(r.id,r.title),'primary'));list.append(c);}if(!list.children.length)list.append(card(msg(archived?'Архив пуст':'Нет диалогов')));};
   tick=async(immediate=false)=>{if(!current())return;if(loading){if(immediate)listUrgent=true;return;}if(!canPoll()){schedule(tick,12000);return;}loading=true;try{const [rows,ids,invites]=await Promise.all([backend.read('chats',{force:true}),backend.chatQuery('archive',{},{force:true}),backend.chatQuery('invitations',{},{force:true})]);if(!current())return;renderList(rows,ids);const nextInv=JSON.stringify(invites);if(nextInv!==invKey){invKey=nextInv;inv.replaceChildren();for(const r of invites)inv.append(card(el('h3','',r.title),msg('Приглашение от '+r.inviter_name),group('actions',button('Принять',()=>void act('invitation',{id:r.id,accept:true},()=>show(host,{onExpired,force:true})),'primary'),button('Отклонить',()=>void act('invitation',{id:r.id,accept:false},()=>show(host,{onExpired,force:true}))))));}failures=0;setStatus('');}catch(err){failures++;fail(err);}finally{loading=false;if(listUrgent&&canPoll()){listUrgent=false;void tick(true);}else schedule(tick,live?30000:12000);}};
   const cached=backend.peek('chats'),archive=backend.peekChat('archive');if(cached?.fresh&&archive?.fresh)renderList(cached.data,archive.data);else list.append(card(msg('Загружаем диалоги…')));connectLive();void tick();return;
  }
  const chat=selected,thread=group('card chat-thread server-thread'),typing=msg(''),replyLabel=msg(''),pins=group('stack'),prefs=group('row'),input=el('textarea');
  input.placeholder='Сообщение';input.setAttribute('aria-label','Сообщение');input.maxLength=4000;input.value=drafts.get(chat.id)||'';
  const cancel=button('Отмена',()=>{editing=null;reply=null;replyLabel.textContent='';input.value=drafts.get(chat.id)||'';cancel.hidden=true;send.textContent='Отправить';});cancel.hidden=true;
  const send=button('Отправить',async()=>{
   if(sending||!current())return;if(attachments.has(chat.id))return setStatus('Отправьте или уберите вложение');const body=input.value;let op;
   if(!editing){try{op=sendOperation(pending.get(chat.id),{chat:chat.id,body,reply:reply?.id??null,uid});pending.set(chat.id,op);}catch(err){setStatus(err.message);return;}}
   sending=true;send.disabled=true;input.disabled=true;const wasEditing=editing;setStatus('Отправляем…');
   try{if(wasEditing)await backend.chatAct('edit',{id:wasEditing.id,body});else await backend.chatSend(op);
    if(!wasEditing){pending.delete(chat.id);drafts.delete(chat.id);}if(!current())return;
    editing=null;reply=null;replyLabel.textContent='';cancel.hidden=true;send.textContent='Отправить';input.value=drafts.get(chat.id)||'';setStatus('');await tick(true);
   }catch(err){if(!wasEditing&&['22023','23514','42501','P0001','22P02'].includes(err.code))pending.delete(chat.id);fail(err);if(current()&&pending.has(chat.id))setStatus('Отправка не подтверждена. Повторите исходное сообщение с тем же текстом.');
   }finally{sending=false;send.disabled=false;input.disabled=false;}
  },'primary');
  const attachmentPanel=group('stack'),attachmentStatus=msg('');
  function drawAttachment(){
   attachmentPanel.replaceChildren();const a=attachments.get(chat.id);
   if(a){
    attachmentPanel.append(msg(({image:'Фото',video:'Видео',voice:'Аудиозапись'}[a.kind])+' · '+Math.ceil(a.blob.size/1024)+' КБ'),attachmentStatus);
    const submitMedia=button(a.op?'Повторить отправку':'Отправить вложение',async()=>{
     if(sending||!current()||pending.has(chat.id)||editing)return;sending=true;submitMedia.disabled=true;input.disabled=true;
     try{if(!a.op)a.op=await chatAttachment({uid,chat:chat.id,reply:reply?.id??null,body:input.value,kind:a.kind,blob:a.blob});if(!current())return;await backend.chatSendMedia(a.op,t=>{if(current())attachmentStatus.textContent=t;});if(backend.uid()===uid&&attachments.get(chat.id)===a){attachments.delete(chat.id);drafts.delete(chat.id);}if(current()){input.value='';reply=null;replyLabel.textContent='';cancel.hidden=true;setStatus('Вложение отправлено');drawAttachment();await tick(true);}}
     catch(err){if(current()){attachmentStatus.textContent=a.op?.uncertain&&!a.op.mid?'Подтверждение черновика потеряно. Проверьте чат. Автоповтор отключён.':String(err.message||'Ошибка отправки')+' · Повторите это вложение.';}}finally{sending=false;if(current()){input.disabled=false;drawAttachment();}}
    },'primary');submitMedia.disabled=!!(a.op?.uncertain&&!a.op.mid);
    attachmentPanel.append(submitMedia,button('Убрать вложение',()=>{if(sending)return;if(a.op&&!confirm('Отказаться от повторной отправки? Незавершённый черновик может остаться на сервере. Уже отправленное сообщение не удаляется.'))return;attachments.delete(chat.id);attachmentStatus.textContent='';drawAttachment();}));
    return;
   }
   if(!native.available)return;
   for(const [kind,title] of [['image','Фото'],['video','Видео'],['voice','Аудио M4A'],['record','Записать голосовое']])attachmentPanel.append(button(title,async()=>{if(sending||pending.has(chat.id)||editing||!current())return;if(attachments.size&&!attachments.has(chat.id))return setStatus('Завершите или уберите вложение в другом чате');sending=true;try{const blob=kind==='image'?(await preparePhoto(imageBlob(await native.call('pickImage')))).blob:kind==='record'?await recordVoice():await pickMedia(kind);if(current()&&(!attachments.size||attachments.has(chat.id))){attachments.set(chat.id,{kind:kind==='record'?'voice':kind,blob,op:null});attachmentStatus.textContent='';drawAttachment();}}catch(err){fail(err);}finally{sending=false;}}));
  }
  const saved=pending.get(chat.id);if(saved){input.value=saved.payload.content;reply=saved.payload.reply?{id:saved.payload.reply,body:'Исходный ответ'}:null;if(reply){replyLabel.textContent='Ответ на сообщение';cancel.hidden=false;}setStatus('Есть неподтверждённое сообщение. Повторите отправку.');}
  input.addEventListener('input',()=>{if(editing)return;drafts.set(chat.id,input.value);const now=Date.now();if(input.value.trim()&&now-lastTyping>=4000&&canPoll()){lastTyping=now;void backend.chatAct('typing',{id:chat.id}).catch(()=>{});}});
  const older=button('Загрузить предыдущие',async()=>{if(historyBusy||!threadRows.length||!current())return;historyBusy=true;older.disabled=true;const first=seq(threadRows[0].seq);try{const rows=await backend.chatQuery('messages',{id:chat.id,before:first},{force:true});if(current()){historyLoaded=true;hasMore=rows.length===40;const before=thread.scrollHeight;threadRows=olderPage(threadRows,rows);renderThread(false);thread.scrollTop+=thread.scrollHeight-before;}}catch(err){fail(err);}finally{historyBusy=false;older.disabled=false;}});
  host.replaceChildren(card(group('row spread',button('← Чаты',back),el('h2','',chat.title)),prefs,connection,status),pins,older,thread,typing,group('card',replyLabel,cancel,attachmentPanel,group('chat-compose',input,send)));drawAttachment();
  function attachMedia(row,bubble){
   if(row.kind==='text')return;const labels={image:'Фото',video:'Видео',voice:'Голосовое сообщение',document:'PDF-документ'};
   if(!mediaPath(row)){bubble.append(msg(labels[row.kind]||'Вложение'));return;}
   const b=button('Открыть '+(labels[row.kind]||'вложение'),async()=>{b.disabled=true;try{const data=await backend.chatMedia(row);if(!current()||!bubble.isConnected)return;const url=URL.createObjectURL(data);urls.add(url);bubble.dataset.mediaUrl=url;const media=el(row.kind==='image'?'img':row.kind==='video'?'video':'audio','chat-attachment');if(row.kind==='image')media.alt='Фото в сообщении';else{media.controls=true;media.preload='metadata';}media.src=url;b.replaceWith(media);}catch(err){fail(err);b.disabled=false;}});bubble.append(b);
  }
  function renderThread(toEnd){
   if(!current())return;const wasNear=thread.scrollHeight-thread.scrollTop-thread.clientHeight<100,top=thread.scrollTop;
   const wanted=new Set(threadRows.map(r=>r.id));for(const [id,n] of nodes){if(!wanted.has(id)||messageContentKey(threadRows.find(r=>r.id===id))!==n.key){const url=n.node.dataset.mediaUrl;if(url){URL.revokeObjectURL(url);urls.delete(url);}n.node.remove();nodes.delete(id);}}for(const child of [...thread.children])if(!child.dataset.messageId)child.remove();let cursor=thread.firstChild;for(const r of threadRows){const own=r.sender_id===uid;const time=(r.sent_at?new Date(r.sent_at).toLocaleTimeString('ru-RU',{hour:'2-digit',minute:'2-digit'}):'')+(r.edited?' · изменено':'')+(own?' · '+(Number(r.read_by)>0?'прочитано':'отправлено'):'');const existing=nodes.get(r.id);if(existing){existing.node.querySelector('.chat-time').textContent=time;if(existing.node!==cursor)thread.insertBefore(existing.node,cursor);cursor=existing.node.nextSibling;continue;}const bubble=group('bubble '+(own?'own':'other'),el('strong','',own?'Вы':r.sender_name||'Участник'));if(r.reply_name||r.reply_body)bubble.append(el('blockquote','chat-reply',(r.reply_name||'Ответ')+'\n'+(r.reply_body||'')));if(r.body)bubble.append(el('p','body',r.body));attachMedia(r,bubble);bubble.append(el('small','chat-time',(r.sent_at?new Date(r.sent_at).toLocaleTimeString('ru-RU',{hour:'2-digit',minute:'2-digit'}):'')+(r.edited?' · изменено':'')+(own?' · '+(Number(r.read_by)>0?'прочитано':'отправлено'):'')));
    const details=el('details','chat-actions');details.append(el('summary','','Действия'),button('Ответить',()=>{if(pending.has(chat.id))return setStatus('Сначала повторите неподтверждённую отправку');editing=null;reply=r;replyLabel.textContent='Ответ: '+(r.sender_name||'')+' · '+String(r.body||'Вложение').slice(0,100);cancel.hidden=false;send.textContent='Отправить';input.focus();}));
    if(own&&r.kind==='text')details.append(button('Редактировать',()=>{if(pending.has(chat.id))return setStatus('Сначала повторите неподтверждённую отправку');editing=r;reply=null;input.value=r.body||'';replyLabel.textContent='Редактирование сообщения';cancel.hidden=false;send.textContent='Сохранить';input.focus();}));
    details.append(button('Закрепить',()=>void act('pin',{chat:chat.id,id:r.id,enabled:true},()=>void refreshMeta())),button('Удалить у себя',()=>{if(confirm('Скрыть сообщение только у себя?'))void act('hide',{chat:chat.id,id:r.id},()=>void tick(true));}));if(own)details.append(button('Удалить у всех',()=>{if(confirm('Удалить сообщение у всех участников?'))void act('delete',{chat:chat.id,id:r.id},()=>void tick(true));}));bubble.append(details);bubble.dataset.messageId=r.id;nodes.set(r.id,{node:bubble,key:messageContentKey(r)});thread.insertBefore(bubble,cursor);cursor=bubble.nextSibling;}
   if(!threadRows.length)thread.append(msg('Сообщений пока нет'));older.hidden=!hasMore||!threadRows.length;if(toEnd||wasNear)thread.scrollTop=thread.scrollHeight;else thread.scrollTop=top;
  }
  async function refreshMeta(){try{const [p,ps,a]=await Promise.all([backend.chatQuery('preferences',{id:chat.id},{force:true}),backend.chatQuery('pins',{id:chat.id},{force:true}),backend.chatQuery('archive',{},{force:true})]);if(!current())return;const muted=p[0]?.muted===true||(p[0]?.mute_until&&Date.parse(p[0].mute_until)>Date.now()),isArchived=a.includes(chat.id);prefs.replaceChildren(button(muted?'Включить звук':'Выключить звук',()=>void act('mute',{id:chat.id,enabled:!muted},()=>void refreshMeta())),button(isArchived?'Из архива':'В архив',()=>void act('archive',{id:chat.id,enabled:!isArchived},back)));pins.replaceChildren();for(const r of ps)pins.append(card(msg('Закреплено: '+String(r.body||r.kind||'').slice(0,180)),button('Открепить',()=>void act('pin',{chat:chat.id,id:r.id,enabled:false},()=>void refreshMeta()))));}catch(err){fail(err);}}
  tick=async(immediate=false)=>{if(!current())return;if(loading){if(immediate===true)urgent=true;return;}if(!canPoll()){schedule(tick,4000);return;}loading=true;const started=metrics.now();let success=false;try{const [rows,names]=await Promise.all([backend.chatQuery('messages',{id:chat.id,before:null},{force:true}),backend.chatQuery('typing',{id:chat.id})]);if(!current())return;const fresh=normalizeMessages(rows);const next=historyLoaded?latestPage(threadRows,fresh):fresh;if(!historyLoaded)hasMore=fresh.length===40;if(JSON.stringify(next)!==JSON.stringify(threadRows)||!thread.children.length){threadRows=next;renderThread(immediate);}typing.textContent=names.length?names.map(n=>n.display_name).join(', ')+' печатает…':'';const last=seq(fresh.at(-1)?.seq);if(last&&last!==lastRead&&canPoll()){lastRead=last;void backend.chatAct('read',{id:chat.id,seq:last}).catch(()=>{if(lastRead===last)lastRead=null;});}failures=0;success=true;if(!pending.has(chat.id))setStatus('');}catch(err){failures++;if([401,403].includes(err.status)){threadRows=[];renderThread(false);}fail(err);}finally{metrics.record('chat',metrics.now()-started,success);loading=false;if(urgent&&canPoll()){urgent=false;void tick(true);}else schedule(tick,live?10000:4000);}};
  const cached=backend.peekChat('messages',{id:chat.id,before:null});if(cached?.fresh){threadRows=normalizeMessages(cached.data);hasMore=threadRows.length===40;renderThread(true);}else thread.append(msg('Загружаем сообщения…'));connectLive();void refreshMeta();void tick(true);
 }
 return {show,stop,reset};
}
