begin;
-- 009: staff editorial access, entity verification, share IDs and the official city chat.
-- Existing publications and private dialogs are preserved.
create or replace function public.kr_post_create(content text,scope text,kind text,options text[],source_id uuid default null)
returns uuid language plpgsql security definer set search_path='' as $$
declare me uuid:=public.kr_active_uid(); pid uuid; opt text; normalized text[]:='{}';
begin
 perform public.kr_admin_require(1);
 if me is null or not exists(select 1 from public.kr_profiles where id=me) then raise exception 'Создайте профиль';end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(me::text||':post',0));
 if (select count(*) from public.kr_posts where author=me and created_at>now()-interval '1 minute')>=8 then raise exception 'Слишком много публикаций';end if;
 if content is null or char_length(content)>3000 or scope is null or scope not in('members','friends','private') or kind is null or kind not in('none','image','video') then raise exception 'Неверные параметры';end if;
 if coalesce(cardinality(options),0) not in(0,2,3,4,5) then raise exception 'Опрос: от двух до пяти вариантов';end if;
 foreach opt in array coalesce(options,'{}') loop
  if opt is null or char_length(btrim(opt)) not between 1 and 100 or lower(btrim(opt))=any(normalized) then raise exception 'Неверные варианты опроса';end if;
  normalized:=array_append(normalized,lower(btrim(opt)));
 end loop;
 if source_id is not null then
  if not public.kr_post_visible(source_id) or not exists(select 1 from public.kr_posts where id=source_id and original is null and audience='members') or kind<>'none' or cardinality(normalized)>0 then raise exception 'Репост недоступен';end if;
 elsif btrim(content)='' and kind='none' and cardinality(normalized)=0 then raise exception 'Пустая публикация';end if;
 insert into public.kr_posts(author,body,audience,media,poll,original,published_at)
 values(me,btrim(content),scope,kind,coalesce(options,'{}'),source_id,case when kind='none' then now() else null end) returning id into pid;
 return pid;
end $$;
create or replace function public.kr_post_publish(pid uuid)
returns void language plpgsql security definer set search_path='' as $$
declare p public.kr_posts%rowtype;
begin
 perform public.kr_admin_require(1);
 select * into p from public.kr_posts where id=pid and author=public.kr_active_uid() and not deleted for update;
 if not found then raise exception 'Публикация недоступна';end if;
 if p.media<>'none' and not exists(select 1 from storage.objects where bucket_id='kr-post-media' and name=public.kr_post_media_path(p.author,p.id,p.media)) then raise exception 'Медиа не загружено';end if;
 update public.kr_posts set published_at=coalesce(published_at,now()) where id=pid;
end $$;
create or replace function public.kr_post_edit(pid uuid,content text,scope text)
returns void language plpgsql security definer set search_path='' as $$
begin
 perform public.kr_admin_require(1);
 if content is null or char_length(content)>3000 or scope is null or scope not in('members','friends','private') then raise exception 'Неверные параметры';end if;
 update public.kr_posts set body=btrim(content),audience=scope,edited_at=now() where id=pid and author=public.kr_active_uid() and not deleted and published_at is not null and (btrim(content)<>'' or media<>'none' or cardinality(poll)>0 or original is not null);
 if not found then raise exception 'Публикация недоступна';end if;
end $$;
create or replace function public.kr_admin_user_action(target_id uuid,operation text,reason_text text,days integer default null)
returns void language plpgsql security definer set search_path='' as $$
declare actor_rank integer; target_rank integer;
begin
 -- Serialize role/ban changes and re-check the acting role under the lock.
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('kr:admin:roles',0));
 actor_rank:=public.kr_admin_require(2); target_rank:=public.kr_admin_rank(target_id);
 if target_id is null or target_id=auth.uid() or (target_rank>=actor_rank and not (actor_rank=2 and target_rank=2 and operation in('member','moderator'))) or not exists(select 1 from public.kr_profiles where id=target_id) then raise exception 'Недостаточно прав' using errcode='42501';end if;
 if reason_text is null or char_length(btrim(reason_text)) not between 5 and 500 then raise exception 'Укажите причину';end if;
 if operation='suspend' then
 if days is not null and (days<1 or days>365) then raise exception 'Неверный срок';end if;
 insert into public.kr_suspensions(user_id,reason,expires_at,actor) values(target_id,btrim(reason_text),case when days is null then null else now()+make_interval(days=>days) end,auth.uid())
 on conflict(user_id) do update set reason=excluded.reason,expires_at=excluded.expires_at,actor=excluded.actor,created_at=now();
 elsif operation='unsuspend' then delete from public.kr_suspensions where user_id=target_id;
 elsif operation in('member','moderator','admin') and actor_rank>=2 then
 if operation='member' then delete from public.kr_roles where user_id=target_id;
 else insert into public.kr_roles(user_id,role) values(target_id,operation) on conflict(user_id) do update set role=excluded.role;end if;
 elsif operation='unverify' then update public.kr_profiles set verified=false where id=target_id;delete from public.kr_verification where user_id=target_id;
 else raise exception 'Недостаточно прав' using errcode='42501';end if;
 perform public.kr_admin_log(operation,target_id::text,btrim(reason_text));
