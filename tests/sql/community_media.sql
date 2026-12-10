\set ON_ERROR_STOP on
begin;
insert into auth.users(id) values ('00000000-0000-0000-0000-000000000a31'),('00000000-0000-0000-0000-000000000a32');
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000a31',true);
insert into public.kr_profiles(id,display_name,username) values(auth.uid(),'Owner','ownera31');
select set_config('test.cid',public.kr_c_create_auto('Media group','','group','closed')::text,true);
select set_config('test.pid',public.kr_c_media_prepare(current_setting('test.cid')::uuid,'Album',true,'image',2)::text,true);
select set_config('test.path',current_setting('test.cid')||'/'||current_setting('test.pid')||'/',true);
insert into storage.objects(bucket_id,name) values('kr-community-post-media',current_setting('test.path')||'photo-1.jpg');
do $$ begin
 if exists(select 1 from public.kr_c_posts_media(current_setting('test.cid')::uuid,'',false,0,'all')) then raise exception 'draft visible';end if;
 begin perform public.kr_c_media_publish(current_setting('test.pid')::uuid);raise exception 'partial publish accepted';exception when raise_exception then if sqlerrm<>'Не все файлы загружены' then raise;end if;end;
end $$;
insert into storage.objects(bucket_id,name) values('kr-community-post-media',current_setting('test.path')||'photo-2.jpg');
select public.kr_c_media_publish(current_setting('test.pid')::uuid);
select public.kr_c_media_publish(current_setting('test.pid')::uuid);
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000a32',true);
insert into public.kr_profiles(id,display_name,username) values(auth.uid(),'Reader','readera32');
do $$ begin
 if exists(select 1 from public.kr_c_posts_media(current_setting('test.cid')::uuid,'',false,0,'all')) or exists(select 1 from storage.objects where bucket_id='kr-community-post-media') then raise exception 'private media leaked';end if;
 begin perform public.kr_c_post_like(current_setting('test.pid')::uuid,true);raise exception 'foreign like accepted';exception when insufficient_privilege then null;end;
end $$;
select public.kr_c_join(current_setting('test.cid')::uuid);
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000a31',true);
select public.kr_c_manage(current_setting('test.cid')::uuid,'00000000-0000-0000-0000-000000000a32','approve');
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000a32',true);
select public.kr_c_post_view(current_setting('test.pid')::uuid);
select public.kr_c_post_view(current_setting('test.pid')::uuid);
select public.kr_c_post_like(current_setting('test.pid')::uuid,true);
do $$ begin
 if not exists(select 1 from public.kr_c_posts_media(current_setting('test.cid')::uuid,'',false,0,'image') where cardinality(media_keys)=2 and views=1 and likes=1 and mine) then raise exception 'media counters failed';end if;
 if (select count(*) from storage.objects where bucket_id='kr-community-post-media')<>2 then raise exception 'reader access missing';end if;
 if public.kr_c_post_asset_access(current_setting('test.path')||'photo-1.jpg',true) then raise exception 'reader may write';end if;
end $$;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000a31',true);
select public.kr_c_post_action(current_setting('test.pid')::uuid,'delete','');
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000a32',true);
do $$ begin
 if exists(select 1 from storage.objects where bucket_id='kr-community-post-media') then raise exception 'deleted media visible';end if;
end $$;
rollback;
