begin;
alter table public.kr_community_posts add column if not exists media text not null default 'none' check(media in('none','image','video'));
alter table public.kr_community_posts add column if not exists media_keys text[] not null default '{}';
create table if not exists public.kr_c_media_drafts(
 id uuid primary key default gen_random_uuid(),cid uuid not null references public.kr_communities(id) on delete cascade,
 author uuid not null references public.kr_profiles(id) on delete cascade,body text not null check(char_length(body)<=3000),
 official boolean not null,kind text not null check(kind in('image','video')),asset_count integer not null check(asset_count between 1 and 5),
 created_at timestamptz not null default now(),check(kind<>'video' or asset_count=1)
);
create table if not exists public.kr_c_post_views(pid uuid references public.kr_community_posts on delete cascade,user_id uuid references public.kr_profiles on delete cascade,primary key(pid,user_id));
create table if not exists public.kr_c_post_likes(pid uuid references public.kr_community_posts on delete cascade,user_id uuid references public.kr_profiles on delete cascade,primary key(pid,user_id));
alter table public.kr_c_media_drafts enable row level security;
alter table public.kr_c_post_views enable row level security;
alter table public.kr_c_post_likes enable row level security;
revoke all on public.kr_c_media_drafts,public.kr_c_post_views,public.kr_c_post_likes from public,anon,authenticated;
create or replace function public.kr_c_can_publish(cid uuid,official boolean)
returns boolean language sql stable security definer set search_path='' as $$
 select coalesce(public.kr_c_role(cid) is not null and exists(select 1 from public.kr_communities c where c.id=cid and (public.kr_c_role(cid) in('owner','admin','moderator') or (c.kind='group' and not c.staff_posts_only and not official))),false)
$$;
create or replace function public.kr_c_asset_paths(cid uuid,pid uuid,kind text,n integer)
returns text[] language sql immutable set search_path='' as $$
 select array(select cid::text||'/'||pid::text||'/'||case when kind='video' then 'video.mp4' else 'photo-'||i::text||'.jpg' end from generate_series(1,n) i order by i)
$$;
create or replace function public.kr_c_media_prepare(cid_value uuid,content text,official_value boolean,kind_value text,asset_count integer)
returns uuid language plpgsql security definer set search_path='' as $$
declare me uuid:=public.kr_active_uid(); result uuid;
begin
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(cid_value::text||':community',0));
 if official_value is null or not public.kr_c_can_publish(cid_value,official_value) or content is null or char_length(content)>3000 or kind_value is null or kind_value not in('image','video') or asset_count is null or asset_count not between 1 and 5 or (kind_value='video' and asset_count<>1) then raise exception 'Недоступно' using errcode='42501';end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(me::text||':community_post',0));
 if (select count(*) from public.kr_c_media_drafts where author=me)>=20 then raise exception 'Слишком много незавершённых загрузок';end if;
 insert into public.kr_c_media_drafts(cid,author,body,official,kind,asset_count) values(cid_value,me,btrim(content),official_value,kind_value,asset_count) returning id into result;
 return result;
end $$;
create or replace function public.kr_c_post_asset_access(object_name text,writing boolean)
returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.kr_c_media_drafts d where d.author=public.kr_active_uid() and object_name=any(public.kr_c_asset_paths(d.cid,d.id,d.kind,d.asset_count)))
 or exists(select 1 from public.kr_community_posts p where object_name=any(p.media_keys) and case when writing then p.deleted and p.author=public.kr_active_uid() else public.kr_c_discussion_access(p.id) or (p.deleted and p.author=public.kr_active_uid()) end)
$$;
create or replace function public.kr_c_media_publish(pid uuid)
returns void language plpgsql security definer set search_path='' as $$
declare d public.kr_c_media_drafts%rowtype; keys text[]; me uuid:=public.kr_active_uid();
begin
 select * into d from public.kr_c_media_drafts where id=pid and author=me;
 if not found then
  if exists(select 1 from public.kr_community_posts where id=pid and author=me and not deleted) then return;end if;
  raise exception 'Недоступно' using errcode='42501';
 end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(d.cid::text||':community',0));
 select * into d from public.kr_c_media_drafts where id=pid and author=me for update;
 if not found or not public.kr_c_can_publish(d.cid,d.official) then raise exception 'Недоступно' using errcode='42501';end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(me::text||':community_post',0));
 if (select count(*) from public.kr_community_posts where author=me and created_at>now()-interval '1 minute')>=8 then raise exception 'Слишком много публикаций';end if;
 keys:=public.kr_c_asset_paths(d.cid,d.id,d.kind,d.asset_count);
 if exists(select 1 from unnest(keys) k where not exists(select 1 from storage.objects o where o.bucket_id='kr-community-post-media' and o.name=k)) then raise exception 'Не все файлы загружены';end if;
 insert into public.kr_community_posts(id,community_id,author,body,as_community,media,media_keys) values(d.id,d.cid,d.author,case when d.body='' then case when d.kind='image' then 'Фотографии' else 'Видео' end else d.body end,d.official,d.kind,keys);
 delete from public.kr_c_media_drafts where id=pid;
