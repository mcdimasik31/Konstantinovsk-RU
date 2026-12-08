begin;
create table if not exists public.kr_chat_design(
 chat_id uuid primary key references public.kr_chats on delete cascade,
 description text not null default '' check(char_length(description)<=500),
 rules text not null default '' check(char_length(rules)<=1000),
 handle text unique check(handle is null or handle ~ '^[a-z0-9_]{3,30}$'),
 avatar boolean not null default false, cover boolean not null default false,
 revision bigint not null default 0
);
alter table public.kr_chat_design enable row level security;
revoke all on public.kr_chat_design from public,anon,authenticated;
create or replace function public.kr_chat_design_manage(cid uuid)
returns boolean language sql stable security definer set search_path='' as $$
 select public.kr_chat_access(cid) and exists(select 1 from public.kr_chats c where c.id=cid and c.kind='group' and (c.owner=public.kr_active_uid() or (public.kr_is_city_chat(cid) and public.kr_admin_rank(public.kr_active_uid())>=2)))
$$;
create or replace function public.kr_chat_design_get(items uuid[])
returns table(id uuid,description text,rules text,handle text,avatar boolean,cover boolean,revision bigint,can_manage boolean)
language sql stable security definer set search_path='' as $$
 select c.id,coalesce(d.description,''),coalesce(d.rules,''),d.handle,coalesce(d.avatar,false),coalesce(d.cover,false),coalesce(d.revision,0),public.kr_chat_design_manage(c.id)
 from public.kr_chats c left join public.kr_chat_design d on d.chat_id=c.id where cardinality(items)<=100 and c.id=any(items) and c.kind='group' and public.kr_chat_access(c.id)
$$;
create or replace function public.kr_chat_design_save(cid uuid,title_value text,description_value text,rules_value text,handle_value text)
returns void language plpgsql security definer set search_path='' as $$
declare h text:=nullif(lower(ltrim(btrim(handle_value),'@')),'');
begin
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(cid::text||':chat-design',0));
 if not public.kr_chat_design_manage(cid) then raise exception 'Недостаточно прав' using errcode='42501';end if;
 if title_value is null or char_length(btrim(title_value)) not between 2 and 70 or description_value is null or char_length(description_value)>500 or rules_value is null or char_length(rules_value)>1000 or (h is not null and h !~ '^[a-z0-9_]{3,30}$') then raise exception 'Проверьте поля';end if;
 update public.kr_chats set title=btrim(title_value) where id=cid;
 insert into public.kr_chat_design(chat_id,description,rules,handle) values(cid,btrim(description_value),btrim(rules_value),h)
 on conflict(chat_id) do update set description=excluded.description,rules=excluded.rules,handle=excluded.handle,revision=kr_chat_design.revision+1;
 exception when unique_violation then raise exception 'Этот @адрес чата уже занят' using errcode='23505';
end $$;
create or replace function public.kr_chat_design_media_access(object_name text,writing boolean)
returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.kr_chats c left join public.kr_chat_design d on d.chat_id=c.id where c.kind='group' and object_name in(c.id::text||'/avatar.jpg',c.id::text||'/cover.jpg') and
 case when writing then public.kr_chat_design_manage(c.id) else public.kr_chat_access(c.id) and (public.kr_chat_design_manage(c.id) or (object_name=c.id::text||'/avatar.jpg' and d.avatar) or (object_name=c.id::text||'/cover.jpg' and d.cover)) end)
$$;
create or replace function public.kr_chat_design_media(cid uuid,kind_value text,enabled boolean)
returns void language plpgsql security definer set search_path='' as $$
begin
 if not public.kr_chat_design_manage(cid) or enabled is null or kind_value is null or kind_value not in('avatar','cover') then raise exception 'Недоступно' using errcode='42501';end if;
 if enabled and not exists(select 1 from storage.objects where bucket_id='kr-chat-design' and name=cid::text||'/'||kind_value||'.jpg') then raise exception 'Файл не загружен';end if;
 insert into public.kr_chat_design(chat_id) values(cid) on conflict do nothing;
 update public.kr_chat_design set avatar=case when kind_value='avatar' then enabled else avatar end,cover=case when kind_value='cover' then enabled else cover end,revision=revision+1 where chat_id=cid;
end $$;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values('kr-chat-design','kr-chat-design',false,5242880,array['image/jpeg']) on conflict(id) do update set public=false,file_size_limit=5242880,allowed_mime_types=excluded.allowed_mime_types;
drop policy if exists kr_chat_design_select on storage.objects;
create policy kr_chat_design_select on storage.objects for select to authenticated using(bucket_id='kr-chat-design' and public.kr_chat_design_media_access(name,false));
drop policy if exists kr_chat_design_insert on storage.objects;
create policy kr_chat_design_insert on storage.objects for insert to authenticated with check(bucket_id='kr-chat-design' and public.kr_chat_design_media_access(name,true));
drop policy if exists kr_chat_design_update on storage.objects;
create policy kr_chat_design_update on storage.objects for update to authenticated using(bucket_id='kr-chat-design' and public.kr_chat_design_media_access(name,true)) with check(bucket_id='kr-chat-design' and public.kr_chat_design_media_access(name,true));
drop policy if exists kr_chat_design_delete on storage.objects;
create policy kr_chat_design_delete on storage.objects for delete to authenticated using(bucket_id='kr-chat-design' and public.kr_chat_design_media_access(name,true));
revoke all on function public.kr_chat_design_manage(uuid),public.kr_chat_design_get(uuid[]),public.kr_chat_design_save(uuid,text,text,text,text),public.kr_chat_design_media_access(text,boolean),public.kr_chat_design_media(uuid,text,boolean) from public,anon,authenticated;
grant execute on function public.kr_chat_design_get(uuid[]),public.kr_chat_design_save(uuid,text,text,text,text),public.kr_chat_design_media_access(text,boolean),public.kr_chat_design_media(uuid,text,boolean) to authenticated;
commit;
