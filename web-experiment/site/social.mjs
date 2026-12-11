// Explicit RPC contracts from migrations 002, 023, 036–045.
export const isId=v=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
const id=v=>{if(!isId(v))throw Error('Некорректный идентификатор');return v;};
const pick=(v,allowed)=>{if(!allowed.includes(v))throw Error('Недопустимый параметр');return v;};
const offset=(v=0)=>{if(!Number.isInteger(v)||v<0||v>2000)throw Error('Недопустимая страница');return v;};
const str=(v,max)=>typeof v==='string'?v.trim().slice(0,max):'';
export function socialRead(key,p={}){
 switch(key){
 case 'person':return ['kr_public_profile',{target_id:id(p.id)},'object'];
 case 'people':return ['kr_people',{section:pick(p.section||'friends',['friends','incoming','outgoing','followers','following','blocked','search']),query:str(p.query,70),page_offset:offset(p.offset)},'array'];
 case 'profilePosts':return ['kr_profile_posts_v4',{target_id:id(p.id),section_value:pick(p.section||'all',['all','image','video']),page_offset:offset(p.offset),archived:false,source_value:'all'},'array'];
 case 'community':return ['kr_c_page',{cid:id(p.id)},'array'];
 case 'communityPosts':return ['kr_c_posts_media',{cid:id(p.id),query_text:'',pinned_only:false,page_offset:offset(p.offset),media_filter:pick(p.section||'all',['all','image','video'])},'array'];
 case 'communityPolicy':return ['kr_c_policy_get',{cid:id(p.id)},'array'];
 case 'communityRestrictions':return ['kr_c_restrictions_get',{cid_value:id(p.id)},'array'];
 case 'catalog':return ['kr_c_catalog',{section:'all',query:str(p.query,70),page_offset:offset(p.offset)},'array'];
 default:throw Error('Неизвестный запрос');
 }
}
export function socialWrite(key,p={}){
 switch(key){
 case 'personAction':return ['kr_social_action',{target_id:id(p.id),operation:pick(p.operation,['follow','unfollow','request_friend','accept_friend','remove_friend','block','unblock'])}];
 case 'join':case 'leave':return [key==='join'?'kr_c_join':'kr_c_leave',{cid:id(p.id)}];
 case 'createCommunity':{const name=str(p.name,70);if(name.length<3)throw Error('Введите название сообщества');return ['kr_c_create_auto',{title_text:name,about:str(p.about,500),category:pick(p.kind,['group','channel','page']),scope:pick(p.privacy,['open','closed'])}];}
 case 'communityReaction':return ['kr_c_react',{item:id(p.id),reaction_value:p.reaction===null?null:pick(p.reaction,['heart','like','fire','laugh','sad','wow'])}];
 default:throw Error('Неизвестное действие');
 }
}
export function canPublishCommunity(c,policy,restrictions,uid,official=false){
 if(!c||!policy||!Array.isArray(restrictions)||!isId(uid)||c.can_read!==true||c.my_state!=='active'||restrictions.some(r=>r.user_id===uid))return false;
 return ['owner','admin','moderator'].includes(c.my_role)||(c.kind==='group'&&policy.staff_only===false&&!official);
}
export function publicationPayload(scope,p={}){
 const body=str(p.body,3001),kind=p.kind??'none',count=p.count??0;
 if(body.length>3000||!['none','image','video'].includes(kind)||!Number.isInteger(count)||(kind==='none'&&(count!==0||!body))||(kind==='image'&&(count<1||count>5))||(kind==='video'&&count!==1))throw Error('Введите текст до 3000 символов или выберите фотографии либо видео');
 if(scope==='profile'){const section=p.section??'post';if(!['post','image','video'].includes(section)||section!=='post'&&section!==kind)throw Error('Неверный раздел');return {body,kind,count,section};}
 if(scope==='community')return {body,kind,count,community:id(p.id),official:p.official===true};
 throw Error('Публикация в этот раздел недоступна');
}
export function publicationOperation(previous,scope,p,makeId=()=>crypto.randomUUID()){
 const payload=publicationPayload(scope,p),fingerprints=p.fingerprints??[];if(!Array.isArray(fingerprints)||fingerprints.length!==payload.count||fingerprints.some(x=>typeof x!=='string'||!/^[a-f0-9]{64}$/.test(x)))throw Error('Фотографии не подготовлены');const signature=JSON.stringify([scope,payload,fingerprints]);
 if(previous?.signature===signature&&isId(previous.id))return previous;
 if(previous)throw Error('Есть неподтверждённая отправка. Повторите исходную публикацию.');
 return {id:id(makeId()),signature,scope,payload,fingerprints:[...fingerprints]};
}
export function validPublication(result){return !!result&&isId(result.id)&&result.published===true&&Array.isArray(result.keys)&&result.keys.length===0&&Array.isArray(result.missing)&&result.missing.length===0;}
