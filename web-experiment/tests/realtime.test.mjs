import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createRealtime} from '../site/realtime.mjs';
import {recordVoice} from '../site/native.mjs';
const uid='11111111-1111-1111-1111-111111111111',origin='https://abcdefghijklmnopqrst.supabase.co',key='sb_publishable_test';
test('Realtime joins only own signal, rejects foreign events, closes on stop',async()=>{
 let ws,signals=0;const jobs=new Map();let serial=0;const timers={setTimeout(fn,ms){const id=++serial;jobs.set(id,{fn,ms});return id;},clearTimeout(id){jobs.delete(id);}};
 class Socket{constructor(url){this.url=url;this.readyState=1;this.sent=[];ws=this;}send(v){this.sent.push(JSON.parse(v));}close(){this.closed=true;}}
 const rt=createRealtime({origin,key,uid,token:async()=>'jwt',Socket,timers,onSignal:()=>signals++});rt.start();await Promise.resolve();ws.onopen();const j=ws.sent[0];assert.equal(j.event,'phx_join');assert.ok(j.payload.config.postgres_changes.every(c=>c.filter==='user_id=eq.'+uid));assert.ok(!ws.url.includes('jwt'));
 const emit=m=>ws.onmessage({data:JSON.stringify(m)});emit({topic:j.topic,event:'phx_reply',ref:j.ref,payload:{status:'ok',response:{postgres_changes:j.payload.config.postgres_changes.map((x,i)=>({...x,id:i+1}))}}});assert.equal(rt.connected(),true);
 const flush=()=>{for(const [id,t] of [...jobs])if(t.ms===120){jobs.delete(id);t.fn();}};flush();assert.equal(signals,1);
 const event=record=>({topic:j.topic,event:'postgres_changes',payload:{ids:[1],data:{schema:'public',table:'kr_chat_signal',type:'INSERT',record}}});emit(event({user_id:'foreign'}));flush();assert.equal(signals,1);emit(event({user_id:uid}));emit(event({user_id:uid}));flush();assert.equal(signals,2);rt.stop();assert.equal(rt.connected(),false);assert.equal(ws.closed,true);assert.equal(jobs.size,0);
});
test('voice bridge reads bounded chunks and clears handle',async()=>{const calls=[],data=new Uint8Array(16);const port={call:async(op,args)=>{calls.push(op);if(op==='recordVoice')return {handle:uid,mime:'audio/mp4',size:data.length};if(op==='readMedia')return btoa(String.fromCharCode(...data));return true;}};const blob=await recordVoice(port);assert.equal(blob.type,'audio/mp4');assert.equal(blob.size,16);assert.deepEqual(calls,['recordVoice','readMedia','clearMedia']);});
