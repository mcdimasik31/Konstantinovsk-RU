begin;
create table if not exists public.kr_community_preferences(
 community_id uuid references public.kr_communities on delete cascade,user_id uuid references public.kr_profiles on delete cascade,
 favorite boolean not null default false,notifications boolean not null default false,primary key(community_id,user_id)
);
alter table public.kr_community_preferences enable row level security;
revoke all on public.kr_community_preferences from public,anon,authenticated;
create table if not exists public.kr_community_reviews(
 community_id uuid references public.kr_communities on delete cascade,user_id uuid references public.kr_profiles on delete cascade,
 rating integer not null check(rating between 1 and 5),body text not null default '' check(char_length(body)<=500),updated_at timestamptz not null default now(),primary key(community_id,user_id)
);
alter table public.kr_community_reviews enable row level security;
revoke all on public.kr_community_reviews from public,anon,authenticated;
create or replace function public.kr_c_catalog(section text default 'all',query text default '',page_offset integer default 0)
returns table(id uuid,name text,slug text,description text,kind text,privacy text,avatar boolean,cover boolean,member_count bigint,my_role text,my_state text,can_read boolean)
language sql stable security definer set search_path='' as $$
 select c.id,c.name,c.slug,c.description,c.kind,c.privacy,c.avatar and public.kr_c_read(c.id),c.cover and public.kr_c_read(c.id),
 (select count(*) from public.kr_community_members x where x.community_id=c.id and x.state='active'),m.role,m.state,public.kr_c_read(c.id)
 from public.kr_communities c left join public.kr_community_members m on m.community_id=c.id and m.user_id=public.kr_active_uid()
 where public.kr_c_visible(c.id) and char_length(coalesce(query,''))<=100 and (coalesce(btrim(query),'')='' or strpos(lower(c.name||' '||c.slug||' '||c.description),lower(btrim(query)))>0)
 and case section when 'all' then true when 'favorites' then exists(select 1 from public.kr_community_preferences z where z.community_id=c.id and z.user_id=public.kr_active_uid() and z.favorite) when 'mine' then m.state in('active','pending') when 'managed' then m.state='active' and m.role in('owner','admin','moderator') else false end
 order by c.created_at desc,c.id limit 30 offset greatest(0,least(coalesce(page_offset,0),3000))
$$;
create or replace function public.kr_c_page(cid uuid)
returns table(id uuid,name text,slug text,description text,kind text,privacy text,avatar boolean,cover boolean,member_count bigint,my_role text,my_state text,can_read boolean)
language sql stable security definer set search_path='' as $$
 select c.id,c.name,c.slug,c.description,c.kind,c.privacy,c.avatar and public.kr_c_read(c.id),c.cover and public.kr_c_read(c.id),
 (select count(*) from public.kr_community_members x where x.community_id=c.id and x.state='active'),m.role,m.state,public.kr_c_read(c.id)
 from public.kr_communities c left join public.kr_community_members m on m.community_id=c.id and m.user_id=public.kr_active_uid()
 where c.id=cid and public.kr_c_visible(c.id)
$$;
create or replace function public.kr_c_preferences_get(cid uuid)
returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('favorite',coalesce(p.favorite,false),'notifications',coalesce(p.notifications,false) and public.kr_c_role(cid) is not null,
 'review_count',case when public.kr_c_read(cid) then (select count(*) from public.kr_community_reviews r where r.community_id=cid and not public.kr_chat_blocked(public.kr_active_uid(),r.user_id)) else 0 end,
 'rating',case when public.kr_c_read(cid) then (select round(avg(r.rating),1) from public.kr_community_reviews r where r.community_id=cid and not public.kr_chat_blocked(public.kr_active_uid(),r.user_id)) else null end)
 from public.kr_communities c left join public.kr_community_preferences p on p.community_id=c.id and p.user_id=public.kr_active_uid()
 where c.id=cid and public.kr_c_visible(cid)
$$;
create or replace function public.kr_c_preferences_set(cid uuid,favorite_value boolean,notifications_value boolean)
returns void language plpgsql security definer set search_path='' as $$
begin
 if not coalesce(public.kr_c_visible(cid),false) or favorite_value is null or notifications_value is null or (notifications_value and public.kr_c_role(cid) is null) then raise exception 'Недоступно' using errcode='42501';end if;
 insert into public.kr_community_preferences(community_id,user_id,favorite,notifications) values(cid,public.kr_active_uid(),favorite_value,notifications_value)
 on conflict(community_id,user_id) do update set favorite=excluded.favorite,notifications=excluded.notifications;
end $$;
create or replace function public.kr_c_reviews(cid uuid)
returns table(user_id uuid,display_name text,rating integer,body text,updated_at timestamptz)
language sql stable security definer set search_path='' as $$
 select r.user_id,p.display_name,r.rating,r.body,r.updated_at from public.kr_community_reviews r join public.kr_profiles p on p.id=r.user_id
 where r.community_id=cid and public.kr_c_read(cid) and not public.kr_chat_blocked(public.kr_active_uid(),r.user_id)
 order by r.updated_at desc,r.user_id limit 50
