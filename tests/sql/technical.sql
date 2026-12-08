\set ON_ERROR_STOP on
begin;
insert into auth.users(id) values ('00000000-0000-0000-0000-000000000061'),('00000000-0000-0000-0000-000000000062'),('00000000-0000-0000-0000-000000000063');
insert into public.kr_roles(user_id,role) values('00000000-0000-0000-0000-000000000061','super_admin');
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000061',true);
insert into public.kr_profiles(id,display_name,username,bio,discoverable) values(auth.uid(),'First','first61','',true);
select public.kr_push_register('synthetic-device-token-first61');
select public.kr_post_create('Test post','members','none','{}',null) as pid \gset
select set_config('test.pid', :'pid',true);
select public.kr_admin_announce('Test announcement','Synthetic content');
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000062',true);
insert into public.kr_profiles(id,display_name,username,bio,discoverable) values(auth.uid(),'Second','second62','',true);
select public.kr_social_action('00000000-0000-0000-0000-000000000061','request_friend');
select public.kr_post_action(current_setting('test.pid')::uuid,'comment','Test comment');
select public.kr_post_action(current_setting('test.pid')::uuid,'react','like');
select public.kr_post_action(current_setting('test.pid')::uuid,'react','love');
do $$ begin
 if public.kr_notice_count()<>1 then raise exception 'other notices leaked';end if;
 if exists(select 1 from public.kr_notice_signal) then raise exception 'signal leaked';end if;
 begin perform public.kr_push_claim();raise exception 'queue accessible';exception when insufficient_privilege then null;end;
 begin perform count(*) from public.kr_push_devices;raise exception 'tokens accessible';exception when insufficient_privilege then null;end;
end $$;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000061',true);
select public.kr_social_action('00000000-0000-0000-0000-000000000062','accept_friend');
select public.kr_chat_open('00000000-0000-0000-0000-000000000062') as cid \gset
select set_config('test.cid', :'cid',true);
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000062',true);
select public.kr_chat_send(current_setting('test.cid')::uuid,'Synthetic message','text',null);
select public.kr_chat_send(current_setting('test.cid')::uuid,'','voice',null);
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000061',true);
do $$ begin
 if public.kr_notice_count()<>4 then raise exception 'notice count or duplicate mismatch: %',public.kr_notice_count();end if;
 if (select count(*) from public.kr_notice_list(0) where kind='message')<>1 then raise exception 'draft message notification';end if;
 if (select feed_version from public.kr_public_signal where id=1)<1 then raise exception 'feed invalidation missing';end if;
end $$;
reset role;
do $$ begin
 if (select count(*) from public.kr_push_queue)<>3 then raise exception 'queue count';end if;
 if (select count(*) from public.kr_push_claim())<>3 then raise exception 'worker claim count';end if;
 if exists(select 1 from public.kr_push_claim()) then raise exception 'lease ignored';end if;
end $$;
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000061',true);
select public.kr_notice_read(null,false);
do $$ begin if public.kr_notice_count()<>0 then raise exception 'mark all read failed';end if;end $$;
select public.kr_social_action('00000000-0000-0000-0000-000000000062','block');
do $$ begin
 if exists(select 1 from public.kr_notice_list(0) where kind<>'system') then raise exception 'blocked actor notice leak';end if;
end $$;
select public.kr_push_unregister('synthetic-device-token-first61');
reset role;
do $$ begin if exists(select 1 from public.kr_push_queue) then raise exception 'device queue not removed';end if;end $$;
set local role anon;
do $$ begin
 if public.kr_distribution_info()->>'version' is not null then raise exception 'alpha release activated';end if;
 begin perform public.kr_notice_list(0);raise exception 'anonymous notices';exception when insufficient_privilege then null;end;
end $$;
rollback;
