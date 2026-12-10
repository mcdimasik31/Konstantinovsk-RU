\set ON_ERROR_STOP on
begin;
insert into auth.users(id) values ('00000000-0000-0000-0000-000000000b01'),('00000000-0000-0000-0000-000000000b02');
insert into auth.sessions(id,user_id) values ('00000000-0000-0000-0000-000000000c01','00000000-0000-0000-0000-000000000b01'),('00000000-0000-0000-0000-000000000c02','00000000-0000-0000-0000-000000000b02');
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000b01',true);
select set_config('request.jwt.claims','{"session_id":"00000000-0000-0000-0000-000000000c01"}',true);
insert into public.kr_profiles(id,display_name,username) values(auth.uid(),'Security owner','securityb01');
select public.kr_session_touch('android','0.9.46');
select public.kr_session_touch('android','0.9.46');
do $$ begin
 if not exists(select 1 from public.kr_my_sessions_v2() where is_current and platform='android' and app_version='0.9.46' and last_seen is not null) then raise exception 'session metadata missing';end if;
 if (select count(*) from public.kr_my_session_history())<>1 then raise exception 'duplicate history';end if;
 if has_table_privilege('authenticated','public.kr_session_metadata','SELECT') or has_function_privilege('anon','public.kr_my_sessions_v2()','EXECUTE') then raise exception 'session permissions exposed';end if;
end $$;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000b02',true);
select set_config('request.jwt.claims','{"session_id":"00000000-0000-0000-0000-000000000c02"}',true);
insert into public.kr_profiles(id,display_name,username) values(auth.uid(),'Security reader','securityb02');
do $$ begin
 if exists(select 1 from public.kr_my_session_history()) or exists(select 1 from public.kr_my_sessions_v2() where platform is not null) then raise exception 'foreign session leaked';end if;
end $$;
select set_config('request.jwt.claims','{"session_id":"00000000-0000-0000-0000-000000000c01"}',true);
do $$ begin
 if public.kr_session_valid() or public.kr_session_touch('android','0.9.46') or public.kr_is_active() then raise exception 'foreign JWT session accepted';end if;
end $$;
reset role;
delete from auth.sessions where id='00000000-0000-0000-0000-000000000c01';
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000b01',true);
do $$ begin
 if public.kr_session_valid() or public.kr_is_active() or exists(select 1 from public.kr_my_sessions()) or exists(select 1 from public.kr_my_session_history()) then raise exception 'revoked token accepted';end if;
 if exists(select 1 from public.kr_profiles where id=auth.uid()) then raise exception 'revoked direct profile read';end if;
 begin perform public.kr_my_export('profile');raise exception 'revoked export';exception when insufficient_privilege then null;end;
 begin perform public.kr_deletion_request(false);raise exception 'revoked deletion';exception when insufficient_privilege then null;end;
end $$;
reset role;
update public.kr_spam_limits set messages=5 where id=1;
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000b02',true);
select set_config('request.jwt.claims','{"session_id":"00000000-0000-0000-0000-000000000c02"}',true);
select set_config('test.timer_chat',public.kr_chat_create('Security timer test')::text,true);
do $$ begin
 for i in 1..5 loop perform public.kr_chat_send(current_setting('test.timer_chat')::uuid,'Rate limit test','text',null);end loop;
end $$;
reset role;
select set_config('request.jwt.claim.sub','',true);
select set_config('request.jwt.claims','{}',true);
insert into public.kr_chat_scheduled(cid,sender,body,due_at) values(current_setting('test.timer_chat')::uuid,'00000000-0000-0000-0000-000000000b02','Deferred by limit',now()-interval '1 minute');
select public.kr_chat_timer_run();
do $$ begin
 if not exists(select 1 from public.kr_chat_scheduled where body='Deferred by limit' and state='pending') then raise exception 'rate limited schedule not retained';end if;
end $$;
update public.kr_messages set created_at=now()-interval '2 minutes' where chat_id=current_setting('test.timer_chat')::uuid;
select public.kr_chat_timer_run();
do $$ begin
 if not exists(select 1 from public.kr_chat_scheduled where body='Deferred by limit' and state='sent') then raise exception 'schedule did not recover';end if;
end $$;
rollback;
