begin;
create table if not exists public.kr_chats(
 id uuid primary key default gen_random_uuid(), kind text not null check(kind in('direct','group')), title text not null default '' check(char_length(title)<=70),
 owner uuid references public.kr_profiles(id) on delete set null, direct_lo uuid references public.kr_profiles(id) on delete cascade, direct_hi uuid references public.kr_profiles(id) on delete cascade,
 created_at timestamptz not null default now(), unique(direct_lo,direct_hi),
 check((kind='direct' and direct_lo is not null and direct_hi is not null and direct_lo<direct_hi) or (kind='group' and direct_lo is null and direct_hi is null and char_length(btrim(title))>=2))
);
create table if not exists public.kr_chat_members(
 chat_id uuid references public.kr_chats(id) on delete cascade,user_id uuid references public.kr_profiles(id) on delete cascade,
 joined_at timestamptz not null default clock_timestamp(),last_read bigint not null default 0,
 primary key(chat_id,user_id)
);
create index if not exists kr_chat_members_user_idx on public.kr_chat_members(user_id,chat_id);
create table if not exists public.kr_chat_invites(
 chat_id uuid references public.kr_chats(id) on delete cascade,user_id uuid references public.kr_profiles(id) on delete cascade,
 inviter uuid references public.kr_profiles(id) on delete cascade,created_at timestamptz not null default now(),primary key(chat_id,user_id)
);
create table if not exists public.kr_messages(
 id uuid primary key default gen_random_uuid(),seq bigint generated always as identity unique,
 chat_id uuid not null references public.kr_chats(id) on delete cascade,sender uuid not null references public.kr_profiles(id) on delete cascade,
 body text not null default '' check(char_length(body)<=4000),
 kind text not null default 'text' check(kind in('text','image','video','voice')),reply_to uuid references public.kr_messages(id) on delete set null,
 created_at timestamptz not null default clock_timestamp(),sent_at timestamptz,edited_at timestamptz,deleted boolean not null default false
);
create index if not exists kr_messages_chat_seq_idx on public.kr_messages(chat_id,seq desc);
create index if not exists kr_messages_sender_time_idx on public.kr_messages(sender,created_at);
create table if not exists public.kr_chat_typing(chat_id uuid references public.kr_chats(id) on delete cascade,user_id uuid references public.kr_profiles(id) on delete cascade,until_at timestamptz not null,primary key(chat_id,user_id));
-- Realtime exposes only the recipient's own invalidation signal; never message payloads.
create table if not exists public.kr_chat_signal(user_id uuid primary key references public.kr_profiles(id) on delete cascade,version bigint not null default 0);
alter table public.kr_chats enable row level security;
alter table public.kr_chat_members enable row level security;
alter table public.kr_chat_invites enable row level security;
alter table public.kr_messages enable row level security;
alter table public.kr_chat_typing enable row level security;
alter table public.kr_chat_signal enable row level security;
revoke all on public.kr_chats,public.kr_chat_members,public.kr_chat_invites,public.kr_messages,public.kr_chat_typing,public.kr_chat_signal from public,anon,authenticated;
grant select on public.kr_chat_signal to authenticated;
drop policy if exists kr_chat_signal_own on public.kr_chat_signal;
create policy kr_chat_signal_own on public.kr_chat_signal for select to authenticated using(user_id=(select auth.uid()));
do $$ begin
 if exists(select 1 from pg_catalog.pg_publication where pubname='supabase_realtime') and not exists(select 1 from pg_catalog.pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='kr_chat_signal') then
 alter publication supabase_realtime add table public.kr_chat_signal;
 end if;
end $$;
create or replace function public.kr_chat_blocked(a uuid,b uuid)
returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.kr_blocks where (blocker=a and target=b) or (blocker=b and target=a))
$$;
create or replace function public.kr_chat_friends(a uuid,b uuid)
returns boolean language sql stable security definer set search_path='' as $$
 select a<>b and not public.kr_chat_blocked(a,b) and exists(select 1 from public.kr_friendships where lo=least(a,b) and hi=greatest(a,b) and accepted)
$$;
create or replace function public.kr_chat_access(cid uuid)
returns boolean language sql stable security definer set search_path='' as $$
 select auth.uid() is not null and exists(select 1 from public.kr_chat_members m join public.kr_chats c on c.id=m.chat_id
 where m.chat_id=cid and m.user_id=auth.uid() and (c.kind='group' or (not public.kr_chat_blocked(c.direct_lo,c.direct_hi) and exists(select 1 from public.kr_chat_members other where other.chat_id=cid and other.user_id<>auth.uid()))))
