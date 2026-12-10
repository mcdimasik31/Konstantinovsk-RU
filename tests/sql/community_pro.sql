\set ON_ERROR_STOP on
begin;
insert into auth.users(id) values ('00000000-0000-0000-0000-000000000a21'),('00000000-0000-0000-0000-000000000a22'),('00000000-0000-0000-0000-000000000a23');
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000a21',true);
insert into public.kr_profiles(id,display_name,username) values(auth.uid(),'Owner','ownera21');
select set_config('test.cid',public.kr_c_create_auto('Private group','','group','closed')::text,true);
select public.kr_c_policy_set(current_setting('test.cid')::uuid,'Private rules',true,false);
select set_config('test.one',public.kr_c_post(current_setting('test.cid')::uuid,'First bulletin',true)::text,true);
select set_config('test.two',public.kr_c_post(current_setting('test.cid')::uuid,'Second bulletin',true)::text,true);
select public.kr_c_post_action(current_setting('test.one')::uuid,'pin','');
select public.kr_c_post_action(current_setting('test.two')::uuid,'pin','');
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000a22',true);
insert into public.kr_profiles(id,display_name,username) values(auth.uid(),'Reader','readera22');
select public.kr_c_join(current_setting('test.cid')::uuid);
do $$ begin
 if exists(select 1 from public.kr_c_policy_get(current_setting('test.cid')::uuid)) or exists(select 1 from public.kr_c_posts_search(current_setting('test.cid')::uuid,'bulletin',false,0)) then raise exception 'private data leaked';end if;
end $$;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000a23',true);
insert into public.kr_profiles(id,display_name,username) values(auth.uid(),'Second reader','readera23');
select public.kr_c_join(current_setting('test.cid')::uuid);
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000a21',true);
select public.kr_c_requests_batch(current_setting('test.cid')::uuid,array['00000000-0000-0000-0000-000000000a22'::uuid,'00000000-0000-0000-0000-000000000a23'::uuid],'approve');
do $$ begin
 if (select count(*) from public.kr_c_members_search(current_setting('test.cid')::uuid,'active','reader',0))<>2 then raise exception 'member search failed';end if;
 if (select count(*) from public.kr_c_posts_search(current_setting('test.cid')::uuid,'bulletin',true,0))<>2 then raise exception 'multiple pins failed';end if;
end $$;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000a22',true);
do $$ begin
 if not exists(select 1 from public.kr_c_policy_get(current_setting('test.cid')::uuid) where rules='Private rules' and staff_only and not comments) then raise exception 'policy not visible';end if;
 begin perform public.kr_c_policy_set(current_setting('test.cid')::uuid,'changed',false,true);raise exception 'member policy change';exception when insufficient_privilege then null;end;
 begin perform public.kr_c_post(current_setting('test.cid')::uuid,'Unauthorized',false);raise exception 'member publish';exception when raise_exception then if sqlerrm<>'Недостаточно прав' then raise;end if;end;
 begin perform public.kr_c_comment(current_setting('test.one')::uuid,'Unauthorized');raise exception 'disabled comment';exception when insufficient_privilege then null;end;
 begin perform public.kr_c_requests_batch(current_setting('test.cid')::uuid,array['00000000-0000-0000-0000-000000000a23'::uuid],'reject');raise exception 'member approval';exception when insufficient_privilege then null;end;
end $$;
rollback;
