import test from 'node:test';
import assert from 'node:assert/strict';
import {createSnapshotStore} from '../src/snapshotStore.ts';
test('concurrent requests are merged and cache expires',async()=>{
 let time=0,count=0;const s=createSnapshotStore(()=>time);s.setOwner('a');
 const load=async()=>++count;
 const [a,b]=await Promise.all([s.fresh('a','feed',load),s.fresh('a','feed',load)]);
 assert.equal(a,1);assert.equal(b,1);assert.equal(count,1);assert.equal(s.read('a','feed'),1);
 time=30001;assert.equal(s.read('a','feed'),undefined);
});
test('clear prevents an older in-flight response from restoring removed records',async()=>{
 const s=createSnapshotStore();s.setOwner('a');let finish;
 const old=s.fresh('a','feed',()=>new Promise(r=>{finish=r;}));
 await Promise.resolve();s.clear('a','feed');
 assert.equal(await s.fresh('a','feed',async()=> 'new'),'new');
 const rejected=assert.rejects(old,/invalidated/);finish('old');await rejected;
 assert.equal(s.read('a','feed'),'new');
});
test('account switch invalidates pending and stored data',async()=>{
 const s=createSnapshotStore();s.setOwner('a');await s.fresh('a','feed',async()=>['private']);
 let finish;const p=s.fresh('a','other',()=>new Promise(r=>{finish=r;}));await Promise.resolve();
 s.setOwner('b');assert.equal(s.read('a','feed'),undefined);assert.equal(s.read('b','feed'),undefined);
 const rejected=assert.rejects(p,/invalidated/);finish('secret');await rejected;
 await assert.rejects(s.fresh('a','feed',async()=>1),/account changed/);
});
test('network failure retains still-valid data and retries',async()=>{
 const s=createSnapshotStore();s.setOwner('a');await s.fresh('a','feed',async()=>1);
 await assert.rejects(s.fresh('a','feed',async()=>{throw Error('network');}));
 assert.equal(s.read('a','feed'),1);assert.equal(await s.fresh('a','feed',async()=>2),2);
});
test('bounded cache evicts least recently used entry',async()=>{
 const s=createSnapshotStore(()=>0,2);s.setOwner('a');
 for(const k of ['x','y'])await s.fresh('a',k,async()=>k);
 s.read('a','x');await s.fresh('a','z',async()=>3);
 assert.equal(s.read('a','y'),undefined);assert.equal(s.read('a','x'),'x');
});