end $$;
create or replace function public.kr_c_create(title_text text,handle text,about text,category text,scope text)
returns uuid language plpgsql security definer set search_path='' as $$
declare cid uuid; me uuid:=public.kr_active_uid();
begin
 if me is null or not exists(select 1 from public.kr_profiles where id=me) then raise exception 'Создайте профиль';end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(me::text||':community',0));
 if (select count(*) from public.kr_communities where owner=me)>=20 then raise exception 'Лимит сообществ';end if;
 insert into public.kr_communities(owner,name,slug,description,kind,privacy) values(me,btrim(title_text),lower(ltrim(btrim(handle),'@')),btrim(about),category,scope) returning id into cid;
 insert into public.kr_community_members(community_id,user_id,role,state) values(cid,me,'owner','active');return cid;
exception when unique_violation then raise exception 'Этот @адрес уже занят' using errcode='23505';
end $$;

create or replace function public.kr_handle_available(handle text)
returns boolean language sql stable security definer set search_path='' as $$
 select public.kr_active_uid() is not null and lower(ltrim(btrim(handle),'@')) ~ '^[a-z0-9_]{3,30}$' and not exists(select 1 from public.kr_communities where slug=lower(ltrim(btrim(handle),'@')))
$$;

create table if not exists public.kr_entity_verification(
 kind text not null check(kind in('community','city')),target_id uuid not null,owner_id uuid not null references public.kr_profiles(id) on delete cascade,
 state text not null check(state in('pending','approved','rejected','revoked')),
 request_text text not null check(char_length(request_text) between 10 and 500),
 review_reason text not null default '' check(char_length(review_reason)<=500),
 reviewer uuid references auth.users(id) on delete set null,
 updated_at timestamptz not null default now(),primary key(kind,target_id)
);
alter table public.kr_entity_verification enable row level security;
revoke all on public.kr_entity_verification from public,anon,authenticated;
create or replace function public.kr_entity_owner(entity_kind text,item uuid)
returns uuid language sql stable security definer set search_path='' as $$
 select case entity_kind when 'community' then (select owner from public.kr_communities where id=item and not archived)
 when 'city' then (select author from public.kr_city_entries where id=item and state='active' and category in('business','places')) else null end
$$;
create or replace function public.kr_entity_verified(entity_kind text,item uuid)
returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.kr_entity_verification v where v.kind=entity_kind and v.target_id=item and v.state='approved' and v.owner_id=public.kr_entity_owner(entity_kind,item))
$$;
create or replace function public.kr_entity_status(entity_kind text,item uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare me uuid:=public.kr_active_uid(); owner uuid:=public.kr_entity_owner(entity_kind,item); v public.kr_entity_verification%rowtype;
begin
 if me is null or owner is null or not (case entity_kind when 'community' then public.kr_c_visible(item) when 'city' then public.kr_city_visible(item) else false end) then return null;end if;
 select * into v from public.kr_entity_verification where kind=entity_kind and target_id=item and owner_id=owner;
 return jsonb_build_object('verified',coalesce(v.state='approved',false),'can_request',owner=me and coalesce(v.state not in('pending','approved'),true),'state',case when me=owner or public.kr_admin_rank(me)>=1 then coalesce(v.state,'none') else case when v.state='approved' then 'approved' else 'none' end end,'reason',case when me=owner or public.kr_admin_rank(me)>=1 then coalesce(v.review_reason,'') else '' end);
end $$;
create or replace function public.kr_entity_request(entity_kind text,item uuid,description text)
returns void language plpgsql security definer set search_path='' as $$
declare me uuid:=public.kr_active_uid(); owner uuid; previous public.kr_entity_verification%rowtype;
begin
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('kr:entity:'||entity_kind||':'||item::text,0));
 owner:=public.kr_entity_owner(entity_kind,item);
 if me is null or owner is distinct from me or entity_kind not in('community','city') then raise exception 'Только владелец может подать заявку' using errcode='42501';end if;
 if description is null or char_length(btrim(description)) not between 10 and 500 then raise exception 'Укажите обоснование от 10 до 500 символов';end if;
 select * into previous from public.kr_entity_verification where kind=entity_kind and target_id=item;
 if previous.owner_id=me and (previous.state in('pending','approved') or previous.updated_at>now()-interval '24 hours') then raise exception 'Заявка уже существует или повторная подача пока недоступна';end if;
 insert into public.kr_entity_verification(kind,target_id,owner_id,state,request_text) values(entity_kind,item,me,'pending',btrim(description))
 on conflict(kind,target_id) do update set owner_id=excluded.owner_id,state='pending',request_text=excluded.request_text,review_reason='',reviewer=null,updated_at=now();