$$;
create or replace function public.kr_chat_message_access(mid uuid)
returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.kr_messages x join public.kr_chat_members m on m.chat_id=x.chat_id and m.user_id=auth.uid()
 where x.id=mid and not x.deleted and x.sent_at is not null and x.sent_at>=m.joined_at and public.kr_chat_access(x.chat_id) and not public.kr_chat_blocked(auth.uid(),x.sender))
$$;
create or replace function public.kr_chat_notify(cid uuid)
returns void language sql security definer set search_path='' as $$
 insert into public.kr_chat_signal(user_id,version) select user_id,1 from public.kr_chat_members where chat_id=cid order by user_id
 on conflict(user_id) do update set version=kr_chat_signal.version+1
$$;
create or replace function public.kr_chat_open(target_id uuid)
returns uuid language plpgsql security definer set search_path='' as $$
declare me uuid:=auth.uid(); cid uuid; a uuid:=least(me,target_id); b uuid:=greatest(me,target_id);
begin
 if me is null or target_id is null or not public.kr_chat_friends(me,target_id) then raise exception 'Диалог доступен только между друзьями';end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(a::text||':'||b::text,0));
 if not public.kr_chat_friends(me,target_id) then raise exception 'Диалог недоступен';end if;
 insert into public.kr_chats(kind,owner,direct_lo,direct_hi) values('direct',me,a,b) on conflict(direct_lo,direct_hi) do update set direct_lo=excluded.direct_lo returning id into cid;
 insert into public.kr_chat_members(chat_id,user_id) values(cid,me),(cid,target_id) on conflict do nothing;
 perform public.kr_chat_notify(cid);return cid;
end $$;
create or replace function public.kr_chat_create(title_text text)
returns uuid language plpgsql security definer set search_path='' as $$
declare me uuid:=auth.uid(); cid uuid;
begin
 if me is null or not exists(select 1 from public.kr_profiles where id=me) or title_text is null or char_length(btrim(title_text)) not between 2 and 70 then raise exception 'Неверное название или профиль';end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(me::text||':group',0));
 if (select count(*) from public.kr_chats where owner=me and kind='group')>=50 then raise exception 'Лимит групп';end if;
 insert into public.kr_chats(kind,owner,title) values('group',me,btrim(title_text)) returning id into cid;
 insert into public.kr_chat_members(chat_id,user_id) values(cid,me);perform public.kr_chat_notify(cid);return cid;
end $$;
create or replace function public.kr_chat_invite(cid uuid,target_id uuid)
returns void language plpgsql security definer set search_path='' as $$
begin
 if not exists(select 1 from public.kr_chats where id=cid and owner=auth.uid() and kind='group') or not public.kr_chat_access(cid) or not public.kr_chat_friends(auth.uid(),target_id) then raise exception 'Приглашение недоступно';end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(cid::text,0));
 if exists(select 1 from public.kr_chat_members where chat_id=cid and user_id=target_id) then return;end if;
 if (select count(*) from public.kr_chat_members where chat_id=cid)+(select count(*) from public.kr_chat_invites where chat_id=cid)>=50 then raise exception 'Лимит участников';end if;
 insert into public.kr_chat_invites(chat_id,user_id,inviter) values(cid,target_id,auth.uid()) on conflict do nothing;
 insert into public.kr_chat_signal(user_id,version) values(target_id,1) on conflict(user_id) do update set version=kr_chat_signal.version+1;
end $$;
create or replace function public.kr_chat_invitations()
returns table(id uuid,title text,inviter_name text) language sql stable security definer set search_path='' as $$
 select c.id,c.title,p.display_name from public.kr_chat_invites i join public.kr_chats c on c.id=i.chat_id join public.kr_profiles p on p.id=i.inviter
 where i.user_id=auth.uid() and public.kr_chat_friends(i.user_id,i.inviter) order by i.created_at desc limit 50
$$;
create or replace function public.kr_chat_invitation_answer(cid uuid,accept boolean)
returns void language plpgsql security definer set search_path='' as $$
declare i public.kr_chat_invites%rowtype;
begin
 if auth.uid() is null or accept is null then raise exception 'Недоступно';end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(cid::text,0));
 select * into i from public.kr_chat_invites where chat_id=cid and user_id=auth.uid() for update;
 if not found then raise exception 'Приглашение не найдено';end if;
 if accept then
 if not public.kr_chat_friends(auth.uid(),i.inviter) or not exists(select 1 from public.kr_chat_members where chat_id=cid and user_id=i.inviter) then raise exception 'Приглашение недоступно';end if;
 if (select count(*) from public.kr_chat_members where chat_id=cid)>=50 then raise exception 'Лимит участников';end if;
 insert into public.kr_chat_members(chat_id,user_id) values(cid,auth.uid()) on conflict do nothing;
 end if;
 delete from public.kr_chat_invites where chat_id=cid and user_id=auth.uid();perform public.kr_chat_notify(cid);
