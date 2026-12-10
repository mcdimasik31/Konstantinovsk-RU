begin;
-- Session IDs are taken exclusively from the verified JWT, never from client input.
create or replace function public.kr_session_valid()
returns boolean language sql stable security definer set search_path='' as $$
 select case when auth.uid() is null then false
 when coalesce(nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'session_id','')='' then null
 else exists(select 1 from auth.sessions s where s.user_id=auth.uid() and s.id::text=(nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'session_id')) end
$$;
create or replace function public.kr_is_active()
returns boolean language sql stable security definer set search_path='' as $$
 select auth.uid() is not null and coalesce(public.kr_session_valid(),true) and not exists(select 1 from public.kr_suspensions s where s.user_id=auth.uid() and (s.expires_at is null or s.expires_at>now()))
$$;
create table if not exists public.kr_session_metadata(
 session_id uuid primary key references auth.sessions(id) on delete cascade,
 user_id uuid not null references auth.users(id) on delete cascade,
 platform text not null check(platform in('android','ios','web','other')),
 app_version text not null check(app_version ~ '^[0-9]{1,5}\.[0-9]{1,5}\.[0-9]{1,5}$'),
 last_seen timestamptz not null default now()
);
create table if not exists public.kr_session_history(
 session_id uuid primary key,user_id uuid not null references auth.users(id) on delete cascade,
 platform text not null,first_seen timestamptz not null default now()
);
create index if not exists kr_session_history_user on public.kr_session_history(user_id,first_seen desc);
alter table public.kr_session_metadata enable row level security;
alter table public.kr_session_history enable row level security;
revoke all on public.kr_session_metadata,public.kr_session_history from public,anon,authenticated;
create or replace function public.kr_session_touch(platform_value text,version_value text)
returns boolean language plpgsql security definer set search_path='' as $$
declare me uuid:=auth.uid(); valid boolean:=public.kr_session_valid(); sid uuid;
begin
 if valid is distinct from true then return valid;end if;
 if platform_value is null or platform_value not in('android','ios','web','other') or version_value is null or version_value !~ '^[0-9]{1,5}\.[0-9]{1,5}\.[0-9]{1,5}$' then raise exception 'Недопустимые метаданные' using errcode='22023';end if;
 select s.id into sid from auth.sessions s where s.user_id=me and s.id::text=(nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'session_id') for key share;
 if not found then return false;end if;
 insert into public.kr_session_metadata(session_id,user_id,platform,app_version,last_seen) values(sid,me,platform_value,version_value,clock_timestamp()) on conflict(session_id) do update set platform=excluded.platform,app_version=excluded.app_version,last_seen=excluded.last_seen where kr_session_metadata.user_id=me and (kr_session_metadata.last_seen<now()-interval '1 minute' or kr_session_metadata.app_version<>excluded.app_version);
 insert into public.kr_session_history(session_id,user_id,platform) values(sid,me,platform_value) on conflict do nothing;
 delete from public.kr_session_history where user_id=me and (first_seen<now()-interval '90 days' or session_id in(select h.session_id from public.kr_session_history h where h.user_id=me order by h.first_seen desc,h.session_id offset 100));
 return true;
end $$;
create or replace function public.kr_my_sessions_v2()
returns table(id uuid,created_at timestamptz,updated_at timestamptz,is_current boolean,platform text,app_version text,last_seen timestamptz)
language sql stable security definer set search_path='' as $$
 select s.id,s.created_at,s.updated_at,s.id::text=coalesce(nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'session_id',''),m.platform,m.app_version,m.last_seen
 from auth.sessions s left join public.kr_session_metadata m on m.session_id=s.id and m.user_id=s.user_id
 where s.user_id=auth.uid() and coalesce(public.kr_session_valid(),true) order by (s.id::text=coalesce(nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'session_id','')) desc,coalesce(m.last_seen,s.updated_at,s.created_at) desc limit 100
$$;
create or replace function public.kr_my_session_history()
returns table(id uuid,platform text,first_seen timestamptz)
language sql stable security definer set search_path='' as $$
 select h.session_id,h.platform,h.first_seen from public.kr_session_history h where h.user_id=auth.uid() and coalesce(public.kr_session_valid(),true) and h.first_seen>=now()-interval '90 days' order by h.first_seen desc,h.session_id limit 100
$$;
-- Old endpoint also respects revoked sessions.
create or replace function public.kr_my_sessions()
returns table(id uuid,created_at timestamptz,updated_at timestamptz,is_current boolean)
language sql stable security definer set search_path='' as $$
 select v.id,v.created_at,v.updated_at,v.is_current from public.kr_my_sessions_v2() v
