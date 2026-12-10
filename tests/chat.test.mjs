import test from 'node:test';
import assert from 'node:assert/strict';
import {validMessage,validGroupTitle,validChatBytes,chatMediaKey,chatMime,mergeMessages,maxChatBytes,isPdf,mergeChatExtras,typingLabel,canSignalTyping} from '../src/chatLogic.ts';
test('message limits',()=>{assert.equal(validMessage(' ','text'),false);assert.equal(validMessage('','voice'),true);assert.equal(validMessage('x'.repeat(4001),'text'),false);});
test('group title limits',()=>{assert.equal(validGroupTitle(' a '),false);assert.equal(validGroupTitle('Город'),true);assert.equal(validGroupTitle('x'.repeat(71)),false);});
test('media keys and byte limits',()=>{assert.equal(chatMediaKey('u','m','voice'),'u/m/voice.m4a');assert.equal(chatMime('voice'),'audio/mp4');assert.equal(validChatBytes(maxChatBytes+1),false);assert.equal(validChatBytes(maxChatBytes),true);});
test('message merge replaces duplicates and sorts',()=>assert.deepEqual(mergeMessages([{id:'b',seq:2,body:'old'},{id:'a',seq:1,body:'a'}],[{id:'b',seq:2,body:'new'}]),[{id:'a',seq:1,body:'a'},{id:'b',seq:2,body:'new'}]));

test('PDF attachments have a fixed storage key and signature',()=>{assert.equal(chatMediaKey('u','m','document'),'u/m/document.pdf');assert.equal(chatMime('document'),'application/pdf');assert.equal(isPdf(new TextEncoder().encode('%PDF-1.7').buffer),true);assert.equal(isPdf(new TextEncoder().encode('not a PDF').buffer),false);assert.equal(isPdf(new ArrayBuffer(0)),false);});

test('typing throttles per chat, accepts switching and rejects blank text',()=>{assert.equal(canSignalTyping({chat:'a',at:1000},'a','hi',3999),false);assert.equal(canSignalTyping({chat:'a',at:1000},'a','hi',4000),true);assert.equal(canSignalTyping({chat:'a',at:1000},'b','hi',1001),true);assert.equal(canSignalTyping(null,'a',' ',1000),false);});
test('typing caption uses singular and plural',()=>{assert.equal(typingLabel([]),'');assert.equal(typingLabel(['Иван']),'Иван печатает…');assert.equal(typingLabel(['Иван','Анна']),'Иван и Анна печатают…');assert.equal(typingLabel(['Иван','Анна','Олег']),'Иван, Анна и ещё 1 печатают…');});
test('refresh preserves reactions on older visible messages and removes stale ones',()=>{assert.deepEqual(mergeChatExtras([{mid:'old',emoji:'like'},{mid:'gone',emoji:'fire'},{mid:'new',emoji:'like'}],[{mid:'new',emoji:'love'}],['new'],['old','new']),[{mid:'old',emoji:'like'},{mid:'new',emoji:'love'}]);});
