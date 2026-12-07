import test from 'node:test';
import assert from 'node:assert/strict';
import { initialPosts, toggleLike, toggleSaved, addPost, addComment, filterPosts } from '../src/feed.ts';
test('Реакция переключается без изменения исходных данных',()=>{const p=toggleLike(initialPosts,'welcome');assert.equal(p[0].likes,1);assert.deepEqual(toggleLike(p,'welcome'),initialPosts);});
test('Пустые, слишком длинные и повторные публикации отклоняются',()=>{assert.equal(addPost(initialPosts,'x','  '),initialPosts);assert.equal(addPost(initialPosts,'x','a'.repeat(3001)),initialPosts);assert.equal(addPost(initialPosts,'welcome','тест'),initialPosts);assert.equal(addPost(initialPosts,'x',' тест ')[0].body,'тест');});
test('Поиск и категории',()=>{const p=addPost(initialPosts,'x','Привет, город');assert.equal(filterPosts(p,'Жители','ГОРОД').length,1);assert.equal(filterPosts(p,'Новости','ГОРОД').length,0);assert.equal(filterPosts(toggleSaved(p,'x'),'Сохранённые','').length,1);});
test('Комментарии очищаются от пробелов',()=>{assert.equal(addComment(initialPosts,'welcome','  '),initialPosts);assert.equal(addComment(initialPosts,'welcome',' привет ')[0].comments[0],'привет');});
