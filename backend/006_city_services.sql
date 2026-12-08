begin;
create table if not exists public.kr_city_entries(
 id uuid primary key default gen_random_uuid(), author uuid not null references public.kr_profiles(id) on delete cascade,
 category text not null check(category in('market','jobs','events','business','places','help','lost','ideas')),
 subtype text not null check(char_length(subtype) between 1 and 30),
 title text not null check(char_length(btrim(title)) between 3 and 100),
 description text not null check(char_length(btrim(description)) between 3 and 3000),
 price numeric(12,2) check(price>=0 and price<=100000000),
 address text not null default '' check(char_length(address)<=200),
 event_date date, contact text not null default '' check(char_length(contact)<=200),
 photo boolean not null default false,
 state text not null default 'draft' check(state in('draft','active','closed','removed')),
 created_at timestamptz not null default now(),updated_at timestamptz not null default now()
);
create index if not exists kr_city_category_idx on public.kr_city_entries(category,state,created_at desc,id);
create index if not exists kr_city_author_idx on public.kr_city_entries(author,created_at desc);
create table if not exists public.kr_city_saves(entry_id uuid references public.kr_city_entries on delete cascade,user_id uuid references public.kr_profiles on delete cascade,primary key(entry_id,user_id));
create table if not exists public.kr_city_support(entry_id uuid references public.kr_city_entries on delete cascade,user_id uuid references public.kr_profiles on delete cascade,primary key(entry_id,user_id));
create table if not exists public.kr_city_reports(entry_id uuid references public.kr_city_entries on delete cascade,reporter uuid references public.kr_profiles on delete cascade,reason text not null check(char_length(btrim(reason)) between 5 and 500),created_at timestamptz not null default now(),primary key(entry_id,reporter));
alter table public.kr_city_entries enable row level security;
alter table public.kr_city_saves enable row level security;
alter table public.kr_city_support enable row level security;
alter table public.kr_city_reports enable row level security;
revoke all on public.kr_city_entries,public.kr_city_saves,public.kr_city_support,public.kr_city_reports from public,anon,authenticated;
create or replace function public.kr_city_visible(eid uuid)
returns boolean language sql stable security definer set search_path='' as $$
 select auth.uid() is not null and exists(select 1 from public.kr_profiles where id=auth.uid()) and exists(select 1 from public.kr_city_entries e where e.id=eid and e.state<>'removed' and (e.author=auth.uid() or (e.state='active' and not public.kr_chat_blocked(auth.uid(),e.author) and public.kr_can_view(e.author))))
$$;
create or replace function public.kr_city_valid(cat text,sub text)
returns boolean language sql immutable set search_path='' as $$
 select coalesce(case cat when 'market' then sub in('sell','buy','exchange','free') when 'jobs' then sub in('vacancy','resume') when 'events' then sub in('event') when 'business' then sub in('shop','service','food','other') when 'places' then sub in('public','culture','health','other') when 'help' then sub in('ask','offer') when 'lost' then sub in('lost','found') when 'ideas' then sub in('idea') else false end,false)
$$;
create or replace function public.kr_city_write(eid uuid,cat text,sub text,headline text,details text,amount numeric,location_text text,day_date date,contact_text text)
returns uuid language plpgsql security definer set search_path='' as $$
declare me uuid:=auth.uid(); result_id uuid;
begin
 if me is null or not exists(select 1 from public.kr_profiles where id=me) or not public.kr_city_valid(cat,sub) then raise exception 'Недопустимая категория или профиль';end if;
 if cat='events' and day_date is null then raise exception 'Укажите дату события';end if;
 if cat<>'events' and day_date is not null then raise exception 'Дата только для событий';end if;
 if cat not in('market','jobs','events','business') and amount is not null then raise exception 'Цена недоступна';end if;
 if eid is null then
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(me::text||':city',0));
 if (select count(*) from public.kr_city_entries where author=me and created_at>now()-interval '1 minute')>=5 then raise exception 'Слишком много записей';end if;
 if (select count(*) from public.kr_city_entries where author=me and state in('active','draft'))>=100 then raise exception 'Лимит записей';end if;
 insert into public.kr_city_entries(author,category,subtype,title,description,price,address,event_date,contact) values(me,cat,sub,btrim(headline),btrim(details),amount,btrim(location_text),day_date,btrim(contact_text)) returning id into result_id;
 else
 update public.kr_city_entries set subtype=sub,title=btrim(headline),description=btrim(details),price=amount,address=btrim(location_text),event_date=day_date,contact=btrim(contact_text),updated_at=now() where id=eid and author=me and category=cat and state<>'removed' returning id into result_id;
 if not found then raise exception 'Запись недоступна';end if;
 end if;
 return result_id;
