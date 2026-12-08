\set ON_ERROR_STOP on
begin;
insert into auth.users(id) values ('00000000-0000-0000-0000-000000000111'),('00000000-0000-0000-0000-000000000112'),('00000000-0000-0000-0000-000000000113');
insert into public.kr_roles(user_id,role) values('00000000-0000-0000-0000-000000000111','admin');
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000111',true);
insert into public.kr_profiles(id,display_name,username,bio) values(auth.uid(),'Admin 111','admin111','');
select public.kr_chat_create('Private test') as cid \gset
select public.kr_chat_send(:'cid','Private message','text',null) as mid \gset
select public.kr_chat_draft_set(:'cid','Draft text');
select public.kr_chat_pin(:'cid',:'mid');
select public.kr_message_react(:'mid','like');
select public.kr_c_create('Social test','social111','Test community','group','open') as groupid \gset
select public.kr_c_post(:'groupid','Community post',false) as pid \gset
select public.kr_news_create('Gallery test','members','image','{}',null,'city',false) as gallery \gset
select public.kr_post_gallery_prepare(:'gallery',1);
select set_config('test.cid',:'cid',true),set_config('test.mid',:'mid',true),set_config('test.pid',:'pid',true),set_config('test.gallery',:'gallery',true);
do $test$ begin
 if public.kr_chat_draft_get(current_setting('test.cid')::uuid)<>'Draft text' then raise exception 'draft missing';end if;
 if not exists(select 1 from public.kr_chat_search(current_setting('test.cid')::uuid,'Private')) then raise exception 'search missing';end if;
 if public.kr_chat_extras(current_setting('test.cid')::uuid,array[current_setting('test.mid')::uuid])->'pin'->>'body'<>'Private message' then raise exception 'pin missing';end if;
end $test$;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000112',true);
insert into public.kr_profiles(id,display_name,username,bio) values(auth.uid(),'Member 112','member112','');
select public.kr_c_join(:'groupid');
select public.kr_c_comment(:'pid','Test comment');
select public.kr_push_pref_set(false,true,true,true,22,8);
do $test$ begin
 if public.kr_push_pref_get()->>'messages'<>'false' then raise exception 'push settings missing';end if;
end $test$;
do $test$ begin
 if exists(select 1 from public.kr_chat_search(current_setting('test.cid')::uuid,'Private')) or public.kr_chat_extras(current_setting('test.cid')::uuid,array[current_setting('test.mid')::uuid]) is not null or public.kr_chat_draft_get(current_setting('test.cid')::uuid) is not null then raise exception 'private chat leaked';end if;
 begin perform public.kr_message_react(current_setting('test.mid')::uuid,'love');raise exception 'foreign reaction';exception when insufficient_privilege then null;end;
 begin perform public.kr_chat_forward(current_setting('test.mid')::uuid,current_setting('test.cid')::uuid);raise exception 'foreign forward';exception when insufficient_privilege then null;end;
 if not exists(select 1 from public.kr_c_comments_list(current_setting('test.pid')::uuid) where body='Test comment') then raise exception 'comment missing';end if;
 if public.kr_post_gallery(current_setting('test.gallery')::uuid) is not null then raise exception 'unpublished gallery leaked';end if;
end $test$;
reset role;
do $test$ begin
 if public.kr_push_permitted('00000000-0000-0000-0000-000000000112','message','2026-12-08 12:00+03') or public.kr_push_permitted('00000000-0000-0000-0000-000000000112','reaction','2026-12-08 23:00+03') or not public.kr_push_permitted('00000000-0000-0000-0000-000000000112','reaction','2026-12-08 12:00+03') then raise exception 'push quiet settings invalid';end if;
end $test$;
rollback;
