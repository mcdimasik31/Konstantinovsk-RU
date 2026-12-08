\set ON_ERROR_STOP on
begin;
insert into auth.users(id) values ('00000000-0000-0000-0000-000000000131'),('00000000-0000-0000-0000-000000000132');
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000131',true);
insert into public.kr_profiles(id,display_name,username,bio) values(auth.uid(),'Owner 131','owner131','');
select public.kr_chat_create('Chat design') as cid \gset
select public.kr_chat_design_save(:'cid','New title','Description','Rules','@Group131');
insert into storage.objects(bucket_id,name) values('kr-chat-design',:'cid'||'/avatar.jpg');
select public.kr_chat_design_media(:'cid','avatar',true);
select set_config('test.design',:'cid',true);
do $test$ begin
 if not exists(select 1 from public.kr_chat_design_get(array[current_setting('test.design')::uuid]) where avatar and handle='group131' and can_manage) then raise exception 'design not saved';end if;
end $test$;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000132',true);
insert into public.kr_profiles(id,display_name,username,bio) values(auth.uid(),'Member 132','member132','');
do $test$ begin
 if exists(select 1 from public.kr_chat_design_get(array[current_setting('test.design')::uuid])) or exists(select 1 from storage.objects where bucket_id='kr-chat-design') then raise exception 'private design leaked';end if;
 begin perform public.kr_chat_design_save(current_setting('test.design')::uuid,'Other','Description','Rules','other');raise exception 'unauthorized edit';exception when insufficient_privilege then null;end;
end $test$;
rollback;
