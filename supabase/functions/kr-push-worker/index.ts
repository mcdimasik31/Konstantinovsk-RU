// Trusted server only. Never invoke from the APK. No tokens or user data in logs.
const encoder=new TextEncoder();
const base64url=(v:Uint8Array)=>btoa(String.fromCharCode(...v)).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
const encode=(v:unknown)=>base64url(encoder.encode(JSON.stringify(v)));
function same(a:string,b:string){const x=encoder.encode(a),y=encoder.encode(b);let diff=x.length^y.length;for(let i=0;i<Math.max(x.length,y.length);i++)diff|=(x[i]||0)^(y[i]||0);return diff===0;}
async function request(url:string,init:RequestInit){const c=new AbortController(),timer=setTimeout(()=>c.abort(),12000);try{return await fetch(url,{...init,signal:c.signal});}finally{clearTimeout(timer);}}
type Job={job_id:string;lease_id:string;device_token:string;notice_id:string;event_kind:string;body:string;recipient_id:string};
async function accessToken(config:{client_email:string;private_key:string}){
 const time=Math.floor(Date.now()/1000),jwt=encode({alg:'RS256',typ:'JWT'})+'.'+encode({iss:config.client_email,scope:'https://www.googleapis.com/auth/firebase.messaging',aud:'https://oauth2.googleapis.com/token',iat:time,exp:time+3600});
 const pem=config.private_key.replace(/-----BEGIN PRIVATE KEY-----|-----END PRIVATE KEY-----|\s/g,'');
 const key=await crypto.subtle.importKey('pkcs8',Uint8Array.from(atob(pem),c=>c.charCodeAt(0)),{name:'RSASSA-PKCS1-v1_5',hash:'SHA-256'},false,['sign']);
 const signature=await crypto.subtle.sign('RSASSA-PKCS1-v1_5',key,encoder.encode(jwt));
 const response=await request('https://oauth2.googleapis.com/token',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({grant_type:'urn:ietf:params:oauth:grant-type:jwt-bearer',assertion:jwt+'.'+base64url(new Uint8Array(signature))})});
 if(!response.ok)throw Error('OAuth failed');const data=await response.json();if(typeof data.access_token!=='string')throw Error('OAuth invalid');return data.access_token as string;
}
Deno.serve(async req=>{
 const secret=Deno.env.get('KR_PUSH_WEBHOOK_SECRET')||'';
 if(req.method!=='POST'||secret.length<32||!same(req.headers.get('x-kr-worker-secret')||'',secret))return new Response('Unauthorized',{status:401});
 const url=Deno.env.get('SUPABASE_URL')||'',service=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')||'',raw=Deno.env.get('KR_FCM_SERVICE_ACCOUNT')||'';
 if(!url||!service||!raw)return new Response('Not configured',{status:503});
 async function rpc(name:string,args:Record<string,unknown>){const r=await request(url+'/rest/v1/rpc/'+name,{method:'POST',headers:{apikey:service,Authorization:'Bearer '+service,'Content-Type':'application/json'},body:JSON.stringify(args)});if(!r.ok)throw Error('RPC failed');const text=await r.text();return text?JSON.parse(text):null;}
 try{
 const config=JSON.parse(raw);if(typeof config.project_id!=='string'||!/^[a-z0-9-]{3,100}$/.test(config.project_id)||typeof config.client_email!=='string'||typeof config.private_key!=='string')throw Error('Configuration');
 const token=await accessToken(config);const jobs=(await rpc('kr_push_claim_v2',{})||[]) as Job[];
 const counts={sent:0,retry:0,invalid:0,failed:0};
 for(let i=0;i<jobs.length;i+=8)await Promise.all(jobs.slice(i,i+8).map(async job=>{
 let outcome:'sent'|'retry'|'invalid'|'failed'='retry';
 try{
 const payload={kr_notice:'1',notice_id:job.notice_id,event_kind:job.event_kind,recipient_id:job.recipient_id};
 // Data-only notification for friend actions is rendered by the Expo Android receiver.
 // Other events retain native FCM delivery, including when the app is closed.
 const message=job.event_kind==='friend_request'?{token:job.device_token,data:{...payload,title:'КОНСТАНТИНОВСК.RU',message:job.body,body:JSON.stringify(payload),channelId:'city',categoryId:'kr_friend_request'},android:{priority:'HIGH',ttl:'300s'}}:{token:job.device_token,notification:{title:'КОНСТАНТИНОВСК.RU',body:job.body},data:payload,android:{priority:'HIGH',ttl:'300s',notification:{channel_id:'city',visibility:'PRIVATE',tag:job.notice_id}}};
 const response=await request('https://fcm.googleapis.com/v1/projects/'+config.project_id+'/messages:send',{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({message})});
 if(response.ok)outcome='sent';else{const e=await response.json().catch(()=>({}));if(e.error?.details?.some((d:{errorCode?:string})=>d.errorCode==='UNREGISTERED'))outcome='invalid';else if(response.status===400)outcome='failed';}
 }catch{/* retry on network failure */}
 await rpc('kr_push_finish',{job:job.job_id,lease_id:job.lease_id,outcome});counts[outcome]++;
 }));
 return Response.json(counts);
 }catch{return new Response('Worker error',{status:503});}
});