end $$;
create or replace function public.kr_entity_queue(page_offset integer default 0)
returns table(kind text,target_id uuid,title text,owner_name text,state text,request_text text,review_reason text)
language plpgsql stable security definer set search_path='' as $$
begin
 perform public.kr_admin_require(1);
 return query select v.kind,v.target_id,coalesce(c.name,e.title),p.display_name,v.state,v.request_text,v.review_reason
 from public.kr_entity_verification v join public.kr_profiles p on p.id=v.owner_id left join public.kr_communities c on v.kind='community' and c.id=v.target_id left join public.kr_city_entries e on v.kind='city' and e.id=v.target_id
 where v.state in('pending','approved') and v.owner_id=public.kr_entity_owner(v.kind,v.target_id) order by (v.state='pending') desc,v.updated_at desc,v.target_id limit 40 offset greatest(0,least(coalesce(page_offset,0),2000));
end $$;
create or replace function public.kr_entity_review(entity_kind text,item uuid,decision text,reason_text text default '')
returns void language plpgsql security definer set search_path='' as $$
declare me uuid:=public.kr_active_uid(); owner uuid;
begin
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('kr:admin:roles',0));
 perform public.kr_admin_require(1);
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('kr:entity:'||entity_kind||':'||item::text,0));
 owner:=public.kr_entity_owner(entity_kind,item);
 if owner is null or owner=me then raise exception 'Нельзя рассматривать собственную заявку' using errcode='42501';end if;
 if decision is null or decision not in('approved','rejected','revoked') or reason_text is null or char_length(reason_text)>500 or (decision<>'approved' and char_length(btrim(reason_text))<5) then raise exception 'Укажите причину от 5 до 500 символов';end if;
 update public.kr_entity_verification set state=decision,reviewer=me,review_reason=btrim(reason_text),updated_at=now()
 where kind=entity_kind and target_id=item and owner_id=owner and ((state='pending' and decision in('approved','rejected')) or (state='approved' and decision='revoked'));
 if not found then raise exception 'Заявка недоступна';end if;
 perform public.kr_admin_log('entity_'||decision,entity_kind||':'||item::text,btrim(reason_text));
end $$;

-- The three badge colors represent live server roles and verification only.
create or replace function public.kr_badges(entity_kind text,items uuid[])
returns table(id uuid,badge text) language sql stable security definer set search_path='' as $$
 select distinct i.id,case when entity_kind='profile' then case public.kr_admin_rank(i.id) when 3 then 'blue' when 2 then 'blue' when 1 then 'yellow' else null end else 'green' end
 from unnest(coalesce(items,'{}'::uuid[])) i(id)
 where public.kr_active_uid() is not null and cardinality(items)<=100 and
 case entity_kind when 'profile' then public.kr_admin_rank(i.id)>0 and exists(select 1 from public.kr_profiles p where p.id=i.id and (public.kr_can_view(p.id) or (p.discoverable and not public.kr_chat_blocked(public.kr_active_uid(),p.id)) or exists(select 1 from public.kr_messages m where m.sender=p.id and public.kr_chat_message_access(m.id)) or exists(select 1 from public.kr_posts p2 where p2.author=p.id and public.kr_post_visible(p2.id)) or exists(select 1 from public.kr_community_posts cp where cp.author=p.id and not cp.deleted and not cp.as_community and public.kr_c_read(cp.community_id)) or exists(select 1 from public.kr_city_entries ce where ce.author=p.id and public.kr_city_visible(ce.id))))
 when 'community' then public.kr_c_visible(i.id) and public.kr_entity_verified(entity_kind,i.id)
 when 'city' then public.kr_city_visible(i.id) and public.kr_entity_verified(entity_kind,i.id)
 else false end
