\set ON_ERROR_STOP on
begin;
insert into auth.users(id) values ('00000000-0000-0000-0000-000000000851'),('00000000-0000-0000-0000-000000000852'),('00000000-0000-0000-0000-000000000853');
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000851',true);
insert into public.kr_profiles(id,display_name,username,discoverable) values(auth.uid(),'Sender','sender851',true);
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000852',true);
insert into public.kr_profiles(id,display_name,username,discoverable) values(auth.uid(),'Receiver','receiver852',true);
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000853',true);
insert into public.kr_profiles(id,display_name,username,discoverable) values(auth.uid(),'Outsider','outsider853',true);
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000851',true);
select public.kr_social_action('00000000-0000-0000-0000-000000000852','request_friend');
select public.kr_social_action('00000000-0000-0000-0000-000000000852','request_friend');
do $$ begin if exists(select 1 from public.kr_notice_list(0) where kind='friend_request') then raise exception 'sender received own request';end if;end $$;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000852',true);
do $$ begin
 if (select count(*) from public.kr_notice_list(0) where kind='friend_request' and not is_read)<>1 then raise exception 'request notification missing or duplicated';end if;
 if not exists(select 1 from public.kr_notice_list(0) n where n.kind='friend_request' and public.kr_notice_target(n.id)='{"friends":true}'::jsonb) then raise exception 'wrong notice target';end if;
end $$;
select set_config('test.friend_notice',(select id::text from public.kr_notice_list(0) where kind='friend_request'),true);
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000853',true);
do $$ begin if exists(select 1 from public.kr_notice_list(0) where kind='friend_request') or public.kr_notice_target(current_setting('test.friend_notice')::uuid) is not null then raise exception 'foreign request notice leaked';end if;end $$;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000852',true);
select public.kr_social_action('00000000-0000-0000-0000-000000000851','accept_friend');
do $$ begin if exists(select 1 from public.kr_notice_list(0) where kind='friend_request') then raise exception 'accepted request still visible';end if;end $$;
rollback;
