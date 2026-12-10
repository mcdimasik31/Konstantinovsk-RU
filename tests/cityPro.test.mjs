import test from 'node:test';
import assert from 'node:assert/strict';
import {monthKey,monthDays,reminderTime,coordinates,plotPoints,galleryKey,distanceKm,calendarHtml,searchTerm,searchKey,rankSearchHits,searchHitLabel} from '../src/cityProLogic.ts';
test('calendar and rollover',()=>{assert.equal(monthKey(2026,12),'2027-01-01');assert.equal(monthDays('2028-02-01').filter(Boolean).length,29);assert.equal(monthDays('2026-12-01')[0],null);});
test('reminder uses fixed Moscow offset',()=>{assert.equal(new Date(reminderTime('2026-12-09')).toISOString(),'2026-12-08T15:00:00.000Z');assert.ok(Number.isNaN(reminderTime('2026-02-30')));});
test('coordinates validate and plot stays bounded',()=>{assert.deepEqual(coordinates('',''),[null,null]);assert.equal(coordinates('','12'),null);assert.equal(coordinates('NaN','42'),null);assert.deepEqual(coordinates('47,5','41.1'),[47.5,41.1]);for(const p of plotPoints([{latitude:47,longitude:41},{latitude:48,longitude:42}]))assert.ok(p.x>=8&&p.x<=92&&p.y>=8&&p.y<=92);assert.equal(galleryKey('a','b',3),'a/b/gallery-3.jpg');});

test('nearby distance is symmetric and zero for the same point',()=>{const a={latitude:47.58,longitude:41.09},b={latitude:47.59,longitude:41.09};assert.equal(distanceKm(a,a),0);assert.ok(Math.abs(distanceKm(a,b)-1.112)<.01);assert.ok(Math.abs(distanceKm(a,b)-distanceKm(b,a))<1e-8);});

test('calendar export escapes HTML and excludes attendance data',()=>{const html=calendarHtml('2026-12-01',[{title:'<script>alert(1)</script>',event_date:'2026-12-09',address:'A & B',going:true}]);assert.ok(html.includes('&lt;script&gt;'));assert.ok(html.includes('A &amp; B'));assert.ok(!html.includes('<script>'));assert.ok(!html.includes('going'));});

test('global search rejects short handles and preserves meaningful queries',()=>{assert.equal(searchTerm('@a'),'');assert.equal(searchTerm('@@'),'');assert.equal(searchTerm(' @ivan '),'@ivan');assert.equal(searchKey(' город ','post'),searchKey('город','post'));assert.notEqual(searchKey('город','post'),searchKey('город','profile'));});
test('global search ranks exact and prefix matches and deduplicates by kind and id',()=>{const row=(id,kind,title,subtitle='')=>({id,kind,title,subtitle,category:''});const a=row('1','post','Новости Иван'),b=row('2','profile','Иван','@ivan'),c=row('3','community','Ивановский клуб'),d=row('1','profile','Другой');assert.deepEqual(rankSearchHits([a,c,b,d,a],'Иван'),[b,c,a,d]);assert.deepEqual(rankSearchHits([a,b],'@ivan'),[b,a]);});
test('global search labels community and city subtypes',()=>{assert.equal(searchHitLabel({id:'1',kind:'community',title:'',subtitle:'',category:'channel'}),'Канал');assert.equal(searchHitLabel({id:'2',kind:'city',title:'',subtitle:'',category:'market'}),'Объявление');});
