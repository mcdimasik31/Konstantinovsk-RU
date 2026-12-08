begin;
create table if not exists public.kr_posts (
 id uuid primary key default gen_random_uuid(), author uuid not null references public.kr_profiles(id) on delete cascade,
 body text not null default '' check(char_length(body)<=3000),
 audience text not null default 'members' check(audience in('members','friends','private')),
 media text not null default 'none' check(media in('none','image','video')),
 poll text[] not null default '{}' check(cardinality(poll) between 0 and 5),
 original uuid references public.kr_posts(id) on delete cascade,
 published_at timestamptz, edited_at timestamptz, created_at timestamptz not null default now(), deleted boolean not null default false
);
create index if not exists kr_posts_feed_idx on public.kr_posts(published_at desc,id) where not deleted;
create index if not exists kr_posts_author_idx on public.kr_posts(author);
create table if not exists public.kr_post_reactions(post_id uuid references public.kr_posts on delete cascade, user_id uuid references public.kr_profiles on delete cascade, kind text not null check(kind in('like','love','fire')),primary key(post_id,user_id));
create table if not exists public.kr_post_saves(post_id uuid references public.kr_posts on delete cascade,user_id uuid references public.kr_profiles on delete cascade,primary key(post_id,user_id));
create table if not exists public.kr_post_votes(post_id uuid references public.kr_posts on delete cascade,user_id uuid references public.kr_profiles on delete cascade,choice integer not null check(choice between 1 and 5),primary key(post_id,user_id));
create table if not exists public.kr_comments(id uuid primary key default gen_random_uuid(),post_id uuid not null references public.kr_posts on delete cascade,author uuid not null references public.kr_profiles on delete cascade,body text not null check(char_length(btrim(body)) between 1 and 500),created_at timestamptz not null default now());
create index if not exists kr_comments_post_idx on public.kr_comments(post_id,created_at);
create table if not exists public.kr_post_reports(post_id uuid references public.kr_posts on delete cascade,reporter uuid references public.kr_profiles on delete cascade,reason text not null check(char_length(btrim(reason)) between 5 and 500),created_at timestamptz not null default now(),primary key(post_id,reporter));
alter table public.kr_posts enable row level security;
alter table public.kr_post_reactions enable row level security;
alter table public.kr_post_saves enable row level security;
alter table public.kr_post_votes enable row level security;
alter table public.kr_comments enable row level security;
alter table public.kr_post_reports enable row level security;
revoke all on public.kr_posts,public.kr_post_reactions,public.kr_post_saves,public.kr_post_votes,public.kr_comments,public.kr_post_reports from public,anon,authenticated;
create or replace function public.kr_post_base_visible(owner_id uuid,scope text)
returns boolean language sql stable security definer set search_path='' as $$
 select auth.uid() is not null and exists(select 1 from public.kr_profiles where id=auth.uid()) and
 (owner_id=auth.uid() or (public.kr_can_view(owner_id) and (scope='members' or (scope='friends' and exists(select 1 from public.kr_friendships f where f.lo=least(auth.uid(),owner_id) and f.hi=greatest(auth.uid(),owner_id) and f.accepted)))))
$$;
create or replace function public.kr_post_visible(pid uuid)
returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.kr_posts p left join public.kr_posts o on o.id=p.original
 where p.id=pid and not p.deleted and p.published_at is not null and public.kr_post_base_visible(p.author,p.audience)
 and (p.original is null or (o.original is null and not o.deleted and o.published_at is not null and public.kr_post_base_visible(o.author,o.audience))))
$$;
create or replace function public.kr_post_media_path(owner_id uuid,pid uuid,kind text)
returns text language sql immutable set search_path='' as $$
 select owner_id::text||'/'||pid::text||case kind when 'image' then '/image.jpg' when 'video' then '/video.mp4' else '/none' end
$$;
create or replace function public.kr_post_create(content text,scope text,kind text,options text[],source_id uuid default null)
returns uuid language plpgsql security definer set search_path='' as $$
declare me uuid:=auth.uid(); pid uuid; opt text; normalized text[]:='{}';
begin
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
 select * into p from public.kr_posts where id=pid and author=auth.uid() and not deleted for update;
 if not found then raise exception 'Публикация недоступна';end if;
 if p.media<>'none' and not exists(select 1 from storage.objects where bucket_id='kr-post-media' and name=public.kr_post_media_path(p.author,p.id,p.media)) then raise exception 'Медиа не загружено';end if;
 update public.kr_posts set published_at=coalesce(published_at,now()) where id=pid;
