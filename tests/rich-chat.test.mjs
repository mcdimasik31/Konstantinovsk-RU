import test from 'node:test';
import assert from 'node:assert/strict';
import {chatSpans,externalLink,formatSelection} from '../src/richChatLogic.ts';
test('selected text gets bounded formatting',()=>{assert.equal(formatSelection('abc def',0,3,'bold').body,'**abc** def');assert.equal(formatSelection('a'.repeat(4000),0,1,'bold').body.length,4000);});
test('rich text and safe URLs',()=>{assert.deepEqual(chatSpans('**abc** __def__'),[{format:'bold',text:'abc'},{text:' '},{format:'underline',text:'def'}]);assert.equal(externalLink('https://example.com/path')?.host,'example.com');for(const url of ['javascript:alert(1)','file:///data','https://user:pass@example.com','https://example.com/a b'])assert.equal(externalLink(url),null);assert.equal(chatSpans('https://example.com.')[0].url,'https://example.com/');});
