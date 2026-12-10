\set ON_ERROR_STOP on
begin;
insert into auth.users(id) values ('00000000-0000-0000-0000-000000000a71'),('00000000-0000-0000-0000-000000000a72');
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000a71',true);
insert into public.kr_profiles(id,display_name,username,discoverable) values(auth.uid(),'Gallery author','gallerya71',true);
select set_config('test.wall',public.kr_profile_content_create('Wall','image','post')::text,true);
select public.kr_post_gallery_prepare(current_setting('test.wall')::uuid,2);
select set_config('test.base',auth.uid()::text||'/'||current_setting('test.wall')||'/',true);
insert into storage.objects(bucket_id,name) values('kr-post-media',current_setting('test.base')||'image.jpg'),('kr-post-media',current_setting('test.base')||'gallery-1.jpg'),('kr-post-media',current_setting('test.base')||'gallery-2.jpg');
select public.kr_post_publish(current_setting('test.wall')::uuid);
select public.kr_profile_photo_remove(current_setting('test.wall')::uuid,current_setting('test.base')||'image.jpg');
select set_config('test.direct',public.kr_profile_content_create('Direct','image','image')::text,true);
insert into storage.objects(bucket_id,name) values('kr-post-media',auth.uid()::text||'/'||current_setting('test.direct')||'/image.jpg');
select public.kr_post_publish(current_setting('test.direct')::uuid);
do $$ begin
 if (select count(*) from public.kr_profile_posts_v4(auth.uid(),'all',0,false,'all'))<>1 then raise exception 'standalone media leaked into posts';end if;
 if (select sum(photo_count) from public.kr_profile_posts_v4(auth.uid(),'image',0,false,'all'))<>3 then raise exception 'gallery count wrong';end if;
 if (select count(*) from public.kr_profile_posts_v4(auth.uid(),'image',0,false,'direct'))<>1 then raise exception 'source filter wrong';end if;
 if not exists(select 1 from public.kr_profile_photo_albums(auth.uid(),false) where source='post' and photo_count=2 and cover_key=current_setting('test.base')||'gallery-1.jpg') then raise exception 'album cover or count wrong';end if;
end $$;
select public.kr_profile_content_batch(array[current_setting('test.direct')::uuid],'archive');
do $$ begin
 if (select count(*) from public.kr_profile_posts_v4(auth.uid(),'image',0,true,'all'))<>1 then raise exception 'archive missing';end if;
end $$;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000a72',true);
insert into public.kr_profiles(id,display_name,username,discoverable) values(auth.uid(),'Gallery reader','gallerya72',true);
do $$ begin
 if exists(select 1 from public.kr_profile_posts_v4('00000000-0000-0000-0000-000000000a71','image',0,true,'all')) or exists(select 1 from public.kr_profile_photo_albums('00000000-0000-0000-0000-000000000a71',true)) then raise exception 'foreign archive exposed';end if;
 if exists(select 1 from public.kr_profile_posts_v4('00000000-0000-0000-0000-000000000a71','image',0,false,'all') where current_setting('test.base')||'image.jpg'=any(photo_keys)) then raise exception 'removed photo exposed';end if;
end $$;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000a71',true);
select public.kr_social_action('00000000-0000-0000-0000-000000000a72','block');
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000a72',true);
do $$ begin
 if exists(select 1 from public.kr_profile_posts_v4('00000000-0000-0000-0000-000000000a71','image',0,false,'all')) or exists(select 1 from public.kr_profile_photo_albums('00000000-0000-0000-0000-000000000a71',false)) then raise exception 'blocked profile leaked';end if;
end $$;
rollback;
