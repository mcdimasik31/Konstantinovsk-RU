import test from 'node:test';
import assert from 'node:assert/strict';
import {parsePoll,validPoll,validPost,mediaKey,validComment,validMediaSize,textParts,maxMediaBytes} from '../src/publicationLogic.ts';
test('poll options are distinct and bounded',()=>{assert.deepEqual(parsePoll('Да\n Нет \n'),['Да','Нет']);assert.equal(validPoll(['да','ДА']),false);assert.equal(validPoll(['1']),false);assert.equal(validPoll(['1','2']),true);});
test('post validation',()=>{assert.equal(validPost(' ','none',[]),false);assert.equal(validPost('','image',[]),true);assert.equal(validPost('','none',['1','2']),true);assert.equal(validPost('','none',[],'source'),true);assert.equal(validPost('','video',[],'source'),false);assert.equal(validPost('x'.repeat(3001),'none',[]),false);});
test('media constraints and keys',()=>{assert.equal(validMediaSize(maxMediaBytes),true);assert.equal(validMediaSize(maxMediaBytes+1),false);assert.equal(validMediaSize(0),false);assert.equal(mediaKey('u','p','video'),'u/p/video.mp4');});
test('comment validation',()=>{assert.equal(validComment('  '),false);assert.equal(validComment('Привет'),true);assert.equal(validComment('x'.repeat(501)),false);});
test('safe inline formatting',()=>assert.deepEqual(textParts('Привет **город**!'),[{text:'Привет ',bold:false},{text:'город',bold:true},{text:'!',bold:false}]));
