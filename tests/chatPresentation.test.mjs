import test from 'node:test';
import assert from 'node:assert/strict';
import {visibleOutgoing,acknowledgeAccepted,chatSnapshotKey} from '../src/chatPresentation.ts';
const p={id:'request',chat:'a',body:'Hello',reply:null,created:10};
const a={...p,messageId:'server',acceptedAt:20};
test('accepted message bridges queue and confirmed history without duplicates',()=>{
 assert.deepEqual(visibleOutgoing([p],[a],'a',new Set(),25),[a]);
 assert.deepEqual(visibleOutgoing([],[a],'a',new Set(['server']),25),[]);
 assert.deepEqual(visibleOutgoing([p],[a],'a',new Set(['server']),25),[]);
 assert.deepEqual(visibleOutgoing([],[a],'b',new Set(),25),[]);
 assert.deepEqual(visibleOutgoing([],[a],'a',new Set(),30021),[]);
});
test('response begun before acknowledgement cannot discard new delivery',()=>{
 assert.deepEqual(acknowledgeAccepted([a],'a',new Set(),19),[a]);
 assert.deepEqual(acknowledgeAccepted([a],'a',new Set(['server']),19),[]);
 assert.deepEqual(acknowledgeAccepted([a],'a',new Set(),21),[]);
 assert.deepEqual(acknowledgeAccepted([a],'b',new Set(),21),[a]);
});
test('history cache keys separated by dialog',()=>assert.notEqual(chatSnapshotKey('a'),chatSnapshotKey('b')));
