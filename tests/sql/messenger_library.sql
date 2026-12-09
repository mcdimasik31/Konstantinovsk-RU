\set ON_ERROR_STOP on
begin;
insert into auth.users(id) values ('00000000-0000-0000-0000-000000000991'),('00000000-0000-0000-0000-000000000992'),('00000000-0000-0000-0000-000000000993');
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000991',true);
insert into public.kr_profiles(id,display_name,username,discoverable) values(auth.uid(),'Author','author991',true);
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000992',true);
insert into public.kr_profiles(id,display_name,username,discoverable) values(auth.uid(),'Reader','reader992',true);
select public.kr_social_action('00000000-0000-0000-0000-000000000991','request_friend');
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000991',true);
select public.kr_social_action('00000000-0000-0000-0000-000000000992','accept_friend');
select set_config('test.cid',public.kr_chat_open('00000000-0000-0000-0000-000000000992')::text,true);
select set_config('test.a',public.kr_chat_send(current_setting('test.cid')::uuid,'First','text',null)::text,true);
select set_config('test.b',public.kr_chat_send(current_setting('test.cid')::uuid,'Second','text',null)::text,true);
select public.kr_chat_pin_set(current_setting('test.cid')::uuid,current_setting('test.a')::uuid,true);
select public.kr_chat_pin_set(current_setting('test.cid')::uuid,current_setting('test.b')::uuid,true);
select public.kr_chat_bookmark(current_setting('test.a')::uuid,true);
do $$ begin
 if (select count(*) from public.kr_chat_pins_list(current_setting('test.cid')::uuid))<>2 then raise exception 'pins missing';end if;
 if (select count(*) from public.kr_chat_bookmarks_list(0))<>1 then raise exception 'bookmark missing';end if;
 if (select count(*) from public.kr_chat_context(current_setting('test.cid')::uuid,current_setting('test.a')::uuid))<>2 then raise exception 'context missing';end if;
end $$;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000992',true);
do $$ begin
 if exists(select 1 from public.kr_chat_bookmarks_list(0)) then raise exception 'bookmark leak';end if;
 if (select count(*) from public.kr_chat_pins_list(current_setting('test.cid')::uuid))<>2 then raise exception 'shared pins missing';end if;
end $$;
select public.kr_chat_hide_for_me(current_setting('test.a')::uuid);
do $$ begin
 if exists(select 1 from public.kr_chat_context(current_setting('test.cid')::uuid,current_setting('test.a')::uuid)) then raise exception 'hidden target leaked';end if;
end $$;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000993',true);
insert into public.kr_profiles(id,display_name,username,discoverable) values(auth.uid(),'Third','third993',true);
do $$ begin
 if exists(select 1 from public.kr_chat_pins_list(current_setting('test.cid')::uuid)) or exists(select 1 from public.kr_chat_context(current_setting('test.cid')::uuid,current_setting('test.b')::uuid)) then raise exception 'outsider leak';end if;
 begin perform public.kr_chat_bookmark(current_setting('test.b')::uuid,true);raise exception 'unauthorized bookmark';exception when insufficient_privilege then null;end;
end $$;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000991',true);
select public.kr_chat_pin_set(current_setting('test.cid')::uuid,current_setting('test.b')::uuid,false);
select public.kr_chat_delete(current_setting('test.a')::uuid);
do $$ begin
 if exists(select 1 from public.kr_chat_bookmarks_list(0)) or exists(select 1 from public.kr_chat_pins_list(current_setting('test.cid')::uuid)) then raise exception 'deleted message leak';end if;
end $$;
rollback;
