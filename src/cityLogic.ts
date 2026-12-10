export type CityCategory='market'|'jobs'|'events'|'business'|'places'|'help'|'lost'|'ideas';
export const categories:Record<CityCategory,{name:string;symbol:string;desc:string;types:Record<string,string>}>={
 market:{name:'Объявления',symbol:'▤',desc:'Продажа, покупка и обмен',types:{sell:'Продам',buy:'Куплю',exchange:'Обмен',free:'Отдам даром'}},
 jobs:{name:'Работа',symbol:'▣',desc:'Вакансии и резюме',types:{vacancy:'Вакансия',resume:'Резюме'}},
 events:{name:'Афиша',symbol:'◷',desc:'События города',types:{event:'Событие'}},
 business:{name:'Бизнес',symbol:'⌂',desc:'Организации и услуги',types:{shop:'Магазин',service:'Услуги',food:'Общепит',other:'Другое'}},
 places:{name:'Полезные адреса',symbol:'◎',desc:'Общественные места и учреждения',types:{public:'Учреждение',culture:'Культура',health:'Здоровье',other:'Другое'}},
 help:{name:'Взаимопомощь',symbol:'♡',desc:'Поддержка земляков',types:{ask:'Нужна помощь',offer:'Предлагаю помощь'}},
 lost:{name:'Потеряшки',symbol:'⌕',desc:'Потерянные и найденные вещи',types:{lost:'Потеряно',found:'Найдено'}},
 ideas:{name:'Голос города',symbol:'✓',desc:'Инициативы жителей',types:{idea:'Инициатива'}}
};
export const hasPrice=(cat:CityCategory)=>['market','jobs','events','business'].includes(cat);
export function parsePrice(s:string):number|null {const v=s.trim().replace(',','.');if(!v)return null;if(!/^\d{1,9}(\.\d{1,2})?$/.test(v)||Number(v)>100000000)return NaN;return Number(v);}
export function validDate(s:string):boolean {if(!/^\d{4}-\d{2}-\d{2}$/.test(s)||s.startsWith('0000'))return false;const d=new Date(s+'T00:00:00Z');return !Number.isNaN(d.getTime())&&d.toISOString().slice(0,10)===s;}
export type CityDraft={title:string;description:string;subtype:string;price:string;address:string;date:string;contact:string};
export function validDraft(cat:CityCategory,d:CityDraft){return Object.prototype.hasOwnProperty.call(categories[cat].types,d.subtype)&&d.title.trim().length>=3&&d.title.length<=100&&d.description.trim().length>=3&&d.description.length<=3000&&d.address.length<=200&&d.contact.length<=200&&(!hasPrice(cat)||!Number.isNaN(parsePrice(d.price)))&&(cat!=='events'||validDate(d.date));}
export const cityMediaKey=(uid:string,id:string)=>uid+'/'+id+'/image.jpg';

export function marketPriceRange(min:string,max:string):{min:number|null;max:number|null}|null{const a=parsePrice(min),b=parsePrice(max);return Number.isNaN(a)||Number.isNaN(b)||(a!==null&&b!==null&&a>b)?null:{min:a,max:b};}
