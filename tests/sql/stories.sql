\set ON_ERROR_STOP on
begin;
insert into auth.users(id) values ('00000000-0000-0000-0000-000000000961'),('00000000-0000-0000-0000-000000000962');
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000961',true);
insert into public.kr_profiles(id,display_name,username) values(auth.uid(),'Story author','story961');
select public.kr_story_prepare('image','private','Private story') as sid \gset
select set_config('test.story',:'sid',true);
insert into storage.objects(bucket_id,name) values('kr-story-media',auth.uid()::text||'/'||current_setting('test.story')||'/image.jpg');
select public.kr_story_publish(current_setting('test.story')::uuid);
do $$ begin if not exists(select 1 from public.kr_story_list() where id=current_setting('test.story')::uuid) then raise exception 'own story missing';end if;end $$;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000962',true);
insert into public.kr_profiles(id,display_name,username) values(auth.uid(),'Story viewer','story962');
do $$ begin if exists(select 1 from public.kr_story_list() where id=current_setting('test.story')::uuid) then raise exception 'private story leaked';end if;
 if exists(select 1 from storage.objects where bucket_id='kr-story-media') then raise exception 'private asset leaked';end if;
 begin perform public.kr_story_remove(current_setting('test.story')::uuid);raise exception 'foreign removal';exception when insufficient_privilege then null;end;
end $$;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000961',true);
select public.kr_story_remove(current_setting('test.story')::uuid);
do $$ begin if exists(select 1 from public.kr_story_list()) then raise exception 'deleted story visible';end if;end $$;
rollback;
