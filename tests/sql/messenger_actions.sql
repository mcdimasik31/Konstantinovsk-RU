\set ON_ERROR_STOP on
begin;
insert into auth.users(id) values ('00000000-0000-0000-0000-000000000981'),('00000000-0000-0000-0000-000000000982');
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000981',true);
insert into public.kr_profiles(id,display_name,username,discoverable) values(auth.uid(),'Author','author981',true);
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000982',true);
insert into public.kr_profiles(id,display_name,username,discoverable) values(auth.uid(),'Reader','reader982',true);
select public.kr_social_action('00000000-0000-0000-0000-000000000981','request_friend');
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000981',true);
select public.kr_social_action('00000000-0000-0000-0000-000000000982','accept_friend');
select set_config('test.cid',public.kr_chat_open('00000000-0000-0000-0000-000000000982')::text,true);
select set_config('test.first',public.kr_chat_send(current_setting('test.cid')::uuid,'First batch','text',null)::text,true);
select set_config('test.second',public.kr_chat_send(current_setting('test.cid')::uuid,'Second batch','text',null)::text,true);
select public.kr_chat_archive_set(current_setting('test.cid')::uuid,true);
do $$ begin
 if not(current_setting('test.cid')::uuid=any(public.kr_chat_archive_list())) then raise exception 'archive missing';end if;
 if (select count(*) from public.kr_chat_browse(current_setting('test.cid')::uuid,'batch','text',0))<>2 then raise exception 'search missing';end if;
end $$;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000982',true);
do $$ begin
 if cardinality(public.kr_chat_archive_list())<>0 then raise exception 'archive leaked';end if;
 begin perform public.kr_chat_batch(current_setting('test.cid')::uuid,array[current_setting('test.first')::uuid,current_setting('test.second')::uuid],'delete');raise exception 'foreign delete';exception when insufficient_privilege then null;end;
end $$;
select public.kr_chat_batch(current_setting('test.cid')::uuid,array[current_setting('test.first')::uuid],'hide');
do $$ begin
 if exists(select 1 from public.kr_chat_browse(current_setting('test.cid')::uuid,'First','all',0)) then raise exception 'hidden message in search';end if;
end $$;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000981',true);
select public.kr_chat_batch(current_setting('test.cid')::uuid,array[current_setting('test.first')::uuid,current_setting('test.second')::uuid],'forward',current_setting('test.cid')::uuid);
select public.kr_chat_batch(current_setting('test.cid')::uuid,array[current_setting('test.first')::uuid,current_setting('test.second')::uuid],'delete');
select public.kr_chat_archive_set(current_setting('test.cid')::uuid,false);
do $$ begin
 if cardinality(public.kr_chat_archive_list())<>0 or exists(select 1 from public.kr_chat_browse(current_setting('test.cid')::uuid,'','all',0) where id in(current_setting('test.first')::uuid,current_setting('test.second')::uuid)) then raise exception 'batch removal or restore failed';end if;
 if (select count(*) from public.kr_chat_browse(current_setting('test.cid')::uuid,'Пересланное','text',0))<>2 then raise exception 'forward missing';end if;
end $$;
rollback;
