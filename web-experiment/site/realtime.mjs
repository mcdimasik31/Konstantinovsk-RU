import {isId} from './social.mjs';
// Private recipient invalidations, no message content or direct table writes.
export function createRealtime({origin,key,uid,token,onSignal=()=>{},onState=()=>{},Socket=globalThis.WebSocket,timers=globalThis}){
 if(!/^https:\/\/[a-z0-9]{20}\.supabase\.co$/.test(origin)||!/^sb_publishable_[A-Za-z0-9_-]+$/.test(key)||!isId(uid))throw Error('Неверная конфигурация Realtime');
 const topic='realtime:web-lab-chat-'+uid,filter='user_id=eq.'+uid;
 let running=false,socket=null,cycle=0,attempt=0,serial=0,join=null,heartbeat=null,ids=new Set(),ready=false,retry=null,deadline=null,pulse=null,debounce=null,lastToken='';
 const clear=t=>{if(t!==null)timers.clearTimeout(t);};
 function state(v){if(ready!==v){ready=v;onState(v);}}
 function cleanup(){cycle++;clear(retry);clear(deadline);clear(pulse);clear(debounce);retry=deadline=pulse=debounce=null;ids.clear();join=heartbeat=null;lastToken='';state(false);const old=socket;socket=null;if(old){old.onopen=old.onmessage=old.onerror=old.onclose=null;try{old.close();}catch{}}}
 function stop(){running=false;cleanup();}
 function restart(){cleanup();if(!running)return;const delay=Math.min(30000,1000*2**Math.min(attempt++,5));retry=timers.setTimeout(connect,delay);}
 function send(event,payload,dest=topic,ref=String(++serial)){if(!socket||socket.readyState!==1)throw Error('WebSocket closed');socket.send(JSON.stringify({topic:dest,event,payload,ref,join_ref:dest==='phoenix'?null:join}));return ref;}
 function signal(){if(debounce!==null)return;debounce=timers.setTimeout(()=>{debounce=null;if(running&&ready)onSignal();},120);}
 function beat(c){clear(pulse);pulse=timers.setTimeout(async()=>{if(c!==cycle||!running)return;if(heartbeat!==null){restart();return;}try{heartbeat=send('heartbeat',{},'phoenix');const fresh=await token();if(c!==cycle||!running)return;if(fresh!==lastToken){send('access_token',{access_token:fresh});lastToken=fresh;}beat(c);}catch{if(c===cycle)restart();}},20000);}
 async function connect(){if(!running||typeof Socket!=='function')return;const c=++cycle;try{
  const jwt=await token();if(!running||c!==cycle)return;lastToken=jwt;
  const target=new URL(origin.replace('https:','wss:')+'/realtime/v1/websocket');target.searchParams.set('apikey',key);target.searchParams.set('vsn','1.0.0');
  const ws=new Socket(target.href);socket=ws;deadline=timers.setTimeout(()=>{if(c===cycle)restart();},15000);
  ws.onopen=()=>{if(c!==cycle)return;try{join=String(++serial);send('phx_join',{config:{broadcast:{ack:false,self:false},presence:{enabled:false},postgres_changes:['INSERT','UPDATE'].map(event=>({event,schema:'public',table:'kr_chat_signal',filter}))},access_token:jwt},topic,join);}catch{restart();}};
  ws.onmessage=event=>{if(c!==cycle||typeof event.data!=='string'||event.data.length>32768)return;let m;try{m=JSON.parse(event.data);}catch{return;}
   if(m.topic==='phoenix'&&m.event==='phx_reply'&&m.ref===heartbeat){heartbeat=null;return;}
   if(m.topic!==topic)return;
   if(m.event==='phx_close'||m.event==='phx_error'||(m.event==='system'&&['error','timeout'].includes(m.payload?.status))){restart();return;}
   if(m.event==='phx_reply'&&m.ref===join){
    const changes=m.payload?.response?.postgres_changes;
    if(m.payload?.status!=='ok'||!Array.isArray(changes)||changes.length!==2||!['INSERT','UPDATE'].every(event=>changes.some(x=>x.event===event&&x.schema==='public'&&x.table==='kr_chat_signal'&&x.filter===filter&&(typeof x.id==='number'||typeof x.id==='string')))){restart();return;}
    ids=new Set(changes.map(x=>String(x.id)));clear(deadline);deadline=null;attempt=0;state(true);signal();beat(c);return;
   }
   if(m.event==='phx_reply'&&m.payload?.status==='error'){restart();return;}
   if(ready&&m.event==='postgres_changes'){const p=m.payload,d=p?.data;if(Array.isArray(p?.ids)&&p.ids.some(x=>ids.has(String(x)))&&d?.schema==='public'&&d?.table==='kr_chat_signal'&&['INSERT','UPDATE'].includes(d.type)&&d.record?.user_id===uid)signal();}
  };
  ws.onerror=ws.onclose=()=>{if(c===cycle)restart();};
 }catch{if(c===cycle)restart();}}
 function start(){if(running)return;running=true;attempt=0;void connect();}
 return {start,stop,connected:()=>ready};
}
