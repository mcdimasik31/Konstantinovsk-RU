\set ON_ERROR_STOP on
begin;
insert into auth.users(id) values ('00000000-0000-0000-0000-000000000841'),('00000000-0000-0000-0000-000000000842'),('00000000-0000-0000-0000-000000000843');
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000841',true);
insert into public.kr_profiles(id,display_name,username,discoverable) values(auth.uid(),'Caller','caller841',true);
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000842',true);
insert into public.kr_profiles(id,display_name,username,discoverable) values(auth.uid(),'Callee','callee842',true);
select public.kr_social_action('00000000-0000-0000-0000-000000000841','request_friend');
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000841',true);
select public.kr_social_action('00000000-0000-0000-0000-000000000842','accept_friend');
select public.kr_chat_open('00000000-0000-0000-0000-000000000842') as cid \gset
select set_config('test.call',public.kr_call_start(:'cid'::uuid,'00000000-0000-0000-0000-000000000842','audio','{"type":"offer","sdp":"test"}')::text,true);
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000843',true);
insert into public.kr_profiles(id,display_name,username,discoverable) values(auth.uid(),'Outsider','outsider843',true);
do $$ begin
 if exists(select 1 from public.kr_call_list()) then raise exception 'signaling leaked';end if;
 begin perform public.kr_call_answer(current_setting('test.call')::uuid,'{"type":"answer","sdp":"test"}');raise exception 'foreign answer';exception when raise_exception then if sqlerrm<>'Звонок недоступен' then raise;end if;end;
 begin perform count(*) from public.kr_call_sessions;raise exception 'raw calls accessible';exception when insufficient_privilege then null;end;
end $$;
select public.kr_call_end(current_setting('test.call')::uuid);
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000842',true);
select public.kr_call_answer(current_setting('test.call')::uuid,'{"type":"answer","sdp":"test"}');
do $$ begin if not exists(select 1 from public.kr_call_list() where state='accepted') then raise exception 'answer missing';end if;end $$;
select public.kr_call_end(current_setting('test.call')::uuid);
do $$ begin if not exists(select 1 from public.kr_call_list() where state='ended' and offer='{}'::jsonb and answer is null) then raise exception 'signaling not cleared';end if;end $$;
reset role;
set local role anon;
do $$ begin begin perform public.kr_call_list();raise exception 'guest calls';exception when insufficient_privilege then null;end;end $$;
rollback;
