import test from 'node:test';
import assert from 'node:assert/strict';
import {canTarget,canSetRole,validReason,validAnnouncement} from '../src/adminLogic.ts';
test('role hierarchy',()=>{assert.equal(canTarget('admin','moderator',false),true);assert.equal(canTarget('admin','admin',false),false);assert.equal(canTarget('super_admin','member',true),false);assert.equal(canSetRole('admin','member',false),false);assert.equal(canSetRole('super_admin','admin',false),true);});
test('moderation reason',()=>{assert.equal(validReason('abc'),false);assert.equal(validReason('Test reason'),true);assert.equal(validReason('a'.repeat(501)),false);});
test('system announcement limits',()=>{assert.equal(validAnnouncement('City','Message'),true);assert.equal(validAnnouncement('','Message'),false);assert.equal(validAnnouncement('City','x'.repeat(2001)),false);});