end $$;
create or replace function public.kr_c_media_cancel(pid uuid)
returns void language plpgsql security definer set search_path='' as $$
begin
 delete from public.kr_c_media_drafts d where d.id=pid and d.author=public.kr_active_uid() and not exists(select 1 from storage.objects o where o.bucket_id='kr-community-post-media' and o.name=any(public.kr_c_asset_paths(d.cid,d.id,d.kind,d.asset_count)));
end $$;
create or replace function public.kr_c_post_view(pid_value uuid)
returns void language plpgsql security definer set search_path='' as $$
begin
 if not public.kr_c_discussion_access(pid_value) then raise exception 'Недоступно' using errcode='42501';end if;
 insert into public.kr_c_post_views(pid,user_id) values(pid_value,public.kr_active_uid()) on conflict do nothing;
end $$;
create or replace function public.kr_c_post_like(pid_value uuid,enabled boolean)
returns void language plpgsql security definer set search_path='' as $$
begin
 if enabled is null or not public.kr_c_discussion_access(pid_value) then raise exception 'Недоступно' using errcode='42501';end if;
 if enabled then insert into public.kr_c_post_likes(pid,user_id) values(pid_value,public.kr_active_uid()) on conflict do nothing;
 else delete from public.kr_c_post_likes where pid=pid_value and user_id=public.kr_active_uid();end if;
end $$;
create or replace function public.kr_c_posts_media(cid uuid,query_text text default '',pinned_only boolean default false,page_offset integer default 0,media_filter text default 'all')
returns table(id uuid,author_id uuid,author_name text,body text,as_community boolean,pinned boolean,created_at timestamptz,edited boolean,media text,media_keys text[],views bigint,likes bigint,mine boolean)
language sql stable security definer set search_path='' as $$
 select p.id,case when p.author=public.kr_active_uid() or public.kr_c_role(cid) in('owner','admin','moderator') or not p.as_community then p.author else null end,
 case when p.as_community then c.name else coalesce(a.display_name,'Удалённый аккаунт') end,p.body,p.as_community,p.pinned,p.created_at,p.edited_at is not null,p.media,p.media_keys,(select count(*) from public.kr_c_post_views v where v.pid=p.id),(select count(*) from public.kr_c_post_likes r where r.pid=p.id),exists(select 1 from public.kr_c_post_likes r where r.pid=p.id and r.user_id=public.kr_active_uid())
 from public.kr_community_posts p join public.kr_communities c on c.id=p.community_id left join public.kr_profiles a on a.id=p.author
 where p.community_id=cid and not p.deleted and (media_filter='all' or p.media=media_filter) and (not pinned_only or p.pinned) and char_length(btrim(query_text))<=100 and (btrim(query_text)='' or (char_length(btrim(query_text))>=2 and strpos(lower(p.body),lower(btrim(query_text)))>0)) and public.kr_c_read(cid) and (p.as_community or p.author is null or not public.kr_chat_blocked(public.kr_active_uid(),p.author))
 order by p.pinned desc,p.created_at desc,p.id limit 20 offset greatest(0,least(coalesce(page_offset,0),2000))
$$;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values('kr-community-post-media','kr-community-post-media',false,20971520,array['image/jpeg','video/mp4']) on conflict(id) do update set public=false,file_size_limit=excluded.file_size_limit,allowed_mime_types=excluded.allowed_mime_types;
drop policy if exists kr_c_post_asset_select on storage.objects;
create policy kr_c_post_asset_select on storage.objects for select to authenticated using(bucket_id='kr-community-post-media' and public.kr_c_post_asset_access(name,false));
drop policy if exists kr_c_post_asset_insert on storage.objects;
create policy kr_c_post_asset_insert on storage.objects for insert to authenticated with check(bucket_id='kr-community-post-media' and public.kr_c_post_asset_access(name,true));
drop policy if exists kr_c_post_asset_delete on storage.objects;
create policy kr_c_post_asset_delete on storage.objects for delete to authenticated using(bucket_id='kr-community-post-media' and public.kr_c_post_asset_access(name,true));
revoke all on function public.kr_c_can_publish(uuid,boolean),public.kr_c_asset_paths(uuid,uuid,text,integer),public.kr_c_post_asset_access(text,boolean),public.kr_c_media_prepare(uuid,text,boolean,text,integer),public.kr_c_media_publish(uuid),public.kr_c_media_cancel(uuid),public.kr_c_post_view(uuid),public.kr_c_post_like(uuid,boolean),public.kr_c_posts_media(uuid,text,boolean,integer,text) from public,anon,authenticated;
grant execute on function public.kr_c_post_asset_access(text,boolean),public.kr_c_media_prepare(uuid,text,boolean,text,integer),public.kr_c_media_publish(uuid),public.kr_c_media_cancel(uuid),public.kr_c_post_view(uuid),public.kr_c_post_like(uuid,boolean),public.kr_c_posts_media(uuid,text,boolean,integer,text) to authenticated;
commit;
