\set ON_ERROR_STOP on
begin;
insert into auth.users(id) values ('00000000-0000-0000-0000-000000000971'),('00000000-0000-0000-0000-000000000972');
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000971',true);
insert into public.kr_profiles(id,display_name,username,discoverable) values(auth.uid(),'Author','author971',true);
select set_config('test.album',public.kr_profile_content_create('Album','image','post')::text,true);
select public.kr_post_gallery_prepare(current_setting('test.album')::uuid,2);
select set_config('test.base',auth.uid()::text||'/'||current_setting('test.album')||'/',true);
insert into storage.objects(bucket_id,name) values('kr-post-media',current_setting('test.base')||'image.jpg'),('kr-post-media',current_setting('test.base')||'gallery-1.jpg'),('kr-post-media',current_setting('test.base')||'gallery-2.jpg');
select public.kr_post_publish(current_setting('test.album')::uuid);
select public.kr_profile_photo_remove(current_setting('test.album')::uuid,current_setting('test.base')||'image.jpg');
do $$ begin
 if not exists(select 1 from public.kr_profile_posts_v3(auth.uid(),'all',0,false) where id=current_setting('test.album')::uuid and media_key=current_setting('test.base')||'gallery-1.jpg' and photo_count=2) then raise exception 'album cover not updated';end if;
 if public.kr_post_gallery(current_setting('test.album')::uuid)<>array[current_setting('test.base')||'gallery-2.jpg'] then raise exception 'gallery incorrect';end if;
end $$;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000972',true);
insert into public.kr_profiles(id,display_name,username,discoverable) values(auth.uid(),'Reader','reader972',true);
do $$ begin
 if public.kr_profile_photo_keys(current_setting('test.album')::uuid) is not null then raise exception 'foreign management keys';end if;
 if public.kr_post_media_access(current_setting('test.base')||'image.jpg',false) then raise exception 'deleted slot accessible';end if;
 if not public.kr_post_media_access(current_setting('test.base')||'gallery-1.jpg',false) then raise exception 'live slot inaccessible';end if;
 begin perform public.kr_profile_photo_remove(current_setting('test.album')::uuid,current_setting('test.base')||'gallery-1.jpg');raise exception 'foreign remove accepted';exception when insufficient_privilege then null;end;
end $$;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000971',true);
select public.kr_profile_photo_remove(current_setting('test.album')::uuid,current_setting('test.base')||'gallery-2.jpg');
do $$ begin
 if cardinality(public.kr_profile_photo_keys(current_setting('test.album')::uuid))<>1 then raise exception 'wrong remaining count';end if;
 begin perform public.kr_profile_photo_remove(current_setting('test.album')::uuid,current_setting('test.base')||'gallery-1.jpg');raise exception 'last photo removed';exception when raise_exception then if sqlerrm<>'Последнее фото можно удалить вместе с записью' then raise;end if;end;
end $$;
rollback;