$$;

-- Opaque share IDs, globally unique across object types; resolving always rechecks RLS-equivalent access.
create table if not exists public.kr_share_links(
 token uuid primary key default gen_random_uuid(),kind text not null check(kind in('profile','community','city','post')),target_id uuid not null,unique(kind,target_id)
);
alter table public.kr_share_links enable row level security;
revoke all on public.kr_share_links from public,anon,authenticated;
create or replace function public.kr_share_preview(entity_kind text,item uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare result jsonb;
begin
 if public.kr_active_uid() is null or not exists(select 1 from public.kr_profiles where id=public.kr_active_uid()) then return null;end if;
 if entity_kind='profile' and public.kr_can_view(item) then
 select jsonb_build_object('kind',entity_kind,'id',p.id,'title',p.display_name,'subtitle','@'||p.username,'body',p.bio) into result from public.kr_profiles p where p.id=item;
 elsif entity_kind='community' and public.kr_c_visible(item) then
 select jsonb_build_object('kind',entity_kind,'id',c.id,'title',c.name,'subtitle','@'||c.slug,'body',c.description) into result from public.kr_communities c where c.id=item;
 elsif entity_kind='city' and public.kr_city_visible(item) then
 select jsonb_build_object('kind',entity_kind,'id',e.id,'title',e.title,'subtitle',coalesce(e.price::text||' ₽',''),'body',e.description,'category',e.category) into result from public.kr_city_entries e where e.id=item and e.state='active';
 elsif entity_kind='post' and public.kr_post_visible(item) then
 select jsonb_build_object('kind',entity_kind,'id',p.id,'title',a.display_name,'subtitle','@'||a.username,'body',p.body) into result from public.kr_posts p join public.kr_profiles a on a.id=p.author where p.id=item;
 end if;
 return result;
end $$;
create or replace function public.kr_share_create(entity_kind text,item uuid)
returns uuid language plpgsql security definer set search_path='' as $$
declare link uuid;
begin
 if public.kr_share_preview(entity_kind,item) is null then raise exception 'Объект недоступен' using errcode='42501';end if;
 for attempt in 1..5 loop
 begin
 insert into public.kr_share_links(kind,target_id) values(entity_kind,item) on conflict(kind,target_id) do update set target_id=excluded.target_id returning token into link;
 return link;
 exception when unique_violation then null;end;
 end loop;
 raise exception 'Не удалось создать ссылку';
end $$;
create or replace function public.kr_share_resolve(link uuid)
returns jsonb language sql stable security definer set search_path='' as $$
 select public.kr_share_preview(s.kind,s.target_id) from public.kr_share_links s where s.token=link
$$;

-- Official chat is a dedicated group. Never turn a private group public by matching its title.
create table if not exists public.kr_official_chat(
 singleton boolean primary key default true check(singleton),chat_id uuid not null unique references public.kr_chats(id) on delete restrict,
 public_since timestamptz not null default clock_timestamp()
);
alter table public.kr_official_chat add column if not exists public_since timestamptz not null default clock_timestamp();
alter table public.kr_official_chat enable row level security;
revoke all on public.kr_official_chat from public,anon,authenticated;
-- Optional: before this migration, set kr.official_city_chat_id to the exact UUID of the existing group.
-- Only the database operator may select it; old private history remains unavailable to new members.
do $city$ declare cid uuid; chosen text:=nullif(current_setting('kr.official_city_chat_id',true),''); started timestamptz; begin
 if not exists(select 1 from public.kr_official_chat) then
  if chosen is not null then
   if chosen !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then raise exception 'Неверный UUID существующего городского чата';end if;
   select id into cid from public.kr_chats where id=chosen::uuid and kind='group' for update;
   if cid is null then raise exception 'Указанная группа не найдена';end if;
   started:=clock_timestamp();
  else
   insert into public.kr_chats(kind,title) values('group','Общий чат Константиновска') returning id,created_at into cid,started;
  end if;
  insert into public.kr_official_chat(chat_id,public_since) values(cid,started);
 end if;
end $city$;
create or replace function public.kr_is_city_chat(cid uuid)
returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.kr_official_chat where chat_id=cid)
$$;
create or replace function public.kr_city_chat_join()
returns uuid language plpgsql security definer set search_path='' as $$
declare me uuid:=public.kr_active_uid(); cid uuid; started timestamptz;
begin
 if me is null or not exists(select 1 from public.kr_profiles where id=me) then raise exception 'Создайте профиль' using errcode='42501';end if;
 select o.chat_id,o.public_since into cid,started from public.kr_official_chat o;
 insert into public.kr_chat_members(chat_id,user_id,joined_at) values(cid,me,started) on conflict do nothing;
 return cid;
