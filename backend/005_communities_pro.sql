begin;
create table if not exists public.kr_communities(
 id uuid primary key default gen_random_uuid(), owner uuid references public.kr_profiles(id) on delete set null,
 name text not null check(char_length(btrim(name)) between 2 and 70),
 slug text not null unique check(slug ~ '^[a-z0-9_]{3,30}$'),
 description text not null default '' check(char_length(description)<=500),
 kind text not null check(kind in('group','channel','page')),
 privacy text not null default 'open' check(privacy in('open','closed')),
 avatar boolean not null default false,cover boolean not null default false,
 created_at timestamptz not null default now(), archived boolean not null default false
);
create table if not exists public.kr_community_members(
 community_id uuid references public.kr_communities on delete cascade,user_id uuid references public.kr_profiles on delete cascade,
 role text not null default 'member' check(role in('owner','admin','moderator','member')),
 state text not null default 'pending' check(state in('pending','active','banned')),created_at timestamptz not null default now(),
 primary key(community_id,user_id)
);
create index if not exists kr_community_members_user_idx on public.kr_community_members(user_id,community_id);
create table if not exists public.kr_community_posts(
 id uuid primary key default gen_random_uuid(),community_id uuid not null references public.kr_communities on delete cascade,
 author uuid references public.kr_profiles on delete set null,body text not null check(char_length(btrim(body)) between 1 and 3000),
 as_community boolean not null default false,pinned boolean not null default false,
 created_at timestamptz not null default now(),edited_at timestamptz,deleted boolean not null default false
);
create index if not exists kr_community_posts_idx on public.kr_community_posts(community_id,pinned desc,created_at desc) where not deleted;
alter table public.kr_communities enable row level security;
alter table public.kr_community_members enable row level security;
alter table public.kr_community_posts enable row level security;
revoke all on public.kr_communities,public.kr_community_members,public.kr_community_posts from public,anon,authenticated;
create or replace function public.kr_c_role(cid uuid)
returns text language sql stable security definer set search_path='' as $$
 select m.role from public.kr_community_members m join public.kr_communities c on c.id=m.community_id where m.community_id=cid and m.user_id=auth.uid() and m.state='active' and not c.archived
$$;
create or replace function public.kr_c_visible(cid uuid)
returns boolean language sql stable security definer set search_path='' as $$
 select auth.uid() is not null and exists(select 1 from public.kr_profiles where id=auth.uid()) and exists(select 1 from public.kr_communities c where c.id=cid and not c.archived and not exists(select 1 from public.kr_community_members m where m.community_id=cid and m.user_id=auth.uid() and m.state='banned'))
$$;
create or replace function public.kr_c_read(cid uuid)
returns boolean language sql stable security definer set search_path='' as $$
 select public.kr_c_visible(cid) and exists(select 1 from public.kr_communities c where c.id=cid and (c.privacy='open' or public.kr_c_role(cid) is not null))
$$;
create or replace function public.kr_c_create(title_text text,handle text,about text,category text,scope text)
returns uuid language plpgsql security definer set search_path='' as $$
declare cid uuid; me uuid:=auth.uid();
begin
 if me is null or not exists(select 1 from public.kr_profiles where id=me) then raise exception 'Создайте профиль';end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(me::text||':community',0));
 if (select count(*) from public.kr_communities where owner=me)>=20 then raise exception 'Лимит сообществ';end if;
 insert into public.kr_communities(owner,name,slug,description,kind,privacy) values(me,btrim(title_text),lower(btrim(handle)),btrim(about),category,scope) returning id into cid;
 insert into public.kr_community_members(community_id,user_id,role,state) values(cid,me,'owner','active');return cid;
