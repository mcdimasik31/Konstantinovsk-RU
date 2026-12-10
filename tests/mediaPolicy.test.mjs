import test from 'node:test';
import assert from 'node:assert/strict';
import {autoMediaAllowed,staleTemporaryFile,validMediaMode,validLinkLimit,trimMap} from '../src/mediaPolicyLogic.ts';
test('automatic content loading obeys connection and preference',()=>{assert.equal(autoMediaAllowed('auto',false,'cellular'),true);assert.equal(autoMediaAllowed('wifi',false,'cellular'),false);assert.equal(autoMediaAllowed('wifi',false,'wifi'),true);assert.equal(autoMediaAllowed('manual',false,'wifi'),false);assert.equal(autoMediaAllowed('auto',true,'wifi'),false);assert.equal(autoMediaAllowed('auto',false,'wifi',false),false);assert.equal(validMediaMode('unknown'),false);});
test('cleanup restricted to stale app-owned temporary files',()=>{const now=100000000;assert.equal(staleTemporaryFile('kr-export-123.json',1,now),true);assert.equal(staleTemporaryFile('kr-export-123.json',now-1000,now),false);assert.equal(staleTemporaryFile('auth.db',1,now),false);assert.equal(staleTemporaryFile('kr-export-123.json',null,now),false);assert.equal(staleTemporaryFile('forward-00000000-0000-0000-0000-000000000001-123',1,now),true);});

test('link cache trim retains most recent entries',()=>{const m=new Map([['a',1],['b',2],['c',3]]);trimMap(m,2);assert.deepEqual([...m.keys()],['b','c']);assert.equal(validLinkLimit(60),true);assert.equal(validLinkLimit(0),false);});

test('stale update APK cleanup never targets arbitrary APKs',()=>{const now=100000000;assert.equal(staleTemporaryFile('konsta-update-0.9.48.apk',1,now),true);assert.equal(staleTemporaryFile('konsta-update-0.9.48.apk',now-10,now),false);assert.equal(staleTemporaryFile('other.apk',1,now),false);});
