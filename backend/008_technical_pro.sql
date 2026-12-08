begin;
-- Personal notification data is never exposed directly through Realtime.
create table if not exists public.kr_notices(
 id uuid primary key default gen_random_uuid(),recipient uuid not null references public.kr_profiles(id) on delete cascade,
 actor uuid not null references public.kr_profiles(id) on delete cascade,
 kind text not null check(kind in('message','comment','reaction')),
 target_id uuid not null,source_id uuid not null,created_at timestamptz not null default now(),read_at timestamptz,
 unique(recipient,kind,source_id,actor)
);
create index if not exists kr_notices_recipient_idx on public.kr_notices(recipient,created_at desc,id);
create table if not exists public.kr_announcement_reads(
 user_id uuid references public.kr_profiles on delete cascade,announcement_id uuid references public.kr_system_announcements on delete cascade,primary key(user_id,announcement_id)
);
create table if not exists public.kr_notice_signal(user_id uuid primary key references public.kr_profiles on delete cascade,version bigint not null default 0);
create table if not exists public.kr_public_signal(id integer primary key check(id=1),feed_version bigint not null default 0,announcement_version bigint not null default 0);
insert into public.kr_public_signal(id) values(1) on conflict do nothing;
alter table public.kr_public_signal replica identity full;
create table if not exists public.kr_push_devices(
 id uuid primary key default gen_random_uuid(),user_id uuid not null references public.kr_profiles on delete cascade,token text not null unique check(char_length(token) between 20 and 4096),updated_at timestamptz not null default now()
);
create index if not exists kr_push_devices_user_idx on public.kr_push_devices(user_id);
create table if not exists public.kr_push_queue(
 id uuid primary key default gen_random_uuid(),notice_id uuid not null references public.kr_notices on delete cascade,device_id uuid not null references public.kr_push_devices on delete cascade,
 attempts integer not null default 0,next_at timestamptz not null default now(),lease uuid,done boolean not null default false,created_at timestamptz not null default now(),unique(notice_id,device_id)
);
create index if not exists kr_push_queue_pending_idx on public.kr_push_queue(next_at) where not done;
alter table public.kr_notices enable row level security;
alter table public.kr_announcement_reads enable row level security;
alter table public.kr_notice_signal enable row level security;
alter table public.kr_public_signal enable row level security;
alter table public.kr_push_devices enable row level security;
alter table public.kr_push_queue enable row level security;
revoke all on public.kr_notices,public.kr_announcement_reads,public.kr_notice_signal,public.kr_public_signal,public.kr_push_devices,public.kr_push_queue from public,anon,authenticated;
grant select on public.kr_notice_signal,public.kr_public_signal to authenticated;
drop policy if exists kr_notice_signal_own on public.kr_notice_signal;
create policy kr_notice_signal_own on public.kr_notice_signal for select to authenticated using(user_id=(select auth.uid()) and public.kr_is_active());
drop policy if exists kr_public_signal_active on public.kr_public_signal;
create policy kr_public_signal_active on public.kr_public_signal for select to authenticated using(public.kr_is_active());
do $$ begin
 if exists(select 1 from pg_catalog.pg_publication where pubname='supabase_realtime') then
 if not exists(select 1 from pg_catalog.pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='kr_notice_signal') then alter publication supabase_realtime add table public.kr_notice_signal;end if;
 if not exists(select 1 from pg_catalog.pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='kr_public_signal') then alter publication supabase_realtime add table public.kr_public_signal;end if;
 end if;
end $$;
create or replace function public.kr_notice_allowed(who uuid,other uuid,event_kind text,item uuid,source uuid)
returns boolean language sql stable security definer set search_path='' as $$
 select who<>other and not public.kr_chat_blocked(who,other)
 and not exists(select 1 from public.kr_suspensions s where s.user_id=who and (s.expires_at is null or s.expires_at>now()))
 and case when event_kind='message' then exists(
 select 1 from public.kr_messages m join public.kr_chats c on c.id=m.chat_id join public.kr_chat_members cm on cm.chat_id=c.id and cm.user_id=who
 where m.id=source and c.id=item and m.sender=other and not m.deleted and m.sent_at is not null and m.sent_at>=cm.joined_at
 and (c.kind='group' or exists(select 1 from public.kr_chat_members x where x.chat_id=c.id and x.user_id=other)))
 when event_kind in('comment','reaction') then exists(
 select 1 from public.kr_posts p join public.kr_profiles a on a.id=p.author
 where p.id=item and p.author=who and not p.deleted and p.published_at is not null and p.original is null
 and p.audience<>'private' and a.visibility<>'private'
 and ((p.audience='members' and a.visibility='members') or public.kr_chat_friends(who,other))
 and (case when event_kind='comment' then exists(select 1 from public.kr_comments c where c.id=source and c.post_id=p.id and c.author=other)
 else exists(select 1 from public.kr_post_reactions r where r.post_id=p.id and r.user_id=other) end))
 else false end
