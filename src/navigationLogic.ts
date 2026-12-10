export type Tab='Главная'|'Сервисы'|'Маркет'|'Чаты'|'Друзья'|'Сообщества'|'Профиль';
export const navigationTabs=[{name:'Главная',icon:'home'},{name:'Чаты',icon:'chat'},{name:'Меню',icon:'grid'},{name:'Друзья',icon:'communities'},{name:'Профиль',icon:'user'}] as const;
export type NavigationItem=typeof navigationTabs[number]['name'];
export function selectedIndex(tab:Tab){return tab==='Главная'?0:tab==='Чаты'?1:tab==='Сервисы'||tab==='Маркет'||tab==='Сообщества'?2:tab==='Друзья'?3:4;}
export function navGeometry(width:number){'worklet';const w=Math.max(0,Number.isFinite(width)?width:0);const cell=w/5;return {cell,radius:Math.min(28,cell*.32),compact:cell<60};}
export function navCenter(width:number,index:number){'worklet';return navGeometry(width).cell*(Math.max(0,Math.min(4,index))+.5);}
export function notchPath(width:number,index:number,height=76){'worklet';const w=Math.max(0,Number.isFinite(width)?width:0),{radius:r,cell}=navGeometry(w),x=navCenter(w,index),a=Math.min(r+5,cell*.43),corner=Math.min(14,Math.max(0,cell/2-a));return 'M0 '+corner+' Q0 0 '+corner+' 0 H'+(x-a)+' C'+(x-a)+' '+(a*.78)+' '+(x-a*.78)+' '+a+' '+x+' '+a+' C'+(x+a*.78)+' '+a+' '+(x+a)+' '+(a*.78)+' '+(x+a)+' 0 H'+(w-corner)+' Q'+w+' 0 '+w+' '+corner+' V'+(height-corner)+' Q'+w+' '+height+' '+(w-corner)+' '+height+' H'+corner+' Q0 '+height+' 0 '+(height-corner)+' Z';}

// Nested profile/chat/community screens handle their own Back events.
export function rootBackTarget(tab:Tab,serviceOpen=false):Tab|'service-root'|null{if(tab==='Маркет')return 'Сервисы';if(tab==='Друзья')return 'Главная';if(tab==='Сервисы')return serviceOpen?'service-root':'Главная';return null;}
