\set ON_ERROR_STOP on
begin;
insert into auth.users(id) values ('00000000-0000-0000-0000-000000000a41'),('00000000-0000-0000-0000-000000000a42');
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000a41',true);
insert into public.kr_profiles(id,display_name,username) values(auth.uid(),'Owner','ownera41');
select set_config('test.cid',public.kr_c_create_auto('Poll group','','group','closed')::text,true);
select set_config('test.pid',public.kr_c_poll_create(current_setting('test.cid')::uuid,'Question',array['Yes','No'],true)::text,true);
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000a42',true);
insert into public.kr_profiles(id,display_name,username) values(auth.uid(),'Reader','readera42');
do $$ begin
 if exists(select 1 from public.kr_c_polls_get(array[current_setting('test.pid')::uuid])) then raise exception 'private poll leaked';end if;
 begin perform public.kr_c_poll_vote(current_setting('test.pid')::uuid,1);raise exception 'foreign vote accepted';exception when insufficient_privilege then null;end;
end $$;
select public.kr_c_join(current_setting('test.cid')::uuid);
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000a41',true);
select public.kr_c_manage(current_setting('test.cid')::uuid,'00000000-0000-0000-0000-000000000a42','approve');
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000a42',true);
select public.kr_c_poll_vote(current_setting('test.pid')::uuid,1);
select public.kr_c_poll_vote(current_setting('test.pid')::uuid,2);
do $$ begin
 if not exists(select 1 from public.kr_c_polls_get(array[current_setting('test.pid')::uuid]) where mine=2 and (options->0->>'votes')::int=0 and (options->1->>'votes')::int=1) then raise exception 'vote counted twice';end if;
 begin perform public.kr_c_poll_close(current_setting('test.pid')::uuid);raise exception 'foreign poll close';exception when insufficient_privilege then null;end;
end $$;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000a41',true);
select public.kr_c_poll_close(current_setting('test.pid')::uuid);
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000a42',true);
do $$ begin
 begin perform public.kr_c_poll_vote(current_setting('test.pid')::uuid,1);raise exception 'closed poll changed';exception when raise_exception then if sqlerrm<>'Голосование недоступно' then raise;end if;end;
end $$;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000a41',true);
select public.kr_c_kick(current_setting('test.cid')::uuid,'00000000-0000-0000-0000-000000000a42','Rule violation');
do $$ begin
 if not exists(select 1 from public.kr_c_kick_history(current_setting('test.cid')::uuid,0) where reason='Rule violation') then raise exception 'journal missing';end if;
end $$;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000a42',true);
do $$ begin
 if exists(select 1 from public.kr_c_kick_history(current_setting('test.cid')::uuid,0)) then raise exception 'journal leaked';end if;
end $$;
rollback;
