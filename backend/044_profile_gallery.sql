begin;
-- Media views are read-only projections of existing records. No file migration or duplication.
create or replace function public.kr_profile_posts_v4(target_id uuid,section_value text default 'all',page_offset integer default 0,archived boolean default false,source_value text default 'all')
returns table(id uuid,body text,media text,media_key text,published_at timestamptz,reactions bigint,comments bigint,my_reaction text,pinned boolean,photo_count integer,photo_keys text[],profile_section text)
language sql stable security definer set search_path='' as $$
 select p.id,p.body,p.media,case when p.media='image' then k.paths[1] when p.media='video' then public.kr_post_media_path(p.author,p.id,p.media) else '' end,p.published_at,
 0::bigint,(select count(*) from public.kr_comments c where c.post_id=p.id and not public.kr_chat_blocked(public.kr_active_uid(),c.author)),null::text,p.profile_pinned_at is not null,
 cardinality(k.paths),k.paths,p.profile_section
 from public.kr_posts p cross join lateral (select case when p.media='image' then public.kr_profile_image_paths(p.author,p.id,p.gallery_count,p.profile_removed_slots) else array[]::text[] end paths) k
 where p.personal_post and p.profile_archived=archived and (not archived or target_id=public.kr_active_uid()) and p.author=target_id
 and public.kr_can_view(target_id) and public.kr_post_visible(p.id)
 and ((section_value='all' and p.profile_section='post') or (section_value in('image','video') and p.media=section_value and (source_value='all' or source_value='post' and p.profile_section='post' or source_value='direct' and p.profile_section=section_value)))
 order by case when section_value='all' then p.profile_pinned_at else null end desc nulls last,p.published_at desc,p.id desc limit 20 offset greatest(0,least(coalesce(page_offset,0),2000))
$$;
create or replace function public.kr_profile_photo_albums(target_id uuid,archived boolean default false)
returns table(source text,photo_count bigint,cover_key text)
language sql stable security definer set search_path='' as $$
 with visible as (
 select case when p.profile_section='post' then 'post' else 'direct' end as source,p.published_at,p.id,public.kr_profile_image_paths(p.author,p.id,p.gallery_count,p.profile_removed_slots) as paths
 from public.kr_posts p where p.personal_post and p.author=target_id and p.media='image' and p.profile_archived=archived
 and (not archived or target_id=public.kr_active_uid()) and public.kr_can_view(target_id) and public.kr_post_visible(p.id))
 select v.source,sum(cardinality(v.paths)),(array_agg(v.paths[1] order by v.published_at desc,v.id desc))[1] from visible v where cardinality(v.paths)>0 group by v.source
$$;
revoke all on function public.kr_profile_posts_v4(uuid,text,integer,boolean,text),public.kr_profile_photo_albums(uuid,boolean) from public,anon,authenticated;
grant execute on function public.kr_profile_posts_v4(uuid,text,integer,boolean,text),public.kr_profile_photo_albums(uuid,boolean) to authenticated;
commit;
