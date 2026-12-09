begin;
create or replace function public.kr_people(section text, query text default '', page_offset integer default 0)
returns table(id uuid,display_name text,username text,bio text,status text,avatar boolean,cover boolean,verified boolean,full_profile boolean,following boolean,friend_state text,blocked boolean)
language sql stable security definer set search_path='' as $$
 select p.id,p.display_name,p.username,
 case when v.visible then p.bio else '' end,case when v.visible then p.status else '' end,
 (v.visible or (p.closed_card and section<>'blocked')) and p.avatar,(v.visible or (p.closed_card and section<>'blocked')) and p.cover,p.verified,v.visible,
 exists(select 1 from public.kr_follows x where x.follower=public.kr_active_uid() and x.target=p.id),
 case when f.accepted then 'friend' when f.requester=public.kr_active_uid() then 'outgoing' when f.requester=p.id then 'incoming' else 'none' end,
 exists(select 1 from public.kr_blocks x where x.blocker=public.kr_active_uid() and x.target=p.id)
 from public.kr_profiles p
 left join public.kr_friendships f on f.lo=least(public.kr_active_uid(),p.id) and f.hi=greatest(public.kr_active_uid(),p.id)
 cross join lateral (select public.kr_can_view(p.id) as visible) v
 where public.kr_active_uid() is not null and p.id<>public.kr_active_uid() and
 (case when section='blocked' then exists(select 1 from public.kr_blocks x where x.blocker=public.kr_active_uid() and x.target=p.id)
 else not exists(select 1 from public.kr_blocks x where (x.blocker=public.kr_active_uid() and x.target=p.id) or (x.blocker=p.id and x.target=public.kr_active_uid())) and
 case section
 when 'search' then p.discoverable and (p.visibility<>'private' or p.closed_card) and char_length(btrim(query)) between 2 and 70 and char_length(ltrim(btrim(query),'@'))>=2 and
 (strpos(lower(p.display_name),lower(btrim(query)))>0 or strpos(p.username,lower(ltrim(btrim(query),'@')))>0)
 when 'friends' then coalesce(f.accepted,false)
 when 'incoming' then f.requester=p.id and not f.accepted
 when 'outgoing' then f.requester=public.kr_active_uid() and not f.accepted
 when 'followers' then exists(select 1 from public.kr_follows x where x.follower=p.id and x.target=public.kr_active_uid())
 when 'following' then exists(select 1 from public.kr_follows x where x.follower=public.kr_active_uid() and x.target=p.id)
 else false end end)
 order by p.display_name,p.id limit 30 offset greatest(0,least(coalesce(page_offset,0),3000))
$$;
-- Old clients cannot bypass the generated address by passing a custom handle.
create or replace function public.kr_c_create(title_text text,handle text,about text,category text,scope text)
returns uuid language sql security definer set search_path='' as $$
 select public.kr_c_create_auto(title_text,about,category,scope)
$$;
create or replace function public.kr_profile_posts(target_id uuid,section_value text default 'all',page_offset integer default 0)
returns table(id uuid,body text,media text,media_key text,published_at timestamptz,reactions bigint,comments bigint,my_reaction text)
language sql stable security definer set search_path='' as $$
 select p.id,p.body,p.media,case when p.media<>'none' then public.kr_post_media_path(p.author,p.id,p.media) else '' end,p.published_at,
 (select count(*) from public.kr_post_reactions r where r.post_id=p.id and not public.kr_chat_blocked(public.kr_active_uid(),r.user_id)),
 (select count(*) from public.kr_comments c where c.post_id=p.id and not public.kr_chat_blocked(public.kr_active_uid(),c.author)),
 (select r.kind from public.kr_post_reactions r where r.post_id=p.id and r.user_id=public.kr_active_uid())
 from public.kr_posts p where p.author=target_id and public.kr_can_view(target_id) and public.kr_post_visible(p.id)
 and (section_value='all' or section_value=p.media and section_value in('image','video'))
 order by p.published_at desc,p.id desc limit 20 offset greatest(0,least(coalesce(page_offset,0),2000))
