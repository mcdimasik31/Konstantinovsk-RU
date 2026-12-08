import test from 'node:test';
import assert from 'node:assert/strict';
import {badgeForRole,canPublishHome,parseShare,shareUrl,normalizeHandle,validReviewReason} from '../src/governanceLogic.ts';
import {canSetRole} from '../src/adminLogic.ts';
test('staff badges and posting',()=>{assert.equal(canPublishHome('member'),false);assert.equal(canPublishHome('moderator'),true);assert.equal(badgeForRole('super_admin'),'blue');assert.equal(badgeForRole('moderator'),'yellow');});
test('role protection and peer role changes',()=>{assert.equal(canSetRole('admin','admin',false),true);assert.equal(canSetRole('admin','super_admin',false),false);assert.equal(canSetRole('admin','admin',true),false);assert.equal(canSetRole('moderator','member',false),false);});
test('strict link parsing',()=>{const id='12345678-1234-1234-1234-123456789abc';assert.equal(parseShare(shareUrl(id)),id);assert.equal(parseShare('konstantinovsk://share/'+id),id);assert.equal(parseShare('https://konstantinovsk.ru.evil.example/'+id),null);assert.equal(parseShare('https://konstantinovsk.ru/'+id+'?x=1'),null);});
test('handles and review reasons',()=>{assert.equal(normalizeHandle(' @Example_1 '),'example_1');assert.equal(validReviewReason('нет'),false);assert.equal(validReviewReason('Недостаточно данных'),true);});