end $$;
create or replace function public.kr_chat_invite(cid uuid,target_id uuid)
returns void language plpgsql security definer set search_path='' as $$
begin
 if public.kr_is_city_chat(cid) then raise exception 'Общий чат не требует приглашений';end if;
 if not exists(select 1 from public.kr_chats where id=cid and owner=public.kr_active_uid() and kind='group') or not public.kr_chat_access(cid) or not public.kr_chat_friends(public.kr_active_uid(),target_id) then raise exception 'Приглашение недоступно';end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(cid::text,0));
 if exists(select 1 from public.kr_chat_members where chat_id=cid and user_id=target_id) then return;end if;
 if (select count(*) from public.kr_chat_members where chat_id=cid)+(select count(*) from public.kr_chat_invites where chat_id=cid)>=50 then raise exception 'Лимит участников';end if;
 insert into public.kr_chat_invites(chat_id,user_id,inviter) values(cid,target_id,public.kr_active_uid()) on conflict do nothing;
 insert into public.kr_chat_signal(user_id,version) values(target_id,1) on conflict(user_id) do update set version=kr_chat_signal.version+1;
end $$;
create or replace function public.kr_chat_leave(cid uuid,target_id uuid default null)
returns void language plpgsql security definer set search_path='' as $$
declare me uuid:=public.kr_active_uid(); who uuid:=coalesce(target_id,me); new_owner uuid;
begin
 if public.kr_is_city_chat(cid) then raise exception 'Общий чат доступен всем участникам';end if;
 if me is null or not exists(select 1 from public.kr_chat_members where chat_id=cid and user_id=me) or not exists(select 1 from public.kr_chats where id=cid and kind='group' and (who=me or owner=me)) then raise exception 'Недоступно';end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(cid::text,0));
 delete from public.kr_chat_members where chat_id=cid and user_id=who;
 delete from public.kr_chat_typing where chat_id=cid and user_id=who;
 delete from public.kr_chat_invites where chat_id=cid and (user_id=who or inviter=who);
 if exists(select 1 from public.kr_chats where id=cid and owner=who) then
 select user_id into new_owner from public.kr_chat_members where chat_id=cid order by joined_at,user_id limit 1;
 update public.kr_chats set owner=new_owner where id=cid;
 end if;
 insert into public.kr_chat_signal(user_id,version) values(who,1) on conflict(user_id) do update set version=kr_chat_signal.version+1;
 perform public.kr_chat_notify(cid);
end $$;
create or replace function public.kr_chat_list()
returns table(id uuid,kind text,title text,owner_id uuid,unread bigint,last_body text,last_kind text,last_at timestamptz,member_count bigint)
language sql stable security definer set search_path='' as $$
 select c.id,c.kind,case when c.kind='group' then c.title else coalesce(p.display_name,'Диалог') end,c.owner,
 (select count(*) from public.kr_messages x where x.chat_id=c.id and x.seq>m.last_read and x.sender<>public.kr_active_uid() and public.kr_chat_message_access(x.id)),
 coalesce(last.body,''),coalesce(last.kind,''),last.sent_at,
 (select count(*) from public.kr_chat_members z where z.chat_id=c.id)
 from public.kr_chat_members m join public.kr_chats c on c.id=m.chat_id
 left join public.kr_profiles p on p.id=case when c.direct_lo=public.kr_active_uid() then c.direct_hi else c.direct_lo end
 left join lateral(select x.body,x.kind,x.sent_at from public.kr_messages x where x.chat_id=c.id and public.kr_chat_message_access(x.id) order by x.seq desc limit 1) last on true
 where m.user_id=public.kr_active_uid() and public.kr_chat_access(c.id)
 order by public.kr_is_city_chat(c.id) desc,coalesce(last.sent_at,c.created_at) desc,c.id limit 100