end $$;
create or replace function public.kr_chat_leave(cid uuid,target_id uuid default null)
returns void language plpgsql security definer set search_path='' as $$
declare me uuid:=auth.uid(); who uuid:=coalesce(target_id,me); new_owner uuid;
begin
 if me is null or not exists(select 1 from public.kr_chat_members where chat_id=cid and user_id=me) or not exists(select 1 from public.kr_chats where id=cid and kind='group' and (who=me or owner=me)) then raise exception 'Недоступно';end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(cid::text,0));
 delete from public.kr_chat_members where chat_id=cid and user_id=who;
 delete from public.kr_chat_typing where chat_id=cid and user_id=who;
 delete from public.kr_chat_invites where chat_id=cid and (user_id=who or inviter=who);
 if exists(select 1 from public.kr_chats where id=cid and owner=who) then
 select user_id into new_owner from public.kr_chat_members where chat_id=cid order by joined_at,user_id limit 1;
 update public.kr_chats set owner=new_owner where id=cid;
 end if;
 insert into public.kr_chat_signal(user_id,version) values(who,1) on conflict(user_id) do update set version=kr_chat_signal.version+1;
 perform public.kr_chat_notify(cid);
end $$;
create or replace function public.kr_chat_list()
returns table(id uuid,kind text,title text,owner_id uuid,unread bigint,last_body text,last_kind text,last_at timestamptz,member_count bigint)
language sql stable security definer set search_path='' as $$
 select c.id,c.kind,case when c.kind='group' then c.title else coalesce(p.display_name,'Диалог') end,c.owner,
 (select count(*) from public.kr_messages x where x.chat_id=c.id and x.seq>m.last_read and x.sender<>auth.uid() and public.kr_chat_message_access(x.id)),
 coalesce(last.body,''),coalesce(last.kind,''),last.sent_at,
 (select count(*) from public.kr_chat_members z where z.chat_id=c.id)
 from public.kr_chat_members m join public.kr_chats c on c.id=m.chat_id
 left join public.kr_profiles p on p.id=case when c.direct_lo=auth.uid() then c.direct_hi else c.direct_lo end
 left join lateral(select x.body,x.kind,x.sent_at from public.kr_messages x where x.chat_id=c.id and public.kr_chat_message_access(x.id) order by x.seq desc limit 1) last on true
 where m.user_id=auth.uid() and public.kr_chat_access(c.id)
 order by coalesce(last.sent_at,c.created_at) desc,c.id limit 100
$$;
create or replace function public.kr_chat_roster(cid uuid)
returns table(id uuid,display_name text,username text,is_owner boolean)
language sql stable security definer set search_path='' as $$
 select p.id,p.display_name,p.username,c.owner=p.id from public.kr_chat_members m join public.kr_chats c on c.id=m.chat_id join public.kr_profiles p on p.id=m.user_id
 where m.chat_id=cid and public.kr_chat_access(cid) and not public.kr_chat_blocked(auth.uid(),m.user_id) order by m.joined_at limit 50
$$;
create or replace function public.kr_chat_media_key(sender_id uuid,mid uuid,kind text)
returns text language sql immutable set search_path='' as $$
 select sender_id::text||'/'||mid::text||case kind when 'image' then '/image.jpg' when 'video' then '/video.mp4' when 'voice' then '/voice.m4a' else '/none' end