end $$;
create or replace function public.kr_post_edit(pid uuid,content text,scope text)
returns void language plpgsql security definer set search_path='' as $$
begin
 if content is null or char_length(content)>3000 or scope is null or scope not in('members','friends','private') then raise exception 'Неверные параметры';end if;
 update public.kr_posts set body=btrim(content),audience=scope,edited_at=now() where id=pid and author=auth.uid() and not deleted and published_at is not null and (btrim(content)<>'' or media<>'none' or cardinality(poll)>0 or original is not null);
 if not found then raise exception 'Публикация недоступна';end if;
end $$;
create or replace function public.kr_post_delete(pid uuid)
returns void language plpgsql security definer set search_path='' as $$
begin
 update public.kr_posts set deleted=true where id=pid and (author=auth.uid() or exists(select 1 from public.kr_roles where user_id=auth.uid() and role in('moderator','admin','super_admin')));
 if not found then raise exception 'Публикация недоступна';end if;
end $$;
create or replace function public.kr_post_action(pid uuid,operation text,value text default '')
returns void language plpgsql security definer set search_path='' as $$
declare me uuid:=auth.uid(); n integer;
begin
 if not public.kr_post_visible(pid) then raise exception 'Публикация недоступна';end if;
 if operation='react' and value in('like','love','fire') then
 insert into public.kr_post_reactions values(pid,me,value) on conflict(post_id,user_id) do update set kind=excluded.kind;
 elsif operation='unreact' then delete from public.kr_post_reactions where post_id=pid and user_id=me;
 elsif operation='save' then insert into public.kr_post_saves values(pid,me) on conflict do nothing;
 elsif operation='unsave' then delete from public.kr_post_saves where post_id=pid and user_id=me;
 elsif operation='vote' then
 if value is null or value !~ '^[1-5]$' then raise exception 'Неверный голос';end if;
 n:=value::integer;
 if n>(select cardinality(poll) from public.kr_posts where id=pid) then raise exception 'Неверный голос';end if;
 insert into public.kr_post_votes values(pid,me,n) on conflict(post_id,user_id) do update set choice=excluded.choice;
 elsif operation='comment' then
 if value is null or char_length(btrim(value)) not between 1 and 500 then raise exception 'Неверный комментарий';end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(me::text||':comment',0));
 if (select count(*) from public.kr_comments where author=me and created_at>now()-interval '1 minute')>=12 then raise exception 'Слишком много комментариев';end if;
 insert into public.kr_comments(post_id,author,body) values(pid,me,btrim(value));
 elsif operation='report' then
 if value is null or char_length(btrim(value)) not between 5 and 500 then raise exception 'Укажите причину';end if;
 insert into public.kr_post_reports(post_id,reporter,reason) values(pid,me,btrim(value)) on conflict do nothing;
 else raise exception 'Неизвестное действие';end if;
end $$;
create or replace function public.kr_feed(section text default 'all',query text default '',page_offset integer default 0)
returns table(id uuid,author_id uuid,author_name text,username text,verified boolean,body text,audience text,media text,media_key text,poll text[],original_id uuid,original_body text,original_author text,published_at timestamptz,edited boolean,reactions bigint,comments bigint,my_reaction text,saved boolean,my_vote integer,votes bigint[])
language sql stable security definer set search_path='' as $$
 select p.id,p.author,a.display_name,a.username,a.verified,p.body,p.audience,p.media,
 case when p.media<>'none' then public.kr_post_media_path(p.author,p.id,p.media) else '' end,p.poll,p.original,o.body,oa.display_name,p.published_at,p.edited_at is not null,
 (select count(*) from public.kr_post_reactions r where r.post_id=p.id and not exists(select 1 from public.kr_blocks b where (b.blocker=auth.uid() and b.target=r.user_id) or (b.blocker=r.user_id and b.target=auth.uid()))),
 (select count(*) from public.kr_comments c where c.post_id=p.id and not exists(select 1 from public.kr_blocks b where (b.blocker=auth.uid() and b.target=c.author) or (b.blocker=c.author and b.target=auth.uid()))),
 (select r.kind from public.kr_post_reactions r where r.post_id=p.id and r.user_id=auth.uid()),
 exists(select 1 from public.kr_post_saves s where s.post_id=p.id and s.user_id=auth.uid()),
 (select v.choice from public.kr_post_votes v where v.post_id=p.id and v.user_id=auth.uid()),
 array(select (select count(*) from public.kr_post_votes v where v.post_id=p.id and v.choice=i and not exists(select 1 from public.kr_blocks b where (b.blocker=auth.uid() and b.target=v.user_id) or (b.blocker=v.user_id and b.target=auth.uid()))) from generate_series(1,cardinality(p.poll)) i)
 from public.kr_posts p join public.kr_profiles a on a.id=p.author left join public.kr_posts o on o.id=p.original left join public.kr_profiles oa on oa.id=o.author
 where public.kr_post_visible(p.id) and char_length(coalesce(query,''))<=100 and (coalesce(btrim(query),'')='' or strpos(lower(p.body||' '||a.display_name||' '||a.username||' '||coalesce(o.body,'')),lower(btrim(query)))>0)
 and case section when 'all' then true when 'mine' then p.author=auth.uid() when 'saved' then exists(select 1 from public.kr_post_saves s where s.post_id=p.id and s.user_id=auth.uid()) when 'following' then exists(select 1 from public.kr_follows f where f.follower=auth.uid() and f.target=p.author) else false end
 order by p.published_at desc,p.id desc limit 20 offset greatest(0,least(coalesce(page_offset,0),2000))
