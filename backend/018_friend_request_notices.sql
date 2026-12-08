begin;
alter table public.kr_notices drop constraint if exists kr_notices_kind_check;
alter table public.kr_notices add constraint kr_notices_kind_check check(kind in('message','comment','reaction','friend_request'));
create or replace function public.kr_notice_allowed(who uuid,other uuid,event_kind text,item uuid,source uuid)
returns boolean language sql stable security definer set search_path='' as $$
 select who<>other and not public.kr_chat_blocked(who,other)
 and not exists(select 1 from public.kr_suspensions s where s.user_id=who and (s.expires_at is null or s.expires_at>now()))
 and case when event_kind='friend_request' then item=other and exists(select 1 from public.kr_friendships f where f.lo=least(who,other) and f.hi=greatest(who,other) and f.requester=other and not f.accepted)
 when event_kind='message' then exists(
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
create or replace function public.kr_notice_list(page_offset integer default 0)
returns table(id uuid,kind text,title text,body text,created_at timestamptz,is_read boolean)
language sql stable security definer set search_path='' as $$
 select q.id,q.kind,q.title,q.body,q.created_at,q.is_read from (
 select n.id,n.kind,case n.kind when 'friend_request' then 'Новая заявка в друзья' when 'message' then 'Новое сообщение' when 'comment' then 'Новый комментарий' else 'Новая реакция' end as title,
 case n.kind when 'friend_request' then 'Откройте входящие заявки в друзья.' when 'message' then 'Откройте раздел «Чаты».' else 'Откройте свою ленту публикаций.' end as body,n.created_at,n.read_at is not null as is_read
 from public.kr_notices n where not exists(select 1 from public.kr_notice_dismissals d where d.user_id=public.kr_active_uid() and d.item=n.id and not d.system_notice) and n.recipient=public.kr_active_uid() and public.kr_notice_allowed(n.recipient,n.actor,n.kind,n.target_id,n.source_id)
 union all select a.id,'system',a.title,a.body,a.created_at,exists(select 1 from public.kr_announcement_reads r where r.user_id=public.kr_active_uid() and r.announcement_id=a.id)
 from public.kr_system_announcements a where not exists(select 1 from public.kr_notice_dismissals d where d.user_id=public.kr_active_uid() and d.item=a.id and d.system_notice) and a.active and public.kr_is_active() and exists(select 1 from public.kr_profiles p where p.id=public.kr_active_uid())
 ) q order by q.created_at desc,q.id limit 30 offset greatest(0,least(coalesce(page_offset,0),3000))
$$;
create or replace function public.kr_notice_target(item uuid)
returns jsonb language sql stable security definer set search_path='' as $$
 select case n.kind when 'friend_request' then jsonb_build_object('friends',true) when 'message' then jsonb_build_object('chat',n.target_id) else jsonb_build_object('post',n.target_id) end from public.kr_notices n where n.id=item and n.recipient=public.kr_active_uid() and public.kr_notice_allowed(n.recipient,n.actor,n.kind,n.target_id,n.source_id)
$$;
create or replace function public.kr_push_permitted(who uuid,event_kind text,at_time timestamptz)
returns boolean language sql stable security definer set search_path='' as $$
 select coalesce((select (case event_kind when 'friend_request' then p.messages when 'message' then p.messages when 'comment' then p.comments when 'reaction' then p.reactions else false end) and not (p.quiet and (case when p.quiet_start<p.quiet_end then h.hour_value>=p.quiet_start and h.hour_value<p.quiet_end else h.hour_value>=p.quiet_start or h.hour_value<p.quiet_end end)) from public.kr_push_preferences p cross join lateral (select extract(hour from at_time at time zone 'Europe/Moscow')::integer as hour_value) h where p.user_id=who),event_kind in('message','comment','reaction','friend_request'))
$$;
create or replace function public.kr_notice_friend_request_trigger()
returns trigger language plpgsql security definer set search_path='' as $$
declare recipient_id uuid;
begin
 if new.accepted then return new; end if;
 recipient_id:=case when new.requester=new.lo then new.hi else new.lo end;
 -- Stable source per requester prevents repeated notifications on duplicate inserts.
 -- A new request after cancellation replaces its obsolete notice and queue.
 delete from public.kr_notices where recipient=recipient_id and actor=new.requester and kind='friend_request';
 perform public.kr_notice_emit(recipient_id,new.requester,'friend_request',new.requester,new.requester);
 return new;
end $$;
revoke all on function public.kr_notice_friend_request_trigger() from public,anon,authenticated;
drop trigger if exists kr_notice_friend_request on public.kr_friendships;
create trigger kr_notice_friend_request after insert on public.kr_friendships for each row execute function public.kr_notice_friend_request_trigger();
commit;
