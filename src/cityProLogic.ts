export const newsCategories={general:'Общее',city:'Город',culture:'Культура',utilities:'ЖКХ',sport:'Спорт',official:'Официальное',poll:'Опросы'} as const;
export type NewsKind=keyof typeof newsCategories;
export const alertCategories={water:'Водоснабжение',power:'Электричество',roads:'Дороги',other:'Важное'} as const;
export type AlertKind=keyof typeof alertCategories;
export function monthKey(year:number,month:number){const d=new Date(Date.UTC(year,month,1));return d.toISOString().slice(0,10);}
export function monthDays(first:string){const d=new Date(first+'T00:00:00Z');if(!Number.isFinite(d.getTime()))return [];const n=new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth()+1,0)).getUTCDate();return [...Array((d.getUTCDay()+6)%7).fill(null),...Array.from({length:n},(_,i)=>first.slice(0,8)+String(i+1).padStart(2,'0'))] as (string|null)[];}
export function reminderTime(day:string){if(!/^\d{4}-\d{2}-\d{2}$/.test(day))return NaN;const d=new Date(day+'T15:00:00Z');if(!Number.isFinite(d.getTime())||d.toISOString().slice(0,10)!==day)return NaN;return d.getTime()-86400000;}
export const galleryKey=(uid:string,id:string,slot:number)=>uid+'/'+id+'/gallery-'+slot+'.jpg';



export function escapeHtml(value:string){return String(value??'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]||ch));}
export function calendarHtml(month:string,rows:{title:string;event_date:string;address:string}[]){return '<!doctype html><html lang="ru"><head><meta charset="utf-8"><style>body{font-family:sans-serif;color:#171717;padding:30px}h1{font-size:25px}article{border-bottom:1px solid #ddd;padding:12px 0;page-break-inside:avoid}p{color:#555}</style></head><body><h1>КОНСТАНТИНОВСК.RU — Афиша</h1><p>'+escapeHtml(month.slice(0,7))+' · Даты и программа могут измениться.</p>'+rows.map(r=>'<article><b>'+escapeHtml(r.title)+'</b><p>'+escapeHtml(r.event_date)+' · '+escapeHtml(r.address)+'</p></article>').join('')+'</body></html>';}

export type GlobalSearchHit={id:string;kind:string;title:string;subtitle:string;category:string};
export function searchTerm(raw:string):string{const term=raw.trim();return term.replace(/^@+/,'').trim().length>=2&&term.length<=70?term:'';}
export function searchKey(raw:string,kind:string):string{return JSON.stringify([searchTerm(raw),kind]);}
export function rankSearchHits<T extends GlobalSearchHit>(rows:T[],query:string):T[]{
 const norm=(value:string)=>value.trim().replace(/^@+/,'').toLowerCase();const term=norm(query);
 const score=(r:T)=>{const title=norm(r.title||''),subtitle=norm(r.subtitle||'');return title===term||subtitle===term?0:title.startsWith(term)||subtitle.startsWith(term)?1:2;};
 return Array.from(new Map(rows.map(r=>[r.kind+':'+r.id,r])).values()).sort((a,b)=>score(a)-score(b));
}
export function searchHitLabel(hit:GlobalSearchHit):string{
 if(hit.kind==='profile')return 'Житель';if(hit.kind==='post')return 'Публикация';if(hit.kind==='community')return hit.category==='group'?'Группа':hit.category==='channel'?'Канал':'Публичная страница';
 return ({market:'Объявление',business:'Организация',events:'Мероприятие',jobs:'Работа',places:'Место',help:'Помощь',lost:'Бюро находок',ideas:'Инициатива'} as Record<string,string>)[hit.category]||'Городской сервис';
}
