import test from 'node:test';
import assert from 'node:assert/strict';
import {createBatchQueue,chatPollDelay,createForegroundPoll,recentPrefetch,feedPollDelay,createPrefetchBudget} from '../src/performanceLogic.ts';
test('concurrent media requests batch by group, deduplicate keys and cap batch size',async()=>{const calls=[];const q=createBatchQueue(async(g,keys)=>{calls.push([g,keys]);return Object.fromEntries(keys.map(k=>[k,g+':'+k]));},1,2,1);const result=await Promise.all([q.enqueue('a','1'),q.enqueue('a','1'),q.enqueue('a','2'),q.enqueue('a','3'),q.enqueue('b','1')]);assert.deepEqual(result,['a:1','a:1','a:2','a:3','b:1']);assert.deepEqual(calls,[['a',['1','2']],['a',['3']],['b',['1']]]);});
test('account invalidation cancels queued batches',async()=>{let calls=0;const q=createBatchQueue(async()=>{calls++;return {}},20);const p=q.enqueue('old','private');q.clear();assert.equal(await p,'');assert.equal(calls,0);});
test('healthy realtime reduces fallback polling',()=>{assert.equal(chatPollDelay(true,true),12000);assert.equal(chatPollDelay(true,false),30000);assert.ok(chatPollDelay(false,true)<chatPollDelay(true,true));});
test('background pause stops timers',async()=>{let n=0;const p=createForegroundPoll(()=>n++,()=>10,()=>true);p.resume();p.pause();await new Promise(r=>setTimeout(r,25));assert.equal(n,0);});
test('image prefetch is deduplicated and bounded',()=>{const seen=new Map();assert.deepEqual(recentPrefetch(['a','a','b'],seen,0,10,2),['a','b']);assert.deepEqual(recentPrefetch(['a','c'],seen,1,10,2),['c']);assert.equal(seen.size,2);assert.deepEqual(recentPrefetch(['b'],seen,12,10,2),['b']);});

test('clear settles active requests immediately and does not return old account data',async()=>{let start,finish;const started=new Promise(r=>{start=r;});const q=createBatchQueue(async()=>{start();return new Promise(r=>{finish=r;});},1,100,1);const p=q.enqueue('old','private');await started;q.clear();assert.equal(await p,'');finish({private:'old-secret'});});
test('prefetch budget bounds concurrent decoders and releases only once',()=>{const b=createPrefetchBudget(2),a=b.tryAcquire(),c=b.tryAcquire();assert.ok(a&&c);assert.equal(b.tryAcquire(),null);a();a();const d=b.tryAcquire();assert.ok(d);assert.equal(b.tryAcquire(),null);c();d();});
test('feed fallback is slower when realtime is connected',()=>{assert.equal(feedPollDelay(true),60000);assert.equal(feedPollDelay(false),20000);});

import {createRefreshHub,signedCacheDeadline} from '../src/performanceLogic.ts';
test('shared refresh hub suspends subscribers and refreshes on resume',()=>{let a=0,b=0;const hub=createRefreshHub();const offA=hub.subscribe(()=>a++,45000),offB=hub.subscribe(()=>b++,45000);assert.equal(a,0);hub.setEnabled(true);assert.deepEqual([a,b],[1,1]);hub.setEnabled(true);assert.deepEqual([a,b],[1,1]);hub.setEnabled(false);offA();hub.setEnabled(true);assert.deepEqual([a,b],[1,2]);offB();assert.equal(hub.size(),0);hub.setEnabled(false);});
test('signed links never gain lifetime from a slow request',()=>{assert.equal(signedCacheDeadline(0,1000),36000);assert.equal(signedCacheDeadline(0,40000),50000);assert.ok(signedCacheDeadline(0,55000)<55000);});
