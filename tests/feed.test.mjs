import test from 'node:test';
import assert from 'node:assert/strict';
import { initialPosts, toggleLike, toggleSaved, addPost, addComment, filterPosts, mergeFeedPages, normalizeFeedQuery, feedRefreshOffsets, feedEmptyMessage } from '../src/feed.ts';
test('Реакция переключается без изменения исходных данных',()=>{const p=toggleLike(initialPosts,'welcome');assert.equal(p[0].likes,1);assert.deepEqual(toggleLike(p,'welcome'),initialPosts);});
test('Пустые, слишком длинные и повторные публикации отклоняются',()=>{assert.equal(addPost(initialPosts,'x','  '),initialPosts);assert.equal(addPost(initialPosts,'x','a'.repeat(3001)),initialPosts);assert.equal(addPost(initialPosts,'welcome','тест'),initialPosts);assert.equal(addPost(initialPosts,'x',' тест ')[0].body,'тест');});
test('Поиск и категории',()=>{const p=addPost(initialPosts,'x','Привет, город');assert.equal(filterPosts(p,'Жители','ГОРОД').length,1);assert.equal(filterPosts(p,'Новости','ГОРОД').length,0);assert.equal(filterPosts(toggleSaved(p,'x'),'Сохранённые','').length,1);});
test('Комментарии очищаются от пробелов',()=>{assert.equal(addComment(initialPosts,'welcome','  '),initialPosts);assert.equal(addComment(initialPosts,'welcome',' привет ')[0].comments[0],'привет');});

test('feed pagination preserves server order and updates duplicate records',()=>{assert.deepEqual(mergeFeedPages([{id:'pin',n:1},{id:'a',n:2}],[{id:'a',n:3},{id:'b',n:4}]),[{id:'pin',n:1},{id:'a',n:3},{id:'b',n:4}]);});
test('background refresh validates every loaded page within a bounded budget',()=>{assert.deepEqual(feedRefreshOffsets(0),[0]);assert.deepEqual(feedRefreshOffsets(40),[0,20,40]);assert.deepEqual(feedRefreshOffsets(80),[0,20,40,60,80]);assert.deepEqual(feedRefreshOffsets(100),[]);assert.deepEqual(feedRefreshOffsets(-20),[]);});
test('feed query accepts @handles and empty state distinguishes personal content',()=>{assert.equal(normalizeFeedQuery(' @ivan '),'ivan');assert.equal(normalizeFeedQuery(' город '),'город');assert.equal(feedEmptyMessage('mine',false).description,'Личные записи доступны в вашем профиле.');assert.equal(feedEmptyMessage('saved',true).title,'Ничего не найдено');});
