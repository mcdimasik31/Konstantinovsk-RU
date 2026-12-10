import test from 'node:test';
import assert from 'node:assert/strict';
import {storyProgress,storyIsLive,storyGroups,nextTrack} from '../src/storyPlaybackLogic.ts';
test('story progress and expiry are bounded',()=>{assert.equal(storyProgress(3000,6000),.5);assert.equal(storyProgress(9000,6000),1);assert.equal(storyProgress(1,0),0);assert.equal(storyIsLive('2026-12-11T00:00:00Z',Date.parse('2026-12-11T00:00:00Z')),false);assert.equal(storyIsLive('bad',0),false);});
test('story circles prefer unseen and separate communities from author',()=>{const a={author_id:'a',seen:true},b={author_id:'a',seen:false},c={author_id:'a',community_id:'c',seen:true};assert.deepEqual(storyGroups([a,c,b]),[b,c]);});
test('queue advances or ends without replaying the final track',()=>{assert.equal(nextTrack(0,2),1);assert.equal(nextTrack(1,2),null);assert.equal(nextTrack(1,2,true),0);assert.equal(nextTrack(0,0),null);});
