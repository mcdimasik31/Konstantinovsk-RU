export type Visibility='members'|'friends'|'private';
export type FriendState='none'|'incoming'|'outgoing'|'friend';
export type Person={id:string;display_name:string;username:string;bio:string;status:string;avatar:boolean;cover:boolean;verified:boolean;full_profile:boolean;following:boolean;friend_state:FriendState;blocked:boolean};
export const profileSections=[['search','Поиск'],['friends','Друзья'],['incoming','Входящие'],['outgoing','Исходящие'],['followers','Подписчики'],['following','Подписки'],['blocked','Чёрный список']] as const;
export type Section=typeof profileSections[number][0];
export const validSearch=(s:string)=>s.trim().replace(/^@+/,'').length>=2&&s.trim().length<=70;
export const validStatus=(s:string)=>s.trim().length<=100;
export const validVerification=(s:string)=>s.trim().length>=10&&s.trim().length<=500;
export const mediaPath=(id:string,kind:'avatar'|'cover')=>id+'/'+kind+'.jpg';
export function friendAction(state:FriendState):{operation:string;label:string}{
 if(state==='incoming')return {operation:'accept_friend',label:'Принять заявку'};
 if(state==='outgoing')return {operation:'remove_friend',label:'Отменить заявку'};
 if(state==='friend')return {operation:'remove_friend',label:'Удалить из друзей'};
 return {operation:'request_friend',label:'Добавить в друзья'};
}

export type ProfileConnection={id:string;display_name:string;username:string;avatar:boolean};
export function mergeConnections(previous:ProfileConnection[],next:ProfileConnection[]):ProfileConnection[]{
 return Array.from(new Map([...previous,...next].map(person=>[person.id,person])).values());
}
export function filterConnections(people:ProfileConnection[],query:string):ProfileConnection[]{
 const normalized=query.trim().toLowerCase().replace(/^@+/,'');
 if(!normalized)return people;
 return people.filter(person=>person.display_name.toLowerCase().includes(normalized)||person.username.toLowerCase().includes(normalized));
}