$$;
create or replace function public.kr_chat_notify(cid uuid)
returns void language sql security definer set search_path='' as $$
 insert into public.kr_chat_signal(user_id,version) select user_id,1 from public.kr_chat_members where chat_id=cid and not public.kr_is_city_chat(cid) order by user_id
 on conflict(user_id) do update set version=kr_chat_signal.version+1
$$;
create or replace function public.kr_notice_message_trigger()
returns trigger language plpgsql security definer set search_path='' as $$
declare recipient_id uuid;
begin
 if public.kr_is_city_chat(new.chat_id) or new.sent_at is null or new.deleted then return new;end if;
 if tg_op='UPDATE' then if old.sent_at is not null then return new;end if;end if;
 for recipient_id in select user_id from public.kr_chat_members where chat_id=new.chat_id and user_id<>new.sender order by user_id loop
 perform public.kr_notice_emit(recipient_id,new.sender,'message',new.chat_id,new.id);
 end loop;return new;
end $$;

create or replace function public.kr_city_chat_moderate(mid uuid,reason_text text)
returns void language plpgsql security definer set search_path='' as $$
declare actor_rank integer; target uuid; cid uuid;
begin
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('kr:admin:roles',0));
 actor_rank:=public.kr_admin_require(1);
 if reason_text is null or char_length(btrim(reason_text)) not between 5 and 500 then raise exception 'Укажите причину';end if;
 select m.sender,m.chat_id into target,cid from public.kr_messages m where m.id=mid and not m.deleted and m.sent_at is not null and public.kr_is_city_chat(m.chat_id) for update;
 if target is null or (target<>auth.uid() and public.kr_admin_rank(target)>=actor_rank and not (actor_rank=2 and public.kr_admin_rank(target)=2)) then raise exception 'Недостаточно прав' using errcode='42501';end if;
 update public.kr_messages set deleted=true,body='' where id=mid;
 perform public.kr_admin_log('city_chat_hide',mid::text,btrim(reason_text));
end $$;
revoke all on function public.kr_handle_available(text),public.kr_entity_owner(text,uuid),public.kr_entity_verified(text,uuid),public.kr_entity_status(text,uuid),public.kr_entity_request(text,uuid,text),public.kr_entity_queue(integer),public.kr_entity_review(text,uuid,text,text),public.kr_badges(text,uuid[]),public.kr_share_preview(text,uuid),public.kr_share_create(text,uuid),public.kr_share_resolve(uuid),public.kr_is_city_chat(uuid),public.kr_city_chat_join(),public.kr_city_chat_moderate(uuid,text) from public,anon,authenticated;
grant execute on function public.kr_handle_available(text),public.kr_entity_status(text,uuid),public.kr_entity_request(text,uuid,text),public.kr_entity_queue(integer),public.kr_entity_review(text,uuid,text,text),public.kr_badges(text,uuid[]),public.kr_share_create(text,uuid),public.kr_share_resolve(uuid),public.kr_city_chat_join(),public.kr_city_chat_moderate(uuid,text) to authenticated;

-- Admins can moderate public content from peers, but the system owner is protected.
create or replace function public.kr_admin_public_target(content_kind text,item_id uuid)
returns uuid language sql stable security definer set search_path='' as $$
 select case content_kind
 when 'post' then (select p.author from public.kr_posts p join public.kr_profiles a on a.id=p.author where p.id=item_id and not p.deleted and p.published_at is not null and p.audience='members' and a.visibility='members' and p.original is null)
 when 'city' then (select e.author from public.kr_city_entries e join public.kr_profiles a on a.id=e.author where e.id=item_id and e.state='active' and a.visibility='members')
 when 'community' then (select owner from public.kr_communities where id=item_id and not archived)
 when 'community_post' then (select p.author from public.kr_community_posts p join public.kr_communities c on c.id=p.community_id where p.id=item_id and not p.deleted and not c.archived and c.privacy='open')
 when 'comment' then (select x.author from public.kr_comments x join public.kr_posts p on p.id=x.post_id join public.kr_profiles a on a.id=p.author where x.id=item_id and not p.deleted and p.published_at is not null and p.audience='members' and a.visibility='members' and p.original is null)
 else null end
