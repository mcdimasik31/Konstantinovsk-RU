import {isId} from './social.mjs';
const id=v=>{if(!isId(v))throw Error('Некорректный идентификатор');return v;};
const text=v=>{if(typeof v!=='string'||!v.trim()||v.trim().length>4000)throw Error('Введите сообщение до 4000 символов');return v.trim();};
export function seq(v){const s=String(v??'');return /^\d{1,19}$/.test(s)&&BigInt(s)>0n&&BigInt(s)<=9223372036854775807n?s:null;}
export function chatRead(key,p={}){
 switch(key){
 case 'messages':return ['kr_chat_messages',{cid:id(p.id),before_seq:p.before==null?null:seq(p.before)||(()=>{throw Error('Неверная страница');})()},'array'];
 case 'typing':return ['kr_chat_typing_names',{cid:id(p.id)},'array'];
 case 'invitations':return ['kr_chat_invitations',{},'array'];
 case 'archive':return ['kr_chat_archive_list',{},'array'];
 case 'preferences':return ['kr_chat_personal_get',{items:[id(p.id)]},'array'];
 case 'pins':return ['kr_chat_pins_list',{cid_value:id(p.id)},'array'];
 default:throw Error('Неизвестный запрос чата');
 }
}
export function chatWrite(key,p={}){
 switch(key){
 case 'open':return ['kr_chat_open',{target_id:id(p.id)}];
 case 'create':{const title=typeof p.title==='string'?p.title.trim():'';if(title.length<2||title.length>70||!Array.isArray(p.people)||p.people.length<1||p.people.length>49)throw Error('Укажите название и друзей');return ['kr_chat_create_with_friends',{title_text:title,people:[...new Set(p.people.map(id))]}];}
 case 'invitation':return ['kr_chat_invitation_answer',{cid:id(p.id),accept:p.accept===true}];
 case 'edit':return ['kr_chat_edit',{mid:id(p.id),content:text(p.body)}];
 case 'hide':case 'delete':return ['kr_chat_batch',{cid:id(p.chat),items:[id(p.id)],operation:key,destination:null}];
 case 'archive':return ['kr_chat_archive_set',{cid:id(p.id),archived:p.enabled===true}];
 case 'mute':return ['kr_chat_personal_set',{cid:id(p.id),background_value:null,saver_value:null,mute_seconds:p.enabled===true?-1:0}];
 case 'pin':return ['kr_chat_pin_set',{cid_value:id(p.chat),item:id(p.id),enabled:p.enabled===true}];
 case 'read':{const through=seq(p.seq);if(!through)throw Error('Неверный номер сообщения');return ['kr_chat_read',{cid:id(p.id),through_seq:through}];}
 case 'typing':return ['kr_chat_set_typing',{cid:id(p.id)}];
 default:throw Error('Неизвестное действие чата');
 }
}
export function sendOperation(previous,p,makeId=()=>crypto.randomUUID()){
 const payload={cid:id(p.chat),content:text(p.body),reply:p.reply==null?null:id(p.reply),sender_id:id(p.uid)};
 const signature=JSON.stringify(payload);
 if(previous){if(previous.signature!==signature)throw Error('Повторите неподтверждённое сообщение без изменений');return previous;}
 return {id:id(makeId()),signature,payload};
}
export function sendArgs(op,uid){if(!op||!isId(op.id)||op.payload?.sender_id!==uid)throw Error('Отправка принадлежит другому сеансу');const checked=sendOperation(null,{chat:op.payload.cid,body:op.payload.content,reply:op.payload.reply,uid},()=>op.id);if(checked.signature!==op.signature)throw Error('Параметры отправки изменились');return {...checked.payload,request_id:op.id};}
export function normalizeMessages(rows){return [...new Map((Array.isArray(rows)?rows:[]).filter(r=>r&&isId(r.id)&&seq(r.seq)).map(r=>[r.id,r])).values()].sort((a,b)=>BigInt(seq(a.seq))<BigInt(seq(b.seq))?-1:BigInt(seq(a.seq))>BigInt(seq(b.seq))?1:0);}
export function olderPage(current,older){return normalizeMessages([...older,...current]).slice(-240);}
export function latestPage(current,latest){const fresh=normalizeMessages(latest);if(!fresh.length)return [];const min=BigInt(seq(fresh[0].seq));return normalizeMessages([...current.filter(r=>BigInt(seq(r.seq))<min),...fresh]).slice(-240);}
export function mediaPath(row){if(!isId(row?.sender_id)||!isId(row?.id))return null;const names={image:'image.jpg',video:'video.mp4',voice:'voice.m4a'};const name=names[row.kind];if(!name)return null;const key=row.sender_id+'/'+row.id+'/'+name;return row.media_key===key?key:null;}
export function pollAllowed({visible,online,active}){return visible&&online&&active;}