$$;
create or replace function public.kr_chat_send(cid uuid,content text,media_kind text,reply uuid default null)
returns uuid language plpgsql security definer set search_path='' as $$
declare me uuid:=auth.uid(); mid uuid;
begin
 if not public.kr_chat_access(cid) then raise exception 'Чат недоступен';end if;
 if exists(select 1 from public.kr_chats where id=cid and kind='direct' and not public.kr_chat_friends(direct_lo,direct_hi)) then raise exception 'Отправка доступна только друзьям';end if;
 if content is null or char_length(content)>4000 or media_kind is null or media_kind not in('text','image','video','voice') or (media_kind='text' and btrim(content)='') then raise exception 'Неверное сообщение';end if;
 if reply is not null and (not public.kr_chat_message_access(reply) or not exists(select 1 from public.kr_messages where id=reply and chat_id=cid)) then raise exception 'Ответ недоступен';end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(me::text||':message',0));
 if (select count(*) from public.kr_messages where sender=me and created_at>now()-interval '1 minute')>=60 then raise exception 'Слишком много сообщений';end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(cid::text,0));
 if not public.kr_chat_access(cid) then raise exception 'Чат недоступен';end if;
 insert into public.kr_messages(chat_id,sender,body,kind,reply_to,sent_at) values(cid,me,btrim(content),media_kind,reply,case when media_kind='text' then clock_timestamp() else null end) returning id into mid;
 if media_kind='text' then perform public.kr_chat_notify(cid);end if;
 return mid;
end $$;
create or replace function public.kr_chat_publish(mid uuid)
returns void language plpgsql security definer set search_path='' as $$
declare x public.kr_messages%rowtype;
begin
 select * into x from public.kr_messages where id=mid and sender=auth.uid() and not deleted for update;
 if not found or not public.kr_chat_access(x.chat_id) then raise exception 'Сообщение недоступно';end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(x.chat_id::text,0));
 if not public.kr_chat_access(x.chat_id) then raise exception 'Сообщение недоступно';end if;
 if exists(select 1 from public.kr_chats where id=x.chat_id and kind='direct' and not public.kr_chat_friends(direct_lo,direct_hi)) then raise exception 'Отправка доступна только друзьям';end if;
 if x.kind<>'text' and not exists(select 1 from storage.objects where bucket_id='kr-chat-media' and name=public.kr_chat_media_key(x.sender,x.id,x.kind)) then raise exception 'Файл не загружен';end if;
 update public.kr_messages set sent_at=clock_timestamp(),seq=default where id=mid and sent_at is null;perform public.kr_chat_notify(x.chat_id);
end $$;
create or replace function public.kr_chat_edit(mid uuid,content text)
returns void language plpgsql security definer set search_path='' as $$
declare cid uuid;
begin
 if content is null or char_length(content)>4000 then raise exception 'Неверный текст';end if;
 update public.kr_messages set body=btrim(content),edited_at=clock_timestamp() where id=mid and sender=auth.uid() and public.kr_chat_message_access(mid) and (kind<>'text' or btrim(content)<>'') returning chat_id into cid;
 if not found then raise exception 'Сообщение недоступно';end if;perform public.kr_chat_notify(cid);
end $$;
create or replace function public.kr_chat_delete(mid uuid)
returns void language plpgsql security definer set search_path='' as $$
declare cid uuid;
begin
 update public.kr_messages set deleted=true,body='' where id=mid and sender=auth.uid() returning chat_id into cid;
 if not found then raise exception 'Сообщение недоступно';end if;perform public.kr_chat_notify(cid);
end $$;
create or replace function public.kr_chat_messages(cid uuid,before_seq bigint default null)
returns table(id uuid,seq bigint,sender_id uuid,sender_name text,body text,kind text,media_key text,reply_body text,reply_name text,sent_at timestamptz,edited boolean,read_by bigint)
language sql stable security definer set search_path='' as $$
 select x.id,x.seq,x.sender,p.display_name,x.body,x.kind,case when x.kind<>'text' then public.kr_chat_media_key(x.sender,x.id,x.kind) else '' end,
 case when public.kr_chat_message_access(r.id) then r.body else null end,case when public.kr_chat_message_access(r.id) then rp.display_name else null end,
 x.sent_at,x.edited_at is not null,
 case when x.sender=auth.uid() then (select count(*) from public.kr_chat_members m where m.chat_id=cid and m.user_id<>auth.uid() and m.joined_at<=x.sent_at and m.last_read>=x.seq and not public.kr_chat_blocked(auth.uid(),m.user_id)) else 0 end
 from public.kr_messages x join public.kr_profiles p on p.id=x.sender left join public.kr_messages r on r.id=x.reply_to left join public.kr_profiles rp on rp.id=r.sender
 where x.chat_id=cid and (before_seq is null or x.seq<before_seq) and public.kr_chat_message_access(x.id) order by x.seq desc limit 40
$$;
create or replace function public.kr_chat_read(cid uuid,through_seq bigint)
returns void language plpgsql security definer set search_path='' as $$
begin
 if not public.kr_chat_access(cid) then raise exception 'Чат недоступен';end if;
 update public.kr_chat_members set last_read=greatest(last_read,through_seq) where chat_id=cid and user_id=auth.uid() and last_read<through_seq and exists(select 1 from public.kr_messages x where x.chat_id=cid and x.seq=through_seq and public.kr_chat_message_access(x.id));
 if found then perform public.kr_chat_notify(cid);end if;
