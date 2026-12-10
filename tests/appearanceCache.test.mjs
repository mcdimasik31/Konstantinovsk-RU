import test from 'node:test';
import assert from 'node:assert/strict';
import {cleanAppearance,readAppearance} from '../src/appearanceCacheLogic.ts';
const id='00000000-0000-0000-0000-000000000001',row={id,background:'forest',data_saver:true};
test('appearance cache strips message and permission data',()=>assert.deepEqual(cleanAppearance([{...row,body:'private',muted:true,media_key:'secret'}, {...row,id:'invalid'}]),[row]));
test('appearance cache rejects wrong account and stale or future timestamps',()=>{const raw=JSON.stringify({uid:'a',saved:100,rows:[row]});assert.deepEqual(readAppearance(raw,'a',200),[row]);assert.deepEqual(readAppearance(raw,'b',200),[]);assert.deepEqual(readAppearance(raw,'a',86400101),[]);assert.deepEqual(readAppearance(raw,'a',99),[]);});
