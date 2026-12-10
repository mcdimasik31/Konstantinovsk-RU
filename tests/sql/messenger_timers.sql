\set ON_ERROR_STOP on
begin;
insert into auth.users(id) values ('00000000-0000-0000-0000-000000000a01'),('00000000-0000-0000-0000-000000000a02');
select public.kr_chat_timer_run();
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000a01',true);
insert into public.kr_profiles(id,display_name,username,discoverable) values(auth.uid(),'Author','authora01',true);
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000a02',true);
insert into public.kr_profiles(id,display_name,username,discoverable) values(auth.uid(),'Reader','readera02',true);
select public.kr_social_action('00000000-0000-0000-0000-000000000a01','request_friend');
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000a01',true);
select public.kr_social_action('00000000-0000-0000-0000-000000000a02','accept_friend');
select set_config('test.cid',public.kr_chat_open('00000000-0000-0000-0000-000000000a02')::text,true);
select set_config('test.schedule',public.kr_chat_schedule(current_setting('test.cid')::uuid,'Scheduled',clock_timestamp()+interval '5 minutes')::text,true);
select set_config('test.cancel',public.kr_chat_schedule(current_setting('test.cid')::uuid,'Cancelled',clock_timestamp()+interval '5 minutes')::text,true);
select public.kr_chat_schedule_cancel(current_setting('test.cancel')::uuid);
select set_config('test.expire',public.kr_chat_send(current_setting('test.cid')::uuid,'Expire','text',null)::text,true);
select public.kr_chat_expiry_set(current_setting('test.expire')::uuid,3600);
do $$ begin
 if exists(select 1 from public.kr_chat_messages(current_setting('test.cid')::uuid,null) where body='Scheduled') then raise exception 'premature delivery';end if;
 begin perform public.kr_chat_timer_run();raise exception 'worker exposed';exception when insufficient_privilege then null;end;
end $$;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000a02',true);
do $$ begin
 if exists(select 1 from public.kr_chat_scheduled_list(current_setting('test.cid')::uuid)) then raise exception 'private schedule leak';end if;
 begin perform public.kr_chat_expiry_set(current_setting('test.expire')::uuid,0);raise exception 'foreign timer';exception when insufficient_privilege then null;end;
end $$;
reset role;
update public.kr_chat_scheduled set due_at=clock_timestamp()-interval '1 minute' where id in(current_setting('test.schedule')::uuid,current_setting('test.cancel')::uuid);
update public.kr_messages set expires_at=clock_timestamp()-interval '1 second' where id=current_setting('test.expire')::uuid;
select public.kr_chat_timer_run();
select public.kr_chat_timer_run();
set local role authenticated;
do $$ begin
 if (select count(*) from public.kr_chat_messages(current_setting('test.cid')::uuid,null) where body='Scheduled')<>1 then raise exception 'delivery missing or duplicate';end if;
 if exists(select 1 from public.kr_chat_messages(current_setting('test.cid')::uuid,null) where body='Cancelled' or id=current_setting('test.expire')::uuid) then raise exception 'cancel or expiry failed';end if;
end $$;
rollback;
