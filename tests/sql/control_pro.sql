\set ON_ERROR_STOP on
begin;
insert into auth.users(id) values ('00000000-0000-0000-0000-000000000121'),('00000000-0000-0000-0000-000000000122');
insert into public.kr_roles(user_id,role) values('00000000-0000-0000-0000-000000000121','super_admin');
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000121',true);
insert into public.kr_profiles(id,display_name,username,bio) values(auth.uid(),'Owner 121','owner121','');
select public.kr_activity_ping();
select public.kr_spam_set(20,6,3,'Test limits');
select public.kr_schedule_create('Scheduled text',now()+interval '2 minutes',null) as scheduled \gset
select public.kr_schedule_create('Cancelled text',now()+interval '3 minutes',null) as cancelled \gset
select public.kr_schedule_cancel(:'cancelled');
select set_config('test.cancelled',:'cancelled',true);
select public.kr_news_create('Restore test','members','none','{}',null,'general',false) as post \gset
select public.kr_admin_hide('post',:'post','Test moderation');
select public.kr_restore_item('post',:'post','Test restoration');
select set_config('test.scheduled',:'scheduled',true),set_config('test.post',:'post',true);
do $test$ begin
 if not exists(select 1 from public.kr_control_analytics(7) where active_users>0) then raise exception 'analytics missing';end if;
 if not exists(select 1 from public.kr_news_feed('all','',0,'') where id=current_setting('test.post')::uuid) then raise exception 'restore failed';end if;
end $test$;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000122',true);
insert into public.kr_profiles(id,display_name,username,bio) values(auth.uid(),'Member 122','member122','');
select public.kr_deletion_request(false);
select public.kr_chat_create('Rate limit test') as cid \gset
select set_config('test.chat',:'cid',true);
do $test$ begin
 if public.kr_deletion_status()<>'pending' or public.kr_my_export('profile')->>'username'<>'member122' then raise exception 'account tools failed';end if;
 if jsonb_array_length(public.kr_my_export('posts'))<>0 then raise exception 'foreign export';end if;
 begin perform public.kr_control_analytics(7);raise exception 'analytics leaked';exception when insufficient_privilege then null;end;
 begin perform public.kr_schedule_run();raise exception 'worker accessible';exception when insufficient_privilege then null;end;
 begin perform public.kr_schedule_create('Unauthorized',now()+interval '2 minutes',null);raise exception 'schedule bypass';exception when insufficient_privilege then null;end;
end $test$;
reset role;
insert into auth.sessions(id,user_id) values('00000000-0000-0000-0000-000000000221','00000000-0000-0000-0000-000000000121'),('00000000-0000-0000-0000-000000000222','00000000-0000-0000-0000-000000000122');
update public.kr_spam_limits set messages=5 where id=1;
set local role authenticated;
do $test$ begin
 if (select count(*) from public.kr_my_sessions())<>1 or not exists(select 1 from public.kr_my_sessions() where id='00000000-0000-0000-0000-000000000222') then raise exception 'session isolation failed';end if;
 for i in 1..5 loop perform public.kr_chat_send(current_setting('test.chat')::uuid,'Test message','text',null);end loop;
 begin perform public.kr_chat_send(current_setting('test.chat')::uuid,'Over limit','text',null);raise exception 'spam bypass';exception when raise_exception then if sqlerrm<>'Слишком много действий. Повторите через минуту.' then raise;end if;end;
end $test$;
reset role;
update public.kr_scheduled_posts set due_at=now()-interval '1 minute' where id=current_setting('test.scheduled')::uuid;
select public.kr_schedule_run();
do $test$ begin
 if exists(select 1 from public.kr_posts where body='Cancelled text') then raise exception 'cancelled publication leaked';end if;
 if not exists(select 1 from public.kr_scheduled_posts where id=current_setting('test.scheduled')::uuid and state='published') then raise exception 'schedule worker failed';end if;
end $test$;
rollback;
