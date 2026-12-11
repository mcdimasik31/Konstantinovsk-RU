// Explicit native commands; browser mode never persists auth data.
const allowed=new Set(['info','save','restore','clear','notifyPermission','notifyTest','pickImage','pickVideo','pickAudio','readMedia','clearMedia','recordVoice']);
export function createNative(port=globalThis.KonstaNative,{timeout=120000}={}){
 let next=0;const pending=new Map(),available=!!port&&typeof port.postMessage==='function';
 if(available)port.onmessage=event=>{try{const r=JSON.parse(event.data),p=pending.get(r.id);if(!p)return;pending.delete(r.id);clearTimeout(p.timer);r.ok===true?p.resolve(r.value):p.reject(Error(typeof r.error==='string'?r.error:'Ошибка Android'));}catch{}};
 function call(op,value){if(!available)return Promise.reject(Error('Функция доступна в Android Web Lab'));if(!allowed.has(op))return Promise.reject(Error('Неизвестная команда'));const id=String(++next);return new Promise((resolve,reject)=>{const timer=setTimeout(()=>{pending.delete(id);reject(Error('Android не подтвердил действие'));},timeout);pending.set(id,{resolve,reject,timer});try{port.postMessage(JSON.stringify({id,op,value}));}catch(e){clearTimeout(timer);pending.delete(id);reject(e);}});}
 return {available,call};
}
export const native=createNative();
export const sessionStore=native.available?{save:v=>native.call('save',v),load:()=>native.call('restore'),clear:()=>native.call('clear')}:null;
export function imageBlob(value){if(!value||!['image/jpeg','image/png','image/webp'].includes(value.mime)||!Number.isInteger(value.size)||value.size<1||value.size>2097152||typeof value.base64!=='string'||value.base64.length>2796204)throw Error('Недопустимое фото');const decoded=atob(value.base64);if(decoded.length!==value.size)throw Error('Неверный размер фото');return new Blob([Uint8Array.from(decoded,c=>c.charCodeAt(0))],{type:value.mime});}

// Native picker transfers a bounded selected file in chunks, not a single huge bridge message.
export async function pickMedia(kind,port=native){return readSelected(kind,await port.call(kind==='video'?'pickVideo':'pickAudio'),port);}
export async function recordVoice(port=native){return readSelected('voice',await port.call('recordVoice'),port);}
async function readSelected(kind,meta,port){
 const mime=kind==='video'?'video/mp4':kind==='voice'?'audio/mp4':null,limit=(kind==='video'?20:5)*1024*1024;
 if(!mime)throw Error('Неверный тип файла');
 try{
  if(!meta||typeof meta.handle!=='string'||!/^[a-f0-9-]{36}$/.test(meta.handle)||meta.mime!==mime||!Number.isInteger(meta.size)||meta.size<16||meta.size>limit)throw Error('Недопустимый файл');
  const chunks=[];for(let offset=0;offset<meta.size;){const count=Math.min(192*1024,meta.size-offset);const r=await port.call('readMedia',{handle:meta.handle,offset,count});if(typeof r!=='string'||r.length>Math.ceil(count/3)*4)throw Error('Ошибка чтения файла');const decoded=atob(r);if(decoded.length!==count)throw Error('Размер файла изменился');chunks.push(Uint8Array.from(decoded,c=>c.charCodeAt(0)));offset+=count;}
  return new Blob(chunks,{type:mime});
 }finally{if(meta?.handle)await port.call('clearMedia',{handle:meta.handle}).catch(()=>{});}
}
