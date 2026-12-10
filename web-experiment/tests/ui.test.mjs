import {test} from 'node:test';
import assert from 'node:assert/strict';
import {TABS,activeTab,notchPath,draftKey,editDraft} from '../site/ui.mjs';
test('five tabs and nested route highlighting',()=>{assert.equal(TABS.length,5);assert.equal(activeTab('chat'),'chats');assert.equal(activeTab('community'),'menu');assert.equal(activeTab('market'),'menu');assert.equal(activeTab('settings'),'profile');assert.equal(activeTab('search'),null);});
test('notch fits narrow and wide layouts',()=>{for(const w of [180,280,360,500,760])for(let i=0;i<5;i++){const p=notchPath(i,w);assert.ok(!/NaN|Infinity|undefined/.test(p));assert.ok(p.includes('H'+(w-14)));assert.ok(p.endsWith('V80 H0 Z'));}assert.notEqual(notchPath(0),notchPath(4));});
test('separate drafts preserve text and remove cleared drafts',()=>{const m=new Map(),a=draftKey('community','post','1'),b=draftKey('profile','post','1');assert.notEqual(a,b);editDraft(m,a,' a ');editDraft(m,b,'b');assert.equal(m.get(a),' a ');assert.equal(m.get(b),'b');editDraft(m,a,' ');assert.equal(m.has(a),false);assert.equal(m.get(b),'b');});
