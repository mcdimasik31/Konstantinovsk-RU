import test from 'node:test';
import assert from 'node:assert/strict';
import {explainAuth} from '../src/authErrors.ts';
test('SMTP errors do not look like network errors',()=>{const v=explainAuth({status:500,code:'unexpected_failure',message:'Error sending confirmation email'});assert.match(v,/SMTP/);assert.match(v,/HTTP 500/);assert.match(v,/unexpected_failure/);});
test('auth server and database errors are distinct',()=>{assert.match(explainAuth({status:500,code:'unexpected_failure',message:'Database error saving new user'}),/сохранить аккаунт/);assert.match(explainAuth({status:503}),/Ошибка сервера/);});
test('network and rate limits',()=>{assert.match(explainAuth({name:'AuthRetryableFetchError',message:'Network request failed'}),/связаться с сервером/);assert.match(explainAuth({status:429}),/лимит запросов/);});
test('email configuration and confirmation',()=>{assert.match(explainAuth({code:'email_address_not_authorized'}),/Custom SMTP/);assert.match(explainAuth({code:'email_not_confirmed'}),/Подтвердите/);assert.match(explainAuth({code:'signup_disabled'}),/отключена/);});
test('unknown raw server messages are not exposed',()=>{assert.doesNotMatch(explainAuth({message:'secret=example-sensitive',code:'unsafe token value',status:500}),/example-sensitive|unsafe token value/);});
