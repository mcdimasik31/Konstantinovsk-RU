\set ON_ERROR_STOP on
begin;
insert into auth.users(id) values ('00000000-0000-0000-0000-000000000d01'),('00000000-0000-0000-0000-000000000d02');
insert into auth.sessions(id,user_id) values ('00000000-0000-0000-0000-000000000e01','00000000-0000-0000-0000-000000000d01'),('00000000-0000-0000-0000-000000000e02','00000000-0000-0000-0000-000000000d01'),('00000000-0000-0000-0000-000000000e03','00000000-0000-0000-0000-000000000d02');
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000d01',true);
select set_config('request.jwt.claims','{"session_id":"00000000-0000-0000-0000-000000000e01","aal":"aal1"}',true);
insert into public.kr_profiles(id,display_name,username) values(auth.uid(),'Security owner','securityd01');
select public.kr_session_touch('android','0.9.47');
select set_config('request.jwt.claims','{"session_id":"00000000-0000-0000-0000-000000000e02","aal":"aal1"}',true);
select public.kr_session_touch('android','0.9.47');
do $$ begin
 if (select count(*) from public.kr_security_alerts())<>1 then raise exception 'other login alert missing';end if;
end $$;
select public.kr_security_review(array['00000000-0000-0000-0000-000000000e01'::uuid]);
do $$ begin
 if exists(select 1 from public.kr_security_alerts()) then raise exception 'review failed';end if;
end $$;
reset role;
insert into auth.mfa_factors(id,user_id,status) values('00000000-0000-0000-0000-000000000f01','00000000-0000-0000-0000-000000000d01','verified');
set local role authenticated;
do $$ begin
 if not public.kr_mfa_required() or public.kr_is_active() or exists(select 1 from public.kr_my_sessions_v2()) or exists(select 1 from public.kr_profiles where id=auth.uid()) then raise exception 'aal1 bypass';end if;
 begin perform public.kr_my_export('profile');raise exception 'export bypass';exception when insufficient_privilege then null;end;
end $$;
select set_config('request.jwt.claims','{"session_id":"00000000-0000-0000-0000-000000000e02","aal":"aal2"}',true);
do $$ begin
 if public.kr_mfa_required() or not public.kr_is_active() or not exists(select 1 from public.kr_my_sessions_v2() where is_current) then raise exception 'aal2 rejected';end if;
end $$;
select set_config('test.cid',public.kr_c_create_auto('Rate test','','group','open')::text,true);
do $$ begin
 for i in 1..10 loop perform public.kr_c_invite_create(current_setting('test.cid')::uuid,24,1);end loop;
 begin perform public.kr_c_invite_create(current_setting('test.cid')::uuid,24,1);raise exception 'invite limit bypass';exception when raise_exception then if sqlerrm<>'Слишком много действий. Повторите позже.' then raise;end if;end;
end $$;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000d02',true);
select set_config('request.jwt.claims','{"session_id":"00000000-0000-0000-0000-000000000e03","aal":"aal1"}',true);
do $$ begin
 if public.kr_mfa_required() or not public.kr_is_active() or exists(select 1 from public.kr_security_alerts()) then raise exception 'unrelated account denied or leaked';end if;
end $$;
rollback;
