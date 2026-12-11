import {categories,hasPrice,isCategory,cityImage,cityRead,cityWrite} from './city.mjs';
import {isId} from './social.mjs';
const el=(tag,cls='',value)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(value!==undefined)n.textContent=String(value);return n;};
const group=(cls,...children)=>{const n=el('div',cls);n.append(...children);return n;};
const card=(...children)=>group('card',...children);
const msg=s=>el('p','muted',s);
const button=(text,fn,cls='')=>{const b=el('button',cls,text);b.type='button';b.addEventListener('click',fn);return b;};
function field(label,max,value='',type='text'){const n=el(type==='area'?'textarea':'input');if(type!=='area')n.type=type;n.maxLength=max;n.placeholder=label;n.setAttribute('aria-label',label);n.value=value??'';return n;}
function select(label,values,value){const n=el('select');n.setAttribute('aria-label',label);for(const [v,t] of values){const o=el('option','',t);o.value=v;n.append(o);}n.value=value;return n;}
function checkbox(label,checked){const n=el('input');n.type='checkbox';n.checked=checked;const wrap=el('label','row',label);wrap.append(n);return [wrap,n];}
function priceLabel(row){return row.price==null?'':new Intl.NumberFormat('ru-RU',{maximumFractionDigits:2}).format(Number(row.price))+' ₽';}
export function createCity(backend){
 let owner=null,view=0,busy=false;
 const filters=new Map(),drafts=new Map();
 function reset(){view++;owner=null;filters.clear();drafts.clear();busy=false;}
 function show(host,category,{force=false,onExpired=()=>{}}={}){
  if(!isCategory(category))return;
  const uid=backend.uid();if(!uid)return;if(uid!==owner){reset();owner=uid;}
  const e=++view;const current=()=>e===view&&host.isConnected&&backend.uid()===uid;
  const conf=categories[category],s=filters.get(category)||{category,section:'all',query:'',sub:'',sort:'new',offset:0,photo:false,priced:false,min:'',max:''};filters.set(category,s);
  const status=msg('');status.setAttribute('role','status');
  const say=t=>{if(current())status.textContent=t;};
  const reload=()=>{if(current())show(host,category,{force:true,onExpired});};
  function fail(err){if(!backend.uid()){if(e===view&&host.isConnected)onExpired();return;}say(String(err.message||'Ошибка сервера'));}
  async function act(key,p,after=reload){if(busy||!current())return;try{cityWrite(key,p);}catch(err){fail(err);return;}busy=true;say('Выполняем…');try{const result=await backend.cityAct(key,p);if(current()){say('Готово');after(result);}}catch(err){fail(err);}finally{busy=false;}}
  async function load(target,key,p,render,refresh=force){
   const old=backend.peekCity(key,p);if(old?.fresh&&current())render(old.data);else target.replaceChildren(msg('Загружаем…'));
   try{const data=await backend.cityQuery(key,p,{force:refresh});if(current()&&target.isConnected&&(!old?.fresh||old.data!==data))render(data);}catch(err){if(current()&&target.isConnected)target.replaceChildren(msg(String(err.message||'Ошибка загрузки')),button('Повторить',()=>void load(target,key,p,render,true)));if(!backend.uid())fail(err);}
  }
  function images(items){const list=items.filter(x=>x.path);for(let i=0;i<list.length;i+=8){const batch=list.slice(i,i+8);void backend.images('kr-city-media',batch.map(x=>x.path),{priority:i===0?2:0,onImage:(path,url)=>{if(!current())return;for(const x of batch){if(!x.node.isConnected||x.path!==path)continue;const img=el('img','city-image');img.alt='Фото записи';img.loading='lazy';img.decoding='async';img.src=url;x.node.replaceChildren(img);}}}).catch(()=>{});}}
  function form(row=null){
   if(!current())return;const key=category+':'+(row?.id||'new'),previous=drafts.get(key)||{};
   const init={sub:row?.subtype||Object.keys(conf.types)[0],title:row?.title||'',description:row?.description||'',price:row?.price??'',address:row?.address||'',date:row?.event_date||'',contact:row?.contact||'',...previous};
   const fields={sub:select('Тип записи',Object.entries(conf.types),init.sub),title:field('Название',100,init.title),description:field('Описание',3000,init.description,'area'),price:field(category==='jobs'?'Зарплата, ₽':'Цена, ₽',12,init.price),address:field('Адрес',200,init.address),date:field('Дата события',10,init.date,'date'),contact:field('Контакты',200,init.contact)};
   const data=()=>Object.fromEntries(Object.entries(fields).map(([k,n])=>[k,n.value]));
   for(const n of Object.values(fields))n.addEventListener('input',()=>drafts.set(key,data()));
   const submit=button(row?'Сохранить изменения':'Создать черновик',async()=>{
    if(busy||!current())return;const p={category,id:row?.id??null,...data()};try{cityWrite('write',p);}catch(err){say(err.message);return;}
    busy=true;submit.disabled=true;say('Сохраняем…');try{await backend.cityAct('write',p);drafts.delete(key);s.section='mine';s.offset=0;s.query='';s.sub='';s.photo=false;s.priced=false;s.min='';s.max='';reload();}
    catch(err){fail(err);if(!row&&current()&&(!err.status||err.status>=500)){submit.disabled=true;say('Результат сохранения неизвестен. Проверьте раздел «Мои» перед повторным созданием.');return;}submit.disabled=false;}finally{busy=false;}
   },'primary');
   host.replaceChildren(card(button('← К списку',reload),el('h2','',row?'Редактирование':'Новая запись'),fields.sub,fields.title,fields.description,...(hasPrice(category)?[fields.price]:[]),fields.address,...(category==='events'?[fields.date]:[]),fields.contact,submit,msg('Новая запись сначала сохраняется как черновик. Опубликовать её можно из раздела «Мои». Не размещайте чужие контакты без согласия.'),status));
  }
  function detail(row){
   if(!current())return;const own=row.author_id===uid,active=row.state==='active',extra=group('stack'),photo=group('city-gallery'),imgList=[];
   if(row.photo){const frame=el('div','city-photo','Фото');photo.append(frame);imgList.push({node:frame,path:cityImage(row)});}
   const actions=[];
   if(active)actions.push(button(row.saved?'Убрать из сохранённых':'Сохранить',()=>void act('action',{id:row.id,operation:row.saved?'unsave':'save'})));
   if(active&&category==='ideas')actions.push(button((row.supported?'Отменить поддержку':'Поддержать')+' · '+(Number(row.support_count)||0),()=>void act('action',{id:row.id,operation:row.supported?'unsupport':'support'})));
   if(own){actions.push(button('Редактировать',()=>form(row)));if(row.state==='draft')actions.push(button('Опубликовать',()=>void act('action',{id:row.id,operation:'publish'}),'primary'));if(active||row.state==='closed')actions.push(button(active?'Закрыть запись':'Открыть снова',()=>void act('action',{id:row.id,operation:active?'close':'reopen'})));actions.push(button('Удалить',()=>{if(confirm('Удалить эту запись из каталога?'))void act('action',{id:row.id,operation:'remove'});}));}
   else if(active){const reason=field('Причина жалобы',500,'','area');const panel=el('details');panel.append(el('summary','','Пожаловаться'),reason,button('Отправить жалобу',()=>void act('action',{id:row.id,operation:'report',reason:reason.value})));actions.push(panel);}
   host.replaceChildren(card(button('← К списку',reload),msg(conf.types[row.subtype]||conf.name),el('h2','',row.title),...(priceLabel(row)?[el('h3','city-price',priceLabel(row))]:[]),photo,el('p','body',row.description||''),...(row.address?[msg('Адрес: '+row.address)]:[]),...(row.event_date?[msg('Дата: '+row.event_date)]:[]),...(row.contact?[msg('Контакты: '+row.contact)]:[]),msg((row.author_name||'Автор')+' · '+({draft:'Черновик',active:'Опубликовано',closed:'Закрыто'}[row.state]||'')),group('stack',...actions),status),extra);
   images(imgList);
   if(!active)return;
   void load(extra,'detail',{id:row.id},d=>{
    extra.replaceChildren();if(!d)return;
    const items=[];
    if(Array.isArray(d.gallery)){const gallery=group('city-gallery');for(const slot of d.gallery){const path=cityImage(row,Number(slot));if(!path)continue;const frame=el('div','city-photo','Фото');gallery.append(frame);items.push({node:frame,path});}if(gallery.children.length)extra.append(card(gallery));}
    if(d.hours||d.website)extra.append(card(...(d.hours?[msg('Часы работы: '+d.hours)]:[]),...(d.website?[msg('Сайт: '+d.website)]:[])));
    if(own&&['events','places','business'].includes(category)){const hours=field('Часы работы',200,d.hours||''),website=field('Сайт HTTPS',300,d.website||'');extra.append(card(el('h3','','Дополнительная информация'),hours,website,button('Сохранить',()=>void act('detail',{id:row.id,hours:hours.value,website:website.value}))));}
    if(category==='events')extra.append(card(msg('Участников: '+(Number(d.going_count)||0)),button(d.going?'Не участвую':'Пойду',()=>void act('going',{id:row.id,enabled:!d.going}),'primary')));
    if(category==='business'){
     const reviews=group('stack'),products=group('stack');
     extra.append(card(el('h3','','Отзывы'),msg('Оценка: '+(d.rating??'нет оценок')+' · '+(Number(d.review_count)||0)+' отзывов'),reviews),card(el('h3','','Каталог товаров'),products));
     if(!own){const stars=select('Оценка',[['5','5 — отлично'],['4','4 — хорошо'],['3','3 — нормально'],['2','2 — плохо'],['1','1 — очень плохо']],String(d.my_review?.stars||5)),body=field('Ваш отзыв',500,d.my_review?.body||'','area');extra.append(card(el('h3','','Ваш отзыв'),stars,body,button('Сохранить отзыв',()=>void act('review',{id:row.id,stars:stars.value,body:body.value}))));}
     void load(reviews,'reviews',{id:row.id,offset:0},rows=>reviews.replaceChildren(...(rows.length?rows.map(r=>card(el('strong','',r.display_name),msg(r.stars+' / 5'),el('p','body',r.body||''))):[msg('Отзывов пока нет')])));
     void load(products,'products',{id:row.id},rows=>products.replaceChildren(...(rows.length?rows.map(r=>card(el('strong','',r.title),msg(priceLabel(r)),el('p','body',r.description||''))):[msg('Нет связанных товаров')])));
    }images(items);
   });
  }
  const q=field('Поиск',100,s.query),sub=select('Тип',[['','Все типы'],...Object.entries(conf.types)],s.sub),sort=select('Сортировка',[['new','Новые'],...(hasPrice(category)?[['price_low','Сначала дешевле'],['price_high','Сначала дороже']]:[]),...(category==='events'?[['date','По дате события']]:[])],s.sort);
  const min=field('Цена от',12,s.min),max=field('Цена до',12,s.max),[photoWrap,photo]=checkbox('Только с фото',s.photo),[pricedWrap,priced]=checkbox('Только с ценой',s.priced);
  const list=group('stack'),tabs=group('chips',...[['all','Все'],['mine','Мои'],['saved','Сохранённые']].map(([key,title])=>{const b=button(title,()=>{s.section=key;s.offset=0;reload();});b.setAttribute('aria-pressed',String(s.section===key));return b;}));
  const apply=()=>{const next={...s,query:q.value.trim(),sub:sub.value,sort:sort.value,min:min.value,max:max.value,photo:photo.checked,priced:priced.checked,offset:0};try{cityRead('list',next);}catch(err){say(err.message);return;}Object.assign(s,next);reload();};
  host.replaceChildren(card(el('h2','',conf.name),tabs,button('Создать запись',()=>form(),'primary'),q,sub,sort,...(category==='market'?[group('row',min,max),photoWrap,pricedWrap]:[]),button('Применить фильтры',apply),status),list);
  void load(list,'list',s,rows=>{const imgs=[];list.replaceChildren();for(const r of rows){const c=card(msg(conf.types[r.subtype]||conf.name),el('h3','',r.title));if(r.photo){const frame=el('div','city-photo','Фото');c.append(frame);imgs.push({node:frame,path:cityImage(r)});}if(priceLabel(r))c.append(el('strong','city-price',priceLabel(r)));c.append(el('p','city-preview',r.description||''),msg([r.address,r.event_date,r.state==='draft'?'Черновик':r.state==='closed'?'Закрыто':''].filter(Boolean).join(' · ')),button('Подробнее',()=>detail(r)));list.append(c);}if(!rows.length)list.append(card(msg('Записей не найдено')));const prev=button('← Назад',()=>{s.offset=Math.max(0,s.offset-30);reload();});prev.disabled=s.offset===0;list.append(group('row spread',prev,msg('Страница '+(Math.floor(s.offset/30)+1)),...(rows.length===30&&s.offset<3000?[button('Далее →',()=>{s.offset+=30;reload();})]:[])));images(imgs);});
 }
 return {show,reset,stop:()=>{view++;}};
}
