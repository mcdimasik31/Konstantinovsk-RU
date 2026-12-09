\set ON_ERROR_STOP on
begin;
insert into auth.users(id) values ('00000000-0000-0000-0000-000000000891'),('00000000-0000-0000-0000-000000000892'),('00000000-0000-0000-0000-000000000893');
insert into public.kr_roles(user_id,role) values('00000000-0000-0000-0000-000000000891','admin');
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000892',true);
insert into public.kr_profiles(id,display_name,username,discoverable,bio) values(auth.uid(),'Owner','owner892',true,'Profile description');
select set_config('test.community',public.kr_c_create('Community','release892','Description','group','open')::text,true);
select public.kr_c_delete(current_setting('test.community')::uuid);
do $$ begin
 if exists(select 1 from public.kr_c_catalog('all','release892',0)) then raise exception 'deleted community visible';end if;
 begin perform public.kr_admin_communities('all','',0);raise exception 'ordinary user can list management records';exception when insufficient_privilege then null;end;
end $$;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000891',true);
insert into public.kr_profiles(id,display_name,username,discoverable) values(auth.uid(),'Admin','admin891',true);
do $$ begin
 if not exists(select 1 from public.kr_admin_communities('deleted','release892',0) where id=current_setting('test.community')::uuid and can_manage) then raise exception 'deleted community missing';end if;
 if public.kr_public_profile('00000000-0000-0000-0000-000000000892')->>'bio'<>'Profile description' then raise exception 'profile body missing';end if;
end $$;
select public.kr_admin_community_state(current_setting('test.community')::uuid,'restore','Test restoration');
do $$ begin if not exists(select 1 from public.kr_admin_communities('active','release892',0)) then raise exception 'restore failed';end if;end $$;
select public.kr_admin_community_state(current_setting('test.community')::uuid,'archive','Test archive');
do $$ begin if not exists(select 1 from public.kr_admin_communities('archived','release892',0)) then raise exception 'archive failed';end if;end $$;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000892',true);
update public.kr_profiles set visibility='private' where id=auth.uid();
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000893',true);
insert into public.kr_profiles(id,display_name,username) values(auth.uid(),'Outsider','outsider893');
do $$ begin
 if public.kr_public_profile('00000000-0000-0000-0000-000000000892') is not null then raise exception 'private profile leaked';end if;
 begin perform public.kr_admin_community_state(current_setting('test.community')::uuid,'restore','Unauthorized restore');raise exception 'unauthorized state change';exception when insufficient_privilege then null;end;
end $$;
rollback;
