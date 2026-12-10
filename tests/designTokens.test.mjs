import test from 'node:test';
import assert from 'node:assert/strict';
import {ui,rowColumns,sheetMetrics,squirclePath} from '../src/designTokens.ts';
test('button rows adapt to narrow screen and large text',()=>{assert.equal(rowColumns(320,1,3),2);assert.equal(rowColumns(340,1,3),3);assert.equal(rowColumns(320,2,3),1);assert.equal(rowColumns(800,1,2),2);assert.equal(rowColumns(0,1,2),1);assert.ok(ui.buttonHeight>=44);});
test('sheet fits safe viewport and limits tablet width',()=>{assert.deepEqual(sheetMetrics(400,800,24,24),{width:400,maxHeight:740});assert.deepEqual(sheetMetrics(1000,400,24,20),{width:600,maxHeight:344});assert.equal(sheetMetrics(320,20,20,20).maxHeight,0);});
test('squircle stroke stays inside bounds and handles invalid layout',()=>{assert.equal(squirclePath(0,20,18),'');assert.equal(squirclePath(NaN,20,18),'');const path=squirclePath(44,44,22,false,1);assert.ok(path.startsWith('M 22 1 H 22'));assert.ok(!/NaN|Infinity/.test(path));assert.ok(squirclePath(200,100,32,true,1).includes('V 99 H 1'));});
