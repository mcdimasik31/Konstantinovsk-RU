export type ChatKind='text'|'image'|'video'|'voice';
export const maxChatBytes=20*1024*1024;
export const validMessage=(body:string,kind:ChatKind)=>body.length<=4000&&(kind!=='text'||body.trim().length>0);
export const validGroupTitle=(title:string)=>title.trim().length>=2&&title.trim().length<=70;
export const validChatBytes=(n:number)=>Number.isFinite(n)&&n>0&&n<=maxChatBytes;
export const chatMediaKey=(uid:string,id:string,kind:ChatKind)=>uid+'/'+id+'/'+({image:'image.jpg',video:'video.mp4',voice:'voice.m4a',text:'none'}[kind]);
export const chatMime=(kind:ChatKind)=>({image:'image/jpeg',video:'video/mp4',voice:'audio/mp4',text:'text/plain'}[kind]);
export const chatKindLabel=(kind:string)=>({image:'Фото',video:'Видео',voice:'Голосовое сообщение',text:'Сообщение'}[kind]||'Сообщение');
export function mergeMessages<T extends {id:string;seq:number}>(old:T[],next:T[]):T[]{return Array.from(new Map(old.concat(next).map(x=>[x.id,x])).values()).sort((a,b)=>a.seq-b.seq);}

export const chatAwayFromLatest=(offset:number)=>Number.isFinite(offset)&&offset>100;
export const canDeleteForAll=(sender:string,viewer:string)=>sender===viewer;