$$;
create or replace function public.kr_staff_can_manage(actor_rank integer,target uuid)
returns boolean language sql stable security definer set search_path='' as $$
 select target is not null and (target=auth.uid() or public.kr_admin_rank(target)<actor_rank or (actor_rank=2 and public.kr_admin_rank(target)=2))
$$;
create or replace function public.kr_admin_public_detail(content_kind text,item_id uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare rank_value integer:=public.kr_admin_require(2); target uuid:=public.kr_admin_public_target(content_kind,item_id); result jsonb;
begin
 if not public.kr_staff_can_manage(rank_value,target) then raise exception 'Недостаточно прав' using errcode='42501';end if;
 case content_kind
 when 'post' then select jsonb_build_object('title','','body',body) into result from public.kr_posts where id=item_id;
 when 'city' then select jsonb_build_object('title',title,'body',description) into result from public.kr_city_entries where id=item_id;
 when 'community' then select jsonb_build_object('title',name,'body',description) into result from public.kr_communities where id=item_id;
 when 'community_post' then select jsonb_build_object('title','','body',body) into result from public.kr_community_posts where id=item_id;
 when 'comment' then select jsonb_build_object('title','','body',body) into result from public.kr_comments where id=item_id;
 else raise exception 'Недоступно';
 end case;
 return result;
end $$;
create or replace function public.kr_admin_public_edit(content_kind text,item_id uuid,title_text text,body_text text,reason_text text)
returns void language plpgsql security definer set search_path='' as $$
declare rank_value integer; target uuid;
begin
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('kr:admin:roles',0));
 rank_value:=public.kr_admin_require(2); target:=public.kr_admin_public_target(content_kind,item_id);
 if not public.kr_staff_can_manage(rank_value,target) then raise exception 'Недостаточно прав' using errcode='42501';end if;
 if title_text is null or body_text is null or reason_text is null or char_length(btrim(reason_text)) not between 5 and 500 then raise exception 'Укажите причину';end if;
 if content_kind='post' then
  if char_length(body_text)>3000 then raise exception 'Текст слишком длинный';end if;
  update public.kr_posts set body=btrim(body_text),edited_at=now() where id=item_id and not deleted and audience='members' and (btrim(body_text)<>'' or media<>'none' or cardinality(poll)>0);
 elsif content_kind='city' then
  if char_length(btrim(title_text)) not between 3 and 100 or char_length(btrim(body_text)) not between 3 and 3000 then raise exception 'Неверные поля';end if;
  update public.kr_city_entries set title=btrim(title_text),description=btrim(body_text),updated_at=now() where id=item_id and state='active';
 elsif content_kind='community' then
  if char_length(btrim(title_text)) not between 2 and 70 or char_length(body_text)>500 then raise exception 'Неверные поля';end if;
  update public.kr_communities set name=btrim(title_text),description=btrim(body_text) where id=item_id and not archived;
 elsif content_kind='community_post' then
  if char_length(btrim(body_text)) not between 1 and 3000 then raise exception 'Неверный текст';end if;
  update public.kr_community_posts set body=btrim(body_text),edited_at=now() where id=item_id and not deleted and exists(select 1 from public.kr_communities c where c.id=community_id and c.privacy='open' and not c.archived);
 elsif content_kind='comment' then
  -- Delete rather than rewriting a resident's comment under their name.
  raise exception 'Комментарии можно скрывать, но не изменять';
 else raise exception 'Недоступно';end if;
 if not found then raise exception 'Запись недоступна';end if;
 perform public.kr_admin_log('edit_'||content_kind,item_id::text,btrim(reason_text));
end $$;
create or replace function public.kr_admin_hide(content_kind text,item_id uuid,reason_text text)
returns void language plpgsql security definer set search_path='' as $$
declare actor_rank integer; owner_id uuid;
begin
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('kr:admin:roles',0));
 actor_rank:=public.kr_admin_require(1);
 if reason_text is null or char_length(btrim(reason_text)) not between 5 and 500 then raise exception 'Укажите причину';end if;
 owner_id:=public.kr_admin_public_target(content_kind,item_id);
 if not public.kr_staff_can_manage(actor_rank,owner_id) then raise exception 'Недостаточно прав' using errcode='42501';end if;
 case content_kind
 when 'post' then update public.kr_posts set deleted=true where id=item_id and audience='members' and not deleted;
 when 'city' then update public.kr_city_entries set state='removed',updated_at=now() where id=item_id and state='active';
 when 'community' then update public.kr_communities set archived=true where id=item_id and not archived;
 when 'community_post' then update public.kr_community_posts set deleted=true where id=item_id and not deleted and exists(select 1 from public.kr_communities c where c.id=community_id and c.privacy='open' and not c.archived);
 when 'comment' then delete from public.kr_comments where id=item_id;
 else raise exception 'Запись недоступна';end case;
 if not found then raise exception 'Запись недоступна';end if;
 perform public.kr_admin_log('hide_'||content_kind,item_id::text,btrim(reason_text));
