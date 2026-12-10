\set ON_ERROR_STOP on
begin;
insert into auth.users(id) values ('00000000-0000-0000-0000-000000000d11'),('00000000-0000-0000-0000-000000000d12'),('00000000-0000-0000-0000-000000000d13');
insert into public.kr_roles(user_id,role) values('00000000-0000-0000-0000-000000000d13','super_admin');
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000d11',true);
insert into public.kr_profiles(id,display_name,username) values(auth.uid(),'Support member','supportd11');
select set_config('test.ticket',public.kr_support_create('bug','Test bug report','0.9.48')::text,true);
do $$ begin
 if (select count(*) from public.kr_support_mine(0))<>1 then raise exception 'own ticket missing';end if;
 for i in 1..4 loop perform public.kr_support_create('idea','Test idea report','0.9.48');end loop;
 begin perform public.kr_support_create('idea','Too many reports','0.9.48');raise exception 'limit bypass';exception when raise_exception then if sqlerrm<>'Лимит обращений. Повторите позже.' then raise;end if;end;
 begin perform public.kr_support_reply(current_setting('test.ticket')::uuid,'closed','Unauthorized');raise exception 'reply bypass';exception when insufficient_privilege then null;end;
end $$;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000d12',true);
insert into public.kr_profiles(id,display_name,username) values(auth.uid(),'Support reader','supportd12');
do $$ begin
 if exists(select 1 from public.kr_support_mine(0)) or has_table_privilege('authenticated','public.kr_support_requests','select') then raise exception 'ticket privacy failed';end if;
 begin perform public.kr_support_queue('new',0);raise exception 'queue bypass';exception when insufficient_privilege then null;end;
 begin perform public.kr_service_set('Maintenance test',30);raise exception 'status bypass';exception when insufficient_privilege then null;end;
end $$;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000d13',true);
insert into public.kr_profiles(id,display_name,username) values(auth.uid(),'Support owner','supportd13');
select public.kr_support_reply(current_setting('test.ticket')::uuid,'closed','Test reply');
select public.kr_service_set('Maintenance test',30);
do $$ begin
 if not exists(select 1 from public.kr_support_queue('closed',0) where reply='Test reply') then raise exception 'reply missing';end if;
end $$;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000d11',true);
do $$ begin
 if not exists(select 1 from public.kr_support_mine(0) where reply='Test reply' and state='closed') then raise exception 'user reply missing';end if;
end $$;
reset role;
set local role anon;
do $$ begin
 if (public.kr_service_info()->>'active')::boolean is not true then raise exception 'public status missing';end if;
 if has_function_privilege('anon','public.kr_support_mine(integer)','execute') then raise exception 'anonymous support access';end if;
end $$;
rollback;
