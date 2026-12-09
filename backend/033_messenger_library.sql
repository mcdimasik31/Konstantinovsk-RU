begin;
create table if not exists public.kr_chat_bookmarks(
 user_id uuid not null references public.kr_profiles(id) on delete cascade,
 mid uuid not null references public.kr_messages(id) on delete cascade,
 saved_at timestamptz not null default now(),primary key(user_id,mid)
);
create table if not exists public.kr_chat_multi_pins(
 cid uuid not null references public.kr_chats(id) on delete cascade,
 mid uuid not null references public.kr_messages(id) on delete cascade,
 pinned_at timestamptz not null default now(),primary key(cid,mid)
);
alter table public.kr_chat_bookmarks enable row level security;
alter table public.kr_chat_multi_pins enable row level security;
revoke all on public.kr_chat_bookmarks,public.kr_chat_multi_pins from public,anon,authenticated;
insert into public.kr_chat_multi_pins(cid,mid) select cid,mid from public.kr_chat_pins on conflict do nothing;
create or replace function public.kr_chat_bookmark(item uuid,saved boolean)
returns void language plpgsql security definer set search_path='' as $$
declare me uuid:=public.kr_active_uid();
begin
 if me is null or saved is null then raise exception 'Недоступно' using errcode='42501';end if;
 if saved then
  if not public.kr_chat_message_access(item) then raise exception 'Недоступно' using errcode='42501';end if;
  insert into public.kr_chat_bookmarks(user_id,mid) values(me,item) on conflict do nothing;
 else delete from public.kr_chat_bookmarks where user_id=me and mid=item;end if;
end $$;
create or replace function public.kr_chat_bookmarks_list(page_offset integer default 0)
returns table(id uuid,chat_id uuid,seq bigint,sender_id uuid,sender_name text,body text,kind text,media_key text,sent_at timestamptz)
language sql stable security definer set search_path='' as $$
 select m.id,m.chat_id,m.seq,m.sender,p.display_name,m.body,m.kind,case when m.kind<>'text' then public.kr_chat_media_key(m.sender,m.id,m.kind) else '' end,m.sent_at
 from public.kr_chat_bookmarks b join public.kr_messages m on m.id=b.mid join public.kr_profiles p on p.id=m.sender
 where b.user_id=public.kr_active_uid() and public.kr_chat_message_access(m.id)
 order by b.saved_at desc,b.mid limit 40 offset greatest(0,least(coalesce(page_offset,0),2000))
$$;
create or replace function public.kr_chat_pins_list(cid_value uuid)
returns table(id uuid,body text,kind text)
language sql stable security definer set search_path='' as $$
 select m.id,m.body,m.kind from public.kr_chat_multi_pins p join public.kr_messages m on m.id=p.mid
 where p.cid=cid_value and m.chat_id=cid_value and public.kr_chat_message_access(m.id)
 order by p.pinned_at desc,p.mid limit 10
$$;
create or replace function public.kr_chat_pin_set(cid_value uuid,item uuid,enabled boolean)
returns void language plpgsql security definer set search_path='' as $$
declare me uuid:=public.kr_active_uid();
begin
 if enabled is null or not public.kr_chat_access(cid_value) or not exists(select 1 from public.kr_chats c where c.id=cid_value and (c.kind='direct' or c.owner=me or (public.kr_is_city_chat(c.id) and public.kr_admin_rank(me)>=1))) then raise exception 'Недостаточно прав' using errcode='42501';end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(cid_value::text||':pins',0));
 if enabled then
  if not public.kr_chat_message_access(item) or not exists(select 1 from public.kr_messages where id=item and chat_id=cid_value) then raise exception 'Недоступно' using errcode='42501';end if;
  delete from public.kr_chat_multi_pins p using public.kr_messages m where p.cid=cid_value and m.id=p.mid and m.deleted;
  if not exists(select 1 from public.kr_chat_multi_pins where cid=cid_value and mid=item) and (select count(*) from public.kr_chat_multi_pins where cid=cid_value)>=10 then raise exception 'Можно закрепить до 10 сообщений';end if;
  insert into public.kr_chat_multi_pins(cid,mid) values(cid_value,item) on conflict do nothing;
 else delete from public.kr_chat_multi_pins where cid=cid_value and mid=item;end if;
 delete from public.kr_chat_pins where cid=cid_value;
 insert into public.kr_chat_pins(cid,mid) select cid,mid from public.kr_chat_multi_pins where cid=cid_value order by pinned_at desc,mid limit 1;
 perform public.kr_chat_notify(cid_value);
end $$;
create or replace function public.kr_chat_context(cid uuid,item uuid)
returns table(id uuid,seq bigint,sender_id uuid,sender_name text,body text,kind text,media_key text,reply_body text,reply_name text,sent_at timestamptz,edited boolean,read_by bigint)
language sql stable security definer set search_path='' as $$
 select x.id,x.seq,x.sender,p.display_name,x.body,x.kind,case when x.kind<>'text' then public.kr_chat_media_key(x.sender,x.id,x.kind) else '' end,
 case when public.kr_chat_message_access(r.id) then r.body else null end,case when public.kr_chat_message_access(r.id) then rp.display_name else null end,
 x.sent_at,x.edited_at is not null,
 case when x.sender=public.kr_active_uid() then (select count(*) from public.kr_chat_members m where m.chat_id=cid and m.user_id<>public.kr_active_uid() and m.joined_at<=x.sent_at and m.last_read>=x.seq and not public.kr_chat_blocked(public.kr_active_uid(),m.user_id)) else 0 end
 from public.kr_messages x join public.kr_profiles p on p.id=x.sender left join public.kr_messages r on r.id=x.reply_to left join public.kr_profiles rp on rp.id=r.sender
 where x.chat_id=cid and x.seq in (select z.seq from ((select a.seq from public.kr_messages a where a.chat_id=cid and a.seq<=(select t.seq from public.kr_messages t where t.id=item and t.chat_id=cid and public.kr_chat_message_access(t.id)) and public.kr_chat_message_access(a.id) order by a.seq desc limit 20) union all (select b.seq from public.kr_messages b where b.chat_id=cid and b.seq>(select t.seq from public.kr_messages t where t.id=item and t.chat_id=cid and public.kr_chat_message_access(t.id)) and public.kr_chat_message_access(b.id) order by b.seq limit 20)) z) and public.kr_chat_message_access(x.id) order by x.seq desc limit 40
$$;
revoke all on function public.kr_chat_bookmark(uuid,boolean),public.kr_chat_bookmarks_list(integer),public.kr_chat_pins_list(uuid),public.kr_chat_pin_set(uuid,uuid,boolean),public.kr_chat_context(uuid,uuid) from public,anon,authenticated;
grant execute on function public.kr_chat_bookmark(uuid,boolean),public.kr_chat_bookmarks_list(integer),public.kr_chat_pins_list(uuid),public.kr_chat_pin_set(uuid,uuid,boolean),public.kr_chat_context(uuid,uuid) to authenticated;
commit;