end $$;
create or replace function public.kr_admin_content(content_kind text,query text default '',page_offset integer default 0)
returns table(id uuid,author_id uuid,headline text,created_at timestamptz)
language plpgsql stable security definer set search_path='' as $$
begin
 perform public.kr_admin_require(1);
 return query select q.id,q.author_id,q.headline,q.created_at from (
 select p.id,p.author as author_id,left(p.body,500) as headline,p.created_at from public.kr_posts p join public.kr_profiles a on a.id=p.author where content_kind='post' and not p.deleted and p.published_at is not null and p.audience='members' and a.visibility='members' and p.original is null
 union all select e.id,e.author,left(e.title||': '||e.description,500),e.created_at from public.kr_city_entries e join public.kr_profiles a on a.id=e.author where content_kind='city' and e.state='active' and a.visibility='members'
 union all select c.id,c.owner,c.name||': '||c.description,c.created_at from public.kr_communities c where content_kind='community' and not c.archived
 union all select p.id,p.author,left(c.name||': '||p.body,500),p.created_at from public.kr_community_posts p join public.kr_communities c on c.id=p.community_id where content_kind='community_post' and not p.deleted and c.privacy='open' and not c.archived
 union all select x.id,x.author,left(x.body,500),x.created_at from public.kr_comments x join public.kr_posts p on p.id=x.post_id join public.kr_profiles a on a.id=p.author where content_kind='comment' and not p.deleted and p.published_at is not null and p.audience='members' and a.visibility='members' and p.original is null
 ) q where char_length(coalesce(query,''))<=100 and (coalesce(btrim(query),'')='' or strpos(lower(q.headline),lower(btrim(query)))>0)
 order by q.created_at desc,q.id limit 30 offset greatest(0,least(coalesce(page_offset,0),3000));
end $$;
create or replace function public.kr_admin_resolve(report_kind text,item_id uuid,reporter_id uuid,outcome_text text,reason_text text)
returns void language plpgsql security definer set search_path='' as $$
declare actor_rank integer; owner_id uuid;
begin
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('kr:admin:roles',0));
 actor_rank:=public.kr_admin_require(1);
 if outcome_text is null or outcome_text not in('hide','dismiss') or reason_text is null or char_length(btrim(reason_text)) not between 5 and 500 then raise exception 'Укажите решение и причину';end if;
 if report_kind='post' then select p.author into owner_id from public.kr_posts p join public.kr_post_reports r on r.post_id=p.id where p.id=item_id and r.reporter=reporter_id;
 elsif report_kind='city' then select e.author into owner_id from public.kr_city_entries e join public.kr_city_reports r on r.entry_id=e.id where e.id=item_id and r.reporter=reporter_id;
 else raise exception 'Жалоба недоступна';end if;
 if not public.kr_staff_can_manage(actor_rank,owner_id) or owner_id=auth.uid() then raise exception 'Недостаточно прав' using errcode='42501';end if;
 insert into public.kr_admin_resolved(kind,target_id,reporter,outcome) values(report_kind,item_id,reporter_id,outcome_text) on conflict do nothing;
 if not found then raise exception 'Жалоба уже рассмотрена';end if;
 if outcome_text='hide' then
 if report_kind='post' then update public.kr_posts set deleted=true where id=item_id;
 else update public.kr_city_entries set state='removed',updated_at=now() where id=item_id;end if;
 end if;
 perform public.kr_admin_log('report_'||outcome_text,report_kind||':'||item_id::text,btrim(reason_text));
end $$;

revoke all on function public.kr_admin_public_target(text,uuid),public.kr_staff_can_manage(integer,uuid),public.kr_admin_public_detail(text,uuid),public.kr_admin_public_edit(text,uuid,text,text,text) from public,anon,authenticated;
grant execute on function public.kr_admin_public_detail(text,uuid),public.kr_admin_public_edit(text,uuid,text,text,text) to authenticated;
commit;
