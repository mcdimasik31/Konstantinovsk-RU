begin;
create table if not exists public.kr_release_events(id uuid primary key default gen_random_uuid(),version text not null unique,created_at timestamptz not null default now());
alter table public.kr_release_events enable row level security;
revoke all on public.kr_release_events from public,anon,authenticated;
alter table public.kr_push_preferences add column if not exists friends boolean not null default true;
alter table public.kr_push_preferences add column if not exists communities boolean not null default true;
alter table public.kr_push_preferences add column if not exists releases boolean not null default true;
alter table public.kr_notices drop constraint if exists kr_notices_kind_check;
alter table public.kr_notices add constraint kr_notices_kind_check check(kind in('message','comment','reaction','friend_request','friend_accepted','community_post','admin_test','release'));
create or replace function public.kr_notice_allowed(who uuid,other uuid,event_kind text,item uuid,source uuid)
returns boolean language sql stable security definer set search_path='' as $$
 select (event_kind='release' and who=other and item=source and exists(select 1 from public.kr_release_events e where e.id=item) and not exists(select 1 from public.kr_suspensions s where s.user_id=who and (s.expires_at is null or s.expires_at>now()))) or (event_kind='admin_test' and who=other and item=who and exists(select 1 from public.kr_roles r where r.user_id=who and r.role in('admin','super_admin')) and not exists(select 1 from public.kr_suspensions s where s.user_id=who and (s.expires_at is null or s.expires_at>now()))) or (who<>other and not public.kr_chat_blocked(who,other)
 and not exists(select 1 from public.kr_suspensions s where s.user_id=who and (s.expires_at is null or s.expires_at>now()))
 and case when event_kind='community_post' then exists(select 1 from public.kr_community_posts p join public.kr_communities c on c.id=p.community_id join public.kr_community_members m on m.community_id=c.id and m.user_id=who and m.state='active' join public.kr_community_preferences pref on pref.community_id=c.id and pref.user_id=who and pref.notifications where p.id=source and p.community_id=item and p.author=other and not p.deleted and not c.archived)
 when event_kind='friend_accepted' then item=other and exists(select 1 from public.kr_friendships f where f.lo=least(who,other) and f.hi=greatest(who,other) and f.requester=who and f.accepted)
 when event_kind='friend_request' then item=other and exists(select 1 from public.kr_friendships f where f.lo=least(who,other) and f.hi=greatest(who,other) and f.requester=other and not f.accepted)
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
 else false end)
$$;
create or replace function public.kr_push_permitted(who uuid,event_kind text,at_time timestamptz)
returns boolean language sql stable security definer set search_path='' as $$
 select coalesce((select (case event_kind when 'release' then p.releases when 'friend_accepted' then p.friends when 'community_post' then p.communities when 'admin_test' then p.messages when 'friend_request' then p.friends when 'message' then p.messages when 'comment' then p.comments when 'reaction' then p.reactions else false end) and not (p.quiet and (case when p.quiet_start<p.quiet_end then h.hour_value>=p.quiet_start and h.hour_value<p.quiet_end else h.hour_value>=p.quiet_start or h.hour_value<p.quiet_end end)) from public.kr_push_preferences p cross join lateral (select extract(hour from at_time at time zone 'Europe/Moscow')::integer as hour_value) h where p.user_id=who),event_kind in('message','comment','reaction','friend_request','community_post','admin_test','friend_accepted','release'))
$$;
create or replace function public.kr_notice_body(who uuid,other uuid,event_kind text,item uuid)
returns text language sql stable security definer set search_path='' as $$
 select case event_kind
 when 'message' then 'У вас новое уведомление в чате «'||coalesce((select case when c.kind='direct' then p.display_name else c.title end from public.kr_chats c left join public.kr_profiles p on p.id=other where c.id=item),'Чат')||'»'
 when 'friend_request' then 'У вас новая заявка в друзья от '||coalesce((select p.display_name||' (@'||p.username||')' from public.kr_profiles p where p.id=other),'пользователя')
 when 'friend_accepted' then coalesce((select p.display_name||' (@'||p.username||')' from public.kr_profiles p where p.id=other),'Пользователь')||' принял вашу заявку в друзья'
 when 'community_post' then 'Новая публикация в сообществе «'||coalesce((select c.name from public.kr_communities c where c.id=item),'Сообщество')||'»'
 when 'comment' then 'Новый комментарий к вашей публикации от '||coalesce((select p.display_name from public.kr_profiles p where p.id=other),'пользователя')
 when 'reaction' then 'Новая реакция на вашу публикацию от '||coalesce((select p.display_name from public.kr_profiles p where p.id=other),'пользователя')
 when 'release' then 'Доступна новая версия '||coalesce((select e.version from public.kr_release_events e where e.id=item),'')||'. Откройте приложение для обновления.'
 when 'admin_test' then 'Тестовое уведомление: серверный Push работает.'
 else 'У вас новое уведомление' end
