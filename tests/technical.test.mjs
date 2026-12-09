import test from 'node:test';
import assert from 'node:assert/strict';
import {badgeCount,newerVersion,trustedDistributionLink,trustedApkLink,isNetworkError,stableSnapshot} from '../src/technicalLogic.ts';
test('notice badges',()=>{assert.equal(badgeCount(0),'');assert.equal(badgeCount(7),'7');assert.equal(badgeCount(100),'99+');});
test('version ordering',()=>{assert.equal(newerVersion('1.0.0'),true);assert.equal(newerVersion('0.9.29'),true);assert.equal(newerVersion('0.9.28'),false);assert.equal(newerVersion('0.8.9'),false);assert.equal(newerVersion('1.0.0-rc'),false);});
test('distribution links restricted',()=>{assert.equal(trustedDistributionLink('https://max.ru/example'),true);assert.equal(trustedDistributionLink('https://github.com/mcdimasik31/Konstantinovsk-RU/releases'),true);for(const v of ['https://max.ru.evil.org/a','https://max.ru@evil.org/a','http://max.ru/a','javascript:alert(1)','https://github.com/other/repo/releases'])assert.equal(trustedDistributionLink(v),false);});
test('network failures separate from access failures',()=>{assert.equal(isNetworkError({message:'Network request failed'}),true);assert.equal(isNetworkError({code:'42501',message:'Permission denied'}),false);});

test('unchanged RPC snapshots keep their reference',()=>{const old=[{id:'a',body:'hello'}];assert.equal(stableSnapshot(old,[{id:'a',body:'hello'}]),old);const next=[{id:'a',body:'edited'}];assert.equal(stableSnapshot(old,next),next);const removed=[];assert.equal(stableSnapshot(old,removed),removed);});

test('direct APK links are restricted to official releases',()=>{assert.equal(trustedApkLink('https://github.com/mcdimasik31/Konstantinovsk-RU/releases/download/v1.0.0/app.apk'),true);for(const v of ['https://github.com/other/repo/releases/download/v1/app.apk','https://github.com/mcdimasik31/Konstantinovsk-RU/releases','https://max.ru/example','https://github.com/mcdimasik31/Konstantinovsk-RU/releases/download/v1/app.zip'])assert.equal(trustedApkLink(v),false);});