$$;
create or replace function public.kr_c_review_set(cid uuid,rating_value integer,body_value text)
returns void language plpgsql security definer set search_path='' as $$
begin
 if public.kr_c_role(cid) is distinct from 'member' or rating_value is null or rating_value not between 1 and 5 or body_value is null or char_length(body_value)>500 then raise exception 'Недоступно' using errcode='42501';end if;
 insert into public.kr_community_reviews(community_id,user_id,rating,body) values(cid,public.kr_active_uid(),rating_value,btrim(body_value))
 on conflict(community_id,user_id) do update set rating=excluded.rating,body=excluded.body,updated_at=now();
end $$;
create or replace function public.kr_c_review_remove(cid uuid)
returns void language sql security definer set search_path='' as $$ delete from public.kr_community_reviews where community_id=cid and user_id=public.kr_active_uid() $$;
create or replace function public.kr_chat_peer_avatars(items uuid[])
returns table(chat_id uuid,peer_id uuid)
language sql stable security definer set search_path='' as $$
 select c.id,p.id from public.kr_chats c join public.kr_profiles p on p.id=case when c.direct_lo=public.kr_active_uid() then c.direct_hi else c.direct_lo end
 where cardinality(items)<=100 and c.id=any(items) and c.kind='direct' and public.kr_chat_access(c.id) and p.avatar and public.kr_can_view(p.id)
$$;
create or replace function public.kr_chat_profile_avatars(cid uuid,items uuid[])
returns table(id uuid) language sql stable security definer set search_path='' as $$
 select p.id from public.kr_profiles p where cardinality(items)<=100 and p.id=any(items) and p.avatar and public.kr_can_view(p.id) and public.kr_chat_access(cid)
 and (exists(select 1 from public.kr_chat_members m where m.chat_id=cid and m.user_id=p.id) or exists(select 1 from public.kr_messages m where m.chat_id=cid and m.sender=p.id and public.kr_chat_message_access(m.id)))
