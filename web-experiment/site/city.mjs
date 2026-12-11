import {isId} from './social.mjs';
export const categories=Object.freeze({
 market:{name:'Объявления',types:{sell:'Продам',buy:'Куплю',exchange:'Обмен',free:'Отдам даром'}},
 jobs:{name:'Работа',types:{vacancy:'Вакансия',resume:'Резюме'}},
 events:{name:'Афиша',types:{event:'Событие'}},
 business:{name:'Бизнес',types:{shop:'Магазин',service:'Услуги',food:'Общепит',other:'Другое'}},
 places:{name:'Полезные адреса',types:{public:'Учреждение',culture:'Культура',health:'Здоровье',other:'Другое'}},
 help:{name:'Взаимопомощь',types:{ask:'Нужна помощь',offer:'Предлагаю помощь'}},
 lost:{name:'Потеряшки',types:{lost:'Потеряно',found:'Найдено'}},
 ideas:{name:'Голос города',types:{idea:'Инициатива'}}
});
export const isCategory=v=>typeof v==='string'&&Object.hasOwn(categories,v);
export const hasPrice=c=>['market','jobs','events','business'].includes(c);
const id=v=>{if(!isId(v))throw Error('Неверный идентификатор');return v;};
const pick=(v,a)=>{if(!a.includes(v))throw Error('Неверный параметр');return v;};
const cat=v=>{if(!isCategory(v))throw Error('Неизвестный сервис');return v;};
const str=(v,max,min=0)=>{if(typeof v!=='string'||v.length>max||v.trim().length<min)throw Error('Проверьте длину текста');return v.trim();};
const offset=(v=0)=>{if(!Number.isInteger(v)||v<0||v>3000)throw Error('Неверная страница');return v;};
export function price(v){const s=String(v??'').trim().replace(',','.');if(!s)return null;if(!/^\d{1,9}(\.\d{1,2})?$/.test(s)||Number(s)>100000000)throw Error('Некорректная цена');return Number(s);}
export function date(v){if(typeof v!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(v)||v.startsWith('0000'))throw Error('Укажите дату');const d=new Date(v+'T00:00:00Z');if(!Number.isFinite(d.getTime())||d.toISOString().slice(0,10)!==v)throw Error('Некорректная дата');return v;}
export function cityRead(key,p={}){
 switch(key){
 case 'list':{const c=cat(p.category),args={cat:c,section:pick(p.section||'all',['all','mine','saved']),query:str(p.query||'',100),sub:pick(p.sub||'',['',...Object.keys(categories[c].types)]),sort_by:pick(p.sort||'new',['new',...(hasPrice(c)?['price_low','price_high']:[]),...(c==='events'?['date']:[])]),page_offset:offset(p.offset)};if(c==='market'){const min=price(p.min),max=price(p.max);if(min!==null&&max!==null&&min>max)throw Error('Минимальная цена выше максимальной');if(p.photo||p.priced||min!==null||max!==null)return ['kr_city_list_v2',{...args,photo_only:p.photo===true,priced_only:p.priced===true,min_price:min,max_price:max},'array'];}return ['kr_city_list',args,'array'];}
 case 'detail':return ['kr_city_detail',{item:id(p.id)},'object'];
 case 'reviews':return ['kr_business_reviews_list',{item:id(p.id),page_offset:offset(p.offset)},'array'];
 case 'products':return ['kr_business_catalog',{business:id(p.id)},'array'];
 case 'alerts':return ['kr_city_alert_list',{},'array'];
 default:throw Error('Неизвестный запрос');
 }
}
export function cityWrite(key,p={}){
 switch(key){
 case 'write':{const c=cat(p.category);return ['kr_city_write',{eid:p.id==null?null:id(p.id),cat:c,sub:pick(p.sub,Object.keys(categories[c].types)),headline:str(p.title,100,3),details:str(p.description,3000,3),amount:hasPrice(c)?price(p.price):null,location_text:str(p.address||'',200),day_date:c==='events'?date(p.date):null,contact_text:str(p.contact||'',200)}];}
 case 'action':{const op=pick(p.operation,['publish','close','reopen','remove','save','unsave','support','unsupport','report']);return ['kr_city_action',{eid:id(p.id),operation:op,value:op==='report'?str(p.reason,500,5):''}];}
 case 'detail':{const website=str(p.website||'',300);if(website&&!/^https:\/\/[A-Za-z0-9][A-Za-z0-9.-]+(\/[A-Za-z0-9_./?=&%~+#-]*)?$/.test(website))throw Error('Укажите HTTPS-сайт');return ['kr_city_detail_write',{item:id(p.id),lat:null,lon:null,hours_value:str(p.hours||'',200),website_value:website}];}
 case 'going':return ['kr_event_going',{item:id(p.id),attend:p.enabled===true}];
 case 'review':{const stars=Number(p.stars);if(!Number.isInteger(stars)||stars<1||stars>5)throw Error('Выберите оценку');return ['kr_business_review',{item:id(p.id),stars_value:stars,body_value:str(p.body||'',500)}];}
 default:throw Error('Неизвестное действие');
 }
}
export function cityImage(row,slot=null){if(!isId(row?.author_id)||!isId(row?.id))return null;if(slot!==null&&(!Number.isInteger(slot)||slot<1||slot>4))return null;return row.author_id+'/'+row.id+'/'+(slot===null?'image.jpg':'gallery-'+slot+'.jpg');}
