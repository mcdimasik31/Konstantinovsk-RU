\set ON_ERROR_STOP on
begin;
insert into auth.users(id) values ('00000000-0000-0000-0000-000000000a50'),('00000000-0000-0000-0000-000000000b50');
insert into public.kr_roles(user_id,role) values('00000000-0000-0000-0000-000000000a50','admin');
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000a50',true);
insert into public.kr_profiles(id,display_name,username) values(auth.uid(),'Beta admin','betaa50');
do $$ begin
 if (select count(*) from public.kr_admin_beta_readiness() where section='migration')<>50 then raise exception 'migration inventory incomplete';end if;
 if not exists(select 1 from public.kr_admin_beta_readiness() where check_name='050_beta_readiness.sql' and ok) then raise exception 'readiness marker missing';end if;
 if not exists(select 1 from public.kr_admin_beta_readiness() where section='storage' and check_name='kr-story-media' and ok) then raise exception 'story bucket missing';end if;
 if exists(select 1 from public.kr_admin_beta_readiness() where section='security' and not ok) then raise exception 'security diagnostic failed';end if;
end $$;
reset role;
update storage.buckets set public=true where id='kr-story-media';
set local role authenticated;
do $$ begin
 if not exists(select 1 from public.kr_admin_beta_readiness() where section='storage' and check_name='kr-story-media' and not ok) then raise exception 'public bucket not detected';end if;
end $$;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000b50',true);
insert into public.kr_profiles(id,display_name,username) values(auth.uid(),'Beta member','betab50');
do $$ begin
 begin perform public.kr_admin_beta_readiness();raise exception 'member readiness access';exception when insufficient_privilege then null;end;
end $$;
reset role;
set local role anon;
do $$ begin
 begin perform public.kr_admin_beta_readiness();raise exception 'anon readiness access';exception when insufficient_privilege then null;end;
end $$;
rollback;
