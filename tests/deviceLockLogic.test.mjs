import test from 'node:test';import assert from 'node:assert/strict';import {lockDelay,shouldRelock} from '../src/deviceLockLogic.ts';
test('immediate lock by default and invalid settings fail safely',()=>{assert.equal(lockDelay(null),0);assert.equal(lockDelay('60'),60);assert.equal(lockDelay('99999'),0);assert.equal(shouldRelock(0,100,100),true);});
test('timeout, clock rollback and active state',()=>{assert.equal(shouldRelock(30,100,30099),false);assert.equal(shouldRelock(30,100,30100),true);assert.equal(shouldRelock(300,100,99),true);assert.equal(shouldRelock(0,null,100),false);});
