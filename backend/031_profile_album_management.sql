begin;
-- Retain immutable object keys. Removing a photo only removes its slot, never renames another file.
alter table public.kr_posts add column if not exists profile_removed_slots integer[] not null default '{}';
create or replace function public.kr_profile_image_paths(owner_id uuid,post_id uuid,extras integer,removed integer[])
returns text[] language sql immutable set search_path='' as $$
 select array(select owner_id::text||'/'||post_id::text||'/'||case when s=0 then 'image.jpg' else 'gallery-'||s::text||'.jpg' end from generate_series(0,extras) s where not(s=any(removed)) order by s)
$$;
revoke all on function public.kr_profile_image_paths(uuid,uuid,integer,integer[]) from public,anon,authenticated;
create or replace function public.kr_profile_posts(target_id uuid,section_value text default 'all',page_offset integer default 0)
returns table(id uuid,body text,media text,media_key text,published_at timestamptz,reactions bigint,comments bigint,my_reaction text)
language sql stable security definer set search_path='' as $$
 select p.id,p.body,p.media,case when p.media='image' then (public.kr_profile_image_paths(p.author,p.id,p.gallery_count,p.profile_removed_slots))[1] when p.media<>'none' then public.kr_post_media_path(p.author,p.id,p.media) else '' end,p.published_at,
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
 select p.id,p.body,p.media,case when p.media='image' then (public.kr_profile_image_paths(p.author,p.id,p.gallery_count,p.profile_removed_slots))[1] when p.media<>'none' then public.kr_post_media_path(p.author,p.id,p.media) else '' end,p.published_at,
 0::bigint,
 (select count(*) from public.kr_comments c where c.post_id=p.id and not public.kr_chat_blocked(public.kr_active_uid(),c.author)),
 null::text,p.profile_pinned_at is not null
 from public.kr_posts p where p.personal_post and p.profile_archived=archived and (not archived or target_id=public.kr_active_uid()) and p.author=target_id and public.kr_can_view(target_id) and public.kr_post_visible(p.id)
 and ((section_value='all' and p.profile_section='post') or (section_value in('image','video') and p.profile_section=section_value))
 order by p.profile_pinned_at desc nulls last,p.published_at desc,p.id desc limit 20 offset greatest(0,least(coalesce(page_offset,0),2000))
$$;
create or replace function public.kr_profile_posts_v3(target_id uuid,section_value text default 'all',page_offset integer default 0,archived boolean default false)
returns table(id uuid,body text,media text,media_key text,published_at timestamptz,reactions bigint,comments bigint,my_reaction text,pinned boolean,photo_count integer)
language sql stable security definer set search_path='' as $$
 select p.id,p.body,p.media,case when p.media='image' then (public.kr_profile_image_paths(p.author,p.id,p.gallery_count,p.profile_removed_slots))[1] when p.media<>'none' then public.kr_post_media_path(p.author,p.id,p.media) else '' end,p.published_at,
 0::bigint,
 (select count(*) from public.kr_comments c where c.post_id=p.id and not public.kr_chat_blocked(public.kr_active_uid(),c.author)),
 null::text,p.profile_pinned_at is not null,case when p.media='image' then cardinality(public.kr_profile_image_paths(p.author,p.id,p.gallery_count,p.profile_removed_slots)) else 0 end
 from public.kr_posts p where p.personal_post and p.profile_archived=archived and (not archived or target_id=public.kr_active_uid()) and p.author=target_id and public.kr_can_view(target_id) and public.kr_post_visible(p.id)
 and ((section_value='all' and p.profile_section='post') or (section_value in('image','video') and p.profile_section=section_value))
 order by p.profile_pinned_at desc nulls last,p.published_at desc,p.id desc limit 20 offset greatest(0,least(coalesce(page_offset,0),2000))
$$;
revoke all on function public.kr_profile_posts_v3(uuid,text,integer,boolean) from public,anon,authenticated;
grant execute on function public.kr_profile_posts_v3(uuid,text,integer,boolean) to authenticated;
create or replace function public.kr_post_gallery(pid uuid)
returns text[] language sql stable security definer set search_path='' as $$
 select (public.kr_profile_image_paths(p.author,p.id,p.gallery_count,p.profile_removed_slots))[2:5] from public.kr_posts p where p.id=pid and not p.deleted and p.media='image' and public.kr_post_visible(pid)
$$;
create or replace function public.kr_post_media_access(object_name text,write_access boolean)
returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.kr_posts p where p.media<>'none' and (object_name=public.kr_post_media_path(p.author,p.id,p.media) or (p.media='image' and object_name in(select p.author::text||'/'||p.id::text||'/gallery-'||s::text||'.jpg' from generate_series(1,p.gallery_count) s)))
 and (case when write_access then p.author=public.kr_active_uid() and not p.deleted and p.published_at is null else p.author=public.kr_active_uid() or (public.kr_post_visible(p.id) and (not p.personal_post or p.media<>'image' or object_name=any(public.kr_profile_image_paths(p.author,p.id,p.gallery_count,p.profile_removed_slots)))) end))
$$;
create or replace function public.kr_profile_photo_keys(pid uuid)
returns text[] language sql stable security definer set search_path='' as $$
 select public.kr_profile_image_paths(p.author,p.id,p.gallery_count,p.profile_removed_slots) from public.kr_posts p where p.id=pid and p.author=public.kr_active_uid() and p.personal_post and not p.deleted and p.published_at is not null and p.media='image'
$$;
create or replace function public.kr_profile_photo_remove(pid uuid,object_name text)
returns text[] language plpgsql security definer set search_path='' as $$
declare p public.kr_posts%rowtype; slot integer; remaining text[];
begin
 select * into p from public.kr_posts where id=pid and author=public.kr_active_uid() and personal_post and not deleted and published_at is not null and media='image' for update;
 if not found then raise exception 'Фото недоступно' using errcode='42501';end if;
 if object_name is null then raise exception 'Фото недоступно';end if;
 select s into slot from generate_series(0,p.gallery_count) s where not(s=any(p.profile_removed_slots)) and object_name=p.author::text||'/'||p.id::text||'/'||case when s=0 then 'image.jpg' else 'gallery-'||s::text||'.jpg' end;
 if not found then raise exception 'Фото недоступно' using errcode='42501';end if;
 if cardinality(public.kr_profile_image_paths(p.author,p.id,p.gallery_count,p.profile_removed_slots))<=1 then raise exception 'Последнее фото можно удалить вместе с записью';end if;
 update public.kr_posts set profile_removed_slots=array_append(profile_removed_slots,slot) where id=pid returning public.kr_profile_image_paths(author,id,gallery_count,profile_removed_slots) into remaining;
 return remaining;
end $$;
revoke all on function public.kr_profile_photo_keys(uuid),public.kr_profile_photo_remove(uuid,text) from public,anon,authenticated;
grant execute on function public.kr_profile_photo_keys(uuid),public.kr_profile_photo_remove(uuid,text) to authenticated;
commit;
