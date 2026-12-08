import test from 'node:test';
import assert from 'node:assert/strict';
import {validMessage,validGroupTitle,validChatBytes,chatMediaKey,chatMime,mergeMessages,maxChatBytes,isPdf} from '../src/chatLogic.ts';
test('message limits',()=>{assert.equal(validMessage(' ','text'),false);assert.equal(validMessage('','voice'),true);assert.equal(validMessage('x'.repeat(4001),'text'),false);});
test('group title limits',()=>{assert.equal(validGroupTitle(' a '),false);assert.equal(validGroupTitle('Город'),true);assert.equal(validGroupTitle('x'.repeat(71)),false);});
test('media keys and byte limits',()=>{assert.equal(chatMediaKey('u','m','voice'),'u/m/voice.m4a');assert.equal(chatMime('voice'),'audio/mp4');assert.equal(validChatBytes(maxChatBytes+1),false);assert.equal(validChatBytes(maxChatBytes),true);});
test('message merge replaces duplicates and sorts',()=>assert.deepEqual(mergeMessages([{id:'b',seq:2,body:'old'},{id:'a',seq:1,body:'a'}],[{id:'b',seq:2,body:'new'}]),[{id:'a',seq:1,body:'a'},{id:'b',seq:2,body:'new'}]));

test('PDF attachments have a fixed storage key and signature',()=>{assert.equal(chatMediaKey('u','m','document'),'u/m/document.pdf');assert.equal(chatMime('document'),'application/pdf');assert.equal(isPdf(new TextEncoder().encode('%PDF-1.7').buffer),true);assert.equal(isPdf(new TextEncoder().encode('not a PDF').buffer),false);assert.equal(isPdf(new ArrayBuffer(0)),false);});
