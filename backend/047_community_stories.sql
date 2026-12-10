begin;
alter table public.kr_stories add column if not exists community_id uuid references public.kr_communities(id) on delete cascade;
create index if not exists kr_story_community_idx on public.kr_stories(community_id,created_at desc) where published and not deleted;
create or replace function public.kr_story_read(item uuid) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.kr_stories s where s.id=item and s.published and not s.deleted and s.expires_at>now() and public.kr_active_uid() is not null and
 ( (s.community_id is not null and public.kr_c_read(s.community_id) and not public.kr_chat_blocked(public.kr_active_uid(),s.author)) or (s.community_id is null and (s.author=public.kr_active_uid() or (s.audience<>'private' and public.kr_can_view(s.author) and not public.kr_chat_blocked(public.kr_active_uid(),s.author) and (s.audience='members' or exists(select 1 from public.kr_friendships f where f.lo=least(s.author,public.kr_active_uid()) and f.hi=greatest(s.author,public.kr_active_uid()) and f.accepted)))))))
$$;
create or replace function public.kr_story_asset_access(object_name text,operation text) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.kr_stories s where object_name=s.author::text||'/'||s.id::text||case when s.kind='image' then '/image.jpg' else '/video.mp4' end and
 case operation when 'read' then public.kr_story_read(s.id) when 'write' then s.author=public.kr_active_uid() and (s.community_id is null or public.kr_c_read(s.community_id) and public.kr_c_role(s.community_id) in ('owner','admin')) and not s.published and not s.deleted and s.expires_at>now() when 'remove' then s.author=public.kr_active_uid() else false end)
$$;
create or replace function public.kr_story_publish(item uuid) returns void language plpgsql security definer set search_path='' as $$
begin
 update public.kr_stories s set published=true,expires_at=now()+interval '24 hours' where s.id=item and s.author=public.kr_active_uid() and (s.community_id is null or public.kr_c_read(s.community_id) and public.kr_c_role(s.community_id) in ('owner','admin')) and not s.deleted and not s.published and s.expires_at>now() and exists(select 1 from storage.objects o where o.bucket_id='kr-story-media' and o.name=s.author::text||'/'||s.id::text||case when s.kind='image' then '/image.jpg' else '/video.mp4' end);
 if not found then raise exception 'История не готова' using errcode='42501';end if;
end $$;
create or replace function public.kr_story_prepare_community(cid_value uuid,kind_value text,caption_value text) returns uuid language plpgsql security definer set search_path='' as $$
declare item uuid;
begin
 if public.kr_active_uid() is null or cid_value is null or not public.kr_c_read(cid_value) or coalesce(public.kr_c_role(cid_value),'') not in ('owner','admin') then raise exception 'Недостаточно прав' using errcode='42501';end if;
 item:=public.kr_story_prepare(kind_value,'members',caption_value);
 update public.kr_stories set community_id=cid_value where id=item;return item;
end $$;
create or replace function public.kr_story_list_v2(cid_value uuid default null) returns table(id uuid,author_id uuid,author_name text,kind text,caption text,created_at timestamptz,expires_at timestamptz,seen boolean,my_reaction text,community_id uuid) language sql stable security definer set search_path='' as $$
 select s.id,s.author,coalesce(c.name,p.display_name),s.kind,s.caption,s.created_at,s.expires_at,exists(select 1 from public.kr_story_views v where v.story_id=s.id and v.viewer=public.kr_active_uid()),(select v.reaction from public.kr_story_views v where v.story_id=s.id and v.viewer=public.kr_active_uid()),s.community_id
 from public.kr_stories s join public.kr_profiles p on p.id=s.author left join public.kr_communities c on c.id=s.community_id
 where public.kr_story_read(s.id) and (case when cid_value is not null then s.community_id=cid_value else s.community_id is null or public.kr_c_role(s.community_id) is not null end)
 order by (s.author=public.kr_active_uid()) desc,s.created_at desc,s.id limit 100
$$;
-- Legacy clients must not expose community stories under personal author names.
create or replace function public.kr_story_list() returns table(id uuid,author_id uuid,author_name text,kind text,caption text,created_at timestamptz,expires_at timestamptz,seen boolean,my_reaction text) language sql stable security definer set search_path='' as $$
 select v.id,v.author_id,v.author_name,v.kind,v.caption,v.created_at,v.expires_at,v.seen,v.my_reaction from public.kr_story_list_v2(null) v where v.community_id is null
$$;
revoke all on function public.kr_story_prepare_community(uuid,text,text),public.kr_story_list_v2(uuid) from public,anon,authenticated;
grant execute on function public.kr_story_prepare_community(uuid,text,text),public.kr_story_list_v2(uuid) to authenticated;
commit;