$$;
revoke all on function public.kr_notice_body(uuid,uuid,text,uuid) from public,anon,authenticated;
create or replace function public.kr_notice_list(page_offset integer default 0)
returns table(id uuid,kind text,title text,body text,created_at timestamptz,is_read boolean)
language sql stable security definer set search_path='' as $$
 select q.id,q.kind,q.title,q.body,q.created_at,q.is_read from (
 select n.id,n.kind,case n.kind when 'release' then 'Обновление приложения' when 'friend_accepted' then 'Заявка принята' when 'community_post' then 'Новая публикация сообщества' when 'admin_test' then 'Тестовое уведомление' when 'friend_request' then 'Новая заявка в друзья' when 'message' then 'Новое сообщение' when 'comment' then 'Новый комментарий' else 'Новая реакция' end as title,
 public.kr_notice_body(n.recipient,n.actor,n.kind,n.target_id) as body,n.created_at,n.read_at is not null as is_read
 from public.kr_notices n where not exists(select 1 from public.kr_notice_dismissals d where d.user_id=public.kr_active_uid() and d.item=n.id and not d.system_notice) and n.recipient=public.kr_active_uid() and public.kr_notice_allowed(n.recipient,n.actor,n.kind,n.target_id,n.source_id)
 union all select a.id,'system',a.title,a.body,a.created_at,exists(select 1 from public.kr_announcement_reads r where r.user_id=public.kr_active_uid() and r.announcement_id=a.id)
 from public.kr_system_announcements a where not exists(select 1 from public.kr_notice_dismissals d where d.user_id=public.kr_active_uid() and d.item=a.id and d.system_notice) and a.active and public.kr_is_active() and exists(select 1 from public.kr_profiles p where p.id=public.kr_active_uid())
 ) q order by q.created_at desc,q.id limit 30 offset greatest(0,least(coalesce(page_offset,0),3000))
$$;
create or replace function public.kr_notice_target(item uuid)
returns jsonb language sql stable security definer set search_path='' as $$
 select case n.kind when 'release' then jsonb_build_object('update',true) when 'friend_accepted' then jsonb_build_object('profile',n.actor) when 'community_post' then jsonb_build_object('community',n.target_id) when 'admin_test' then jsonb_build_object('test',true) when 'friend_request' then jsonb_build_object('friends',true) when 'message' then jsonb_build_object('chat',n.target_id) else jsonb_build_object('post',n.target_id) end from public.kr_notices n where n.id=item and n.recipient=public.kr_active_uid() and public.kr_notice_allowed(n.recipient,n.actor,n.kind,n.target_id,n.source_id)
$$;
create or replace function public.kr_push_pref_get_v2()
returns jsonb language sql stable security definer set search_path='' as $$
 select public.kr_push_pref_get()||jsonb_build_object('friends',coalesce(p.friends,true),'communities',coalesce(p.communities,true),'releases',coalesce(p.releases,true))
 from public.kr_profiles u left join public.kr_push_preferences p on p.user_id=u.id where u.id=public.kr_active_uid()
$$;
create or replace function public.kr_push_pref_set_v2(messages_value boolean,comments_value boolean,reactions_value boolean,quiet_value boolean,start_hour integer,end_hour integer,friends_value boolean,communities_value boolean,releases_value boolean)
returns void language plpgsql security definer set search_path='' as $$
begin
 if friends_value is null or communities_value is null or releases_value is null then raise exception 'Неверные настройки';end if;
 perform public.kr_push_pref_set(messages_value,comments_value,reactions_value,quiet_value,start_hour,end_hour);
 update public.kr_push_preferences set friends=friends_value,communities=communities_value,releases=releases_value where user_id=public.kr_active_uid();
