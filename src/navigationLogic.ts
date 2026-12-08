export const navigationTabs=[{name:'Главная',icon:'home'},{name:'Сервисы',icon:'grid'},{name:'Маркет',icon:'market'},{name:'Чаты',icon:'chat'},{name:'Профиль',icon:'user'}] as const;
export type Tab=typeof navigationTabs[number]['name'];
export function navGeometry(width:number){
 const w=Math.max(0,Number.isFinite(width)?width:0);
 const compact=w<272;
 const inactive=compact?w/5:Math.max(44,Math.floor(w*.145));
 return {inactive,active:w-inactive*4,compact};
}
export function navPosition(width:number,index:number){return Math.max(0,Math.min(4,index))*navGeometry(width).inactive;}
