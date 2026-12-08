import test from 'node:test';
import assert from 'node:assert/strict';
import {isTheme,resolveTheme,initials,darkColors,lightColors} from '../src/designTheme.ts';
test('theme preferences and fallback',()=>{assert.equal(isTheme('dark'),true);assert.equal(isTheme('invalid'),false);assert.equal(resolveTheme('system','light'),lightColors);assert.equal(resolveTheme('system',null),darkColors);assert.equal(resolveTheme('dark','light'),darkColors);assert.equal(resolveTheme('light','dark'),lightColors);});
test('avatar initials and Cyrillic',()=>{assert.equal(initials(' Дмитрий  Цыганов '),'ДЦ');assert.equal(initials('Город'),'Г');assert.equal(initials(''),'К');});
function luminance(hex){const rgb=hex.slice(1).match(/../g).map(x=>parseInt(x,16)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);return rgb[0]*.2126+rgb[1]*.7152+rgb[2]*.0722;}
function ratio(a,b){const x=luminance(a),y=luminance(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05);}
test('readable palette contrast',()=>{for(const c of [darkColors,lightColors])for(const [a,b] of [[c.text,c.bg],[c.text,c.card],[c.muted,c.bg],[c.muted,c.card],[c.inverse,c.accent]])assert.ok(ratio(a,b)>=4.5,a+' on '+b);});
