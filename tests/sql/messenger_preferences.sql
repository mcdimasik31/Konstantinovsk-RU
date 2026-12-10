\set ON_ERROR_STOP on
begin;
insert into auth.users(id) values ('00000000-0000-0000-0000-000000000a11'),('00000000-0000-0000-0000-000000000a12');
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000a11',true);
insert into public.kr_profiles(id,display_name,username,discoverable) values(auth.uid(),'Author','authora11',true);
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000a12',true);
insert into public.kr_profiles(id,display_name,username,discoverable) values(auth.uid(),'Reader','readera12',true);
select public.kr_social_action('00000000-0000-0000-0000-000000000a11','request_friend');
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000a11',true);
select public.kr_social_action('00000000-0000-0000-0000-000000000a12','accept_friend');
select set_config('test.cid',public.kr_chat_open('00000000-0000-0000-0000-000000000a12')::text,true);
select public.kr_chat_personal_set(current_setting('test.cid')::uuid,'forest',true,3600);
select public.kr_chat_preferences_set(current_setting('test.cid')::uuid,true,true);
do $$ begin
 if not exists(select 1 from public.kr_chat_personal_get(array[current_setting('test.cid')::uuid]) where background='forest' and data_saver and not muted and mute_until>now()) then raise exception 'preferences missing or mute made permanent';end if;
end $$;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000a12',true);
do $$ begin
 if not exists(select 1 from public.kr_chat_personal_get(array[current_setting('test.cid')::uuid]) where background='default' and not data_saver and mute_until is null) then raise exception 'preference leak';end if;
end $$;
reset role;
do $$ begin
 if public.kr_chat_push_permitted('00000000-0000-0000-0000-000000000a11','message',current_setting('test.cid')::uuid) then raise exception 'muted push allowed';end if;
end $$;
update public.kr_chat_members set mute_until=now()-interval '1 second' where chat_id=current_setting('test.cid')::uuid and user_id='00000000-0000-0000-0000-000000000a11';
do $$ begin
 if not public.kr_chat_push_permitted('00000000-0000-0000-0000-000000000a11','message',current_setting('test.cid')::uuid) then raise exception 'mute did not expire';end if;
end $$;
rollback;
