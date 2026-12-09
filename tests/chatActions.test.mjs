import test from 'node:test';
import assert from 'node:assert/strict';
import {toggleMessageSelection,batchEligibility} from '../src/chatLogic.ts';
test('selection bounded and toggled',()=>{const ids=Array.from({length:20},(_,i)=>String(i));assert.equal(toggleMessageSelection(ids,'new').length,20);assert.equal(toggleMessageSelection(ids,'0').length,19);});
test('global delete requires all messages to be owned, forwarding text only',()=>{const a={sender_id:'u',kind:'text',body:'hello'};assert.deepEqual(batchEligibility([a],'u'),{deleteAll:true,forward:true});assert.deepEqual(batchEligibility([a,{...a,sender_id:'other',kind:'image'}],'u'),{deleteAll:false,forward:false});});