$$;
create or replace function public.kr_my_export(section_value text,page_offset integer default 0)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare me uuid:=auth.uid(); off_value integer:=greatest(0,coalesce(page_offset,0)); result jsonb;
begin
 if me is null or public.kr_session_valid() is false then raise exception 'Недоступно' using errcode='42501';end if;
 if section_value='profile' then select jsonb_build_object('id',id,'display_name',display_name,'username',username,'bio',bio,'created_at',created_at,'visibility',visibility) into result from public.kr_profiles where id=me;
 elsif section_value='posts' then select coalesce(jsonb_agg(q),'[]') into result from (select id,body,audience,created_at,published_at from public.kr_posts where author=me and not deleted order by id limit 100 offset off_value) q;
 elsif section_value='messages' then select coalesce(jsonb_agg(q),'[]') into result from (select m.id,m.chat_id,m.body,m.kind,m.sent_at from public.kr_messages m join public.kr_chat_members cm on cm.chat_id=m.chat_id and cm.user_id=me where m.sender=me and not m.deleted and (m.expires_at is null or m.expires_at>now()) and m.sent_at>=cm.joined_at order by m.id limit 100 offset off_value) q;
 elsif section_value='city' then select coalesce(jsonb_agg(q),'[]') into result from (select id,category,title,description,price,address,contact,state,created_at from public.kr_city_entries where author=me and state<>'removed' order by id limit 100 offset off_value) q;
 elsif section_value='comments' then select coalesce(jsonb_agg(q),'[]') into result from (select id,post_id,body,created_at from public.kr_comments where author=me order by id limit 100 offset off_value) q;
 elsif section_value='community_posts' then select coalesce(jsonb_agg(q),'[]') into result from (select id,community_id,body,created_at from public.kr_community_posts where author=me and not deleted order by id limit 100 offset off_value) q;
 else raise exception 'Неизвестный раздел';end if;
 return result;
end $$;
create or replace function public.kr_deletion_request(cancel_value boolean default false)
returns void language plpgsql security definer set search_path='' as $$
begin
 if public.kr_session_valid() is false or auth.uid() is null or public.kr_admin_rank(auth.uid())=3 then raise exception 'Для владельца системы требуется отдельная процедура' using errcode='42501';end if;
 if cancel_value then update public.kr_deletion_requests set state='cancelled' where user_id=auth.uid();
 else insert into public.kr_deletion_requests(user_id) values(auth.uid()) on conflict(user_id) do update set state='pending',requested_at=now();end if;
end $$;
create or replace function public.kr_deletion_status()
returns text language sql stable security definer set search_path='' as $$
 select coalesce((select state from public.kr_deletion_requests where user_id=auth.uid() and public.kr_session_valid() is not false),'none')
$$;
-- Scheduled messages must obey the same configurable limit as ordinary messages.
create or replace function public.kr_chat_timer_run()
returns integer language plpgsql security definer set search_path='' as $$
declare r public.kr_chat_scheduled%rowtype; mid uuid; n integer:=0; expired record;
begin
 if not pg_catalog.pg_try_advisory_xact_lock(pg_catalog.hashtextextended('kr:chat:timer-worker',0)) then return 0;end if;
 for r in select * from public.kr_chat_scheduled where state='pending' and due_at<=clock_timestamp() order by due_at,id limit 40 for update skip locked loop
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(r.sender::text||':message',0));
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(r.cid::text,0));
  if exists(select 1 from public.kr_suspensions s where s.user_id=r.sender and (s.expires_at is null or s.expires_at>now())) or not exists(select 1 from public.kr_chat_members m join public.kr_chats c on c.id=m.chat_id where m.user_id=r.sender and m.chat_id=r.cid and (c.kind='group' or (public.kr_chat_friends(c.direct_lo,c.direct_hi) and exists(select 1 from public.kr_chat_members o where o.chat_id=c.id and o.user_id<>r.sender)))) then
   update public.kr_chat_scheduled set state='denied' where id=r.id;
  elsif pg_catalog.pg_try_advisory_xact_lock(pg_catalog.hashtextextended(r.sender::text||':spam:messages',0)) and (select count(*) from public.kr_messages where sender=r.sender and created_at>now()-interval '1 minute')<(select messages from public.kr_spam_limits where id=1) then
   insert into public.kr_messages(chat_id,sender,body,kind,sent_at) values(r.cid,r.sender,r.body,'text',clock_timestamp()) returning id into mid;
   update public.kr_chat_scheduled set state='sent',result_id=mid where id=r.id;
   perform public.kr_chat_notify(r.cid);n:=n+1;
  end if;
 end loop;
 for expired in with changed as (update public.kr_messages set deleted=true,body='' where id in(select id from public.kr_messages where not deleted and expires_at<=clock_timestamp() order by expires_at limit 500 for update skip locked) returning chat_id) select distinct chat_id from changed loop
  perform public.kr_chat_notify(expired.chat_id);
 end loop;
 delete from public.kr_chat_scheduled where state<>'pending' and due_at<now()-interval '30 days';
 insert into public.kr_chat_worker_state(id,last_run) values(1,clock_timestamp()) on conflict(id) do update set last_run=excluded.last_run;
 return n;
end $$;
revoke all on function public.kr_session_valid(),public.kr_session_touch(text,text),public.kr_my_sessions_v2(),public.kr_my_session_history() from public,anon,authenticated;
grant execute on function public.kr_session_valid(),public.kr_session_touch(text,text),public.kr_my_sessions_v2(),public.kr_my_session_history() to authenticated;
commit;