$$;
create or replace function public.kr_notice_emit(who uuid,other uuid,event_kind text,item uuid,source uuid)
returns void language plpgsql security definer set search_path='' as $$
declare nid uuid;
begin
 if not coalesce(public.kr_notice_allowed(who,other,event_kind,item,source),false) then return;end if;
 insert into public.kr_notices(recipient,actor,kind,target_id,source_id) values(who,other,event_kind,item,source) on conflict do nothing returning id into nid;
 if nid is null then return;end if;
 insert into public.kr_notice_signal(user_id,version) values(who,1) on conflict(user_id) do update set version=kr_notice_signal.version+1;
 -- Only devices explicitly enrolled before the event; no historical push flood.
 insert into public.kr_push_queue(notice_id,device_id) select nid,d.id from public.kr_push_devices d where d.user_id=who and d.updated_at>now()-interval '30 days' order by d.id on conflict do nothing;
end $$;
create or replace function public.kr_notice_message_trigger()
returns trigger language plpgsql security definer set search_path='' as $$
declare recipient_id uuid;
begin
 if new.sent_at is null or new.deleted then return new;end if;
 if tg_op='UPDATE' then if old.sent_at is not null then return new;end if;end if;
 for recipient_id in select user_id from public.kr_chat_members where chat_id=new.chat_id and user_id<>new.sender order by user_id loop
 perform public.kr_notice_emit(recipient_id,new.sender,'message',new.chat_id,new.id);
 end loop;return new;
end $$;
create or replace function public.kr_notice_comment_trigger()
returns trigger language plpgsql security definer set search_path='' as $$
declare owner_id uuid;
begin
 select author into owner_id from public.kr_posts where id=new.post_id;
 perform public.kr_notice_emit(owner_id,new.author,'comment',new.post_id,new.id);return new;
end $$;
create or replace function public.kr_notice_reaction_trigger()
returns trigger language plpgsql security definer set search_path='' as $$
declare owner_id uuid;
begin
 select author into owner_id from public.kr_posts where id=new.post_id;
 perform public.kr_notice_emit(owner_id,new.user_id,'reaction',new.post_id,new.post_id);return new;
end $$;
drop trigger if exists kr_notice_message on public.kr_messages;
create trigger kr_notice_message after insert or update of sent_at on public.kr_messages for each row execute function public.kr_notice_message_trigger();
drop trigger if exists kr_notice_comment on public.kr_comments;
create trigger kr_notice_comment after insert on public.kr_comments for each row execute function public.kr_notice_comment_trigger();
drop trigger if exists kr_notice_reaction on public.kr_post_reactions;
create trigger kr_notice_reaction after insert on public.kr_post_reactions for each row execute function public.kr_notice_reaction_trigger();
-- Only an invalidation counter for member-visible posts, never a private post payload.
create or replace function public.kr_feed_signal_trigger()
returns trigger language plpgsql security definer set search_path='' as $$
declare was_public boolean:=false;is_public boolean:=false;
begin
 if tg_op<>'INSERT' then was_public:=old.audience='members' and old.published_at is not null and not old.deleted and old.original is null and exists(select 1 from public.kr_profiles p where p.id=old.author and p.visibility='members');end if;
 if tg_op<>'DELETE' then is_public:=new.audience='members' and new.published_at is not null and not new.deleted and new.original is null and exists(select 1 from public.kr_profiles p where p.id=new.author and p.visibility='members');end if;
 if was_public or is_public then update public.kr_public_signal set feed_version=feed_version+1 where id=1;end if;
 return null;
