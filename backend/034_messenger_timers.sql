begin;
alter table public.kr_messages add column if not exists expires_at timestamptz;
create index if not exists kr_messages_expiry on public.kr_messages(expires_at) where not deleted and expires_at is not null;
create table if not exists public.kr_chat_scheduled(
 id uuid primary key default gen_random_uuid(),cid uuid not null references public.kr_chats(id) on delete cascade,
 sender uuid not null references public.kr_profiles(id) on delete cascade,
 body text not null check(char_length(btrim(body)) between 1 and 4000),due_at timestamptz not null,
 state text not null default 'pending' check(state in('pending','sent','cancelled','denied')),
 result_id uuid references public.kr_messages(id) on delete set null,created_at timestamptz not null default now()
);
create index if not exists kr_chat_scheduled_due on public.kr_chat_scheduled(due_at,id) where state='pending';
create table if not exists public.kr_chat_worker_state(id integer primary key check(id=1),last_run timestamptz not null);
alter table public.kr_chat_scheduled enable row level security;
alter table public.kr_chat_worker_state enable row level security;
revoke all on public.kr_chat_scheduled,public.kr_chat_worker_state from public,anon,authenticated;
create or replace function public.kr_chat_message_access(mid uuid)
returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.kr_messages x join public.kr_chat_members m on m.chat_id=x.chat_id and m.user_id=public.kr_active_uid()
 where x.id=mid and not exists(select 1 from public.kr_chat_hidden h where h.mid=x.id and h.user_id=public.kr_active_uid()) and (x.expires_at is null or x.expires_at>now()) and not x.deleted and x.sent_at is not null and x.sent_at>=m.joined_at and public.kr_chat_access(x.chat_id) and not public.kr_chat_blocked(public.kr_active_uid(),x.sender))
$$;
create or replace function public.kr_chat_timer_status()
returns boolean language sql stable security definer set search_path='' as $$
 select public.kr_active_uid() is not null and exists(select 1 from public.kr_chat_worker_state where id=1 and last_run>now()-interval '3 minutes')
$$;
create or replace function public.kr_chat_schedule(cid_value uuid,content text,when_at timestamptz)
returns uuid language plpgsql security definer set search_path='' as $$
declare me uuid:=public.kr_active_uid(); result uuid;
begin
 if not public.kr_chat_access(cid_value) or not public.kr_chat_timer_status() or content is null or char_length(btrim(content)) not between 1 and 4000 or when_at is null or when_at<clock_timestamp()+interval '30 seconds' or when_at>clock_timestamp()+interval '30 days' then raise exception 'Планирование недоступно или неверное время';end if;
 if exists(select 1 from public.kr_chats where id=cid_value and kind='direct' and not public.kr_chat_friends(direct_lo,direct_hi)) then raise exception 'Отправка доступна только друзьям';end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(me::text||':scheduled-chat',0));
 if (select count(*) from public.kr_chat_scheduled where sender=me and state='pending')>=50 then raise exception 'Очередь заполнена';end if;
 insert into public.kr_chat_scheduled(cid,sender,body,due_at) values(cid_value,me,btrim(content),when_at) returning id into result;
 return result;
end $$;
create or replace function public.kr_chat_scheduled_list(cid_value uuid)
returns table(id uuid,body text,due_at timestamptz,state text)
language sql stable security definer set search_path='' as $$
 select s.id,s.body,s.due_at,s.state from public.kr_chat_scheduled s where s.sender=public.kr_active_uid() and s.cid=cid_value and public.kr_chat_access(cid_value) order by s.due_at desc,s.id limit 100
$$;
create or replace function public.kr_chat_schedule_cancel(item uuid)
returns void language plpgsql security definer set search_path='' as $$
begin
 update public.kr_chat_scheduled set state='cancelled' where id=item and sender=public.kr_active_uid() and state='pending';
 if not found then raise exception 'Сообщение уже обработано или недоступно';end if;
end $$;
create or replace function public.kr_chat_expiry_set(item uuid,seconds_value integer)
returns void language plpgsql security definer set search_path='' as $$
declare cid_value uuid;
begin
 if seconds_value is null or seconds_value not in(0,3600,86400,604800) or not public.kr_chat_timer_status() or not public.kr_chat_message_access(item) then raise exception 'Таймер недоступен';end if;
 update public.kr_messages set expires_at=case when seconds_value=0 then null else clock_timestamp()+make_interval(secs=>seconds_value) end
 where id=item and sender=public.kr_active_uid() and not deleted and (expires_at is null or expires_at>clock_timestamp()) returning chat_id into cid_value;
 if not found then raise exception 'Можно менять только свои сообщения' using errcode='42501';end if;
 perform public.kr_chat_notify(cid_value);
end $$;
create or replace function public.kr_chat_expiry_list(cid_value uuid,items uuid[])
returns table(id uuid,expires_at timestamptz)
language sql stable security definer set search_path='' as $$
 select m.id,m.expires_at from public.kr_messages m where m.chat_id=cid_value and m.id=any(items) and cardinality(items)<=100 and m.expires_at is not null and public.kr_chat_message_access(m.id)
$$;
-- Only the database owner / cron can execute this worker. No client-supplied identity.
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
  elsif (select count(*) from public.kr_messages where sender=r.sender and created_at>now()-interval '1 minute')<60 then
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
revoke all on function public.kr_chat_timer_status(),public.kr_chat_schedule(uuid,text,timestamptz),public.kr_chat_scheduled_list(uuid),public.kr_chat_schedule_cancel(uuid),public.kr_chat_expiry_set(uuid,integer),public.kr_chat_expiry_list(uuid,uuid[]),public.kr_chat_timer_run() from public,anon,authenticated;
grant execute on function public.kr_chat_timer_status(),public.kr_chat_schedule(uuid,text,timestamptz),public.kr_chat_scheduled_list(uuid),public.kr_chat_schedule_cancel(uuid),public.kr_chat_expiry_set(uuid,integer),public.kr_chat_expiry_list(uuid,uuid[]) to authenticated;
commit;