$$;
revoke all on function public.kr_c_page(uuid),public.kr_c_preferences_get(uuid),public.kr_c_preferences_set(uuid,boolean,boolean),public.kr_c_reviews(uuid),public.kr_c_review_set(uuid,integer,text),public.kr_c_review_remove(uuid),public.kr_chat_peer_avatars(uuid[]),public.kr_chat_profile_avatars(uuid,uuid[]) from public,anon,authenticated;
grant execute on function public.kr_c_page(uuid),public.kr_c_preferences_get(uuid),public.kr_c_preferences_set(uuid,boolean,boolean),public.kr_c_reviews(uuid),public.kr_c_review_set(uuid,integer,text),public.kr_c_review_remove(uuid),public.kr_chat_peer_avatars(uuid[]),public.kr_chat_profile_avatars(uuid,uuid[]) to authenticated;
alter table public.kr_notices drop constraint if exists kr_notices_kind_check;
alter table public.kr_notices add constraint kr_notices_kind_check check(kind in('message','comment','reaction','friend_request','community_post','admin_test'));
create or replace function public.kr_notice_allowed(who uuid,other uuid,event_kind text,item uuid,source uuid)
returns boolean language sql stable security definer set search_path='' as $$
 select (event_kind='admin_test' and who=other and item=who and exists(select 1 from public.kr_roles r where r.user_id=who and r.role in('admin','super_admin')) and not exists(select 1 from public.kr_suspensions s where s.user_id=who and (s.expires_at is null or s.expires_at>now()))) or (who<>other and not public.kr_chat_blocked(who,other)
 and not exists(select 1 from public.kr_suspensions s where s.user_id=who and (s.expires_at is null or s.expires_at>now()))
 and case when event_kind='community_post' then exists(select 1 from public.kr_community_posts p join public.kr_communities c on c.id=p.community_id join public.kr_community_members m on m.community_id=c.id and m.user_id=who and m.state='active' join public.kr_community_preferences pref on pref.community_id=c.id and pref.user_id=who and pref.notifications where p.id=source and p.community_id=item and p.author=other and not p.deleted and not c.archived)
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
create or replace function public.kr_notice_list(page_offset integer default 0)
returns table(id uuid,kind text,title text,body text,created_at timestamptz,is_read boolean)
language sql stable security definer set search_path='' as $$
 select q.id,q.kind,q.title,q.body,q.created_at,q.is_read from (
 select n.id,n.kind,case n.kind when 'community_post' then 'Новая публикация сообщества' when 'admin_test' then 'Тестовое уведомление' when 'friend_request' then 'Новая заявка в друзья' when 'message' then 'Новое сообщение' when 'comment' then 'Новый комментарий' else 'Новая реакция' end as title,
 case n.kind when 'community_post' then 'Откройте сообщество.' when 'admin_test' then 'Проверка цепочки уведомлений приложения.' when 'friend_request' then 'Откройте входящие заявки в друзья.' when 'message' then 'Откройте раздел «Чаты».' else 'Откройте свою ленту публикаций.' end as body,n.created_at,n.read_at is not null as is_read
 from public.kr_notices n where not exists(select 1 from public.kr_notice_dismissals d where d.user_id=public.kr_active_uid() and d.item=n.id and not d.system_notice) and n.recipient=public.kr_active_uid() and public.kr_notice_allowed(n.recipient,n.actor,n.kind,n.target_id,n.source_id)
 union all select a.id,'system',a.title,a.body,a.created_at,exists(select 1 from public.kr_announcement_reads r where r.user_id=public.kr_active_uid() and r.announcement_id=a.id)
 from public.kr_system_announcements a where not exists(select 1 from public.kr_notice_dismissals d where d.user_id=public.kr_active_uid() and d.item=a.id and d.system_notice) and a.active and public.kr_is_active() and exists(select 1 from public.kr_profiles p where p.id=public.kr_active_uid())
 ) q order by q.created_at desc,q.id limit 30 offset greatest(0,least(coalesce(page_offset,0),3000))
$$;
create or replace function public.kr_notice_target(item uuid)
returns jsonb language sql stable security definer set search_path='' as $$
 select case n.kind when 'community_post' then jsonb_build_object('community',n.target_id) when 'admin_test' then jsonb_build_object('test',true) when 'friend_request' then jsonb_build_object('friends',true) when 'message' then jsonb_build_object('chat',n.target_id) else jsonb_build_object('post',n.target_id) end from public.kr_notices n where n.id=item and n.recipient=public.kr_active_uid() and public.kr_notice_allowed(n.recipient,n.actor,n.kind,n.target_id,n.source_id)
$$;
create or replace function public.kr_push_permitted(who uuid,event_kind text,at_time timestamptz)
returns boolean language sql stable security definer set search_path='' as $$
 select coalesce((select (case event_kind when 'community_post' then p.messages when 'admin_test' then p.messages when 'friend_request' then p.messages when 'message' then p.messages when 'comment' then p.comments when 'reaction' then p.reactions else false end) and not (p.quiet and (case when p.quiet_start<p.quiet_end then h.hour_value>=p.quiet_start and h.hour_value<p.quiet_end else h.hour_value>=p.quiet_start or h.hour_value<p.quiet_end end)) from public.kr_push_preferences p cross join lateral (select extract(hour from at_time at time zone 'Europe/Moscow')::integer as hour_value) h where p.user_id=who),event_kind in('message','comment','reaction','friend_request','community_post','admin_test'))
$$;
create or replace function public.kr_notice_community_post_trigger()
returns trigger language plpgsql security definer set search_path='' as $$
declare recipient_id uuid;
begin
 if new.deleted or new.author is null then return new;end if;
 for recipient_id in select p.user_id from public.kr_community_preferences p join public.kr_community_members m on m.community_id=p.community_id and m.user_id=p.user_id where p.community_id=new.community_id and p.notifications and m.state='active' and p.user_id<>new.author order by p.user_id loop
 perform public.kr_notice_emit(recipient_id,new.author,'community_post',new.community_id,new.id);
 end loop;
 return new;
end $$;
revoke all on function public.kr_notice_community_post_trigger() from public,anon,authenticated;
drop trigger if exists kr_notice_community_post on public.kr_community_posts;
create trigger kr_notice_community_post after insert on public.kr_community_posts for each row execute function public.kr_notice_community_post_trigger();
create or replace function public.kr_admin_push_test(device_token text)
returns uuid language plpgsql security definer set search_path='' as $$
declare me uuid:=public.kr_active_uid(); nid uuid; did uuid;
begin
 if me is null or not exists(select 1 from public.kr_roles r where r.user_id=me and r.role in('admin','super_admin')) then raise exception 'Недостаточно прав' using errcode='42501';end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(me::text||':admin_push_test',0));
 if exists(select 1 from public.kr_notices n where n.recipient=me and n.kind='admin_test' and n.created_at>now()-interval '1 minute') then raise exception 'Повторите через минуту';end if;
 if not public.kr_push_permitted(me,'admin_test',now()) then raise exception 'Проверьте категории Push и тихие часы';end if;
 select d.id into did from public.kr_push_devices d where d.user_id=me and d.token=device_token and d.updated_at>now()-interval '30 days';
 if did is null then raise exception 'Устройство не зарегистрировано';end if;
 insert into public.kr_notices(recipient,actor,kind,target_id,source_id) values(me,me,'admin_test',me,gen_random_uuid()) returning id into nid;
 insert into public.kr_notice_signal(user_id,version) values(me,1) on conflict(user_id) do update set version=kr_notice_signal.version+1;
 insert into public.kr_push_queue(notice_id,device_id) values(nid,did);
 return nid;
end $$;
revoke all on function public.kr_admin_push_test(text) from public,anon,authenticated;
grant execute on function public.kr_admin_push_test(text) to authenticated;
commit;