end $$;
drop trigger if exists kr_public_feed_changed on public.kr_posts;
create trigger kr_public_feed_changed after insert or update or delete on public.kr_posts for each row execute function public.kr_feed_signal_trigger();
create or replace function public.kr_feed_profile_trigger()
returns trigger language plpgsql security definer set search_path='' as $$
begin
 if (old.visibility='members' or new.visibility='members') and old.visibility is distinct from new.visibility and exists(select 1 from public.kr_posts p where p.author=new.id and p.audience='members' and p.published_at is not null and not p.deleted and p.original is null) then
 update public.kr_public_signal set feed_version=feed_version+1 where id=1;end if;
 return new;
end $$;
drop trigger if exists kr_public_profile_changed on public.kr_profiles;
create trigger kr_public_profile_changed after update of visibility on public.kr_profiles for each row execute function public.kr_feed_profile_trigger();
create or replace function public.kr_announcement_signal_trigger()
returns trigger language plpgsql security definer set search_path='' as $$
begin update public.kr_public_signal set announcement_version=announcement_version+1 where id=1;return null;end $$;
drop trigger if exists kr_announcement_changed on public.kr_system_announcements;
create trigger kr_announcement_changed after insert or update or delete on public.kr_system_announcements for each row execute function public.kr_announcement_signal_trigger();
create or replace function public.kr_notice_list(page_offset integer default 0)
returns table(id uuid,kind text,title text,body text,created_at timestamptz,is_read boolean)
language sql stable security definer set search_path='' as $$
 select q.id,q.kind,q.title,q.body,q.created_at,q.is_read from (
 select n.id,n.kind,case n.kind when 'message' then 'Новое сообщение' when 'comment' then 'Новый комментарий' else 'Новая реакция' end as title,
 case n.kind when 'message' then 'Откройте раздел «Чаты».' else 'Откройте свою ленту публикаций.' end as body,n.created_at,n.read_at is not null as is_read
 from public.kr_notices n where n.recipient=public.kr_active_uid() and public.kr_notice_allowed(n.recipient,n.actor,n.kind,n.target_id,n.source_id)
 union all select a.id,'system',a.title,a.body,a.created_at,exists(select 1 from public.kr_announcement_reads r where r.user_id=public.kr_active_uid() and r.announcement_id=a.id)
 from public.kr_system_announcements a where a.active and public.kr_is_active() and exists(select 1 from public.kr_profiles p where p.id=public.kr_active_uid())
 ) q order by q.created_at desc,q.id limit 30 offset greatest(0,least(coalesce(page_offset,0),3000))
$$;
create or replace function public.kr_notice_count()
returns bigint language sql stable security definer set search_path='' as $$
 select case when not public.kr_is_active() or not exists(select 1 from public.kr_profiles where id=auth.uid()) then 0 else
 (select count(*) from public.kr_notices n where n.recipient=auth.uid() and n.read_at is null and public.kr_notice_allowed(n.recipient,n.actor,n.kind,n.target_id,n.source_id))
 +(select count(*) from public.kr_system_announcements a where a.active and not exists(select 1 from public.kr_announcement_reads r where r.user_id=auth.uid() and r.announcement_id=a.id)) end
$$;
create or replace function public.kr_notice_read(item uuid default null,system_notice boolean default false)
returns void language plpgsql security definer set search_path='' as $$
declare me uuid:=public.kr_active_uid();
begin
 if me is null or not exists(select 1 from public.kr_profiles where id=me) then raise exception 'Недоступно';end if;
 if item is null or not system_notice then update public.kr_notices set read_at=now() where recipient=me and read_at is null and (item is null or id=item);end if;
 if item is null or system_notice then insert into public.kr_announcement_reads(user_id,announcement_id) select me,a.id from public.kr_system_announcements a where a.active and (item is null or a.id=item) on conflict do nothing;end if;
 insert into public.kr_notice_signal(user_id,version) values(me,1) on conflict(user_id) do update set version=kr_notice_signal.version+1;
end $$;
create or replace function public.kr_push_register(device_token text)
returns void language plpgsql security definer set search_path='' as $$
declare me uuid:=public.kr_active_uid();
begin
 if me is null or not exists(select 1 from public.kr_profiles where id=me) or device_token is null or char_length(device_token) not between 20 and 4096 or device_token ~ '\s' then raise exception 'Недопустимый токен';end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(me::text||':push',0));
 delete from public.kr_push_devices where user_id=me and updated_at<now()-interval '30 days';
 if (select count(*) from public.kr_push_devices where user_id=me)>=10 and not exists(select 1 from public.kr_push_devices where user_id=me and token=device_token) then raise exception 'Лимит устройств';end if;
 -- A device token belongs to just one account; re-enrollment deletes previous pending jobs.
 delete from public.kr_push_devices where token=device_token and user_id<>me;
 insert into public.kr_push_devices(user_id,token) values(me,device_token) on conflict(token) do update set updated_at=now() where kr_push_devices.user_id=me;