end $$;
create or replace function public.kr_c_catalog(section text default 'all',query text default '',page_offset integer default 0)
returns table(id uuid,name text,slug text,description text,kind text,privacy text,avatar boolean,cover boolean,member_count bigint,my_role text,my_state text,can_read boolean)
language sql stable security definer set search_path='' as $$
 select c.id,c.name,c.slug,c.description,c.kind,c.privacy,c.avatar and public.kr_c_read(c.id),c.cover and public.kr_c_read(c.id),
 (select count(*) from public.kr_community_members x where x.community_id=c.id and x.state='active'),m.role,m.state,public.kr_c_read(c.id)
 from public.kr_communities c left join public.kr_community_members m on m.community_id=c.id and m.user_id=auth.uid()
 where public.kr_c_visible(c.id) and char_length(coalesce(query,''))<=100 and (coalesce(btrim(query),'')='' or strpos(lower(c.name||' '||c.slug||' '||c.description),lower(btrim(query)))>0)
 and case section when 'all' then true when 'mine' then m.state in('active','pending') when 'managed' then m.state='active' and m.role in('owner','admin','moderator') else false end
 order by c.created_at desc,c.id limit 30 offset greatest(0,least(coalesce(page_offset,0),3000))
$$;
create or replace function public.kr_c_join(cid uuid)
returns void language plpgsql security definer set search_path='' as $$
declare scope text;
begin
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(cid::text||':community',0));
 if not public.kr_c_visible(cid) then raise exception 'Сообщество недоступно';end if;
 select privacy into scope from public.kr_communities where id=cid;
 insert into public.kr_community_members(community_id,user_id,state) values(cid,auth.uid(),case when scope='open' then 'active' else 'pending' end) on conflict do nothing;
end $$;
create or replace function public.kr_c_leave(cid uuid)
returns void language plpgsql security definer set search_path='' as $$
begin
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(cid::text||':community',0));
 delete from public.kr_community_members where community_id=cid and user_id=auth.uid() and role<>'owner' and state<>'banned';
 if not found then raise exception 'Владелец должен сначала передать права или архивировать сообщество';end if;
end $$;
create or replace function public.kr_c_manage(cid uuid,target_id uuid,operation text)
returns void language plpgsql security definer set search_path='' as $$
declare me uuid:=auth.uid(); actor text; target public.kr_community_members%rowtype;
begin
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(cid::text||':community',0));
 actor:=public.kr_c_role(cid);
 if actor is null or actor not in('owner','admin','moderator') or target_id=me then raise exception 'Недостаточно прав';end if;
 select * into target from public.kr_community_members where community_id=cid and user_id=target_id for update;
 if not found or target.role='owner' or (actor<>'owner' and target.role<>'member') then raise exception 'Недостаточно прав';end if;
 if operation='approve' and target.state='pending' then update public.kr_community_members set state='active' where community_id=cid and user_id=target_id;
 elsif operation='reject' and target.state='pending' then delete from public.kr_community_members where community_id=cid and user_id=target_id;
 elsif operation='ban' and target.state='active' then update public.kr_community_members set state='banned',role='member' where community_id=cid and user_id=target_id;
 elsif operation='unban' and target.state='banned' then delete from public.kr_community_members where community_id=cid and user_id=target_id;
 elsif actor='owner' and operation in('admin','moderator','member') and target.state='active' then update public.kr_community_members set role=operation where community_id=cid and user_id=target_id;
 elsif actor='owner' and operation='transfer' and target.state='active' then
 update public.kr_community_members set role='member' where community_id=cid and user_id=me;
 update public.kr_community_members set role='owner' where community_id=cid and user_id=target_id;
 update public.kr_communities set owner=target_id where id=cid;
 else raise exception 'Действие недоступно';end if;
end $$;
create or replace function public.kr_c_members(cid uuid,section text default 'active',page_offset integer default 0)
returns table(id uuid,display_name text,username text,role text,state text)
language sql stable security definer set search_path='' as $$
 select p.id,p.display_name,p.username,m.role,m.state from public.kr_community_members m join public.kr_profiles p on p.id=m.user_id
 where m.community_id=cid and m.state=section and public.kr_c_role(cid) is not null
 and (public.kr_c_role(cid) in('owner','admin','moderator') or (section='active' and not public.kr_chat_blocked(auth.uid(),m.user_id)))
 order by m.created_at,m.user_id limit 40 offset greatest(0,least(coalesce(page_offset,0),3000))
