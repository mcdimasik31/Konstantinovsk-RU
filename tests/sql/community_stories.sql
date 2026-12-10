\set ON_ERROR_STOP on
begin;
insert into auth.users(id) values ('00000000-0000-0000-0000-000000000971'),('00000000-0000-0000-0000-000000000972');
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000971',true);
insert into public.kr_profiles(id,display_name,username) values(auth.uid(),'Community owner','story971');
select public.kr_c_create('Story group','storygroup971','','group','closed') as cid \gset
select set_config('test.community',:'cid',true);
select public.kr_story_prepare_community(current_setting('test.community')::uuid,'image','Community story') as sid \gset
select set_config('test.story',:'sid',true);
insert into storage.objects(bucket_id,name) values('kr-story-media',auth.uid()::text||'/'||current_setting('test.story')||'/image.jpg');
select public.kr_story_publish(current_setting('test.story')::uuid);
do $$ begin
 if not exists(select 1 from public.kr_story_list_v2(current_setting('test.community')::uuid) where id=current_setting('test.story')::uuid and author_name='Story group') then raise exception 'community story missing';end if;
 if exists(select 1 from public.kr_story_list() where id=current_setting('test.story')::uuid) then raise exception 'legacy personal story leak';end if;
end $$;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000972',true);
insert into public.kr_profiles(id,display_name,username) values(auth.uid(),'Outsider','story972');
do $$ begin
 if exists(select 1 from public.kr_story_list_v2(current_setting('test.community')::uuid)) then raise exception 'closed community story leaked';end if;
 if exists(select 1 from storage.objects where bucket_id='kr-story-media') then raise exception 'closed community asset leaked';end if;
 begin perform public.kr_story_prepare_community(current_setting('test.community')::uuid,'image','Bypass');raise exception 'unauthorized publish';exception when insufficient_privilege then null;end;
end $$;
rollback;
