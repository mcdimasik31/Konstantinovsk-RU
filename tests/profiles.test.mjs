import test from 'node:test';
import assert from 'node:assert/strict';
import {validSearch,validStatus,validVerification,mediaPath,friendAction,mergeConnections,filterConnections} from '../src/profileLogic.ts';
test('search rejects empty or one-character handles',()=>{for(const x of ['','@','@@','a','@a','  '])assert.equal(validSearch(x),false);assert.equal(validSearch('@ab'),true);assert.equal(validSearch('Дмитрий'),true);});
test('status and verification limits',()=>{assert.equal(validStatus('a'.repeat(100)),true);assert.equal(validStatus('a'.repeat(101)),false);assert.equal(validVerification('a'.repeat(9)),false);assert.equal(validVerification('a'.repeat(10)),true);assert.equal(validVerification('a'.repeat(501)),false);});
test('fixed private media keys',()=>{assert.equal(mediaPath('user-id','avatar'),'user-id/avatar.jpg');assert.equal(mediaPath('user-id','cover'),'user-id/cover.jpg');});
test('friendship state actions',()=>{assert.equal(friendAction('none').operation,'request_friend');assert.equal(friendAction('incoming').operation,'accept_friend');assert.equal(friendAction('outgoing').operation,'remove_friend');assert.equal(friendAction('friend').operation,'remove_friend');});

const first={id:'a',display_name:'Иван Петров',username:'ivan',avatar:false};
const second={id:'b',display_name:'Анна Иванова',username:'anna',avatar:false};
test('connection pagination deduplicates ids, updates records and preserves order',()=>{assert.deepEqual(mergeConnections([first],[{...first,avatar:true},second]),[{...first,avatar:true},second]);});
test('connection search supports names, handles and clear',()=>{assert.deepEqual(filterConnections([first,second],' @IVAN '),[first]);assert.deepEqual(filterConnections([first,second],'анна'),[second]);assert.deepEqual(filterConnections([first,second],' '),[first,second]);assert.deepEqual(filterConnections([first,second],'нет'),[]);});