end $$;
create or replace function public.kr_push_unregister(device_token text)
returns void language sql security definer set search_path='' as $$
 delete from public.kr_push_devices where user_id=auth.uid() and token=device_token
$$;
-- Service-role-only worker RPCs. Leases prevent concurrent processing of a job.
create or replace function public.kr_push_claim()
returns table(job_id uuid,lease_id uuid,device_token text)
language plpgsql security definer set search_path='' as $$
begin
 delete from public.kr_push_queue where done and created_at<now()-interval '7 days';
 delete from public.kr_push_devices where updated_at<now()-interval '30 days';
 update public.kr_push_queue q set done=true where not q.done and (q.attempts>=5 or q.created_at<now()-interval '1 day');
 return query with eligible as (
 select q.id from public.kr_push_queue q join public.kr_notices n on n.id=q.notice_id join public.kr_push_devices d on d.id=q.device_id
 where not q.done and q.next_at<=now() and q.attempts<5 and d.user_id=n.recipient and d.updated_at>now()-interval '30 days' and n.read_at is null
 and public.kr_notice_allowed(n.recipient,n.actor,n.kind,n.target_id,n.source_id)
 order by q.next_at,q.id limit 40 for update of q skip locked
 ),claimed as (
 update public.kr_push_queue q set attempts=q.attempts+1,next_at=now()+interval '3 minutes',lease=gen_random_uuid() from eligible e where q.id=e.id returning q.id,q.lease,q.device_id
 ) select c.id,c.lease,d.token from claimed c join public.kr_push_devices d on d.id=c.device_id;
end $$;
create or replace function public.kr_push_finish(job uuid,lease_id uuid,outcome text)
returns void language plpgsql security definer set search_path='' as $$
declare did uuid;
begin
 if outcome is null or outcome not in('sent','retry','invalid','failed') then raise exception 'Invalid outcome';end if;
 update public.kr_push_queue set done=(outcome<>'retry'),lease=null,next_at=now()+interval '5 minutes' where id=job and lease=lease_id and not done returning device_id into did;
 if found and outcome='invalid' then delete from public.kr_push_devices where id=did;end if;
end $$;
revoke all on function public.kr_notice_allowed(uuid,uuid,text,uuid,uuid),public.kr_notice_emit(uuid,uuid,text,uuid,uuid),public.kr_notice_message_trigger(),public.kr_notice_comment_trigger(),public.kr_notice_reaction_trigger(),public.kr_feed_signal_trigger(),public.kr_feed_profile_trigger(),public.kr_announcement_signal_trigger(),public.kr_notice_list(integer),public.kr_notice_count(),public.kr_notice_read(uuid,boolean),public.kr_push_register(text),public.kr_push_unregister(text),public.kr_push_claim(),public.kr_push_finish(uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.kr_notice_list(integer),public.kr_notice_count(),public.kr_notice_read(uuid,boolean),public.kr_push_register(text),public.kr_push_unregister(text) to authenticated;
do $$ begin
 if exists(select 1 from pg_catalog.pg_roles where rolname='service_role') then
 grant execute on function public.kr_push_claim(),public.kr_push_finish(uuid,uuid,text) to service_role;
 end if;
end $$;
-- Distribution is configured only by the database owner. Empty by default in alpha.
create table if not exists public.kr_distribution(
 id integer primary key check(id=1),version text check(version ~ '^[0-9]{1,5}\.[0-9]{1,5}\.[0-9]{1,5}$'),
 download_url text check(char_length(download_url)<=500),channel_url text check(char_length(channel_url)<=500),
 check((version is null)=(download_url is null))
);
insert into public.kr_distribution(id) values(1) on conflict do nothing;
alter table public.kr_distribution enable row level security;
revoke all on public.kr_distribution from public,anon,authenticated;
create or replace function public.kr_distribution_info()
returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('version',version,'download_url',download_url,'channel_url',channel_url) from public.kr_distribution where id=1
$$;
revoke all on function public.kr_distribution_info() from public,anon,authenticated;
grant execute on function public.kr_distribution_info() to anon,authenticated;

commit;
