import test from 'node:test';
import assert from 'node:assert/strict';
import {replySwipe,horizontalIntent,nextHeaderHidden,longText} from '../src/experienceLogic.ts';
test('swipe distinguishes reply from scrolling',()=>{assert.equal(horizontalIntent(30,8),true);assert.equal(horizontalIntent(20,30),false);assert.equal(replySwipe(75,10),true);assert.equal(replySwipe(75,80),false);assert.equal(replySwipe(-80,0),false);assert.equal(replySwipe(30,0),false);});
test('header thresholds prevent small movements from toggling',()=>{assert.equal(nextHeaderHidden(false,20,0),false);assert.equal(nextHeaderHidden(false,50,0),true);assert.equal(nextHeaderHidden(true,40,50),true);assert.equal(nextHeaderHidden(true,20,50),false);assert.equal(nextHeaderHidden(true,0,50),false);});
test('collapse long posts',()=>{assert.equal(longText('Короткий текст'),false);assert.equal(longText('а'.repeat(341)),true);assert.equal(longText('а\n'.repeat(6)+'а'),true);});
