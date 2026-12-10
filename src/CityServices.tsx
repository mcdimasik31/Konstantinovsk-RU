import React,{useEffect,useRef,useState} from 'react';
import {AppState,ActivityIndicator,Alert,Image,StyleSheet,ScrollView} from 'react-native';
import {Pressable,View} from './SurfaceUI';
import {Text,TextInput} from './Typography';
import {Image as ExpoImage} from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import {manipulateAsync,SaveFormat} from 'expo-image-manipulator';
import {decode} from 'base64-arraybuffer';
import {supabase} from './backend';
import {categories,hasPrice,parsePrice,validDraft,cityMediaKey,marketPriceRange} from './cityLogic';
import type {CityCategory,CityDraft} from './cityLogic';
import type {Colors} from './designTheme';
import {CategoryGroup,CategoryRow,FilterStrip} from './CategoryUI';
import {ContextActions,Sheet,PhotoViewer} from './ExperienceUI';
import type {MenuAction} from './ExperienceUI';
import {BadgeName,useBadges,EntityVerification,ShareObject} from './GovernanceUI';
import {ProButton,Skeleton,Avatar,EmptyState,useToast} from './DesignUI';
import {CityCalendar,CityDetail,CityPolls} from './CityProUI';
import {mediaUrl} from './mediaCache';
import {useMediaRefresh} from './mediaRefresh';
import {CityAddress} from './CityAddress';
import type {AddressMatch} from './CityAddress';
import {galleryKey} from './cityProLogic';
type Entry={id:string;author_id:string;author_name:string;username:string;category:CityCategory;subtype:string;title:string;description:string;price:number|null;address:string;event_date:string|null;contact:string;photo:boolean;state:string;created_at:string;saved:boolean;supported:boolean;support_count:number};
type Section='all'|'mine'|'saved';
type Sort='new'|'price_low'|'price_high'|'date';
export const cityCategories:[...{key:CityCategory|'communities';symbol:string;name:string;desc:string}[]]=[...(Object.keys(categories) as CityCategory[]).map(key=>({key,...categories[key]})),{key:'communities',symbol:'☷',name:'Сообщества',desc:'Группы по интересам'}];
const bucket='kr-city-media';
function Photo({entry,c,revision}:{entry:Entry;c:Colors;revision:number}){
 const [asset,setAsset]=useState<{key:string;url:string}|null>(null),[viewer,setViewer]=useState(false),serial=useRef(0),running=useRef(false),force=useRef(false),identity=cityMediaKey(entry.author_id,entry.id)+':'+revision,url=asset?.key===identity?asset.url:'';
 useEffect(()=>{serial.current++;running.current=false;force.current=revision>0;setAsset(null);setViewer(false);return()=>{serial.current++;};},[identity]);
 useMediaRefresh(true,identity,()=>{if(!supabase||running.current)return;running.current=true;const ticket=serial.current;void mediaUrl(bucket,cityMediaKey(entry.author_id,entry.id),force.current).then(v=>{if(ticket===serial.current){if(v)force.current=false;setAsset({key:identity,url:v});}}).catch(()=>{}).finally(()=>{if(ticket===serial.current)running.current=false;});});
 return url?<><Pressable accessibilityRole="button" accessibilityLabel="Фото на весь экран" onPress={()=>setViewer(true)}><ExpoImage source={{uri:url}} cachePolicy="memory" contentFit="contain" recyclingKey={url} onError={()=>{setAsset(null);force.current=true;}} style={[s.photo,{backgroundColor:c.line}]}/></Pressable><PhotoViewer url={url} c={c} open={viewer} onClose={()=>setViewer(false)}/></>:null;
}
export function CityServices({category,colors:c,onProfile,onChat}:{category:CityCategory;colors:Colors;onProfile:()=>void;onChat?:(id:string)=>void}){
 const [uid,setUid]=useState<string|null>(null),[loading,setLoading]=useState(!!supabase);
 useEffect(()=>{if(!supabase)return;let alive=true;const {data:{subscription}}=supabase.auth.onAuthStateChange((_event,session)=>{if(alive){setUid(session?.user.id||null);setLoading(false);}});return()=>{alive=false;subscription.unsubscribe();};},[]);
 if(loading)return <Skeleton c={c} rows={2}/>;
 if(!supabase||!uid)return <View style={{gap:10}}><Text style={{color:c.muted}}>Войдите и создайте профиль для использования городских сервисов.</Text><Pressable onPress={onProfile} style={[s.button,{borderColor:c.line}]}><Text style={{color:c.text}}>Перейти в профиль</Text></Pressable></View>;
 return <CitySession key={uid+category} uid={uid} category={category} c={c} onChat={onChat}/>;
}
function CitySession({uid,category,c,onChat}:{uid:string;category:CityCategory;c:Colors;onChat?:(id:string)=>void}){
 const addressMatch=useRef<AddressMatch|null>(null);
 const cityAddress=['places','business','events'].includes(category);
 const client=supabase!,meta=categories[category],empty=():CityDraft=>({title:'',description:'',subtype:Object.keys(meta.types)[0],price:'',address:cityAddress?'Константиновск':'',date:'',contact:''});
 const [section,setSection]=useState<Section>('all'),[query,setQuery]=useState(''),[appliedQuery,setAppliedQuery]=useState(''),[photoOnly,setPhotoOnly]=useState(false),[pricedOnly,setPricedOnly]=useState(false),[minPrice,setMinPrice]=useState(''),[maxPrice,setMaxPrice]=useState(''),[range,setRange]=useState<{min:number|null;max:number|null}>({min:null,max:null}),[sub,setSub]=useState(''),[sort,setSort]=useState<Sort>('new'),[rows,setRows]=useState<Entry[]>([]),[page,setPage]=useState(0),[more,setMore]=useState(false),[form,setForm]=useState<CityDraft|null>(null),[edit,setEdit]=useState<Entry|null>(null),[photo,setPhoto]=useState<ImagePicker.ImagePickerAsset|null>(null),[dropPhoto,setDropPhoto]=useState(false),[report,setReport]=useState<Entry|null>(null),[reason,setReason]=useState(''),[revision,setRevision]=useState(0),[busy,setBusy]=useState(false),[error,setError]=useState(''),[filters,setFilters]=useState(false),[filterSub,setFilterSub]=useState(''),[filterSort,setFilterSort]=useState<Sort>('new'),[shareId,setShareId]=useState<string|null>(null),[verifyId,setVerifyId]=useState<string|null>(null),[detail,setDetail]=useState<Entry|null>(null),[calendar,setCalendar]=useState(false),[polls,setPolls]=useState(false);
 const visibleRows=rows;
 const badges=useBadges('city',rows.map(v=>v.id),uid),authors=useBadges('profile',rows.map(v=>v.author_id),uid);
 const lock=useRef(false),alive=useRef(true);
 useEffect(()=>{alive.current=true;return()=>{alive.current=false;};},[]);
 const call=async(name:string,args:Record<string,unknown>)=>{const {data,error:e}=await client.rpc(name,args);if(e)throw e;return data;};
 const run=async(fn:()=>Promise<void>)=>{if(lock.current)return;lock.current=true;setBusy(true);setError('');try{await fn();}catch(e){if(alive.current){const x=e as {code?:string;message?:string};setError(x?.code==='PGRST202'||x?.code==='42P01'?(category==='market'?'Проверьте миграции 006 и 048 для маркета.':'Проверьте миграцию 006_city_services.sql.'):x?.message==='size'?'Размер изображения не должен превышать 5 МБ.':'Действие недоступно. Проверьте подключение, заполнение профиля и поля записи.');}}finally{lock.current=false;if(alive.current)setBusy(false);}};
 async function load(next=section,q=appliedQuery,filter=sub,order=sort,offset=0,photos=photoOnly,priced=pricedOnly,prices=range){const args={cat:category,section:next,query:q.trim(),sub:filter,sort_by:order,page_offset:offset};const items=(await (category==='market'&&(photos||priced||prices.min!==null||prices.max!==null)?call('kr_city_list_v2',{...args,photo_only:photos,priced_only:priced,min_price:prices.min,max_price:prices.max}):call('kr_city_list',args))||[]) as Entry[];if(!alive.current)return;setRows(prev=>offset?Array.from(new Map(prev.concat(items).map(v=>[v.id,v])).values()):items);setAppliedQuery(q.trim());setPage(offset);setMore(items.length===30&&offset<3000);}
 useEffect(()=>{void run(()=>load());},[]);
 const text=(v:string,muted=false)=><Text style={{color:muted?c.muted:c.text,lineHeight:21}}>{v}</Text>;
 const heading=(v:string)=><Text style={{color:c.text,fontSize:21,fontWeight:'800'}}>{v}</Text>;
 const button=(label:string,action:()=>void,primary=false,disabled=false)=><ProButton c={c} label={label} onPress={action} primary={primary} disabled={busy||disabled}/>;
 const input=(label:string,value:string,set:(v:string)=>void,maxLength:number,multiline=false)=><TextInput accessibilityLabel={label} placeholder={label} placeholderTextColor={c.muted} value={value} onChangeText={set} editable={!busy} maxLength={maxLength} multiline={multiline} style={[s.input,{color:c.text,borderColor:c.line,backgroundColor:c.subtle},multiline?{minHeight:80,textAlignVertical:'top'}:null]}/>;
 const card=[s.card,{backgroundColor:c.card,borderColor:c.line}];
 const choose=()=>void run(async()=>{const p=await ImagePicker.launchImageLibraryAsync({mediaTypes:['images'],quality:1,exif:false});if(!p.canceled&&p.assets[0]){setPhoto(p.assets[0]);setDropPhoto(false);}});
 const start=(entry?:Entry)=>{addressMatch.current=null;setEdit(entry||null);setForm(entry?{title:entry.title,description:entry.description,subtype:entry.subtype,price:entry.price===null?'':String(entry.price),address:entry.address,date:entry.event_date||'',contact:entry.contact}:empty());setPhoto(null);setDropPhoto(false);setReport(null);};
 const cancel=()=>{setForm(null);setEdit(null);setPhoto(null);setDropPhoto(false);};
 const submit=()=>void run(async()=>{if(!form||!validDraft(category,form))return;let bytes:ArrayBuffer|null=null;
 if(photo){const a=photo,actions=Math.max(a.width,a.height)>1600?[{resize:a.width>=a.height?{width:1600}:{height:1600}}]:[];const r=await manipulateAsync(a.uri,actions,{compress:.82,format:SaveFormat.JPEG,base64:true});if(!r.base64)throw Error('image');bytes=decode(r.base64);if(bytes.byteLength>5242880)throw Error('size');}
 const id=await call('kr_city_write',{eid:edit?.id||null,cat:category,sub:form.subtype,headline:form.title,details:form.description,amount:hasPrice(category)?parsePrice(form.price):null,location_text:form.address,day_date:category==='events'?form.date:null,contact_text:form.contact}) as string;
 const key=cityMediaKey(uid,id);
 // Keep a recoverable draft on upload failure; expose it in the owner's list.
 if(!edit)setEdit({id,author_id:uid,author_name:'',username:'',category,subtype:form.subtype,title:form.title,description:form.description,price:null,address:form.address,event_date:null,contact:form.contact,photo:false,state:'draft',created_at:'',saved:false,supported:false,support_count:0});
 if(bytes){const {error:e}=await client.storage.from(bucket).upload(key,bytes,{contentType:'image/jpeg',upsert:true,cacheControl:'0'});if(e)throw e;await call('kr_city_action',{eid:id,operation:'photo_on',value:''});}
 else if(dropPhoto){await call('kr_city_action',{eid:id,operation:'photo_off',value:''});await client.storage.from(bucket).remove([key]);}
 if(!edit||edit.state==='draft')await call('kr_city_action',{eid:id,operation:'publish',value:''});
 if(!edit&&cityAddress&&addressMatch.current?.label===form.address){const p=addressMatch.current;await call('kr_city_detail_write',{item:id,lat:p.latitude,lon:p.longitude,hours_value:'',website_value:''}).catch(()=>{});}
 cancel();setRevision(v=>v+1);setSection('mine');setQuery('');setAppliedQuery('');setSub('');await load('mine','','',sort);});
 const action=(entry:Entry,operation:string,value='')=>void run(async()=>{await call('kr_city_action',{eid:entry.id,operation,value});if(operation==='remove'&&entry.author_id===uid)await client.storage.from(bucket).remove([cityMediaKey(uid,entry.id),...[1,2,3,4].map(slot=>galleryKey(uid,entry.id,slot))]);setReport(null);await load();});
 const confirm=(entry:Entry)=>Alert.alert('Удаление','Скрыть запись без возможности восстановления?',[{text:'Отмена',style:'cancel'},{text:'Удалить',style:'destructive',onPress:()=>action(entry,'remove')}]);
 return <View style={{gap:12}}>{heading(meta.name)}{text(meta.desc,true)}
 {busy&&<ActivityIndicator color={c.muted}/>} {!!error&&text(error,true)}
 {form?<View style={card}>{heading(edit?'Редактирование':'Новая запись')}{text('Запись и указанные контакты будут доступны другим зарегистрированным пользователям в соответствии с приватностью профиля. Указывайте только тестовые данные.',true)}
 <View style={s.row}>{Object.entries(meta.types).map(([v,label])=><View key={v}>{button((form.subtype===v?'✓ ':'')+label,()=>setForm(d=>d?{...d,subtype:v}:d),form.subtype===v)}</View>)}</View>
 {input('Заголовок',form.title,v=>setForm(d=>d?{...d,title:v}:d),100)}{input('Описание',form.description,v=>setForm(d=>d?{...d,description:v}:d),3000,true)}
 {hasPrice(category)&&input(category==='jobs'?'Зарплата, ₽ (необязательно)':'Цена, ₽ (необязательно)',form.price,v=>setForm(d=>d?{...d,price:v}:d),12)}
 {category==='events'&&input('Дата: ГГГГ-ММ-ДД',form.date,v=>setForm(d=>d?{...d,date:v}:d),10)}
 {cityAddress?<CityAddress c={c} value={form.address} disabled={busy} onChange={v=>setForm(d=>d?{...d,address:v}:d)} onMatch={v=>{addressMatch.current=v;}}/>:input('Адрес в городе (необязательно)',form.address,v=>setForm(d=>d?{...d,address:v}:d),200)}{input('Контакт для связи (необязательно)',form.contact,v=>setForm(d=>d?{...d,contact:v}:d),200)}
 {button('Выбрать фотографию',choose)}{photo?<Image source={{uri:photo.uri}} resizeMode="contain" style={s.photo}/>:edit?.photo&&!dropPhoto?<Photo entry={edit} c={c} revision={revision}/>:null}
 {(photo||edit?.photo&&!dropPhoto)&&button('Убрать фото',()=>{setPhoto(null);setDropPhoto(true);})}
 {button(edit&&edit.state!=='draft'?'Сохранить':'Опубликовать',submit,true,!validDraft(category,form))}{button('Отмена',cancel)}</View>:report?<View style={card}>{heading('Жалоба')}{input('Причина жалобы',reason,setReason,500,true)}{button('Отправить',()=>action(report,'report',reason),true,reason.trim().length<5)}{button('Отмена',()=>setReport(null))}</View>:<>
 {category==='ideas'&&<>{button(polls?'Скрыть голосования':'Городские голосования',()=>setPolls(v=>!v),polls)}{polls&&<CityPolls c={c} uid={uid}/>}</>}{button('Создать запись',()=>start(),true)}{category==='events'&&<>{button(calendar?'Скрыть календарь':'Календарь мероприятий',()=>setCalendar(v=>!v),calendar)}{calendar&&<CityCalendar c={c} uid={uid}/>}</>}
 <FilterStrip c={c} disabled={busy} items={(['all','mine','saved'] as const).map((v,i)=>({key:v,label:['Все','Мои','Избранное'][i],selected:section===v,onPress:()=>{setSection(v);setRows([]);setPage(0);setMore(false);void run(()=>load(v));}}))}/>
 {input('Поиск по названию, описанию или адресу',query,setQuery,100)}<View style={s.row}>{button('Найти',()=>void run(()=>load(section,query)))}{button('Обновить',()=>void run(()=>load()))}{!!(query||appliedQuery)&&button('Очистить',()=>{setQuery('');void run(()=>load(section,''));})}</View>{!!appliedQuery&&text('Поиск: '+appliedQuery,true)}
 <ProButton c={c} icon="filter" label={'Фильтры'+(sub||sort!=='new'?' · выбраны':'')} disabled={busy} onPress={()=>{setFilterSub(sub);setFilterSort(sort);setFilters(true);}}/>
 <Sheet c={c} title="Фильтры и сортировка" open={filters} onClose={()=>setFilters(false)}>
 <CategoryGroup c={c} title="Категории">{[['','Все типы'],...Object.entries(meta.types)].map(([v,label],i,a)=><CategoryRow key={v} c={c} icon={category} label={label} selected={filterSub===v} last={i===a.length-1} onPress={()=>setFilterSub(v)}/>)}</CategoryGroup>
 <CategoryGroup c={c} title="Сортировка">{([{key:'new',label:'Новые'},...(hasPrice(category)?[{key:'price_low',label:'Сначала дешевле'},{key:'price_high',label:'Сначала дороже'}]:[]),...(category==='events'?[{key:'date',label:'По дате события'}]:[])] as {key:Sort;label:string}[]).map((v,i,a)=><CategoryRow key={v.key} c={c} icon="filter" label={v.label} selected={filterSort===v.key} last={i===a.length-1} onPress={()=>setFilterSort(v.key)}/>)}</CategoryGroup>
 <ProButton c={c} label="Применить" primary disabled={busy} onPress={()=>{setFilters(false);setSub(filterSub);setSort(filterSort);setRows([]);setPage(0);setMore(false);void run(()=>load(section,appliedQuery,filterSub,filterSort));}}/>
 <ProButton c={c} label="Сбросить фильтры" onPress={()=>{setFilterSub('');setFilterSort('new');}}/>
 </Sheet>
 {category==='market'&&<View style={s.row}>{button('С фото',()=>{setPhotoOnly(!photoOnly);setRows([]);setPage(0);setMore(false);void run(()=>load(section,appliedQuery,sub,sort,0,!photoOnly,pricedOnly));},photoOnly)}{button('С ценой',()=>{setPricedOnly(!pricedOnly);setRows([]);setPage(0);setMore(false);void run(()=>load(section,appliedQuery,sub,sort,0,photoOnly,!pricedOnly));},pricedOnly)}</View>}{category==='market'&&<>{input('Цена от, ₽',minPrice,setMinPrice,12)}{input('Цена до, ₽',maxPrice,setMaxPrice,12)}<View style={s.row}>{button('Применить цены',()=>{const p=marketPriceRange(minPrice,maxPrice);if(!p)return;setRange(p);setRows([]);setPage(0);setMore(false);void run(()=>load(section,appliedQuery,sub,sort,0,photoOnly,pricedOnly,p));},false,!marketPriceRange(minPrice,maxPrice))}{button('Сбросить цены',()=>{const p={min:null,max:null};setMinPrice('');setMaxPrice('');setRange(p);setRows([]);setPage(0);setMore(false);void run(()=>load(section,appliedQuery,sub,sort,0,photoOnly,pricedOnly,p));})}</View>{!marketPriceRange(minPrice,maxPrice)&&text('Укажите корректный диапазон цен.',true)}{(photoOnly||pricedOnly||range.min!==null||range.max!==null)&&text('Серверные фильтры активны',true)}</>}{visibleRows.map(v=><View key={v.id} style={card}>{text((meta.types[v.subtype]||v.subtype)+' · '+(v.state==='draft'?'Черновик':v.state==='closed'?'Закрыто / неактуально':'Активно'),true)}<BadgeName c={c} name={v.title} color={badges[v.id]} size={21}/>{v.photo&&<Photo entry={v} c={c} revision={revision}/>}
 {v.price!==null&&heading(Number(v.price).toLocaleString('ru-RU')+' ₽')}{text(v.description)}{!!v.event_date&&text('Дата: '+v.event_date)}{!!v.address&&text('Адрес: '+v.address)}{!!v.contact&&text('Связь: '+v.contact)}<BadgeName c={c} name={v.author_name+' @'+v.username} color={authors[v.author_id]} size={13}/>
 {v.state==='active'&&category==='market'&&v.author_id!==uid&&onChat&&button('Написать продавцу',()=>void run(async()=>{try{onChat(String(await call('kr_chat_open',{target_id:v.author_id})));}catch{setError('Личные сообщения доступны друзьям. Добавьте продавца в друзья или воспользуйтесь указанным контактом.');}}))}
 {v.state==='active'&&['market','business','places','events'].includes(category)&&button(category==='market'?'Галерея товара':category==='business'?'Каталог и отзывы':'Подробнее',()=>setDetail(v))}
 {v.state==='active'&&<View style={s.row}>{button(v.saved?'В избранном':'В избранное',()=>action(v,v.saved?'unsave':'save'),v.saved)}{category==='ideas'&&button((v.supported?'✓ ':'')+'Поддержать · '+v.support_count,()=>action(v,v.supported?'unsupport':'support'),v.supported)}</View>}
 {v.state==='draft'&&v.author_id===uid&&button('Продолжить',()=>start(v),true)}<ContextActions c={c} disabled={busy} items={[...(v.state==='active'?[{label:'Поделиться',icon:'share',onPress:()=>setShareId(v.id)} as MenuAction]:[]),...(v.author_id===uid&&v.state==='active'&&['business','places'].includes(category)?[{label:'Верификация',icon:'check',onPress:()=>setVerifyId(v.id)} as MenuAction]:[]),...(v.author_id===uid?[{label:'Изменить',icon:'edit',onPress:()=>start(v)},...(v.state==='active'?[{label:category==='market'?'Завершить объявление':'Закрыть запись',icon:'close',onPress:()=>action(v,'close')} as MenuAction]:v.state==='closed'?[{label:'Возобновить',icon:'refresh',onPress:()=>action(v,'reopen')} as MenuAction]:[]),{label:'Удалить',icon:'trash',danger:true,onPress:()=>confirm(v)}] as MenuAction[]:v.state==='active'?[{label:'Жалоба',icon:'flag',onPress:()=>{setReason('');setReport(v);}} as MenuAction]:[])]}/>
 </View>)}{!visibleRows.length&&!busy&&!error&&<EmptyState c={c} icon={category} title="Записи не найдены" description={section==='saved'?'Сохранённые объявления появятся здесь.':section==='mine'?'Создайте запись или измените фильтры.':'Измените поиск или фильтры.'}/>}{more&&button('Загрузить ещё',()=>void run(()=>load(section,appliedQuery,sub,sort,page+30)))}
 </>}
 {detail&&<CityDetail key={detail.id} c={c} uid={uid} entry={detail} onClose={()=>setDetail(null)}/>}
 {shareId&&<ShareObject c={c} kind="city" id={shareId} open onClose={()=>setShareId(null)}/>}
 <Sheet c={c} title="Верификация организации" open={!!verifyId} onClose={()=>setVerifyId(null)}>{verifyId&&<EntityVerification key={verifyId} c={c} kind="city" id={verifyId}/>}</Sheet>
 </View>;
}
const s=StyleSheet.create({row:{flexDirection:'row',flexWrap:'wrap',alignItems:'center',gap:8},card:{borderWidth:1,borderRadius:30,borderCurve:'continuous',elevation:2,padding:16,gap:12},button:{minHeight:44,borderWidth:1,borderRadius:16,padding:10,alignItems:'center',justifyContent:'center'},input:{borderWidth:1,borderRadius:24,borderCurve:'continuous',padding:14,fontSize:16},photo:{width:'100%',height:230,borderRadius:24}});
