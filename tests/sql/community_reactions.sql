\set ON_ERROR_STOP on
begin;
insert into auth.users(id) values ('00000000-0000-0000-0000-000000000a61'),('00000000-0000-0000-0000-000000000a62');
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000a61',true);
insert into public.kr_profiles(id,display_name,username) values(auth.uid(),'Owner','ownera61');
select set_config('test.cid',public.kr_c_create_auto('Reaction group','','group','closed')::text,true);
select set_config('test.pid',public.kr_c_post(current_setting('test.cid')::uuid,'Post',true)::text,true);
select public.kr_c_post_like(current_setting('test.pid')::uuid,true);
do $$ begin
 if not exists(select 1 from public.kr_c_reactions_get(array[current_setting('test.pid')::uuid]) where mine='heart' and (reactions->>'heart')::int=1) then raise exception 'legacy like missing';end if;
end $$;
select public.kr_c_react(current_setting('test.pid')::uuid,'fire');
do $$ begin
 if not exists(select 1 from public.kr_c_reactions_get(array[current_setting('test.pid')::uuid]) where mine='fire' and reactions='{"fire":1}'::jsonb) then raise exception 'reaction replacement failed';end if;
end $$;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000a62',true);
insert into public.kr_profiles(id,display_name,username) values(auth.uid(),'Reader','readera62');
do $$ begin
 if exists(select 1 from public.kr_c_reactions_get(array[current_setting('test.pid')::uuid])) then raise exception 'private reactions leak';end if;
 begin perform public.kr_c_react(current_setting('test.pid')::uuid,'like');raise exception 'foreign reaction';exception when insufficient_privilege then null;end;
end $$;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000a61',true);
select public.kr_c_react(current_setting('test.pid')::uuid,null);
do $$ begin
 if not exists(select 1 from public.kr_c_reactions_get(array[current_setting('test.pid')::uuid]) where mine is null and reactions='{}'::jsonb) then raise exception 'reaction removal failed';end if;
end $$;
rollback;
