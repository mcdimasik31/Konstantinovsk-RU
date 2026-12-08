export type Tab='Главная'|'Сервисы'|'Маркет'|'Чаты'|'Профиль';
export const navigationTabs=[{name:'Главная',icon:'home'},{name:'Город',icon:'grid'},{name:'Создать',icon:'plus'},{name:'Чаты',icon:'chat'},{name:'Профиль',icon:'user'}] as const;
export type NavigationItem=typeof navigationTabs[number]['name'];
export function selectedIndex(tab:Tab){return tab==='Главная'?0:tab==='Сервисы'||tab==='Маркет'?1:tab==='Чаты'?3:4;}
export function navGeometry(width:number){const w=Math.max(0,Number.isFinite(width)?width:0);const cell=w/5;return {cell,radius:Math.min(28,cell*.38),compact:cell<60};}
export function navCenter(width:number,index:number){return navGeometry(width).cell*(Math.max(0,Math.min(4,index))+.5);}
export function notchPath(width:number,index:number,height=76){const w=Math.max(0,width),{radius:r}=navGeometry(w),x=navCenter(w,index),corner=Math.min(14,w/40),a=Math.max(0,Math.min(r+8,x-corner,w-x-corner)),depth=r+9;return 'M0 '+corner+' Q0 0 '+corner+' 0 H'+(x-a)+' C'+(x-a/2)+' 0 '+(x-a*.8)+' '+depth+' '+x+' '+depth+' C'+(x+a*.8)+' '+depth+' '+(x+a/2)+' 0 '+(x+a)+' 0 H'+(w-corner)+' Q'+w+' 0 '+w+' '+corner+' V'+(height-corner)+' Q'+w+' '+height+' '+(w-corner)+' '+height+' H'+corner+' Q0 '+height+' 0 '+(height-corner)+' Z';}
