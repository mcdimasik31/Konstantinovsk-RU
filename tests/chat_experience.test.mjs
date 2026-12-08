import test from 'node:test';
import assert from 'node:assert/strict';
import {chatAwayFromLatest,canDeleteForAll} from '../src/chatLogic.ts';
test('latest button appears after scrolling',()=>{assert.equal(chatAwayFromLatest(0),false);assert.equal(chatAwayFromLatest(101),true);assert.equal(chatAwayFromLatest(NaN),false);});
test('global deletion only for author',()=>{assert.equal(canDeleteForAll('a','a'),true);assert.equal(canDeleteForAll('a','b'),false);});
