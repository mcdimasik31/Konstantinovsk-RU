import test from 'node:test';
import assert from 'node:assert/strict';
import {createBatchQueue,chatPollDelay,createForegroundPoll,recentPrefetch} from '../src/performanceLogic.ts';
test('concurrent media requests batch by group, deduplicate keys and cap batch size',async()=>{const calls=[];const q=createBatchQueue(async(g,keys)=>{calls.push([g,keys]);return Object.fromEntries(keys.map(k=>[k,g+':'+k]));},1,2,1);const result=await Promise.all([q.enqueue('a','1'),q.enqueue('a','1'),q.enqueue('a','2'),q.enqueue('a','3'),q.enqueue('b','1')]);assert.deepEqual(result,['a:1','a:1','a:2','a:3','b:1']);assert.deepEqual(calls,[['a',['1','2']],['a',['3']],['b',['1']]]);});
test('account invalidation cancels queued batches',async()=>{let calls=0;const q=createBatchQueue(async()=>{calls++;return {}},20);const p=q.enqueue('old','private');q.clear();assert.equal(await p,'');assert.equal(calls,0);});
test('healthy realtime reduces fallback polling',()=>{assert.equal(chatPollDelay(true,true),12000);assert.equal(chatPollDelay(true,false),30000);assert.ok(chatPollDelay(false,true)<chatPollDelay(true,true));});
test('background pause stops timers',async()=>{let n=0;const p=createForegroundPoll(()=>n++,()=>10,()=>true);p.resume();p.pause();await new Promise(r=>setTimeout(r,25));assert.equal(n,0);});
test('image prefetch is deduplicated and bounded',()=>{const seen=new Map();assert.deepEqual(recentPrefetch(['a','a','b'],seen,0,10,2),['a','b']);assert.deepEqual(recentPrefetch(['a','c'],seen,1,10,2),['c']);assert.equal(seen.size,2);assert.deepEqual(recentPrefetch(['b'],seen,12,10,2),['b']);});
