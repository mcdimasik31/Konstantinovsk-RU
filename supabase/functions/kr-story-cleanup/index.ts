// Trusted scheduled server worker. Never call from the APK.
const encoder=new TextEncoder();
function same(a:string,b:string){const x=encoder.encode(a),y=encoder.encode(b);let diff=x.length^y.length;for(let i=0;i<Math.max(x.length,y.length);i++)diff|=(x[i]||0)^(y[i]||0);return diff===0;}
async function request(url:string,init:RequestInit){const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),15000);try{return await fetch(url,{...init,signal:controller.signal});}finally{clearTimeout(timer);}}
Deno.serve(async req=>{
 const secret=Deno.env.get('KR_STORY_CLEANUP_SECRET')||'';
 if(req.method!=='POST'||secret.length<32||!same(req.headers.get('x-cleanup-secret')||'',secret))return new Response('Forbidden',{status:403});
 const base=Deno.env.get('SUPABASE_URL'),key=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');if(!base||!key)return new Response('Unavailable',{status:503});
 const headers={apikey:key,Authorization:'Bearer '+key,'Content-Type':'application/json'};
 try{
  const result=await request(base+'/rest/v1/rpc/kr_story_cleanup_candidates',{method:'POST',headers,body:'{}'});
  if(!result.ok)throw Error('candidate query failed');
  const rows=await result.json();if(!Array.isArray(rows))throw Error('invalid response');
  const paths=Array.from(new Set(rows.map((r:{path?:unknown})=>r.path).filter((p):p is string=>typeof p==='string'&&/^[0-9a-f-]{36}\/[0-9a-f-]{36}\/(image\.jpg|video\.mp4)$/.test(p)))).slice(0,100);
  if(paths.length){const deleted=await request(base+'/storage/v1/object/kr-story-media',{method:'DELETE',headers,body:JSON.stringify({prefixes:paths})});if(!deleted.ok)throw Error('storage deletion failed');}
  return Response.json({processed:paths.length});
 }catch{return new Response('Cleanup failed',{status:502});}
});
