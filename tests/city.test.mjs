import test from 'node:test';
import assert from 'node:assert/strict';
import {parsePrice,validDate,validDraft,cityMediaKey,categories} from '../src/cityLogic.ts';
test('city prices',()=>{assert.equal(parsePrice(''),null);assert.equal(parsePrice('15,50'),15.5);assert.equal(parsePrice('0'),0);for(const v of ['-1','1e2','100000001','1.123','NaN'])assert.ok(Number.isNaN(parsePrice(v)));});
test('calendar dates',()=>{assert.equal(validDate('2028-02-29'),true);assert.equal(validDate('2026-02-29'),false);assert.equal(validDate('2026-13-01'),false);});
test('category-specific validation',()=>{const d={title:'Тест',description:'Описание',subtype:'sell',price:'12',address:'',date:'',contact:''};assert.equal(validDraft('market',d),true);assert.equal(validDraft('jobs',d),false);assert.equal(validDraft('events',{...d,subtype:'event',date:'2026-12-10'}),true);assert.equal(validDraft('events',{...d,subtype:'event'}),false);assert.equal(Object.keys(categories).length,8);assert.equal(cityMediaKey('u','e'),'u/e/image.jpg');});

import {marketPriceRange} from '../src/cityLogic.ts';
test('market range validates price bounds',()=>{assert.deepEqual(marketPriceRange('0','12,5'),{min:0,max:12.5});assert.equal(marketPriceRange('100','50'),null);assert.equal(marketPriceRange('-1',''),null);assert.deepEqual(marketPriceRange('',''),{min:null,max:null});});
