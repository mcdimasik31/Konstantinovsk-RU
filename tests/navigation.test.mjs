import test from 'node:test';
import assert from 'node:assert/strict';
import {navigationTabs,navGeometry,navCenter,notchPath,selectedIndex} from '../src/navigationLogic.ts';
test('six navigation actions, menu includes city and market',()=>{assert.deepEqual(navigationTabs.map(v=>v.name),['Главная','Чаты','Меню','Друзья','Сообщества','Профиль']);assert.equal(selectedIndex('Маркет'),2);assert.equal(selectedIndex('Чаты'),1);});
test('notch and circles fit phone widths',()=>{for(const w of [220,250,320,400,600]){const g=navGeometry(w);for(const i of [0,.5,1,2,3,4,5]){const x=navCenter(w,i);assert.ok(x-g.radius>=0&&x+g.radius<=w);assert.ok(!notchPath(w,i).includes('NaN'));}}});
