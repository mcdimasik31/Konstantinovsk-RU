import test from 'node:test';
import assert from 'node:assert/strict';
import {navigationTabs,navGeometry,navCenter,notchPath,selectedIndex} from '../src/navigationLogic.ts';
test('five navigation actions, menu includes city and market',()=>{assert.deepEqual(navigationTabs.map(v=>v.name),['Главная','Чаты','Меню','Друзья','Профиль']);assert.equal(selectedIndex('Маркет'),2);assert.equal(selectedIndex('Чаты'),1);assert.equal(selectedIndex('Сообщества'),2);assert.equal(selectedIndex('Профиль'),4);});
test('notch and circles fit phone widths',()=>{for(const w of [220,250,320,400,600]){const g=navGeometry(w);for(const i of [0,.5,1,2,3,4]){const x=navCenter(w,i);assert.ok(x-g.radius>=0&&x+g.radius<=w);assert.ok(!notchPath(w,i).includes('NaN'));}}});

import {rootBackTarget} from '../src/navigationLogic.ts';
test('back from city subpages and friends follows root hierarchy',()=>{assert.equal(rootBackTarget('Маркет'),'Сервисы');assert.equal(rootBackTarget('Друзья'),'Главная');assert.equal(rootBackTarget('Сервисы',true),'service-root');assert.equal(rootBackTarget('Сервисы'),'Главная');for(const tab of ['Главная','Чаты','Сообщества','Профиль'])assert.equal(rootBackTarget(tab),null);});
