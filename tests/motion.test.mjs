import test from 'node:test';
import assert from 'node:assert/strict';
import {motion,audioLevel,shiftWave} from '../src/motionLogic.ts';
test('metering is bounded and silence is not fake activity',()=>{assert.equal(audioLevel(undefined),0);assert.equal(audioLevel(NaN),0);assert.equal(audioLevel(-60),0);assert.equal(audioLevel(-30),.5);assert.equal(audioLevel(5),1);assert.deepEqual(shiftWave([0,.1,.2],-30),[.1,.2,.5]);});
test('motion stays short and spring does not overshoot navigation',()=>{assert.ok(motion.normal<=250);assert.equal(motion.spring.overshootClamping,true);assert.ok(motion.press<1);});
