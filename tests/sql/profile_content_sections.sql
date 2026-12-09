\set ON_ERROR_STOP on
begin;
insert into auth.users(id) values ('00000000-0000-0000-0000-000000000941'),('00000000-0000-0000-0000-000000000942');
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000941',true);
insert into public.kr_profiles(id,display_name,username,discoverable) values(auth.uid(),'Author','author941',true);
select set_config('test.post',public.kr_profile_content_create('Post with image','image','post')::text,true);
select set_config('test.photo',public.kr_profile_content_create('','image','image')::text,true);
select set_config('test.video',public.kr_profile_content_create('','video','video')::text,true);
insert into storage.objects(bucket_id,name) values('kr-post-media',auth.uid()::text||'/'||current_setting('test.post')||'/image.jpg'),('kr-post-media',auth.uid()::text||'/'||current_setting('test.photo')||'/image.jpg'),('kr-post-media',auth.uid()::text||'/'||current_setting('test.video')||'/video.mp4');
select public.kr_post_publish(current_setting('test.post')::uuid);
select public.kr_post_publish(current_setting('test.photo')::uuid);
select public.kr_post_publish(current_setting('test.video')::uuid);
do $$ begin
 if (select count(*) from public.kr_profile_posts(auth.uid(),'all',0))<>1 or not exists(select 1 from public.kr_profile_posts(auth.uid(),'all',0) where id=current_setting('test.post')::uuid) then raise exception 'post section mismatch';end if;
 if (select count(*) from public.kr_profile_posts(auth.uid(),'image',0))<>1 or not exists(select 1 from public.kr_profile_posts(auth.uid(),'image',0) where id=current_setting('test.photo')::uuid) then raise exception 'photo section mismatch';end if;
 if (select count(*) from public.kr_profile_posts(auth.uid(),'video',0))<>1 or not exists(select 1 from public.kr_profile_posts(auth.uid(),'video',0) where id=current_setting('test.video')::uuid) then raise exception 'video section mismatch';end if;
 begin perform public.kr_post_action(current_setting('test.post')::uuid,'react','like');raise exception 'reaction accepted';exception when insufficient_privilege then null;end;
end $$;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000942',true);
insert into public.kr_profiles(id,display_name,username,discoverable) values(auth.uid(),'Reader','reader942',true);
select public.kr_post_action(current_setting('test.post')::uuid,'comment','Comment');
select set_config('test.comment',(select id::text from public.kr_post_comments(current_setting('test.post')::uuid,0) limit 1),true);
select public.kr_comment_delete(current_setting('test.comment')::uuid);
do $$ begin
 if exists(select 1 from public.kr_post_comments(current_setting('test.post')::uuid,0)) then raise exception 'comment not deleted';end if;
end $$;
rollback;