end $$;
create or replace function public.kr_chat_set_typing(cid uuid)
returns void language plpgsql security definer set search_path='' as $$
begin
 if not public.kr_chat_access(cid) then return;end if;
 if exists(select 1 from public.kr_chat_typing where chat_id=cid and user_id=auth.uid() and until_at>now()+interval '2 seconds') then return;end if;
 insert into public.kr_chat_typing(chat_id,user_id,until_at) values(cid,auth.uid(),now()+interval '6 seconds') on conflict(chat_id,user_id) do update set until_at=excluded.until_at;
end $$;
create or replace function public.kr_chat_typing_names(cid uuid)
returns table(display_name text) language sql stable security definer set search_path='' as $$
 select p.display_name from public.kr_chat_typing t join public.kr_profiles p on p.id=t.user_id join public.kr_chat_members m on m.chat_id=t.chat_id and m.user_id=t.user_id
 where t.chat_id=cid and t.user_id<>auth.uid() and t.until_at>now() and public.kr_chat_access(cid) and not public.kr_chat_blocked(auth.uid(),t.user_id) limit 5
$$;
create or replace function public.kr_chat_media_access(object_name text,writing boolean)
returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.kr_messages x where x.kind<>'text' and object_name=public.kr_chat_media_key(x.sender,x.id,x.kind) and
 case when writing then x.sender=auth.uid() and not x.deleted and x.sent_at is null and public.kr_chat_access(x.chat_id)
 else public.kr_chat_message_access(x.id) end)
$$;
-- All privileged helpers are private to the database; grant only the narrow endpoints.
revoke all on function public.kr_chat_blocked(uuid,uuid),public.kr_chat_friends(uuid,uuid),public.kr_chat_access(uuid),public.kr_chat_message_access(uuid),public.kr_chat_notify(uuid),public.kr_chat_open(uuid),public.kr_chat_create(text),public.kr_chat_invite(uuid,uuid),public.kr_chat_invitations(),public.kr_chat_invitation_answer(uuid,boolean),public.kr_chat_leave(uuid,uuid),public.kr_chat_list(),public.kr_chat_roster(uuid),public.kr_chat_media_key(uuid,uuid,text),public.kr_chat_send(uuid,text,text,uuid),public.kr_chat_publish(uuid),public.kr_chat_edit(uuid,text),public.kr_chat_delete(uuid),public.kr_chat_messages(uuid,bigint),public.kr_chat_read(uuid,bigint),public.kr_chat_set_typing(uuid),public.kr_chat_typing_names(uuid),public.kr_chat_media_access(text,boolean) from public,anon,authenticated;
grant execute on function public.kr_chat_open(uuid),public.kr_chat_create(text),public.kr_chat_invite(uuid,uuid),public.kr_chat_invitations(),public.kr_chat_invitation_answer(uuid,boolean),public.kr_chat_leave(uuid,uuid),public.kr_chat_list(),public.kr_chat_roster(uuid),public.kr_chat_send(uuid,text,text,uuid),public.kr_chat_publish(uuid),public.kr_chat_edit(uuid,text),public.kr_chat_delete(uuid),public.kr_chat_messages(uuid,bigint),public.kr_chat_read(uuid,bigint),public.kr_chat_set_typing(uuid),public.kr_chat_typing_names(uuid),public.kr_chat_media_access(text,boolean) to authenticated;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values('kr-chat-media','kr-chat-media',false,20971520,array['image/jpeg','video/mp4','audio/mp4','audio/m4a','audio/x-m4a'])
on conflict(id) do update set public=false,file_size_limit=20971520,allowed_mime_types=excluded.allowed_mime_types;
drop policy if exists kr_chat_media_select on storage.objects;
create policy kr_chat_media_select on storage.objects for select to authenticated using(bucket_id='kr-chat-media' and public.kr_chat_media_access(name,false));
drop policy if exists kr_chat_media_insert on storage.objects;
create policy kr_chat_media_insert on storage.objects for insert to authenticated with check(bucket_id='kr-chat-media' and public.kr_chat_media_access(name,true));
drop policy if exists kr_chat_media_delete on storage.objects;
create policy kr_chat_media_delete on storage.objects for delete to authenticated using(bucket_id='kr-chat-media' and split_part(name,'/',1)=auth.uid()::text);
commit;
