import test from 'node:test';
import assert from 'node:assert/strict';
import {contentMediaPaths,validContentEdit} from '../src/profileContentLogic.ts';
const p={id:'p',body:'text',media:'image',media_key:'ignored'};
test('cleanup restricted to selected record and own directory',()=>{assert.deepEqual(contentMediaPaths('u',p),['u/p/image.jpg','u/p/gallery-1.jpg','u/p/gallery-2.jpg','u/p/gallery-3.jpg','u/p/gallery-4.jpg']);assert.deepEqual(contentMediaPaths('u',{...p,media:'video'}),['u/p/video.mp4']);assert.deepEqual(contentMediaPaths('u',{...p,media:'none'}),[]);});
test('text-only post cannot be empty but media caption can',()=>{assert.equal(validContentEdit(p,''),true);assert.equal(validContentEdit({...p,media:'none'},'  '),false);assert.equal(validContentEdit(p,'x'.repeat(3001)),false);});