end $$;
create or replace function public.kr_city_action(eid uuid,operation text,value text default '')
returns void language plpgsql security definer set search_path='' as $$
declare me uuid:=auth.uid(); e public.kr_city_entries%rowtype;
begin
 if me is null then raise exception 'Недоступно';end if;
 select * into e from public.kr_city_entries where id=eid for update;
 if not found or e.state='removed' then raise exception 'Запись недоступна';end if;
 if operation='remove' and (e.author=me or exists(select 1 from public.kr_roles where user_id=me and role in('moderator','admin','super_admin'))) then update public.kr_city_entries set state='removed',updated_at=now() where id=eid;return;end if;
 if e.author=me then
 if operation='publish' and e.state='draft' then update public.kr_city_entries set state='active',updated_at=now() where id=eid;return;
 elsif operation='close' and e.state='active' then update public.kr_city_entries set state='closed',updated_at=now() where id=eid;return;
 elsif operation='reopen' and e.state='closed' then update public.kr_city_entries set state='active',updated_at=now() where id=eid;return;
 elsif operation='photo_on' then
 if not exists(select 1 from storage.objects where bucket_id='kr-city-media' and name=me::text||'/'||eid::text||'/image.jpg') then raise exception 'Фото не загружено';end if;
 update public.kr_city_entries set photo=true where id=eid;return;
 elsif operation='photo_off' then update public.kr_city_entries set photo=false where id=eid;return;
 end if;
 end if;
 if operation='unsave' then delete from public.kr_city_saves where entry_id=eid and user_id=me;return;end if;
 if not public.kr_city_visible(eid) or e.state<>'active' then raise exception 'Запись недоступна';end if;
 if operation='save' then insert into public.kr_city_saves values(eid,me) on conflict do nothing;
 elsif operation='support' and e.category='ideas' then insert into public.kr_city_support values(eid,me) on conflict do nothing;
 elsif operation='unsupport' then delete from public.kr_city_support where entry_id=eid and user_id=me;
 elsif operation='report' and e.author<>me and value is not null and char_length(btrim(value)) between 5 and 500 then insert into public.kr_city_reports(entry_id,reporter,reason) values(eid,me,btrim(value)) on conflict do nothing;
 else raise exception 'Действие недоступно';end if;
end $$;
create or replace function public.kr_city_list(cat text,section text default 'all',query text default '',sub text default '',sort_by text default 'new',page_offset integer default 0)
returns table(id uuid,author_id uuid,author_name text,username text,category text,subtype text,title text,description text,price numeric,address text,event_date date,contact text,photo boolean,state text,created_at timestamptz,saved boolean,supported boolean,support_count bigint)
language sql stable security definer set search_path='' as $$
 select e.id,e.author,p.display_name,p.username,e.category,e.subtype,e.title,e.description,e.price,e.address,e.event_date,e.contact,e.photo,e.state,e.created_at,
 exists(select 1 from public.kr_city_saves s where s.entry_id=e.id and s.user_id=auth.uid()),
 exists(select 1 from public.kr_city_support s where s.entry_id=e.id and s.user_id=auth.uid()),
 (select count(*) from public.kr_city_support s where s.entry_id=e.id and not public.kr_chat_blocked(auth.uid(),s.user_id))
 from public.kr_city_entries e join public.kr_profiles p on p.id=e.author where e.category=cat and public.kr_city_visible(e.id)
 and case section when 'all' then e.state='active' when 'mine' then e.author=auth.uid() when 'saved' then e.state='active' and exists(select 1 from public.kr_city_saves s where s.entry_id=e.id and s.user_id=auth.uid()) else false end
 and (coalesce(sub,'')='' or e.subtype=sub) and char_length(coalesce(query,''))<=100
 and (coalesce(btrim(query),'')='' or strpos(lower(e.title||' '||e.description||' '||e.address),lower(btrim(query)))>0)
 order by case when sort_by='price_low' then e.price end asc nulls last,case when sort_by='price_high' then e.price end desc nulls last,
 case when cat='events' and sort_by='date' then e.event_date end asc nulls last,e.created_at desc,e.id limit 30 offset greatest(0,least(coalesce(page_offset,0),3000))
$$;
create or replace function public.kr_city_media_access(object_name text,writing boolean)
returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.kr_city_entries e where object_name=e.author::text||'/'||e.id::text||'/image.jpg' and case when writing then e.author=auth.uid() and e.state<>'removed' else (e.author=auth.uid() and e.state<>'removed') or (e.photo and public.kr_city_visible(e.id)) end)
$$;
revoke all on function public.kr_city_visible(uuid),public.kr_city_valid(text,text),public.kr_city_write(uuid,text,text,text,text,numeric,text,date,text),public.kr_city_action(uuid,text,text),public.kr_city_list(text,text,text,text,text,integer),public.kr_city_media_access(text,boolean) from public,anon,authenticated;
grant execute on function public.kr_city_write(uuid,text,text,text,text,numeric,text,date,text),public.kr_city_action(uuid,text,text),public.kr_city_list(text,text,text,text,text,integer),public.kr_city_media_access(text,boolean) to authenticated;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values('kr-city-media','kr-city-media',false,5242880,array['image/jpeg']) on conflict(id) do update set public=false,file_size_limit=5242880,allowed_mime_types=excluded.allowed_mime_types;
drop policy if exists kr_city_media_select on storage.objects;
create policy kr_city_media_select on storage.objects for select to authenticated using(bucket_id='kr-city-media' and public.kr_city_media_access(name,false));
drop policy if exists kr_city_media_insert on storage.objects;
create policy kr_city_media_insert on storage.objects for insert to authenticated with check(bucket_id='kr-city-media' and public.kr_city_media_access(name,true));
drop policy if exists kr_city_media_update on storage.objects;
create policy kr_city_media_update on storage.objects for update to authenticated using(bucket_id='kr-city-media' and public.kr_city_media_access(name,true)) with check(bucket_id='kr-city-media' and public.kr_city_media_access(name,true));
drop policy if exists kr_city_media_delete on storage.objects;
create policy kr_city_media_delete on storage.objects for delete to authenticated using(bucket_id='kr-city-media' and split_part(name,'/',1)=auth.uid()::text);
commit;
