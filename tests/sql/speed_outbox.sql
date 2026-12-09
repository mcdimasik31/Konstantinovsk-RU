\set ON_ERROR_STOP on
begin;
insert into auth.users(id) values ('00000000-0000-0000-0000-000000000931'),('00000000-0000-0000-0000-000000000932');
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000931',true);
insert into public.kr_profiles(id,display_name,username,discoverable) values(auth.uid(),'Sender','sender931',true);
select set_config('test.chat',public.kr_chat_create('Retry test')::text,true);
select public.kr_chat_draft_set(current_setting('test.chat')::uuid,'One message');
select set_config('test.first',public.kr_chat_send_once(current_setting('test.chat')::uuid,'One message',null,'00000000-0000-0000-0000-000000000933',auth.uid())::text,true);
do $$ begin
 if public.kr_chat_send_once(current_setting('test.chat')::uuid,'One message',null,'00000000-0000-0000-0000-000000000933',auth.uid())::text<>current_setting('test.first') then raise exception 'retry returned different ID';end if;
 if public.kr_chat_draft_get(current_setting('test.chat')::uuid)<>'' then raise exception 'draft not cleared';end if;
 if has_table_privilege('authenticated','public.kr_chat_send_receipts','select') then raise exception 'receipt table exposed';end if;
end $$;
reset role;
do $$ begin
 if (select count(*) from public.kr_messages where chat_id=current_setting('test.chat')::uuid and body='One message')<>1 then raise exception 'duplicate message';end if;
end $$;
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000932',true);
insert into public.kr_profiles(id,display_name,username) values(auth.uid(),'Other','other932');
do $$ begin
 begin perform public.kr_chat_send_once(current_setting('test.chat')::uuid,'Wrong account',null,'00000000-0000-0000-0000-000000000933','00000000-0000-0000-0000-000000000931');raise exception 'wrong account accepted';exception when insufficient_privilege then null;end;
end $$;
rollback;