$$;
create or replace function public.kr_c_update(cid uuid,title_text text,about text,scope text)
returns void language plpgsql security definer set search_path='' as $$
begin
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(cid::text||':community',0));
 if coalesce(public.kr_c_role(cid),'') not in('owner','admin') then raise exception 'Недостаточно прав';end if;
 update public.kr_communities set name=btrim(title_text),description=btrim(about),privacy=scope where id=cid;
end $$;
create or replace function public.kr_c_archive(cid uuid)
returns void language plpgsql security definer set search_path='' as $$
begin
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(cid::text||':community',0));
 if coalesce(public.kr_c_role(cid),'')<>'owner' then raise exception 'Недостаточно прав';end if;
 update public.kr_communities set archived=true where id=cid;
end $$;
create or replace function public.kr_c_post(cid uuid,content text,official boolean default false)
returns uuid language plpgsql security definer set search_path='' as $$
declare actor text; pid uuid; category text;
begin
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(cid::text||':community',0));
 actor:=public.kr_c_role(cid);
 select kind into category from public.kr_communities where id=cid;
 if actor is null or official is null or ((category<>'group' or official) and actor not in('owner','admin','moderator')) then raise exception 'Недостаточно прав';end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(auth.uid()::text||':community_post',0));
 if (select count(*) from public.kr_community_posts where author=auth.uid() and created_at>now()-interval '1 minute')>=8 then raise exception 'Слишком много публикаций';end if;
 insert into public.kr_community_posts(community_id,author,body,as_community) values(cid,auth.uid(),btrim(content),official) returning id into pid;return pid;
end $$;
create or replace function public.kr_c_posts(cid uuid,page_offset integer default 0)
returns table(id uuid,author_id uuid,author_name text,body text,as_community boolean,pinned boolean,created_at timestamptz,edited boolean)
language sql stable security definer set search_path='' as $$
 select p.id,case when p.author=auth.uid() or public.kr_c_role(cid) in('owner','admin','moderator') or not p.as_community then p.author else null end,
 case when p.as_community then c.name else coalesce(a.display_name,'Удалённый аккаунт') end,p.body,p.as_community,p.pinned,p.created_at,p.edited_at is not null
 from public.kr_community_posts p join public.kr_communities c on c.id=p.community_id left join public.kr_profiles a on a.id=p.author
 where p.community_id=cid and not p.deleted and public.kr_c_read(cid) and (p.as_community or p.author is null or not public.kr_chat_blocked(auth.uid(),p.author))
 order by p.pinned desc,p.created_at desc,p.id limit 20 offset greatest(0,least(coalesce(page_offset,0),2000))
$$;
create or replace function public.kr_c_post_action(pid uuid,operation text,content text default '')
returns void language plpgsql security definer set search_path='' as $$
declare p public.kr_community_posts%rowtype; actor text;
begin
 select * into p from public.kr_community_posts where id=pid and not deleted;
 if not found then raise exception 'Запись недоступна';end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p.community_id::text||':community',0));
 actor:=public.kr_c_role(p.community_id);
 if actor is null then raise exception 'Недостаточно прав';end if;
 if operation='edit' and p.author=auth.uid() and (not p.as_community or actor in('owner','admin','moderator')) then update public.kr_community_posts set body=btrim(content),edited_at=now() where id=pid;
 elsif operation='delete' and (p.author=auth.uid() or actor in('owner','admin','moderator')) then update public.kr_community_posts set deleted=true where id=pid;
 elsif operation in('pin','unpin') and actor in('owner','admin','moderator') then
 if operation='pin' then update public.kr_community_posts set pinned=false where community_id=p.community_id and pinned;end if;
 update public.kr_community_posts set pinned=(operation='pin') where id=pid;
 else raise exception 'Недостаточно прав';end if;
