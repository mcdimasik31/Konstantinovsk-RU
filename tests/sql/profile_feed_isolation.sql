\set ON_ERROR_STOP on
begin;
insert into auth.users(id) values ('00000000-0000-0000-0000-000000000931'),('00000000-0000-0000-0000-000000000932');
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000931',true);
insert into public.kr_profiles(id,display_name,username,discoverable) values(auth.uid(),'Author','author931',true);
select set_config('test.personal',public.kr_profile_post_create('Personal isolate 931','none')::text,true);
select set_config('test.image',public.kr_profile_post_create('Personal photo 931','image')::text,true);
select set_config('test.video',public.kr_profile_post_create('Personal video 931','video')::text,true);
insert into storage.objects(bucket_id,name) values('kr-post-media',auth.uid()::text||'/'||current_setting('test.image')||'/image.jpg'),('kr-post-media',auth.uid()::text||'/'||current_setting('test.video')||'/video.mp4');
select public.kr_post_publish(current_setting('test.image')::uuid);
select public.kr_post_publish(current_setting('test.video')::uuid);
do $$ begin
 if (select count(*) from public.kr_profile_posts(auth.uid(),'all',0))<>3 then raise exception 'personal posts missing';end if;
 if not exists(select 1 from public.kr_profile_posts(auth.uid(),'image',0) where id=current_setting('test.image')::uuid) then raise exception 'photo missing';end if;
 if not exists(select 1 from public.kr_profile_posts(auth.uid(),'video',0) where id=current_setting('test.video')::uuid) then raise exception 'video missing';end if;
 if exists(select 1 from public.kr_news_feed('all','Personal isolate 931',0,'')) or exists(select 1 from public.kr_feed('all','Personal isolate 931',0)) then raise exception 'personal post leaked to feed';end if;
 if exists(select 1 from public.kr_global_search('Personal isolate 931','post')) then raise exception 'personal post leaked to search';end if;
end $$;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000932',true);
insert into public.kr_profiles(id,display_name,username,discoverable) values(auth.uid(),'Reader','reader932',true);
do $$ begin
 if exists(select 1 from public.kr_news_feed('all','Personal isolate 931',0,'')) then raise exception 'personal post leaked to reader feed';end if;
 if not exists(select 1 from public.kr_profile_posts('00000000-0000-0000-0000-000000000931','all',0) where id=current_setting('test.personal')::uuid) then raise exception 'visible profile missing post';end if;
end $$;
rollback;
