export type Role='member'|'moderator'|'admin'|'super_admin';
export const ranks:Record<Role,number>={member:0,moderator:1,admin:2,super_admin:3};
export const roleNames:Record<Role,string>={member:'Участник',moderator:'Модератор',admin:'Администратор',super_admin:'Супер-администратор'};
export const canTarget=(actor:Role,target:Role,self:boolean)=>!self&&ranks[actor]>ranks[target];
export const canSetRole=(actor:Role,target:Role,self:boolean)=>!self&&(actor==='super_admin'&&canTarget(actor,target,self)||actor==='admin'&&target!=='super_admin');
export const validReason=(s:string)=>s.trim().length>=5&&s.trim().length<=500;
export const validAnnouncement=(title:string,body:string)=>title.trim().length>=3&&title.length<=100&&body.trim().length>=3&&body.length<=2000;

export function adminQuery(raw:string,people=false){const value=raw.trim();return (people?value.replace(/^@+/,'').trim():value).slice(0,100);}
export function adminPageLimit(tab:string){return tab==='users'||tab==='content'?30:tab==='reports'||tab==='history'?40:0;}
export function filterAdminUsers<T extends {role:Role;suspended:boolean;verified:boolean}>(rows:T[],filter:'all'|'staff'|'restricted'|'verified'):T[]{return rows.filter(u=>filter==='all'||(filter==='staff'?ranks[u.role]>0:filter==='restricted'?u.suspended:u.verified));}
export function adminActionLabel(action:string):string{return ({suspend:'Ограничение аккаунта',unsuspend:'Снятие ограничения',member:'Назначение участником',moderator:'Назначение модератором',admin:'Назначение администратором',unverify:'Снятие верификации',announce:'Системное объявление',retract:'Снятие объявления'} as Record<string,string>)[action]||action;}
