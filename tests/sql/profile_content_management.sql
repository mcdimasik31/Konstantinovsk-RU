\set ON_ERROR_STOP on
begin;
insert into auth.users(id) values ('00000000-0000-0000-0000-000000000951'),('00000000-0000-0000-0000-000000000952');
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000951',true);
insert into public.kr_profiles(id,display_name,username,discoverable) values(auth.uid(),'Author','author951',true);
select set_config('test.post',public.kr_profile_content_create('Original','none','post')::text,true);
select set_config('test.photo',public.kr_profile_content_create('Photo','image','image')::text,true);
insert into storage.objects(bucket_id,name) values('kr-post-media',auth.uid()::text||'/'||current_setting('test.photo')||'/image.jpg');
select public.kr_post_publish(current_setting('test.photo')::uuid);
select public.kr_profile_content_edit(current_setting('test.post')::uuid,'Edited');
select public.kr_profile_content_edit(current_setting('test.photo')::uuid,'');
do $$ begin
 if not exists(select 1 from public.kr_profile_posts(auth.uid(),'all',0) where id=current_setting('test.post')::uuid and body='Edited') then raise exception 'edit missing';end if;
 if not exists(select 1 from public.kr_profile_posts(auth.uid(),'image',0) where id=current_setting('test.photo')::uuid and body='') then raise exception 'photo edit missing';end if;
end $$;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000952',true);
insert into public.kr_profiles(id,display_name,username,discoverable) values(auth.uid(),'Reader','reader952',true);
do $$ begin
 begin perform public.kr_profile_content_edit(current_setting('test.post')::uuid,'Foreign');raise exception 'foreign edit succeeded';exception when insufficient_privilege then null;end;
 begin perform public.kr_post_delete(current_setting('test.photo')::uuid);raise exception 'foreign delete succeeded';exception when raise_exception then if sqlerrm<>'Публикация недоступна' then raise;end if;end;
end $$;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000951',true);
select public.kr_post_delete(current_setting('test.photo')::uuid);
delete from storage.objects where bucket_id='kr-post-media' and name=auth.uid()::text||'/'||current_setting('test.photo')||'/image.jpg';
select public.kr_post_delete(current_setting('test.post')::uuid);
do $$ begin
 if exists(select 1 from public.kr_profile_posts(auth.uid(),'all',0)) or exists(select 1 from public.kr_profile_posts(auth.uid(),'image',0)) then raise exception 'deleted content visible';end if;
end $$;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000952',true);
do $$ begin
 if exists(select 1 from public.kr_profile_posts('00000000-0000-0000-0000-000000000951','all',0)) or exists(select 1 from public.kr_profile_posts('00000000-0000-0000-0000-000000000951','image',0)) then raise exception 'deleted content visible to another account';end if;
end $$;
rollback;
