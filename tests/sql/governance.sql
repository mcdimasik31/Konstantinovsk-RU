\set ON_ERROR_STOP on
begin;
insert into auth.users(id) values ('00000000-0000-0000-0000-000000000091'),('00000000-0000-0000-0000-000000000092'),('00000000-0000-0000-0000-000000000093'),('00000000-0000-0000-0000-000000000094');
insert into public.kr_roles(user_id,role) values('00000000-0000-0000-0000-000000000091','super_admin'),('00000000-0000-0000-0000-000000000092','admin'),('00000000-0000-0000-0000-000000000093','moderator');
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000091',true);
insert into public.kr_profiles(id,display_name,username,bio) values(auth.uid(),'Super 91','super91','');
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000092',true);
insert into public.kr_profiles(id,display_name,username,bio) values(auth.uid(),'Admin 92','admin92','');
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000093',true);
insert into public.kr_profiles(id,display_name,username,bio) values(auth.uid(),'Moderator 93','moderator93','');
select public.kr_post_create('Staff publication','members','none','{}',null) as post \gset
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000094',true);
insert into public.kr_profiles(id,display_name,username,bio) values(auth.uid(),'Member 94','member94','');
do $test$ begin
 begin perform public.kr_post_create('Member post','members','none','{}',null);raise exception 'member published';exception when insufficient_privilege then null;end;
 begin perform public.kr_admin_user_action(auth.uid(),'admin','Test escalation',null);raise exception 'member promoted self';exception when insufficient_privilege then null;end;
 begin perform public.kr_entity_queue(0);raise exception 'queue leaked';exception when insufficient_privilege then null;end;
end $test$;
select public.kr_post_action(:'post'::uuid,'comment','Member comment');
select public.kr_c_create('Community','unique94','Test community','group','open') as cid \gset
select set_config('test.cid',:'cid',true);
select public.kr_entity_request('community',:'cid'::uuid,'Test community request');
select public.kr_c_create('Second community','second94','Test second community','channel','open') as cid2 \gset
select set_config('test.cid2',:'cid2',true);
select public.kr_entity_request('community',:'cid2'::uuid,'Test second request');
select public.kr_share_create('community',:'cid'::uuid) as link \gset
select set_config('test.link',:'link',true);
select public.kr_city_chat_join() as city \gset
select set_config('test.city',:'city',true);
select public.kr_chat_send(:'city'::uuid,'Hello from member','text',null);
do $test$ begin
 if public.kr_handle_available('@Unique94') then raise exception 'handle duplicate';end if;
 if public.kr_share_create('community',current_setting('test.cid')::uuid)<>current_setting('test.link')::uuid then raise exception 'link unstable';end if;
end $test$;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000093',true);
select public.kr_entity_review('community',:'cid'::uuid,'approved','');
select public.kr_entity_review('community',:'cid2'::uuid,'rejected','Недостаточно сведений');
select public.kr_city_chat_join();
do $test$ begin
 if not exists(select 1 from public.kr_badges('community',array[current_setting('test.cid')::uuid]) where badge='green') then raise exception 'green badge missing';end if;
 if not exists(select 1 from public.kr_chat_messages(current_setting('test.city')::uuid,null) where body='Hello from member') then raise exception 'city chat unavailable';end if;
 if public.kr_share_resolve(current_setting('test.link')::uuid)->>'title'<>'Community' then raise exception 'link failed';end if;
end $test$;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000092',true);
select public.kr_admin_public_edit('post',:'post'::uuid,'','Edited by administration','Test correction');
select public.kr_admin_user_action('00000000-0000-0000-0000-000000000094','admin','Test admin appointment',null);
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000094',true);
do $test$ begin
 if public.kr_entity_status('community',current_setting('test.cid2')::uuid)->>'reason'<>'Недостаточно сведений' then raise exception 'rejection reason missing';end if;
end $test$;
select public.kr_admin_user_action('00000000-0000-0000-0000-000000000092','moderator','Test peer demotion',null);
do $test$ begin
 begin perform public.kr_admin_user_action('00000000-0000-0000-0000-000000000091','member','Test owner protection',null);raise exception 'super admin demoted';exception when insufficient_privilege then null;end;
 if not exists(select 1 from public.kr_badges('profile',array[auth.uid()]) where badge='blue') then raise exception 'blue badge missing';end if;
end $test$;
rollback;
