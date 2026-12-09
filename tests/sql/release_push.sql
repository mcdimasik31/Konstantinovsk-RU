\set ON_ERROR_STOP on
begin;
insert into auth.users(id) values ('00000000-0000-0000-0000-000000000881'),('00000000-0000-0000-0000-000000000882'),('00000000-0000-0000-0000-000000000883');
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000881',true);
insert into public.kr_profiles(id,display_name,username,discoverable) values(auth.uid(),'Первый','first881',true);
select public.kr_push_register('testing-device-881-abcdefghijkl');
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000882',true);
insert into public.kr_profiles(id,display_name,username,discoverable) values(auth.uid(),'Второй','second882',true);
select public.kr_push_register('testing-device-882-abcdefghijkl');
select public.kr_social_action('00000000-0000-0000-0000-000000000881','request_friend');
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000881',true);
select set_config('test.request',(select id::text from public.kr_notice_list(0) where kind='friend_request'),true);
do $$ begin
 if not exists(select 1 from public.kr_notice_list(0) where kind='friend_request' and body like '%Второй (@second882)%') then raise exception 'missing sender';end if;
 if has_function_privilege('authenticated','public.kr_push_claim_v2()','execute') then raise exception 'worker token leak';end if;
end $$;
reset role;
do $$ begin
 if not exists(select 1 from public.kr_push_claim_v2() where event_kind='friend_request' and body like '%@second882%') then raise exception 'missing claimed payload';end if;
end $$;
set local role authenticated;
select public.kr_notice_friend_reply(current_setting('test.request')::uuid,true);
do $$ begin
 begin perform public.kr_notice_friend_reply(current_setting('test.request')::uuid,false);raise exception 'stale rejection accepted';exception when raise_exception then if sqlerrm<>'Заявка уже обработана' then raise;end if;end;
end $$;
select set_config('test.chat',public.kr_chat_open('00000000-0000-0000-0000-000000000882')::text,true);
select public.kr_chat_send(current_setting('test.chat')::uuid,'secret text','text',null);
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000882',true);
do $$ begin
 if not exists(select 1 from public.kr_notice_list(0) where kind='friend_accepted') then raise exception 'accept event missing';end if;
 if not exists(select 1 from public.kr_notice_list(0) where kind='message' and body like '%Первый%' and body not like '%secret text%') then raise exception 'chat payload wrong';end if;
end $$;
select public.kr_chat_preferences_set(current_setting('test.chat')::uuid,false,true);
select public.kr_push_pref_set_v2(true,true,true,false,22,8,false,true,true);
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000881',true);
select public.kr_chat_send(current_setting('test.chat')::uuid,'muted text','text',null);
reset role;
do $$ begin
 if exists(select 1 from public.kr_push_claim_v2() where event_kind='message' and recipient_id='00000000-0000-0000-0000-000000000882') then raise exception 'muted chat sent push';end if;
end $$;
update public.kr_distribution set version='9.9.99',download_url='https://github.com/mcdimasik31/Konstantinovsk-RU/releases/download/v9.9.99/test.apk' where id=1;
update public.kr_distribution set version='9.9.99' where id=1;
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000882',true);
do $$ begin
 if (select count(*) from public.kr_notice_list(0) where kind='release' and body like '%9.9.99%')<>1 then raise exception 'release missing or duplicate';end if;
end $$;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000883',true);
insert into public.kr_profiles(id,display_name,username) values(auth.uid(),'Outsider','outsider883');
do $$ begin
 begin perform public.kr_notice_friend_reply(current_setting('test.request')::uuid,true);raise exception 'foreign request accepted';exception when insufficient_privilege then null;end;
end $$;
rollback;