$$;
revoke all on function public.kr_profile_posts(uuid,text,integer) from public,anon,authenticated;
grant execute on function public.kr_profile_posts(uuid,text,integer) to authenticated;
-- Purging is a two-phase operation: mark the record, remove real Storage files
-- via the Storage API, then delete database rows. Never delete storage.objects directly.
alter table public.kr_communities add column if not exists purge_pending boolean not null default false;
create or replace function public.kr_community_purge_guard()
returns trigger language plpgsql set search_path='' as $$
begin
 if old.purge_pending and (not new.purge_pending or not new.archived or new.deleted_at is null or new.slug is distinct from old.slug) then raise exception 'Сообщество ожидает окончательного удаления';end if;
 return new;
end $$;
drop trigger if exists kr_community_purge_guard on public.kr_communities;
create trigger kr_community_purge_guard before update on public.kr_communities for each row execute function public.kr_community_purge_guard();
revoke all on function public.kr_community_purge_guard() from public,anon,authenticated;
create or replace function public.kr_admin_purge_media(object_name text)
returns boolean language sql stable security definer set search_path='' as $$
 select public.kr_active_uid() is not null and public.kr_admin_rank(public.kr_active_uid())>=2 and exists(select 1 from public.kr_communities c where c.purge_pending and c.archived and c.deleted_at is not null and public.kr_staff_can_manage(public.kr_admin_rank(public.kr_active_uid()),c.owner) and object_name in(c.id::text||'/avatar.jpg',c.id::text||'/cover.jpg'))
$$;
revoke all on function public.kr_admin_purge_media(text) from public,anon,authenticated;
grant execute on function public.kr_admin_purge_media(text) to authenticated;
drop policy if exists kr_c_purge_read on storage.objects;
create policy kr_c_purge_read on storage.objects for select to authenticated using(bucket_id='kr-community-media' and public.kr_admin_purge_media(name));
drop policy if exists kr_c_purge_delete on storage.objects;
create policy kr_c_purge_delete on storage.objects for delete to authenticated using(bucket_id='kr-community-media' and public.kr_admin_purge_media(name));
create or replace function public.kr_admin_community_purge(cid uuid,reason_text text,finish boolean default false)
returns void language plpgsql security definer set search_path='' as $$
declare rank_value integer:=public.kr_admin_require(2); target public.kr_communities%rowtype;
begin
 if reason_text is null or char_length(btrim(reason_text)) not between 5 and 500 or finish is null then raise exception 'Укажите причину';end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(cid::text||':community',0));
 select * into target from public.kr_communities where id=cid for update;
 if not found or not target.archived or not coalesce(public.kr_staff_can_manage(rank_value,target.owner),false) then raise exception 'Недостаточно прав' using errcode='42501';end if;
 if not finish then
 update public.kr_communities set deleted_at=coalesce(deleted_at,now()),purge_pending=true where id=cid;
 perform public.kr_admin_log('community_purge_prepare',cid::text,btrim(reason_text));
 return;
 end if;
 if not target.purge_pending then raise exception 'Сначала подготовьте удаление';end if;
 if exists(select 1 from storage.objects where bucket_id='kr-community-media' and split_part(name,'/',1)=cid::text) then raise exception 'Сначала удалите файлы сообщества';end if;
 delete from public.kr_entity_verification where kind='community' and target_id=cid;
 delete from public.kr_share_links where kind='community' and target_id=cid;
 delete from public.kr_notices where kind='community_post' and target_id=cid;
 delete from public.kr_communities where id=cid;
 perform public.kr_admin_log('community_purge',cid::text,btrim(reason_text));
end $$;
revoke all on function public.kr_admin_community_purge(uuid,text,boolean) from public,anon,authenticated;
grant execute on function public.kr_admin_community_purge(uuid,text,boolean) to authenticated;
commit;
