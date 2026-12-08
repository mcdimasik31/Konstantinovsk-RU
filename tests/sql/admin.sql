\set ON_ERROR_STOP on
begin;
insert into auth.users(id) values ('00000000-0000-0000-0000-000000000051'),('00000000-0000-0000-0000-000000000052'),('00000000-0000-0000-0000-000000000053');
insert into public.kr_roles(user_id,role) values('00000000-0000-0000-0000-000000000051','super_admin'),('00000000-0000-0000-0000-000000000052','admin');
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000051',true);
insert into public.kr_profiles(id,display_name,username,bio) values(auth.uid(),'Super','super51','');
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000052',true);
insert into public.kr_profiles(id,display_name,username,bio) values(auth.uid(),'Admin','admin52','');
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000053',true);
insert into public.kr_profiles(id,display_name,username,bio) values(auth.uid(),'Member','member53','');
select public.kr_post_create('Test public post','members','none','{}',null) as pid \gset
select set_config('test.pid', :'pid',true);
do $$ begin
 begin perform public.kr_admin_users('',0);raise exception 'ordinary user admin access';exception when insufficient_privilege then null;end;
 begin perform public.kr_admin_user_action(auth.uid(),'admin','Test escalation',null);raise exception 'role escalation';exception when insufficient_privilege then null;end;
end $$;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000052',true);
do $$ begin
 begin perform public.kr_admin_user_action('00000000-0000-0000-0000-000000000051','suspend','Test hierarchy',1);raise exception 'higher rank suspended';exception when insufficient_privilege then null;end;
 begin perform public.kr_admin_user_action('00000000-0000-0000-0000-000000000053','admin','Test escalation',null);raise exception 'admin granted role';exception when insufficient_privilege then null;end;
end $$;
select public.kr_admin_user_action('00000000-0000-0000-0000-000000000053','suspend','Test suspension',1);
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000053',true);
do $$ begin
 if not (public.kr_account_status()->>'suspended')::boolean then raise exception 'status missing';end if;
 if exists(select 1 from public.kr_profiles) then raise exception 'restricted profile read';end if;
 begin perform public.kr_post_create('Bypass','members','none','{}',null);raise exception 'restricted write';exception when insufficient_privilege then null;end;
 begin perform public.kr_chat_create('Bypass');raise exception 'restricted chat';exception when insufficient_privilege then null;end;
 begin perform public.kr_c_create('Bypass','bypass53','','group','open');raise exception 'restricted community';exception when insufficient_privilege then null;end;
 begin perform public.kr_city_write(null,'market','sell','Bypass','Test bypass',1,'',null,'');raise exception 'restricted city';exception when insufficient_privilege then null;end;
 begin insert into storage.objects(bucket_id,name) values('kr-profile-media',auth.uid()::text||'/avatar.jpg');raise exception 'restricted media write';exception when insufficient_privilege then null;end;
end $$;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000051',true);
select public.kr_admin_user_action('00000000-0000-0000-0000-000000000053','unsuspend','Test restoration',null);
select public.kr_admin_user_action('00000000-0000-0000-0000-000000000053','moderator','Test promotion',null);
select public.kr_admin_announce('Test city','Test announcement');
do $$ begin if (select count(*) from public.kr_admin_history(0))<4 then raise exception 'audit missing';end if;end $$;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000053',true);
do $$ begin
 if (public.kr_account_status()->>'suspended')::boolean then raise exception 'unsuspend failed';end if;
 if public.kr_account_status()->>'role'<>'moderator' then raise exception 'promotion missing';end if;
 if not exists(select 1 from public.kr_announcements() where title='Test city') then raise exception 'announcement missing';end if;
 begin perform public.kr_admin_history(0);raise exception 'moderator audit access';exception when insufficient_privilege then null;end;
end $$;

select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000052',true);
select public.kr_post_action(current_setting('test.pid')::uuid,'report','Test content complaint');
do $$ begin
 if not exists(select 1 from public.kr_admin_reports(0) where target_id=current_setting('test.pid')::uuid) then raise exception 'report missing';end if;
end $$;
select public.kr_admin_resolve('post',current_setting('test.pid')::uuid,auth.uid(),'hide','Test report resolution');
do $$ begin
 if exists(select 1 from public.kr_admin_reports(0) where target_id=current_setting('test.pid')::uuid) then raise exception 'resolved report returned';end if;
 if exists(select 1 from public.kr_feed('all','',0) where id=current_setting('test.pid')::uuid) then raise exception 'hidden post leaked';end if;
end $$;
rollback;