end $$;
revoke all on function public.kr_push_pref_get_v2(),public.kr_push_pref_set_v2(boolean,boolean,boolean,boolean,integer,integer,boolean,boolean,boolean) from public,anon,authenticated;
grant execute on function public.kr_push_pref_get_v2(),public.kr_push_pref_set_v2(boolean,boolean,boolean,boolean,integer,integer,boolean,boolean,boolean) to authenticated;
-- A worker-only RPC enriches already leased jobs without exposing any device token or private data to clients.
create or replace function public.kr_push_claim_v2()
returns table(job_id uuid,lease_id uuid,device_token text,notice_id uuid,event_kind text,body text,recipient_id uuid)
language plpgsql security definer set search_path='' as $$
declare j record;
begin
 for j in select * from public.kr_push_claim() loop
 return query select j.job_id,j.lease_id,j.device_token,n.id,n.kind,left(public.kr_notice_body(n.recipient,n.actor,n.kind,n.target_id),350),n.recipient
 from public.kr_push_queue q join public.kr_notices n on n.id=q.notice_id where q.id=j.job_id and q.lease=j.lease_id and not q.done;
 end loop;
end $$;
revoke all on function public.kr_push_claim_v2() from public,anon,authenticated;
do $$ begin if exists(select 1 from pg_roles where rolname='service_role') then grant execute on function public.kr_push_claim_v2() to service_role;end if;end $$;
-- Existing chat mute preferences and global quiet hours are enforced by the queue and worker.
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
create or replace function public.kr_notice_friend_accept_trigger()
returns trigger language plpgsql security definer set search_path='' as $$
declare accepted_by uuid;
begin
 if new.accepted and not old.accepted then
 accepted_by:=case when new.requester=new.lo then new.hi else new.lo end;
 delete from public.kr_notices where recipient=new.requester and actor=accepted_by and kind='friend_accepted';
 perform public.kr_notice_emit(new.requester,accepted_by,'friend_accepted',accepted_by,accepted_by);
 end if;
 return new;
end $$;
revoke all on function public.kr_notice_friend_accept_trigger() from public,anon,authenticated;
drop trigger if exists kr_notice_friend_accept on public.kr_friendships;
create trigger kr_notice_friend_accept after update of accepted on public.kr_friendships for each row execute function public.kr_notice_friend_accept_trigger();
-- Only an existing incoming request may be accepted/rejected. An old action cannot remove a friendship.
create or replace function public.kr_notice_friend_reply(item uuid,accept_value boolean)
returns void language plpgsql security definer set search_path='' as $$
declare me uuid:=public.kr_active_uid(); sender_id uuid;
begin
 if me is null or accept_value is null then raise exception 'Недоступно' using errcode='42501';end if;
 select n.actor into sender_id from public.kr_notices n where n.id=item and n.recipient=me and n.kind='friend_request';
 if sender_id is null then raise exception 'Заявка недоступна' using errcode='42501';end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(least(me,sender_id)::text||':'||greatest(me,sender_id)::text,0));
 if not public.kr_notice_allowed(me,sender_id,'friend_request',sender_id,sender_id) then raise exception 'Заявка уже обработана';end if;
 perform public.kr_social_action(sender_id,case when accept_value then 'accept_friend' else 'remove_friend' end);
 update public.kr_notices set read_at=now() where id=item and recipient=me;
end $$;
revoke all on function public.kr_notice_friend_reply(uuid,boolean) from public,anon,authenticated;
grant execute on function public.kr_notice_friend_reply(uuid,boolean) to authenticated;
-- New published versions generate one notification per eligible account, never on a repeated save.
create or replace function public.kr_release_notice_trigger()
returns trigger language plpgsql security definer set search_path='' as $$
declare release_id uuid; recipient_id uuid;
begin
 if new.version is null or new.download_url is null or new.version is not distinct from old.version then return new;end if;
 if new.download_url !~ '^https://github[.]com/mcdimasik31/Konstantinovsk-RU/releases/download/[A-Za-z0-9._-]+/[A-Za-z0-9._-]+[.]apk$' then return new;end if;
 insert into public.kr_release_events(version) values(new.version) on conflict(version) do nothing returning id into release_id;
 if release_id is null then return new;end if;
 for recipient_id in select id from public.kr_profiles order by id loop
 perform public.kr_notice_emit(recipient_id,recipient_id,'release',release_id,release_id);
 end loop;
 return new;
end $$;
revoke all on function public.kr_release_notice_trigger() from public,anon,authenticated;
drop trigger if exists kr_release_notice on public.kr_distribution;
create trigger kr_release_notice after update of version on public.kr_distribution for each row execute function public.kr_release_notice_trigger();
commit;
