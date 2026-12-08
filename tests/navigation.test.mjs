import test from 'node:test';
import assert from 'node:assert/strict';
import {navigationTabs,navGeometry,navPosition} from '../src/navigationLogic.ts';
test('five actual sections',()=>assert.deepEqual(navigationTabs.map(v=>v.name),['Главная','Сервисы','Маркет','Чаты','Профиль']));
test('capsule and touch targets fit standard phones',()=>{for(const width of [250,272,300,340,400,600]){const g=navGeometry(width);assert.ok(g.inactive>=44);assert.ok(Math.abs(g.active+4*g.inactive-width)<.00001);for(let i=0;i<5;i++)assert.ok(navPosition(width,i)+g.active<=width+.00001);}});
test('narrow fallback has equal widths and icons only',()=>{assert.equal(navGeometry(250).compact,true);assert.equal(navGeometry(250).active,50);assert.equal(navGeometry(320).compact,false);});
