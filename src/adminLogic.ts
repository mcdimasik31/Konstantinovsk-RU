export type Role='member'|'moderator'|'admin'|'super_admin';
export const ranks:Record<Role,number>={member:0,moderator:1,admin:2,super_admin:3};
export const roleNames:Record<Role,string>={member:'Участник',moderator:'Модератор',admin:'Администратор',super_admin:'Супер-администратор'};
export const canTarget=(actor:Role,target:Role,self:boolean)=>!self&&ranks[actor]>ranks[target];
export const canSetRole=(actor:Role,target:Role,self:boolean)=>!self&&(actor==='super_admin'&&canTarget(actor,target,self)||actor==='admin'&&target!=='super_admin');
export const validReason=(s:string)=>s.trim().length>=5&&s.trim().length<=500;
export const validAnnouncement=(title:string,body:string)=>title.trim().length>=3&&title.length<=100&&body.trim().length>=3&&body.length<=2000;
