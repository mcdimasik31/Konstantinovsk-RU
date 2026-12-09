begin;
alter table public.kr_posts add column if not exists profile_archived boolean not null default false;
alter table public.kr_posts add column if not exists profile_pinned_at timestamptz;
create index if not exists kr_profile_content_order on public.kr_posts(author,profile_section,profile_archived,profile_pinned_at desc nulls last,published_at desc) where personal_post and not deleted;
create or replace function public.kr_post_visible(pid uuid)
returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.kr_posts p left join public.kr_posts o on o.id=p.original
 where p.id=pid and not p.deleted and p.published_at is not null and (not p.profile_archived or p.author=public.kr_active_uid()) and public.kr_post_base_visible(p.author,p.audience)
 and (p.original is null or (o.original is null and not o.deleted and o.published_at is not null and (not o.profile_archived or o.author=public.kr_active_uid()) and public.kr_post_base_visible(o.author,o.audience))))
$$;
create or replace function public.kr_profile_posts(target_id uuid,section_value text default 'all',page_offset integer default 0)
returns table(id uuid,body text,media text,media_key text,published_at timestamptz,reactions bigint,comments bigint,my_reaction text)
language sql stable security definer set search_path='' as $$
 select p.id,p.body,p.media,case when p.media<>'none' then public.kr_post_media_path(p.author,p.id,p.media) else '' end,p.published_at,
 0::bigint,
 (select count(*) from public.kr_comments c where c.post_id=p.id and not public.kr_chat_blocked(public.kr_active_uid(),c.author)),
 null::text
 from public.kr_posts p where p.personal_post and not p.profile_archived and p.author=target_id and public.kr_can_view(target_id) and public.kr_post_visible(p.id)
 and ((section_value='all' and p.profile_section='post') or (section_value in('image','video') and p.profile_section=section_value))
 order by p.profile_pinned_at desc nulls last,p.published_at desc,p.id desc limit 20 offset greatest(0,least(coalesce(page_offset,0),2000))
$$;
create or replace function public.kr_profile_posts_v2(target_id uuid,section_value text default 'all',page_offset integer default 0,archived boolean default false)
returns table(id uuid,body text,media text,media_key text,published_at timestamptz,reactions bigint,comments bigint,my_reaction text,pinned boolean)
language sql stable security definer set search_path='' as $$
 select p.id,p.body,p.media,case when p.media<>'none' then public.kr_post_media_path(p.author,p.id,p.media) else '' end,p.published_at,
 0::bigint,
 (select count(*) from public.kr_comments c where c.post_id=p.id and not public.kr_chat_blocked(public.kr_active_uid(),c.author)),
 null::text,p.profile_pinned_at is not null
 from public.kr_posts p where p.personal_post and p.profile_archived=archived and (not archived or target_id=public.kr_active_uid()) and p.author=target_id and public.kr_can_view(target_id) and public.kr_post_visible(p.id)
 and ((section_value='all' and p.profile_section='post') or (section_value in('image','video') and p.profile_section=section_value))
 order by p.profile_pinned_at desc nulls last,p.published_at desc,p.id desc limit 20 offset greatest(0,least(coalesce(page_offset,0),2000))
$$;
revoke all on function public.kr_profile_posts_v2(uuid,text,integer,boolean) from public,anon,authenticated;
grant execute on function public.kr_profile_posts_v2(uuid,text,integer,boolean) to authenticated;
-- All items must be owned by the active account. A failed check rolls back the batch.
create or replace function public.kr_profile_content_batch(items uuid[],operation text)
returns integer language plpgsql security definer set search_path='' as $$
declare me uuid:=public.kr_active_uid(); expected integer; affected integer;
begin
 if me is null or items is null or cardinality(items) not between 1 and 20 or array_position(items,null) is not null or operation is null or operation not in('delete','archive','restore','pin','unpin') then raise exception 'Неверные параметры' using errcode='22023';end if;
 select count(distinct x) into expected from unnest(items) x;
 if operation in('pin','unpin') and expected<>1 then raise exception 'Выберите одну публикацию';end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('kr:admin:roles',0));
 perform 1 from public.kr_posts where id=any(items) and author=me and personal_post and not deleted and published_at is not null order by id for update;
 get diagnostics affected=row_count;
 if affected<>expected then raise exception 'Запись недоступна' using errcode='42501';end if;
 if operation='pin' and exists(select 1 from public.kr_posts where id=any(items) and (profile_section<>'post' or profile_archived)) then raise exception 'Можно закреплять только активные публикации';end if;
 if operation='delete' then
 update public.kr_posts set deleted=true,profile_pinned_at=null where id=any(items) and author=me;
 delete from public.kr_restore_queue where kind='post' and item=any(items) and author=me;
 elsif operation='archive' then
 update public.kr_posts set profile_archived=true,profile_pinned_at=null where id=any(items) and author=me;
 elsif operation='restore' then
 update public.kr_posts set profile_archived=false where id=any(items) and author=me;
 elsif operation='pin' then
 update public.kr_posts set profile_pinned_at=now() where id=any(items) and author=me;
 else
 update public.kr_posts set profile_pinned_at=null where id=any(items) and author=me;
 end if;
 return expected;
end $$;
revoke all on function public.kr_profile_content_batch(uuid[],text) from public,anon,authenticated;
grant execute on function public.kr_profile_content_batch(uuid[],text) to authenticated;
commit;
