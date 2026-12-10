import test from 'node:test';
import assert from 'node:assert/strict';
import {canTarget,canSetRole,validReason,validAnnouncement,adminQuery,adminPageLimit,filterAdminUsers,adminActionLabel} from '../src/adminLogic.ts';
test('role hierarchy',()=>{assert.equal(canTarget('admin','moderator',false),true);assert.equal(canTarget('admin','admin',false),false);assert.equal(canTarget('super_admin','member',true),false);assert.equal(canSetRole('admin','member',false),true);assert.equal(canSetRole('super_admin','admin',false),true);});
test('moderation reason',()=>{assert.equal(validReason('abc'),false);assert.equal(validReason('Test reason'),true);assert.equal(validReason('a'.repeat(501)),false);});
test('system announcement limits',()=>{assert.equal(validAnnouncement('City','Message'),true);assert.equal(validAnnouncement('','Message'),false);assert.equal(validAnnouncement('City','x'.repeat(2001)),false);});

test('admin search normalizes handles only for people',()=>{assert.equal(adminQuery(' @city ',true),'city');assert.equal(adminQuery(' @city '),'@city');assert.equal(adminPageLimit('history'),40);assert.equal(adminPageLimit('users'),30);assert.equal(adminPageLimit('analytics'),0);});
test('admin user filters work only on returned rows',()=>{const a={role:'admin',suspended:false,verified:true},b={role:'member',suspended:true,verified:false};assert.deepEqual(filterAdminUsers([a,b],'staff'),[a]);assert.deepEqual(filterAdminUsers([a,b],'restricted'),[b]);assert.deepEqual(filterAdminUsers([a,b],'verified'),[a]);assert.deepEqual(filterAdminUsers([a,b],'all'),[a,b]);});
test('audit labels preserve unknown server events',()=>{assert.equal(adminActionLabel('suspend'),'Ограничение аккаунта');assert.equal(adminActionLabel('custom'),'custom');});
