begin;
-- Personal removal is a private tombstone, not a deletion of shared content.
create table if not exists public.kr_chat_hidden(
 user_id uuid references public.kr_profiles on delete cascade,
 mid uuid references public.kr_messages on delete cascade,
 primary key(user_id,mid)
);
alter table public.kr_chat_hidden enable row level security;
revoke all on public.kr_chat_hidden from public,anon,authenticated;
create or replace function public.kr_chat_message_access(mid uuid)
returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.kr_messages x join public.kr_chat_members m on m.chat_id=x.chat_id and m.user_id=public.kr_active_uid()
 where x.id=mid and not exists(select 1 from public.kr_chat_hidden h where h.mid=x.id and h.user_id=public.kr_active_uid()) and not x.deleted and x.sent_at is not null and x.sent_at>=m.joined_at and public.kr_chat_access(x.chat_id) and not public.kr_chat_blocked(public.kr_active_uid(),x.sender))
$$;
create or replace function public.kr_notice_allowed(who uuid,other uuid,event_kind text,item uuid,source uuid)
returns boolean language sql stable security definer set search_path='' as $$
 select who<>other and not public.kr_chat_blocked(who,other)
 and not exists(select 1 from public.kr_suspensions s where s.user_id=who and (s.expires_at is null or s.expires_at>now()))
 and case when event_kind='message' then exists(
 select 1 from public.kr_messages m join public.kr_chats c on c.id=m.chat_id join public.kr_chat_members cm on cm.chat_id=c.id and cm.user_id=who
 where m.id=source and not exists(select 1 from public.kr_chat_hidden h where h.mid=m.id and h.user_id=who) and c.id=item and m.sender=other and not m.deleted and m.sent_at is not null and m.sent_at>=cm.joined_at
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

create or replace function public.kr_chat_hide_for_me(item uuid)
returns void language plpgsql security definer set search_path='' as $$
declare me uuid:=public.kr_active_uid();
begin
 if not public.kr_chat_message_access(item) then raise exception 'Сообщение недоступно' using errcode='42501';end if;
 insert into public.kr_chat_hidden(user_id,mid) values(me,item) on conflict do nothing;
 -- Invalidate only the current user's view.
 insert into public.kr_chat_signal(user_id,version) values(me,1) on conflict(user_id) do update set version=kr_chat_signal.version+1;
end $$;
create or replace function public.kr_chat_visible_ids(cid uuid,items uuid[])
returns uuid[] language sql stable security definer set search_path='' as $$
 select coalesce(array_agg(x.id),'{}'::uuid[]) from public.kr_messages x where x.chat_id=cid and cardinality(items)<=100 and x.id=any(items) and public.kr_chat_message_access(x.id)
$$;
revoke all on function public.kr_chat_hide_for_me(uuid),public.kr_chat_visible_ids(uuid,uuid[]) from public,anon,authenticated;
grant execute on function public.kr_chat_hide_for_me(uuid),public.kr_chat_visible_ids(uuid,uuid[]) to authenticated;
commit;