$$;
create or replace function public.kr_post_comments(pid uuid,page_offset integer default 0)
returns table(id uuid,author_id uuid,author_name text,body text,created_at timestamptz)
language sql stable security definer set search_path='' as $$
 select c.id,c.author,a.display_name,c.body,c.created_at from public.kr_comments c join public.kr_profiles a on a.id=c.author
 where c.post_id=pid and public.kr_post_visible(pid) and not exists(select 1 from public.kr_blocks b where (b.blocker=auth.uid() and b.target=c.author) or (b.blocker=c.author and b.target=auth.uid()))
 order by c.created_at desc,c.id desc limit 30 offset greatest(0,least(coalesce(page_offset,0),3000))
$$;
create or replace function public.kr_comment_delete(cid uuid)
returns void language plpgsql security definer set search_path='' as $$
begin
 delete from public.kr_comments c where c.id=cid and (c.author=auth.uid() or exists(select 1 from public.kr_posts p where p.id=c.post_id and p.author=auth.uid()) or exists(select 1 from public.kr_roles where user_id=auth.uid() and role in('moderator','admin','super_admin')));
 if not found then raise exception 'Комментарий недоступен';end if;
end $$;
create or replace function public.kr_post_media_access(object_name text,write_access boolean)
returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.kr_posts p where p.media<>'none' and object_name=public.kr_post_media_path(p.author,p.id,p.media)
 and (case when write_access then p.author=auth.uid() and not p.deleted and p.published_at is null else p.author=auth.uid() or public.kr_post_visible(p.id) end))
$$;
revoke all on function public.kr_post_base_visible(uuid,text),public.kr_post_visible(uuid),public.kr_post_media_path(uuid,uuid,text),public.kr_post_create(text,text,text,text[],uuid),public.kr_post_publish(uuid),public.kr_post_edit(uuid,text,text),public.kr_post_delete(uuid),public.kr_post_action(uuid,text,text),public.kr_feed(text,text,integer),public.kr_post_comments(uuid,integer),public.kr_comment_delete(uuid),public.kr_post_media_access(text,boolean) from public,anon,authenticated;
grant execute on function public.kr_post_create(text,text,text,text[],uuid),public.kr_post_publish(uuid),public.kr_post_edit(uuid,text,text),public.kr_post_delete(uuid),public.kr_post_action(uuid,text,text),public.kr_feed(text,text,integer),public.kr_post_comments(uuid,integer),public.kr_comment_delete(uuid),public.kr_post_media_access(text,boolean) to authenticated;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values('kr-post-media','kr-post-media',false,20971520,array['image/jpeg','video/mp4'])
on conflict(id) do update set public=false,file_size_limit=20971520,allowed_mime_types=array['image/jpeg','video/mp4'];
drop policy if exists kr_post_media_select on storage.objects;
create policy kr_post_media_select on storage.objects for select to authenticated using(bucket_id='kr-post-media' and public.kr_post_media_access(name,false));
drop policy if exists kr_post_media_insert on storage.objects;
create policy kr_post_media_insert on storage.objects for insert to authenticated with check(bucket_id='kr-post-media' and public.kr_post_media_access(name,true));
drop policy if exists kr_post_media_delete on storage.objects;
create policy kr_post_media_delete on storage.objects for delete to authenticated using(bucket_id='kr-post-media' and split_part(name,'/',1)=auth.uid()::text);
commit;
