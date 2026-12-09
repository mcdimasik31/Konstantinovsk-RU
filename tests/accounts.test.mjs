import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeEmail,validEmail,validPassword,normalizeUsername,validUsername,validCode,validProfile } from '../src/accountValidation.ts';
test('email normalization',()=>assert.equal(normalizeEmail(' USER@EXAMPLE.COM '),'user@example.com'));
test('email validation',()=>{assert.equal(validEmail('a@example.com'),true);assert.equal(validEmail('a@'),false);assert.equal(validEmail('a b@example.com'),false);});
test('password limits',()=>{assert.equal(validPassword('abcdefghij'),true);assert.equal(validPassword('123456789'),false);assert.equal(validPassword('a'.repeat(129)),false);});
test('unique handle format',()=>{assert.equal(normalizeUsername(' User_01 '),'user_01');assert.equal(validUsername('user_01'),true);assert.equal(validUsername('пользователь'),false);assert.equal(validUsername('ab'),false);});
test('email codes',()=>{assert.equal(validCode('123456'),true);assert.equal(validCode('00000000'),true);assert.equal(validCode('abc123'),false);});
test('profile validation',()=>{assert.equal(validProfile('Тест','test_01','Описание'),true);assert.equal(validProfile('','test_01',''),false);assert.equal(validProfile('Тест','test_01','a'.repeat(501)),false);});

test('profile description allows 500 characters',()=>{assert.equal(validProfile('Name','valid_user','a'.repeat(500)),true);assert.equal(validProfile('Name','valid_user','a'.repeat(501)),false);});
