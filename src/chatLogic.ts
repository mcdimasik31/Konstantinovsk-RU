export type ChatKind='text'|'image'|'video'|'voice'|'document';
export const maxChatBytes=20*1024*1024;
export const validMessage=(body:string,kind:ChatKind)=>body.length<=4000&&(kind!=='text'||body.trim().length>0);
export const validGroupTitle=(title:string)=>title.trim().length>=2&&title.trim().length<=70;
export const validChatBytes=(n:number)=>Number.isFinite(n)&&n>0&&n<=maxChatBytes;
export const chatMediaKey=(uid:string,id:string,kind:ChatKind)=>uid+'/'+id+'/'+({image:'image.jpg',video:'video.mp4',voice:'voice.m4a',document:'document.pdf',text:'none'}[kind]);
export const chatMime=(kind:ChatKind)=>({image:'image/jpeg',video:'video/mp4',voice:'audio/mp4',document:'application/pdf',text:'text/plain'}[kind]);
export const chatKindLabel=(kind:string)=>({image:'Фото',video:'Видео',voice:'Голосовое сообщение',document:'Документ PDF',text:'Сообщение'}[kind]||'Сообщение');
export function mergeMessages<T extends {id:string;seq:number}>(old:T[],next:T[]):T[]{return Array.from(new Map(old.concat(next).map(x=>[x.id,x])).values()).sort((a,b)=>a.seq-b.seq);}

export const chatAwayFromLatest=(offset:number)=>Number.isFinite(offset)&&offset>100;
export const canDeleteForAll=(sender:string,viewer:string)=>sender===viewer;

export function isPdf(bytes:ArrayBuffer):boolean{const b=new Uint8Array(bytes,0,Math.min(5,bytes.byteLength));return b.length===5&&b[0]===37&&b[1]===80&&b[2]===68&&b[3]===70&&b[4]===45;}

export function toggleMessageSelection(ids:string[],id:string,limit=20){return ids.includes(id)?ids.filter(x=>x!==id):ids.length<limit?[...ids,id]:ids;}
export function batchEligibility<T extends {sender_id:string;kind:ChatKind;body:string}>(items:T[],uid:string){return {deleteAll:items.length>0&&items.every(x=>x.sender_id===uid),forward:items.length>0&&items.every(x=>x.kind==='text'&&x.body.trim().length>0&&x.body.length<=3976)};}

export function mergeChatExtras<T extends {mid:string}>(previous:T[],next:T[],updatedIds:string[],visibleIds:string[]):T[]{
 const visible=new Set(visibleIds),updated=new Set(updatedIds);return previous.filter(x=>visible.has(x.mid)&&!updated.has(x.mid)).concat(next.filter(x=>visible.has(x.mid)));
}
export function typingLabel(names:string[]):string{
 const clean=names.map(n=>n.trim()).filter(Boolean);if(!clean.length)return '';
 if(clean.length===1)return clean[0]+' печатает…';
 return clean.length===2?clean.join(' и ')+' печатают…':clean.slice(0,2).join(', ')+' и ещё '+(clean.length-2)+' печатают…';
}
export function canSignalTyping(last:{chat:string;at:number}|null,chat:string,body:string,now:number):boolean{
 return !!body.trim()&&(!last||last.chat!==chat||now<last.at||now-last.at>=3000);
}
