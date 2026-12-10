import * as Crypto from 'expo-crypto';
import {supabase} from './backend';
import {requestFor,missingIndices} from './publicationRetryLogic';
import type {PublicationRequest} from './publicationRetryLogic';
export type {PublicationRequest} from './publicationRetryLogic';
type Status={id:string;published:boolean;bucket:string;keys:string[];missing:string[]};
type Asset={uri:string;fileSize?:number;width?:number;height?:number;type?:string|null};
export async function publishOnce({uid,scope,payload,assets,request,prepare,progress}:{uid:string;scope:'profile'|'home'|'community';payload:Record<string,unknown>;assets:Asset[];request:{current:PublicationRequest|null};prepare:(index:number)=>Promise<ArrayBuffer>;progress?:(message:string)=>void}){
 const client=supabase;if(!client)throw Error('offline');
 const verify=async()=>{if((await client.auth.getSession()).data.session?.user.id!==uid)throw Error('Аккаунт изменился.');};
 const rpc=async(name:string,args:Record<string,unknown>)=>{await verify();const r=await client.rpc(name,args);if(r.error)throw r.error;return r.data as Status|null;};
 const signature=JSON.stringify([uid,scope,payload,assets.map(a=>[a.uri,a.fileSize,a.width,a.height,a.type])]);
 const op=requestFor(request.current,signature,()=>Crypto.randomUUID());request.current=op;
 const status=await rpc('kr_publication_begin',{request_value:op.id,scope_value:scope,payload_value:payload});if(!status)throw Error('Статус недоступен');
 if(!status.published){
 if(status.keys.length!==assets.length||status.missing.some(k=>!status.keys.includes(k))||status.bucket!==(scope==='community'?'kr-community-post-media':'kr-post-media'))throw Error('Неверные параметры загрузки');
 for(const {key,index} of missingIndices(status.keys,status.missing)){
 progress?.('Загрузка '+(index+1)+' из '+assets.length);const bytes=await prepare(index);await verify();
 const r=await client.storage.from(status.bucket).upload(key,bytes,{contentType:payload.kind==='image'?'image/jpeg':'video/mp4',upsert:false,cacheControl:'0'});
 if(r.error){const fresh=await rpc('kr_publication_status',{request_value:op.id});if(!fresh||!fresh.published&&fresh.missing.includes(key))throw r.error;}
 }
 const final=await rpc('kr_publication_finish',{request_value:op.id});if(!final?.published)throw Error('Публикация не подтверждена');
 }
 request.current=null;return status.id;
}
