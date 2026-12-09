export type Audience='members'|'friends'|'private';
export type MediaKind='none'|'image'|'video';
export const maxMediaBytes=20*1024*1024;
export const audienceLabels:Record<Audience,string>={members:'Участники сети',friends:'Только друзья',private:'Только я'};
export const parsePoll=(s:string)=>s.split('\n').map(v=>v.trim()).filter(Boolean);
export const validPoll=(a:string[])=>a.length===0||(a.length>=2&&a.length<=5&&a.every(v=>v.length>=1&&v.length<=100)&&new Set(a.map(v=>v.toLowerCase())).size===a.length);
export const validPost=(body:string,kind:MediaKind,options:string[],original?:string)=>body.length<=3000&&validPoll(options)&&(!!body.trim()||kind!=='none'||options.length>0||!!original)&&(!original||(kind==='none'&&options.length===0));
export const mediaKey=(uid:string,id:string,kind:MediaKind)=>uid+'/'+id+'/'+(kind==='image'?'image.jpg':kind==='video'?'video.mp4':'none');
export const validComment=(s:string)=>s.trim().length>0&&s.trim().length<=500;
export const validMediaSize=(size:number)=>Number.isFinite(size)&&size>0&&size<=maxMediaBytes;
export function textParts(s:string):{text:string;bold:boolean}[]{return s.split(/(\*\*[^*\n]+\*\*)/g).filter(Boolean).map(v=>v.startsWith('**')&&v.endsWith('**')?{text:v.slice(2,-2),bold:true}:{text:v,bold:false});}

export const postReactions=[{key:'like',emoji:'👍',label:'Нравится'},{key:'love',emoji:'❤️',label:'Люблю'},{key:'fire',emoji:'🔥',label:'Огонь'},{key:'laugh',emoji:'😂',label:'Смешно'},{key:'wow',emoji:'😮',label:'Удивление'},{key:'sad',emoji:'😢',label:'Грустно'},{key:'angry',emoji:'😡',label:'Возмущение'},{key:'clap',emoji:'👏',label:'Аплодисменты'}] as const;
