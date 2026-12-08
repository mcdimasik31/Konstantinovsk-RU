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
select public.kr_chat_preferences_set(:'cid',true,true);
select public.kr_city_write(null,'business','shop','Brand test','Business description',null,'',null,'') as business \gset
select public.kr_city_action(:'business','publish','');
insert into storage.objects(bucket_id,name) values('kr-business-branding',:'business'||'/cover.jpg');
select public.kr_business_branding_set(:'business','cover',true);
select set_config('test.business',:'business',true);
select set_config('test.design',:'cid',true);
do $test$ begin
 if not exists(select 1 from public.kr_chat_preferences_get(array[current_setting('test.design')::uuid]) where pinned and muted) then raise exception 'preferences missing';end if;
 if public.kr_business_branding_get(current_setting('test.business')::uuid)->>'cover'<>'true' then raise exception 'branding missing';end if;
 if not exists(select 1 from public.kr_chat_design_get(array[current_setting('test.design')::uuid]) where avatar and handle='group131' and can_manage) then raise exception 'design not saved';end if;
end $test$;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000132',true);
insert into public.kr_profiles(id,display_name,username,bio) values(auth.uid(),'Member 132','member132','');
do $test$ begin
 if exists(select 1 from public.kr_chat_design_get(array[current_setting('test.design')::uuid])) or exists(select 1 from storage.objects where bucket_id='kr-chat-design') then raise exception 'private design leaked';end if;
 if exists(select 1 from public.kr_chat_preferences_get(array[current_setting('test.design')::uuid])) then raise exception 'preferences leaked';end if;
 begin perform public.kr_chat_preferences_set(current_setting('test.design')::uuid,false,false);raise exception 'foreign preferences';exception when insufficient_privilege then null;end;
 begin perform public.kr_business_branding_set(current_setting('test.business')::uuid,'cover',false);raise exception 'foreign branding';exception when insufficient_privilege then null;end;
 begin perform public.kr_chat_design_save(current_setting('test.design')::uuid,'Other','Description','Rules','other');raise exception 'unauthorized edit';exception when insufficient_privilege then null;end;
end $test$;
reset role;
do $test$ begin
 if public.kr_chat_push_permitted('00000000-0000-0000-0000-000000000131','message',current_setting('test.design')::uuid) then raise exception 'mute failed';end if;
end $test$;
rollback;
