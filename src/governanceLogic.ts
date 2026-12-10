export type BadgeColor='blue'|'yellow'|'green';
export type ShareKind='profile'|'community'|'city'|'post';
export const badgeForRole=(role:unknown):BadgeColor|undefined=>role==='admin'||role==='super_admin'?'blue':role==='moderator'?'yellow':undefined;
export const canPublishHome=(role:unknown)=>badgeForRole(role)!==undefined;
export const shareUrl=(id:string)=>'https://konstantinovsk.ru/'+id;
export function parseShare(value:string):string|null{
 const m=value.trim().match(/^(?:https:\/\/konstantinovsk\.ru\/|konstantinovsk:\/\/(?:share\/)?)([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\/?$/i);
 return m?m[1].toLowerCase():null;
}
export function normalizeHandle(s:string){return s.trim().replace(/^@+/,'').toLowerCase();}
export function validReviewReason(s:string){return s.trim().length>=5&&s.trim().length<=500;}

export const inviteUrl=(token:string)=>'konstantinovsk://invite/'+token;
export function parseInvite(raw:string){return raw.trim().match(/^(?:konstantinovsk:\/\/invite\/)?([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\/?$/i)?.[1].toLowerCase()||null;}
