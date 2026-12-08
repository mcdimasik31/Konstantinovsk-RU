import test from 'node:test';
import assert from 'node:assert/strict';
import {validCommunity,normalizeSlug,validCommunityPost,canManage,canConfigure,canPublish,communityMediaKey} from '../src/communityLogic.ts';
test('community fields',()=>{assert.equal(normalizeSlug(' CITY_1 '),'city_1');assert.equal(validCommunity('Город','city_1',''),true);assert.equal(validCommunity('Город','город',''),false);assert.equal(validCommunity('X','abc',''),false);});
test('roles and channel publishing',()=>{assert.equal(canPublish('group','member'),true);assert.equal(canPublish('channel','member'),false);assert.equal(canPublish('page','moderator'),true);assert.equal(canManage('member'),false);assert.equal(canConfigure('moderator'),false);assert.equal(canConfigure('admin'),true);});
test('community publication and media key',()=>{assert.equal(validCommunityPost(' '),false);assert.equal(validCommunityPost('Город'),true);assert.equal(validCommunityPost('x'.repeat(3001)),false);assert.equal(communityMediaKey('abc','cover'),'abc/cover.jpg');});
