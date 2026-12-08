import test from 'node:test';
import assert from 'node:assert/strict';
import {scheduledDate,validLimit} from '../src/controlLogic.ts';
test('Moscow schedule dates',()=>{assert.equal(scheduledDate('2026-12-09 18:00'),'2026-12-09T15:00:00.000Z');assert.equal(scheduledDate('2026-02-30 18:00'),null);assert.equal(scheduledDate('2026-12-09 24:00'),null);assert.equal(scheduledDate('2026-12-09'),null);});
test('bounded moderation settings',()=>{assert.equal(validLimit('60',5,60),true);assert.equal(validLimit('61',5,60),false);assert.equal(validLimit('5.5',5,60),false);});
