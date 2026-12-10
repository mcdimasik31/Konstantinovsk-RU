begin;
create table if not exists public.kr_stories (
 id uuid primary key default gen_random_uuid(), author uuid not null references public.kr_profiles(id) on delete cascade,
 kind text not null check(kind in ('image','video')), audience text not null check(audience in ('friends','members','private')),
 caption text not null default '' check(char_length(caption)<=300), created_at timestamptz not null default now(), expires_at timestamptz not null default now()+interval '24 hours',
 published boolean not null default false, deleted boolean not null default false
);
create index if not exists kr_stories_feed_idx on public.kr_stories(expires_at,created_at desc) where published and not deleted;
create table if not exists public.kr_story_views(story_id uuid not null references public.kr_stories(id) on delete cascade, viewer uuid not null references public.kr_profiles(id) on delete cascade, seen_at timestamptz not null default now(), reaction text check(reaction in ('heart','fire','like')), primary key(story_id,viewer));
alter table public.kr_stories enable row level security;
alter table public.kr_story_views enable row level security;
revoke all on public.kr_stories,public.kr_story_views from public,anon,authenticated;
create or replace function public.kr_story_read(item uuid) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.kr_stories s where s.id=item and s.published and not s.deleted and s.expires_at>now() and public.kr_active_uid() is not null and
 (s.author=public.kr_active_uid() or (s.audience<>'private' and public.kr_can_view(s.author) and not public.kr_chat_blocked(public.kr_active_uid(),s.author) and (s.audience='members' or exists(select 1 from public.kr_friendships f where f.lo=least(s.author,public.kr_active_uid()) and f.hi=greatest(s.author,public.kr_active_uid()) and f.accepted)))))
$$;
create or replace function public.kr_story_asset_access(object_name text,operation text) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.kr_stories s where object_name=s.author::text||'/'||s.id::text||case when s.kind='image' then '/image.jpg' else '/video.mp4' end and
 case operation when 'read' then public.kr_story_read(s.id) when 'write' then s.author=public.kr_active_uid() and not s.published and not s.deleted and s.expires_at>now() when 'remove' then s.author=public.kr_active_uid() else false end)
$$;
create or replace function public.kr_story_prepare(kind_value text,audience_value text,caption_value text) returns uuid language plpgsql security definer set search_path='' as $$
declare me uuid:=public.kr_active_uid(); item uuid;
begin
 if me is null or not exists(select 1 from public.kr_profiles where id=me) or kind_value not in ('image','video') or audience_value not in ('friends','members','private') or caption_value is null or char_length(caption_value)>300 then raise exception 'Недоступно' using errcode='42501';end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(me::text||':story',0));
 if (select count(*) from public.kr_stories where author=me and created_at>now()-interval '24 hours')>=30 then raise exception 'Лимит историй за сутки';end if;
 insert into public.kr_stories(author,kind,audience,caption) values(me,kind_value,audience_value,btrim(caption_value)) returning id into item;return item;
end $$;
create or replace function public.kr_story_publish(item uuid) returns void language plpgsql security definer set search_path='' as $$
begin
 update public.kr_stories s set published=true,expires_at=now()+interval '24 hours' where s.id=item and s.author=public.kr_active_uid() and not s.deleted and not s.published and s.expires_at>now() and exists(select 1 from storage.objects o where o.bucket_id='kr-story-media' and o.name=s.author::text||'/'||s.id::text||case when s.kind='image' then '/image.jpg' else '/video.mp4' end);
 if not found then raise exception 'История не готова' using errcode='42501';end if;
end $$;
create or replace function public.kr_story_remove(item uuid) returns void language plpgsql security definer set search_path='' as $$
begin update public.kr_stories set deleted=true where id=item and author=public.kr_active_uid();if not found then raise exception 'Недоступно' using errcode='42501';end if;end $$;
create or replace function public.kr_story_list() returns table(id uuid,author_id uuid,author_name text,kind text,caption text,created_at timestamptz,expires_at timestamptz,seen boolean,my_reaction text) language sql stable security definer set search_path='' as $$
 select s.id,s.author,p.display_name,s.kind,s.caption,s.created_at,s.expires_at,exists(select 1 from public.kr_story_views v where v.story_id=s.id and v.viewer=public.kr_active_uid()),(select v.reaction from public.kr_story_views v where v.story_id=s.id and v.viewer=public.kr_active_uid())
 from public.kr_stories s join public.kr_profiles p on p.id=s.author where public.kr_story_read(s.id)
 order by (s.author=public.kr_active_uid()) desc,s.created_at desc,s.id limit 100
$$;
create or replace function public.kr_story_seen(item uuid,reaction_value text default null) returns void language plpgsql security definer set search_path='' as $$
declare me uuid:=public.kr_active_uid();
begin
 if not public.kr_story_read(item) or exists(select 1 from public.kr_stories where id=item and author=me) or (reaction_value is not null and reaction_value not in ('heart','fire','like')) then return;end if;
 insert into public.kr_story_views(story_id,viewer,reaction) values(item,me,reaction_value) on conflict(story_id,viewer) do update set reaction=coalesce(excluded.reaction,kr_story_views.reaction);
end $$;
create or replace function public.kr_story_viewers(item uuid) returns table(display_name text,seen_at timestamptz,reaction text) language sql stable security definer set search_path='' as $$
 select p.display_name,v.seen_at,v.reaction from public.kr_story_views v join public.kr_profiles p on p.id=v.viewer join public.kr_stories s on s.id=v.story_id where s.id=item and s.author=public.kr_active_uid() and public.kr_story_read(item) and not public.kr_chat_blocked(public.kr_active_uid(),v.viewer) order by v.seen_at desc limit 200
$$;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values('kr-story-media','kr-story-media',false,20971520,array['image/jpeg','video/mp4']) on conflict(id) do update set public=false,file_size_limit=excluded.file_size_limit,allowed_mime_types=excluded.allowed_mime_types;
drop policy if exists kr_story_asset_select on storage.objects;
create policy kr_story_asset_select on storage.objects for select to authenticated using(bucket_id='kr-story-media' and public.kr_story_asset_access(name,'read'));
drop policy if exists kr_story_asset_insert on storage.objects;
create policy kr_story_asset_insert on storage.objects for insert to authenticated with check(bucket_id='kr-story-media' and public.kr_story_asset_access(name,'write'));
drop policy if exists kr_story_asset_delete on storage.objects;
create policy kr_story_asset_delete on storage.objects for delete to authenticated using(bucket_id='kr-story-media' and public.kr_story_asset_access(name,'remove'));
revoke all on function public.kr_story_read(uuid),public.kr_story_asset_access(text,text),public.kr_story_prepare(text,text,text),public.kr_story_publish(uuid),public.kr_story_remove(uuid),public.kr_story_list(),public.kr_story_seen(uuid,text),public.kr_story_viewers(uuid) from public,anon,authenticated;
grant execute on function public.kr_story_asset_access(text,text),public.kr_story_prepare(text,text,text),public.kr_story_publish(uuid),public.kr_story_remove(uuid),public.kr_story_list(),public.kr_story_seen(uuid,text),public.kr_story_viewers(uuid) to authenticated;
commit;
