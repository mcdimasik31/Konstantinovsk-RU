import test from 'node:test';import assert from 'node:assert/strict';import {requestFor,missingIndices} from '../src/publicationRetryLogic.ts';
test('identical retry preserves operation id, changed payload creates another',()=>{let i=0;const make=()=>String(++i);const a=requestFor(null,'a',make);assert.equal(requestFor(a,'a',make),a);assert.notEqual(requestFor(a,'b',make).id,a.id);assert.equal(i,2);});
test('resume preserves original asset indices',()=>assert.deepEqual(missingIndices(['a','b','c'],['c','a']),[{key:'a',index:0},{key:'c',index:2}]));
