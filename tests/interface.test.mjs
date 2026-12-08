import test from 'node:test';
import assert from 'node:assert/strict';
import {actionLabel,categoryIndicator} from '../src/interfaceLogic.ts';
test('legacy action decorations are removed once',()=>{for(const [a,b] of [['← Профиль','Профиль'],['← Назад','Назад'],['＋ Создать запись','Создать запись'],['🎙 Записать голосовое','Записать голосовое'],['Далее →','Далее'],['Что нового у тебя?  ＋','Что нового у тебя?']])assert.equal(actionLabel(a),b);});
test('meaningful content and state stay intact',()=>{for(const x of ['✓ Поддержать · 3','+7 123','C++','A → B','👍','← произвольный текст','Цена + 100'])assert.equal(actionLabel(x),x);});
test('chevron only for navigation and check only for selected values',()=>{assert.equal(categoryIndicator(undefined,true),'arrow');assert.equal(categoryIndicator(undefined,false),null);assert.equal(categoryIndicator(false,true),null);assert.equal(categoryIndicator(true,false),'check');});
