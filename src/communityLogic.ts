export type CommunityKind='group'|'channel'|'page';
export type CommunityPrivacy='open'|'closed';
export type CommunityRole='owner'|'admin'|'moderator'|'member';
export const kinds:Record<CommunityKind,string>={group:'Группа',channel:'Канал',page:'Публичная страница'};
export const normalizeSlug=(s:string)=>s.trim().replace(/^@+/,'').toLowerCase();
export const validCommunity=(name:string,slug:string,about:string)=>name.trim().length>=2&&name.trim().length<=70&&/^(?:[a-z0-9_]{3,30}|ksp-[0-9]{1,10})$/.test(normalizeSlug(slug))&&about.length<=1000;
export const validCommunityPost=(s:string)=>s.trim().length>0&&s.length<=3000;
export const canManage=(role:string|null)=>role==='owner'||role==='admin'||role==='moderator';
export const canConfigure=(role:string|null)=>role==='owner'||role==='admin';
export const canPublish=(kind:CommunityKind,role:string|null)=>!!role&&(kind==='group'||canManage(role));
export const communityMediaKey=(id:string,kind:'avatar'|'cover')=>id+'/'+kind+'.jpg';

export const normalizeCommunitySearch=(value:string)=>value.trim().replace(/^@+/,'').trim();
export function mergeCommunityPages<T extends {id:string}>(previous:T[],next:T[]):T[]{return Array.from(new Map([...previous,...next].map(v=>[v.id,v])).values());}
export function communityMemberLabel(count:number,kind:CommunityKind):string{
 const n=Math.max(0,Math.trunc(count));const last=n%10,teen=n%100>=11&&n%100<=14;
 const words=kind==='group'?['участник','участника','участников']:['подписчик','подписчика','подписчиков'];
 return n+' '+words[!teen&&last===1?0:!teen&&last>=2&&last<=4?1:2];
}
export function communityMembershipLabel(state:string|null,role:CommunityRole|null):string{
 if(state==='pending')return 'Заявка на рассмотрении';if(state==='banned')return 'Доступ ограничен';if(state!=='active')return '';
 return role==='owner'?'Владелец':role==='admin'?'Администратор':role==='moderator'?'Модератор':'Вы участник';
}
