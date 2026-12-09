\set ON_ERROR_STOP on
begin;
insert into auth.users(id) values ('00000000-0000-0000-0000-000000000911'),('00000000-0000-0000-0000-000000000912');
insert into public.kr_roles(user_id,role) values('00000000-0000-0000-0000-000000000911','admin');
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000911',true);
insert into public.kr_profiles(id,display_name,username,discoverable) values(auth.uid(),'Admin','admin911',true);
select set_config('test.community',public.kr_c_create('Group','ignored_custom','Description','group','open')::text,true);
do $$ begin if not exists(select 1 from public.kr_c_page(current_setting('test.community')::uuid) where slug ~ '^ksp-[0-9]{1,10}$') then raise exception 'legacy handle bypass';end if;end $$;
select public.kr_c_archive(current_setting('test.community')::uuid);
select public.kr_admin_community_purge(current_setting('test.community')::uuid,'Test purge',false);
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000912',true);
insert into public.kr_profiles(id,display_name,username,discoverable) values(auth.uid(),'Visitor','visitor912',true);
do $$ begin
 begin perform public.kr_admin_community_purge(current_setting('test.community')::uuid,'Unauthorized purge',true);raise exception 'unauthorized purge accepted';exception when insufficient_privilege then null;end;
end $$;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000911',true);
select public.kr_admin_community_purge(current_setting('test.community')::uuid,'Test purge',true);
do $$ begin if exists(select 1 from public.kr_admin_communities('all','',0) where id=current_setting('test.community')::uuid) then raise exception 'purged record remains';end if;end $$;
rollback;
