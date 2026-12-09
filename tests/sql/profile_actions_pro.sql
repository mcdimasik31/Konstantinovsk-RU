\set ON_ERROR_STOP on
begin;
insert into auth.users(id) values ('00000000-0000-0000-0000-000000000961'),('00000000-0000-0000-0000-000000000962');
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000961',true);
insert into public.kr_profiles(id,display_name,username,discoverable) values(auth.uid(),'Author','author961',true);
select set_config('test.one',public.kr_profile_content_create('First','none','post')::text,true);
select set_config('test.two',public.kr_profile_content_create('Second','none','post')::text,true);
select public.kr_profile_content_batch(array[current_setting('test.one')::uuid],'pin');
do $$ begin
 if (select id from public.kr_profile_posts_v2(auth.uid(),'all',0,false) limit 1)<>current_setting('test.one')::uuid then raise exception 'pin ordering';end if;
end $$;
select set_config('test.link',public.kr_share_create('post',current_setting('test.one')::uuid)::text,true);
select public.kr_profile_content_batch(array[current_setting('test.one')::uuid],'archive');
do $$ begin
 if exists(select 1 from public.kr_profile_posts(auth.uid(),'all',0) where id=current_setting('test.one')::uuid) then raise exception 'archive visible in active profile';end if;
 if not exists(select 1 from public.kr_profile_posts_v2(auth.uid(),'all',0,true) where id=current_setting('test.one')::uuid and not pinned) then raise exception 'archive unavailable';end if;
end $$;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000962',true);
insert into public.kr_profiles(id,display_name,username,discoverable) values(auth.uid(),'Reader','reader962',true);
select set_config('test.foreign',public.kr_profile_content_create('Other','none','post')::text,true);
do $$ begin
 if exists(select 1 from public.kr_profile_posts_v2('00000000-0000-0000-0000-000000000961','all',0,true)) then raise exception 'archive leak';end if;
 if public.kr_share_resolve(current_setting('test.link')::uuid) is not null then raise exception 'archive share leak';end if;
 begin perform public.kr_profile_content_batch(array[current_setting('test.foreign')::uuid,current_setting('test.two')::uuid],'delete');raise exception 'foreign batch accepted';exception when insufficient_privilege then null;end;
 if not exists(select 1 from public.kr_profile_posts_v2(auth.uid(),'all',0,false) where id=current_setting('test.foreign')::uuid) then raise exception 'partial batch';end if;
end $$;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000961',true);
select public.kr_profile_content_batch(array[current_setting('test.one')::uuid],'restore');
select public.kr_profile_content_batch(array[current_setting('test.one')::uuid,current_setting('test.two')::uuid],'delete');
do $$ begin
 if exists(select 1 from public.kr_profile_posts_v2(auth.uid(),'all',0,false)) then raise exception 'batch deletion failed';end if;
end $$;
rollback;
