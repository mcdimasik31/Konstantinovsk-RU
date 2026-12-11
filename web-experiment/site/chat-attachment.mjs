import {isId} from './social.mjs';
import {fingerprint} from './publication-media.mjs';
const types={image:'image/jpeg',video:'video/mp4',voice:'audio/mp4'},names={image:'image.jpg',video:'video.mp4',voice:'voice.m4a'};
export async function chatAttachment({uid,chat,reply=null,body='',kind,blob}){
 if(!isId(uid)||!isId(chat)||(reply!==null&&!isId(reply))||typeof body!=='string'||body.length>4000||!types[kind]||blob?.type!==types[kind])throw Error('Неверное вложение');
 const hash=await fingerprint(blob);return {uid,chat,reply,body:body.trim(),kind,hash,blob,mid:null,uncertain:false,uploaded:false};
}
export function chatUploadPath(op){if(!isId(op?.uid)||!isId(op?.mid)||!names[op.kind])throw Error('Черновик не подтверждён');return op.uid+'/'+op.mid+'/'+names[op.kind];}
export async function verifyChatAttachment(op,uid){if(!op||op.uid!==uid||!isId(uid)||!isId(op.chat)||(op.reply!==null&&!isId(op.reply))||typeof op.body!=='string'||op.body.length>4000||!types[op.kind]||op.blob?.type!==types[op.kind]||await fingerprint(op.blob)!==op.hash)throw Error('Вложение изменилось или принадлежит другому сеансу');}
