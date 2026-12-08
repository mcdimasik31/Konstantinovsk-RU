\set ON_ERROR_STOP on
begin;
insert into auth.users(id) values ('00000000-0000-0000-0000-000000000821'),('00000000-0000-0000-0000-000000000822'),('00000000-0000-0000-0000-000000000823');
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000821',true);
insert into public.kr_profiles(id,display_name,username,bio,discoverable) values(auth.uid(),'First','pdf_first821','',true);
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000822',true);
insert into public.kr_profiles(id,display_name,username,bio,discoverable) values(auth.uid(),'Second','pdf_second822','',true);
select public.kr_social_action('00000000-0000-0000-0000-000000000821','request_friend');
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000821',true);
select public.kr_social_action('00000000-0000-0000-0000-000000000822','accept_friend');
select public.kr_chat_open('00000000-0000-0000-0000-000000000822') as cid \gset
select set_config('test.cid', :'cid',true);
select public.kr_chat_send(current_setting('test.cid')::uuid,'Hello','text',null) as mid \gset
select set_config('test.mid', :'mid',true);
select public.kr_chat_send(current_setting('test.cid')::uuid,'','document',null) as document \gset
select set_config('test.document', :'document',true);
do $$ begin
 if (select count(*) from public.kr_chat_messages(current_setting('test.cid')::uuid,null))<>1 then raise exception 'draft leaked';end if;
 begin perform public.kr_chat_publish(current_setting('test.document')::uuid);raise exception 'missing file allowed';exception when raise_exception then if sqlerrm<>'Файл не загружен' then raise;end if;end;
end $$;
insert into storage.objects(bucket_id,name) values('kr-chat-media',auth.uid()::text||'/'||current_setting('test.document')||'/document.pdf');
select public.kr_chat_publish(current_setting('test.document')::uuid);
select public.kr_chat_create('Test group') as gid \gset
select set_config('test.gid', :'gid',true);
select public.kr_chat_send(current_setting('test.gid')::uuid,'Before joining','text',null);
select public.kr_chat_invite(current_setting('test.gid')::uuid,'00000000-0000-0000-0000-000000000822');
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000823',true);
insert into public.kr_profiles(id,display_name,username,bio,discoverable) values(auth.uid(),'Outsider','pdf_outsider823','',true);
do $$ begin
 if exists(select 1 from public.kr_chat_messages(current_setting('test.cid')::uuid,null)) then raise exception 'outsider read';end if;
 if exists(select 1 from storage.objects where bucket_id='kr-chat-media') then raise exception 'outsider media';end if;
 if exists(select 1 from public.kr_chat_signal) then raise exception 'signal isolation failed';end if;
 begin perform public.kr_chat_send(current_setting('test.cid')::uuid,'Unauthorized','text',null);raise exception 'outsider send';exception when raise_exception then if sqlerrm<>'Чат недоступен' then raise;end if;end;
 begin perform public.kr_chat_open('00000000-0000-0000-0000-000000000821');raise exception 'nonfriend chat';exception when raise_exception then if sqlerrm<>'Диалог доступен только между друзьями' then raise;end if;end;
 begin perform count(*) from public.kr_messages;raise exception 'raw messages accessible';exception when insufficient_privilege then null;end;
end $$;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000822',true);
do $$ begin
 if (select count(*) from public.kr_chat_messages(current_setting('test.cid')::uuid,null))<>2 then raise exception 'member read failed';end if;
 if not exists(select 1 from storage.objects where bucket_id='kr-chat-media') then raise exception 'member attachment inaccessible';end if;
 if (select count(*) from public.kr_chat_signal)<>1 then raise exception 'signal access wrong';end if;
 if not exists(select 1 from public.kr_chat_list() where id=current_setting('test.cid')::uuid and unread=2) then raise exception 'unread count wrong';end if;
 begin perform public.kr_chat_edit(current_setting('test.mid')::uuid,'Foreign edit');raise exception 'foreign edit allowed';exception when raise_exception then if sqlerrm<>'Сообщение недоступно' then raise;end if;end;
 if not exists(select 1 from public.kr_chat_invitations() where id=current_setting('test.gid')::uuid) then raise exception 'missing invitation';end if;
end $$;
select public.kr_chat_read(current_setting('test.cid')::uuid,(select max(seq) from public.kr_chat_messages(current_setting('test.cid')::uuid,null)));
select public.kr_chat_set_typing(current_setting('test.cid')::uuid);
select public.kr_chat_invitation_answer(current_setting('test.gid')::uuid,true);
do $$ begin
 if exists(select 1 from public.kr_chat_messages(current_setting('test.gid')::uuid,null)) then raise exception 'prejoin history leaked';end if;
end $$;
select public.kr_chat_send(current_setting('test.gid')::uuid,'After joining','text',null);
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000821',true);
do $$ begin
 if not exists(select 1 from public.kr_chat_messages(current_setting('test.cid')::uuid,null) where read_by=1) then raise exception 'read receipt missing';end if;
 if not exists(select 1 from public.kr_chat_typing_names(current_setting('test.cid')::uuid) where display_name='Second') then raise exception 'typing missing';end if;
end $$;
select public.kr_social_action('00000000-0000-0000-0000-000000000822','block');
do $$ begin
 if exists(select 1 from public.kr_chat_messages(current_setting('test.cid')::uuid,null)) then raise exception 'blocked direct leaked';end if;
 if exists(select 1 from public.kr_chat_messages(current_setting('test.gid')::uuid,null) where sender_name='Second') then raise exception 'blocked group message leaked';end if;
end $$;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000822',true);
do $$ begin
 if exists(select 1 from storage.objects where bucket_id='kr-chat-media') then raise exception 'blocked media leaked';end if;
 if exists(select 1 from public.kr_chat_list() where id=current_setting('test.cid')::uuid) then raise exception 'blocked chat leaked';end if;
end $$;
select public.kr_chat_leave(current_setting('test.gid')::uuid);
do $$ begin if exists(select 1 from public.kr_chat_messages(current_setting('test.gid')::uuid,null)) then raise exception 'former member read';end if;end $$;
reset role;
set local role anon;
do $$ begin
 begin perform public.kr_chat_list();raise exception 'guest chat list';exception when insufficient_privilege then null;end;
end $$;
rollback;
