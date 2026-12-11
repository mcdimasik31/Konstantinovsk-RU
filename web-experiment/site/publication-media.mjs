import {isId,validPublication,publicationOperation} from './social.mjs';
export const MAX_PHOTOS=5,MAX_JPEG=2*1024*1024,MAX_VIDEO=20*1024*1024,MAX_VOICE=5*1024*1024;
export async function fingerprint(blob){
 if(!(blob instanceof Blob))throw Error('Не выбран файл');
 const limit={'image/jpeg':MAX_JPEG,'video/mp4':MAX_VIDEO,'audio/mp4':MAX_VOICE}[blob.type];
 if(!limit||blob.size<4||blob.size>limit)throw Error('Неверный тип или размер файла');
 const bytes=new Uint8Array(await blob.arrayBuffer());
 if(blob.type==='image/jpeg'){if(bytes[0]!==255||bytes[1]!==216||bytes[2]!==255||bytes[bytes.length-2]!==255||bytes[bytes.length-1]!==217)throw Error('Неверный формат JPEG');}
 else if(bytes.length<16||String.fromCharCode(...bytes.slice(4,8))!=='ftyp')throw Error('Нужен контейнер MP4/M4A');
 const hash=await crypto.subtle.digest('SHA-256',bytes);return [...new Uint8Array(hash)].map(x=>x.toString(16).padStart(2,'0')).join('');
}
export async function preparePhoto(source){
 if(!(source instanceof Blob)||!['image/jpeg','image/png','image/webp'].includes(source.type)||source.size>MAX_JPEG||!source.size)throw Error('Выберите JPEG, PNG или WebP до 2 МБ');
 const bitmap=await createImageBitmap(source);
 let canvas;
 try{
  if(!bitmap.width||!bitmap.height||bitmap.width*bitmap.height>16000000)throw Error('Фото слишком большое');
  const ratio=Math.min(1,1600/Math.max(bitmap.width,bitmap.height));canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(bitmap.width*ratio));canvas.height=Math.max(1,Math.round(bitmap.height*ratio));
  const ctx=canvas.getContext('2d',{alpha:false});if(!ctx)throw Error('Обработка фото недоступна');ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);
  for(const quality of [.84,.72,.55,.4]){const blob=await new Promise(r=>canvas.toBlob(r,'image/jpeg',quality));if(blob&&blob.size<=MAX_JPEG){return {blob,hash:await fingerprint(blob)};}}
  throw Error('Не удалось уменьшить фото');
 }finally{bitmap.close();if(canvas){canvas.width=1;canvas.height=1;}}
}
export function expectedUpload(op,uid,postId){
 if(!isId(uid)||!isId(postId)||!op||!['profile','community'].includes(op.scope)||!['image','video'].includes(op.payload?.kind)||!Number.isInteger(op.payload.count)||op.payload.count<1||op.payload.count>MAX_PHOTOS)throw Error('Неверные параметры загрузки');
 const n=op.payload.count;if(op.payload.kind==='video'){if(n!==1)throw Error('Только одно видео');const community=op.scope==='community';const owner=community?op.payload.community:uid;if(!isId(owner))throw Error('Неверный владелец');return {bucket:community?'kr-community-post-media':'kr-post-media',keys:[owner+'/'+postId+'/video.mp4']};}if(op.scope==='community'){if(!isId(op.payload.community))throw Error('Неверное сообщество');return {bucket:'kr-community-post-media',keys:Array.from({length:n},(_,i)=>op.payload.community+'/'+postId+'/photo-'+(i+1)+'.jpg')};}
 return {bucket:'kr-post-media',keys:Array.from({length:n},(_,i)=>uid+'/'+postId+'/'+(i?'gallery-'+i+'.jpg':'image.jpg'))};
}
export function validateStatus(status,op,uid,postId=null){
 if(!status||!isId(status.id)||(postId&&postId!==status.id))throw Error('Состояние публикации не подтверждено');
 if(validPublication(status))return status;
 if(!['image','video'].includes(op.payload.kind)||status.published!==false)throw Error('Некорректный статус публикации');
 const expected=expectedUpload(op,uid,status.id);
 if(status.bucket!==expected.bucket||!Array.isArray(status.keys)||JSON.stringify(status.keys)!==JSON.stringify(expected.keys)||!Array.isArray(status.missing)||new Set(status.missing).size!==status.missing.length||status.missing.some(k=>!expected.keys.includes(k)))throw Error('Сервер вернул недопустимые пути загрузки');
 return status;
}
export async function verifyAssets(op,assets){
 if(!Array.isArray(assets)||assets.length!==op.payload.count)throw Error('Не хватает исходных фотографий');
 const mime=op.payload.kind==='video'?'video/mp4':'image/jpeg';if(assets.some(a=>a.type!==mime))throw Error('Тип вложения изменился');const hashes=await Promise.all(assets.map(fingerprint));
 const reconstructed=publicationOperation(null,op.scope,{body:op.payload.body,id:op.payload.community,official:op.payload.official,section:op.payload.section,kind:op.payload.kind,count:op.payload.count,fingerprints:hashes},()=>op.id);
 if(reconstructed.signature!==op.signature)throw Error('Исходные фотографии или текст изменились');
 return reconstructed.payload;
}

export function postVideoPath(row){if(!isId(row?.id)||row.media!=='video')return null;const p=row.media_key||(Array.isArray(row.media_keys)?row.media_keys[0]:null);if(typeof p!=='string')return null;const parts=p.split('/');return parts.length===3&&isId(parts[0])&&parts[1]===row.id&&parts[2]==='video.mp4'?p:null;}
