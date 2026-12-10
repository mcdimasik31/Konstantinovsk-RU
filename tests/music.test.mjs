import test from 'node:test';
import assert from 'node:assert/strict';
import {audioExtension,validMusicOwner,validTrack,normalizeLibrary,usedMusicIds} from '../src/musicLogic.ts';
import {holdMusic,musicBlocked,pauseMusic,subscribeMusicPause} from '../src/audioFocus.ts';
const id='00000000-0000-0000-0000-000000000001',track={id,name:'Track',extension:'mp3',size:1024};
test('local audio metadata accepts supported extensions and rejects traversal',()=>{assert.equal(audioExtension('song.MP3'),'mp3');assert.equal(audioExtension('x.exe'),null);assert.equal(validMusicOwner('../guest'),false);assert.equal(validTrack(track),true);assert.equal(validTrack({...track,id:'../file'}),false);assert.equal(validTrack({...track,extension:'../mp3'}),false);});
test('library bounds queue and retains playlist references',()=>{const l=normalizeLibrary({tracks:[track,track],index:99,playlists:[{name:'Saved',tracks:[track]}]});assert.equal(l.tracks.length,1);assert.equal(l.index,0);assert.equal(usedMusicIds(l).size,1);assert.equal(normalizeLibrary(null).background,true);});
test('audio focus holds are independent and pause subscribers can unsubscribe',()=>{let calls=0;const unsub=subscribeMusicPause(()=>calls++),a=holdMusic(),b=holdMusic();assert.equal(calls,2);assert.equal(musicBlocked(),true);a();a();assert.equal(musicBlocked(),true);b();assert.equal(musicBlocked(),false);unsub();pauseMusic();assert.equal(calls,2);});

test('released native audio listener cannot interrupt other pause subscribers',()=>{let calls=0;const a=subscribeMusicPause(()=>{throw Error('released');}),b=subscribeMusicPause(()=>calls++);pauseMusic();assert.equal(calls,1);a();b();});
