\set ON_ERROR_STOP on
begin;
insert into auth.users(id) values ('00000000-0000-0000-0000-000000000921'),('00000000-0000-0000-0000-000000000922');
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000921',true);
insert into public.kr_profiles(id,display_name,username,discoverable) values(auth.uid(),'Author','author921',true);
select set_config('test.post',public.kr_profile_post_create('Personal post','none')::text,true);
select set_config('test.photo',public.kr_profile_post_create('Photos','image')::text,true);
select public.kr_post_gallery_prepare(current_setting('test.photo')::uuid,1);
insert into storage.objects(bucket_id,name) values('kr-post-media',auth.uid()::text||'/'||current_setting('test.photo')||'/image.jpg'),('kr-post-media',auth.uid()::text||'/'||current_setting('test.photo')||'/gallery-1.jpg');
select public.kr_post_publish(current_setting('test.photo')::uuid);
do $$ begin
 if not exists(select 1 from public.kr_profile_posts(auth.uid(),'image',0) where id=current_setting('test.photo')::uuid) then raise exception 'personal photo missing';end if;
 begin perform public.kr_news_meta(current_setting('test.post')::uuid,'official',true);raise exception 'member can pin news';exception when insufficient_privilege then null;end;
end $$;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000922',true);
insert into public.kr_profiles(id,display_name,username,discoverable) values(auth.uid(),'Reader','reader922',true);
select public.kr_post_action(current_setting('test.post')::uuid,'react','laugh');
select public.kr_post_action(current_setting('test.post')::uuid,'comment','Comment');
do $$ begin
 if not exists(select 1 from public.kr_profile_posts('00000000-0000-0000-0000-000000000921','all',0) where id=current_setting('test.post')::uuid and my_reaction='laugh' and comments=1) then raise exception 'reaction or comment missing';end if;
 begin perform public.kr_post_gallery_prepare(current_setting('test.photo')::uuid,0);raise exception 'foreign gallery modified';exception when insufficient_privilege then null;end;
end $$;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000921',true);
select public.kr_profile_privacy_set('closed');
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000922',true);
do $$ begin
 if exists(select 1 from public.kr_profile_posts('00000000-0000-0000-0000-000000000921','all',0)) then raise exception 'closed profile posts leaked';end if;
 if exists(select 1 from public.kr_news_feed('all','Personal post',0,'') where id=current_setting('test.post')::uuid) then raise exception 'closed post leaked to feed';end if;
end $$;
rollback;
