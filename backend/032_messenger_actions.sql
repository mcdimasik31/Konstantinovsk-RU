begin;
create table if not exists public.kr_chat_archive(
 user_id uuid not null references public.kr_profiles(id) on delete cascade,
 chat_id uuid not null references public.kr_chats(id) on delete cascade,
 primary key(user_id,chat_id)
);
alter table public.kr_chat_archive enable row level security;
revoke all on public.kr_chat_archive from public,anon,authenticated;
create or replace function public.kr_chat_archive_list()
returns uuid[] language sql stable security definer set search_path='' as $$
 select array(select a.chat_id from public.kr_chat_archive a where a.user_id=public.kr_active_uid() and public.kr_chat_access(a.chat_id))
$$;
create or replace function public.kr_chat_archive_set(cid uuid,archived boolean)
returns void language plpgsql security definer set search_path='' as $$
declare me uuid:=public.kr_active_uid();
begin
 if me is null or archived is null or not public.kr_chat_access(cid) then raise exception 'Чат недоступен' using errcode='42501';end if;
 if archived then insert into public.kr_chat_archive(user_id,chat_id) values(me,cid) on conflict do nothing;
 else delete from public.kr_chat_archive where user_id=me and chat_id=cid;end if;
 insert into public.kr_chat_signal(user_id,version) values(me,1) on conflict(user_id) do update set version=kr_chat_signal.version+1;
end $$;
create or replace function public.kr_chat_batch(cid uuid,items uuid[],operation text,destination uuid default null)
returns integer language plpgsql security definer set search_path='' as $$
declare me uuid:=public.kr_active_uid(); n integer; found_count integer; m record;
begin
 if me is null or not public.kr_chat_access(cid) or items is null or cardinality(items) not between 1 and 20 or array_position(items,null) is not null or operation is null or operation not in('hide','delete','forward') then raise exception 'Недоступно' using errcode='42501';end if;
 select count(distinct x) into n from unnest(items) x;
 perform 1 from public.kr_messages x where x.chat_id=cid and x.id=any(items) and public.kr_chat_message_access(x.id) and (operation<>'delete' or x.sender=me) order by x.id for update;
 get diagnostics found_count=row_count;
 if found_count<>n then raise exception 'Сообщение недоступно' using errcode='42501';end if;
 if operation='forward' then
 if destination is null or not public.kr_chat_access(destination) or exists(select 1 from public.kr_messages x where x.id=any(items) and (x.kind<>'text' or char_length(btrim(x.body))=0 or char_length(x.body)>3976)) then raise exception 'Пересылка недоступна' using errcode='42501';end if;
 for m in select x.id from public.kr_messages x where x.id=any(items) order by x.seq loop perform public.kr_chat_forward(m.id,destination);end loop;
 elsif operation='delete' then
 update public.kr_messages set deleted=true,body='' where id=any(items) and sender=me and chat_id=cid;
 perform public.kr_chat_notify(cid);
 else
 insert into public.kr_chat_hidden(user_id,mid) select me,x from unnest(items) x on conflict do nothing;
 insert into public.kr_chat_signal(user_id,version) values(me,1) on conflict(user_id) do update set version=kr_chat_signal.version+1;
 end if;
 return n;
end $$;
create or replace function public.kr_chat_browse(cid uuid,query_text text default '',kind_filter text default 'all',page_offset integer default 0)
returns table(id uuid,seq bigint,body text,sender_name text,sent_at timestamptz,kind text,media_key text,sender_id uuid)
language sql stable security definer set search_path='' as $$
 select m.id,m.seq,m.body,p.display_name,m.sent_at,m.kind,case when m.kind<>'text' then public.kr_chat_media_key(m.sender,m.id,m.kind) else '' end,m.sender
 from public.kr_messages m join public.kr_profiles p on p.id=m.sender
 where m.chat_id=cid and public.kr_chat_message_access(m.id)
 and kind_filter in('all','text','image','video','voice','document') and (kind_filter='all' or m.kind=kind_filter)
 and char_length(btrim(query_text))<=100 and (btrim(query_text)='' or (char_length(btrim(query_text))>=2 and strpos(lower(m.body),lower(btrim(query_text)))>0))
 order by m.seq desc limit 40 offset greatest(0,least(coalesce(page_offset,0),2000))
$$;
revoke all on function public.kr_chat_archive_list(),public.kr_chat_archive_set(uuid,boolean),public.kr_chat_batch(uuid,uuid[],text,uuid),public.kr_chat_browse(uuid,text,text,integer) from public,anon,authenticated;
grant execute on function public.kr_chat_archive_list(),public.kr_chat_archive_set(uuid,boolean),public.kr_chat_batch(uuid,uuid[],text,uuid),public.kr_chat_browse(uuid,text,text,integer) to authenticated;
commit;