end $$;
create or replace function public.kr_c_media_access(object_name text,writing boolean)
returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.kr_communities c where object_name in(c.id::text||'/avatar.jpg',c.id::text||'/cover.jpg')
 and case when writing then public.kr_c_role(c.id) in('owner','admin') else public.kr_c_role(c.id) in('owner','admin') or (public.kr_c_read(c.id) and ((c.avatar and object_name=c.id::text||'/avatar.jpg') or (c.cover and object_name=c.id::text||'/cover.jpg'))) end)
$$;
create or replace function public.kr_c_set_media(cid uuid,kind text,enabled boolean)
returns void language plpgsql security definer set search_path='' as $$
begin
 if coalesce(public.kr_c_role(cid),'') not in('owner','admin') or kind is null or kind not in('avatar','cover') or enabled is null then raise exception 'Недостаточно прав';end if;
 if enabled and not exists(select 1 from storage.objects where bucket_id='kr-community-media' and name=cid::text||'/'||kind||'.jpg') then raise exception 'Файл не загружен';end if;
 if kind='avatar' then update public.kr_communities set avatar=enabled where id=cid;else update public.kr_communities set cover=enabled where id=cid;end if;
end $$;
revoke all on function public.kr_c_role(uuid),public.kr_c_visible(uuid),public.kr_c_read(uuid),public.kr_c_create(text,text,text,text,text),public.kr_c_catalog(text,text,integer),public.kr_c_join(uuid),public.kr_c_leave(uuid),public.kr_c_manage(uuid,uuid,text),public.kr_c_members(uuid,text,integer),public.kr_c_update(uuid,text,text,text),public.kr_c_archive(uuid),public.kr_c_post(uuid,text,boolean),public.kr_c_posts(uuid,integer),public.kr_c_post_action(uuid,text,text),public.kr_c_media_access(text,boolean),public.kr_c_set_media(uuid,text,boolean) from public,anon,authenticated;
grant execute on function public.kr_c_create(text,text,text,text,text),public.kr_c_catalog(text,text,integer),public.kr_c_join(uuid),public.kr_c_leave(uuid),public.kr_c_manage(uuid,uuid,text),public.kr_c_members(uuid,text,integer),public.kr_c_update(uuid,text,text,text),public.kr_c_archive(uuid),public.kr_c_post(uuid,text,boolean),public.kr_c_posts(uuid,integer),public.kr_c_post_action(uuid,text,text),public.kr_c_media_access(text,boolean),public.kr_c_set_media(uuid,text,boolean) to authenticated;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values('kr-community-media','kr-community-media',false,5242880,array['image/jpeg']) on conflict(id) do update set public=false,file_size_limit=5242880,allowed_mime_types=excluded.allowed_mime_types;
drop policy if exists kr_c_media_select on storage.objects;
create policy kr_c_media_select on storage.objects for select to authenticated using(bucket_id='kr-community-media' and public.kr_c_media_access(name,false));
drop policy if exists kr_c_media_insert on storage.objects;
create policy kr_c_media_insert on storage.objects for insert to authenticated with check(bucket_id='kr-community-media' and public.kr_c_media_access(name,true));
drop policy if exists kr_c_media_update on storage.objects;
create policy kr_c_media_update on storage.objects for update to authenticated using(bucket_id='kr-community-media' and public.kr_c_media_access(name,true)) with check(bucket_id='kr-community-media' and public.kr_c_media_access(name,true));
drop policy if exists kr_c_media_delete on storage.objects;
create policy kr_c_media_delete on storage.objects for delete to authenticated using(bucket_id='kr-community-media' and public.kr_c_media_access(name,true));
commit;
