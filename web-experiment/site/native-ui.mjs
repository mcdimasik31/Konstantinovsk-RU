import {native,imageBlob} from './native.mjs';
let preview=null;
export function clearNativePreview(){if(preview){URL.revokeObjectURL(preview);preview=null;}}
const el=(tag,cls='',text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=String(text);return n;};
const button=(text,action)=>{const n=el('button','',text);n.type='button';n.addEventListener('click',action);return n;};
export function nativePanel(){
 const panel=el('div','card'),status=el('p','muted'),details=el('p','muted'),frame=el('div','native-preview');
 panel.append(el('h2','','Android PRO'),details,status);
 if(!native.available){details.textContent='Браузер или WebView без поддержки защищённого моста. Вход только в памяти.';return panel;}
 const refresh=async()=>{try{const i=await native.call('info');if(panel.isConnected)details.textContent='Версия '+i.version+' · защита экрана: '+(i.secure?'включена':'не настроена')+' · уведомления: '+(i.notifications?'разрешены':'отключены');}catch(e){status.textContent=e.message;}};
 let busy=false;
 const run=fn=>async()=>{if(busy)return;busy=true;status.textContent='';try{await fn();}catch(e){if(panel.isConnected)status.textContent=e.message;}finally{busy=false;}};
 panel.append(button('Разрешить уведомления',run(async()=>{await native.call('notifyPermission');await refresh();})),button('Тестовое уведомление',run(async()=>{await native.call('notifyTest');status.textContent='Локальное уведомление отправлено Android.';})),button('Выбрать фото из галереи',run(async()=>{const v=await native.call('pickImage');if(!panel.isConnected)return;const b=imageBlob(v);clearNativePreview();preview=URL.createObjectURL(b);const img=el('img');img.alt='Выбранное фото';img.src=preview;frame.replaceChildren(img);status.textContent='Фото выбрано · '+Math.ceil(b.size/1024)+' КБ. На сервер не отправлено.';})),frame,button('Очистить предпросмотр',()=>{clearNativePreview();frame.replaceChildren();}),el('p','muted','Только локальная проверка Android. FCM, отправка вложений и обновление APK ещё не подключены.'));
 queueMicrotask(refresh);return panel;
}
