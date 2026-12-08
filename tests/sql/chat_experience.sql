\set ON_ERROR_STOP on
begin;
insert into auth.users(id) values ('00000000-0000-0000-0000-000000000141'),('00000000-0000-0000-0000-000000000142'),('00000000-0000-0000-0000-000000000143');
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000141',true);
insert into public.kr_profiles(id,display_name,username,bio,discoverable) values(auth.uid(),'First 141','first141','',true);
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000142',true);
insert into public.kr_profiles(id,display_name,username,bio,discoverable) values(auth.uid(),'Second 142','second142','',true);
select public.kr_social_action('00000000-0000-0000-0000-000000000141','request_friend');
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000141',true);
select public.kr_social_action('00000000-0000-0000-0000-000000000142','accept_friend');
select public.kr_chat_open('00000000-0000-0000-0000-000000000142') as cid \gset
select public.kr_chat_send(:'cid','Personal hide test','text',null) as mid \gset
select public.kr_chat_send(:'cid','Delete everywhere test','text',null) as other \gset
select set_config('test.cid',:'cid',true),set_config('test.mid',:'mid',true),set_config('test.other',:'other',true);
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000142',true);
select public.kr_chat_hide_for_me(:'mid');
do $test$ begin
 if exists(select 1 from public.kr_chat_messages(current_setting('test.cid')::uuid,null) where id=current_setting('test.mid')::uuid) or exists(select 1 from public.kr_chat_search(current_setting('test.cid')::uuid,'Personal hide')) then raise exception 'hidden message leaked';end if;
 if cardinality(public.kr_chat_visible_ids(current_setting('test.cid')::uuid,array[current_setting('test.mid')::uuid]))<>0 then raise exception 'hidden id leaked';end if;
 begin perform public.kr_chat_delete(current_setting('test.other')::uuid);raise exception 'foreign global delete allowed';exception when raise_exception then if sqlerrm<>'Сообщение недоступно' then raise;end if;end;
end $test$;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000141',true);
do $test$ begin
 if not exists(select 1 from public.kr_chat_messages(current_setting('test.cid')::uuid,null) where id=current_setting('test.mid')::uuid) then raise exception 'personal hide affected sender';end if;
end $test$;
select public.kr_chat_delete(:'other');
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000142',true);
do $test$ begin
 if exists(select 1 from public.kr_chat_messages(current_setting('test.cid')::uuid,null)) then raise exception 'deleted message remained';end if;
end $test$;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000143',true);
insert into public.kr_profiles(id,display_name,username,bio,discoverable) values(auth.uid(),'Third 143','third143','',true);
do $test$ begin
 begin perform public.kr_chat_hide_for_me(current_setting('test.mid')::uuid);raise exception 'outsider hide';exception when insufficient_privilege then null;end;
end $test$;
rollback;
