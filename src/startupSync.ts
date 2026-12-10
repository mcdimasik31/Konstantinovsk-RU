import {supabase} from './backend';
import {freshSnapshot} from './sessionSnapshots';
import {warmImages} from './mediaCache';
import {mediaPath} from './profileLogic';
import {useNetworkStore} from './networkStore';
type MediaRow={media?:string;media_key?:string;author_id?:string};
let opening:Promise<void>|null=null;
export function preloadStartup(){if(!opening){const task=preload();opening=task;void task.then(()=>{if(opening===task)opening=null;},()=>{if(opening===task)opening=null;});}return opening;}
async function preload(){
 const client=supabase;if(!client||useNetworkStore.getState().offline)return;
 const session=await client.auth.getSession();const uid=session.data.session?.user.id;if(!uid)return;
 const rpc=async(name:string,args:Record<string,unknown>={})=>{const {data,error}=await client.rpc(name,args);if(error)throw error;return data;};
 const stillCurrent=async()=>!useNetworkStore.getState().offline&&(await client.auth.getSession()).data.session?.user.id===uid;
 const media=async(rows:MediaRow[])=>{if(!await stillCurrent())return;await warmImages('kr-post-media',rows.filter(p=>p.media==='image'&&p.media_key).map(p=>p.media_key!));};
 const feed=freshSnapshot<MediaRow[]>(uid,'home-first',async()=>((await rpc('kr_news_feed',{section:'all',query:'',page_offset:0,news_kind:''}))||[]) as MediaRow[]).then(async rows=>{if(!await stillCurrent())return;void Promise.allSettled([media(rows),warmImages('kr-profile-media',Array.from(new Set(rows.map(p=>p.author_id).filter((v):v is string=>!!v))).slice(0,8).map(id=>mediaPath(id,'avatar')))]);});
 const own=freshSnapshot(uid,'own-profile-meta',async()=>{const {data,error}=await client.from('kr_profiles').select('avatar,cover,verified,status').eq('id',uid).maybeSingle();if(error)throw error;return data;}).then(async p=>{if(p&&await stillCurrent())void warmImages('kr-profile-media',[...(p.avatar?[mediaPath(uid,'avatar')]:[]),...(p.cover?[mediaPath(uid,'cover')]:[])]).catch(()=>{});});
 const chat=freshSnapshot(uid,'chat-list',async()=>{const [chats,invitations]=await Promise.all([rpc('kr_chat_list'),rpc('kr_chat_invitations')]);return {chats:chats||[],invitations:invitations||[]};});
 const secondary=async()=>{if(useNetworkStore.getState().offline)return;const current=await client.auth.getSession();if(current.data.session?.user.id!==uid)return;
 const profile=Promise.allSettled((['all','image','video'] as const).map(section=>freshSnapshot<MediaRow[]>(uid,'own-profile-'+section,async()=>{try{return ((await rpc('kr_profile_posts_v3',{target_id:uid,section_value:section,page_offset:0,archived:false}))||[]) as MediaRow[];}catch(e){if(!['PGRST202','42883'].includes((e as {code?:string})?.code||''))throw e;return ((await rpc('kr_profile_posts',{target_id:uid,section_value:section,page_offset:0}))||[]) as MediaRow[];}}).then(media)));
 const communities=freshSnapshot<{id:string;avatar:boolean}[]>(uid,'community-first',async()=>((await rpc('kr_c_catalog',{section:'all',query:'',page_offset:0}))||[]) as {id:string;avatar:boolean}[]) .then(async rows=>{if(await stillCurrent())await warmImages('kr-community-media',rows.filter(r=>r.avatar).map(r=>r.id+'/avatar.jpg'));});
 const notices=freshSnapshot(uid,'notice-first',async()=>{const [count,rows]=await Promise.all([rpc('kr_notice_count'),rpc('kr_notice_list',{page_offset:0})]);return {count:Number(count)||0,rows:rows||[]};});
 await Promise.allSettled([profile,communities,notices]);};
 // The first screen is not held hostage by secondary media or slow community queries.
 void chat.catch(()=>{});
 const critical=Promise.allSettled([feed,own]);
 void critical.then(secondary).catch(()=>{});
 await critical;
}
