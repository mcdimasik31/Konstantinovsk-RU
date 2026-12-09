import test from 'node:test';
import assert from 'node:assert/strict';
import {parseOutbox,eligibleText,expireTexts,retryableTextError,outboxLifetime} from '../src/outboxLogic.ts';
const item={id:'00000000-0000-0000-0000-000000000001',chat:'00000000-0000-0000-0000-000000000002',body:'Hello',reply:null,created:1000};
test('outbox rejects invalid, duplicated or oversized messages',()=>{assert.deepEqual(parseOutbox(JSON.stringify([item])),[item]);for(const input of [[item,item],[{...item,body:' '}],[{...item,body:'a'.repeat(4001)}],[{...item,chat:'not uuid'}]])assert.throws(()=>parseOutbox(JSON.stringify(input)));});
test('queue does not deliver expired, future or failed messages',()=>{assert.equal(eligibleText([item],1001),item);assert.equal(eligibleText([item],1000+outboxLifetime),undefined);assert.equal(expireTexts([item],1000+outboxLifetime)[0].failed,true);assert.equal(eligibleText([item],999),undefined);assert.equal(eligibleText([{...item,failed:true}],1001),undefined);});
test('transient errors retry but permissions and missing migrations stop',()=>{assert.equal(retryableTextError({message:'Network request failed'}),true);assert.equal(retryableTextError({code:'503'}),true);assert.equal(retryableTextError({code:'42501',message:'Forbidden'}),false);assert.equal(retryableTextError({code:'PGRST202',message:'Missing function'}),false);});
