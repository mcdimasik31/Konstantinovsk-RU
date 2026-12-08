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

-- Personal preferences are attached to a membership, never shared between members.
alter table public.kr_chat_members add column if not exists pinned boolean not null default false;
alter table public.kr_chat_members add column if not exists muted boolean not null default false;
create or replace function public.kr_chat_preferences_get(items uuid[])
returns table(id uuid,pinned boolean,muted boolean) language sql stable security definer set search_path='' as $$
 select m.chat_id,m.pinned,m.muted from public.kr_chat_members m where m.user_id=public.kr_active_uid() and m.chat_id=any(items) and cardinality(items)<=100 and public.kr_chat_access(m.chat_id)
$$;
create or replace function public.kr_chat_preferences_set(cid uuid,pin_value boolean,mute_value boolean)
returns void language plpgsql security definer set search_path='' as $$
begin
 if not public.kr_chat_access(cid) or pin_value is null or mute_value is null then raise exception 'Недоступно' using errcode='42501';end if;
 update public.kr_chat_members set pinned=pin_value,muted=mute_value where chat_id=cid and user_id=public.kr_active_uid();
 if not found then raise exception 'Недоступно' using errcode='42501';end if;
end $$;
create or replace function public.kr_chat_push_permitted(who uuid,event_kind text,item uuid)
returns boolean language sql stable security definer set search_path='' as $$
 select event_kind<>'message' or not exists(select 1 from public.kr_chat_members m where m.chat_id=item and m.user_id=who and m.muted)
$$;
create or replace function public.kr_chat_list()
returns table(id uuid,kind text,title text,owner_id uuid,unread bigint,last_body text,last_kind text,last_at timestamptz,member_count bigint)
language sql stable security definer set search_path='' as $$
 select c.id,c.kind,case when c.kind='group' then c.title else coalesce(p.display_name,'Диалог') end,c.owner,
 (select count(*) from public.kr_messages x where x.chat_id=c.id and x.seq>m.last_read and x.sender<>public.kr_active_uid() and public.kr_chat_message_access(x.id)),
 coalesce(last.body,''),coalesce(last.kind,''),last.sent_at,
 (select count(*) from public.kr_chat_members z where z.chat_id=c.id)
 from public.kr_chat_members m join public.kr_chats c on c.id=m.chat_id
 left join public.kr_profiles p on p.id=case when c.direct_lo=public.kr_active_uid() then c.direct_hi else c.direct_lo end
 left join lateral(select x.body,x.kind,x.sent_at from public.kr_messages x where x.chat_id=c.id and public.kr_chat_message_access(x.id) order by x.seq desc limit 1) last on true
 where m.user_id=public.kr_active_uid() and public.kr_chat_access(c.id)
 order by public.kr_is_city_chat(c.id) desc,m.pinned desc,coalesce(last.sent_at,c.created_at) desc,c.id limit 100
$$;
create or replace function public.kr_notice_emit(who uuid,other uuid,event_kind text,item uuid,source uuid)
returns void language plpgsql security definer set search_path='' as $$
declare nid uuid;
begin
 if not coalesce(public.kr_notice_allowed(who,other,event_kind,item,source),false) then return;end if;
 insert into public.kr_notices(recipient,actor,kind,target_id,source_id) values(who,other,event_kind,item,source) on conflict do nothing returning id into nid;
 if nid is null then return;end if;
 insert into public.kr_notice_signal(user_id,version) values(who,1) on conflict(user_id) do update set version=kr_notice_signal.version+1;
 -- Only devices explicitly enrolled before the event; no historical push flood.
 insert into public.kr_push_queue(notice_id,device_id) select nid,d.id from public.kr_push_devices d where d.user_id=who and public.kr_push_permitted(who,event_kind,now()) and public.kr_chat_push_permitted(who,event_kind,item) and d.updated_at>now()-interval '30 days' order by d.id on conflict do nothing;
end $$;
create or replace function public.kr_push_claim()
returns table(job_id uuid,lease_id uuid,device_token text)
language plpgsql security definer set search_path='' as $$
begin
 delete from public.kr_push_queue where done and created_at<now()-interval '7 days';
 delete from public.kr_push_devices where updated_at<now()-interval '30 days';
 update public.kr_push_queue q set done=true where not q.done and (q.attempts>=5 or q.created_at<now()-interval '1 day');
 update public.kr_push_queue q set done=true from public.kr_notices n where q.notice_id=n.id and not q.done and q.next_at<=now() and (n.read_at is not null or not public.kr_push_permitted(n.recipient,n.kind,now()) or not public.kr_chat_push_permitted(n.recipient,n.kind,n.target_id));
 return query with eligible as (
 select q.id from public.kr_push_queue q join public.kr_notices n on n.id=q.notice_id join public.kr_push_devices d on d.id=q.device_id
 where not q.done and q.next_at<=now() and q.attempts<5 and d.user_id=n.recipient and d.updated_at>now()-interval '30 days' and n.read_at is null
 and public.kr_push_permitted(n.recipient,n.kind,now()) and public.kr_chat_push_permitted(n.recipient,n.kind,n.target_id) and public.kr_notice_allowed(n.recipient,n.actor,n.kind,n.target_id,n.source_id)
 order by q.next_at,q.id limit 40 for update of q skip locked
 ),claimed as (
 update public.kr_push_queue q set attempts=q.attempts+1,next_at=now()+interval '3 minutes',lease=gen_random_uuid() from eligible e where q.id=e.id returning q.id,q.lease,q.device_id
 ) select c.id,c.lease,d.token from claimed c join public.kr_push_devices d on d.id=c.device_id;
end $$;

-- Separate business branding bucket; legacy business photo remains unchanged.
create table if not exists public.kr_business_branding(
 entry_id uuid primary key references public.kr_city_entries on delete cascade,avatar boolean not null default false,cover boolean not null default false,revision bigint not null default 0
);
alter table public.kr_business_branding enable row level security;
revoke all on public.kr_business_branding from public,anon,authenticated;
create or replace function public.kr_business_branding_get(item uuid)
returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('avatar',coalesce(b.avatar,false),'cover',coalesce(b.cover,false),'revision',coalesce(b.revision,0))
 from public.kr_city_entries e left join public.kr_business_branding b on b.entry_id=e.id where e.id=item and e.category='business' and e.state='active' and public.kr_city_visible(e.id)
$$;
create or replace function public.kr_business_branding_access(object_name text,writing boolean)
returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.kr_city_entries e left join public.kr_business_branding b on b.entry_id=e.id where e.category='business' and object_name in(e.id::text||'/avatar.jpg',e.id::text||'/cover.jpg') and
 case when writing then e.author=public.kr_active_uid() and e.state<>'removed'
 else (e.author=public.kr_active_uid() and e.state<>'removed') or (e.state='active' and public.kr_city_visible(e.id) and ((object_name=e.id::text||'/avatar.jpg' and b.avatar) or (object_name=e.id::text||'/cover.jpg' and b.cover))) end)
$$;
create or replace function public.kr_business_branding_set(item uuid,kind_value text,enabled boolean)
returns void language plpgsql security definer set search_path='' as $$
begin
 if not exists(select 1 from public.kr_city_entries e where e.id=item and e.category='business' and e.state='active' and e.author=public.kr_active_uid()) or enabled is null or kind_value is null or kind_value not in('avatar','cover') then raise exception 'Недоступно' using errcode='42501';end if;
 if enabled and not exists(select 1 from storage.objects where bucket_id='kr-business-branding' and name=item::text||'/'||kind_value||'.jpg') then raise exception 'Файл не загружен';end if;
 insert into public.kr_business_branding(entry_id) values(item) on conflict do nothing;
 update public.kr_business_branding set avatar=case when kind_value='avatar' then enabled else avatar end,cover=case when kind_value='cover' then enabled else cover end,revision=revision+1 where entry_id=item;
end $$;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values('kr-business-branding','kr-business-branding',false,5242880,array['image/jpeg']) on conflict(id) do update set public=false,file_size_limit=5242880,allowed_mime_types=excluded.allowed_mime_types;
drop policy if exists kr_business_branding_select on storage.objects;
create policy kr_business_branding_select on storage.objects for select to authenticated using(bucket_id='kr-business-branding' and public.kr_business_branding_access(name,false));
drop policy if exists kr_business_branding_insert on storage.objects;
create policy kr_business_branding_insert on storage.objects for insert to authenticated with check(bucket_id='kr-business-branding' and public.kr_business_branding_access(name,true));
drop policy if exists kr_business_branding_update on storage.objects;
create policy kr_business_branding_update on storage.objects for update to authenticated using(bucket_id='kr-business-branding' and public.kr_business_branding_access(name,true)) with check(bucket_id='kr-business-branding' and public.kr_business_branding_access(name,true));
drop policy if exists kr_business_branding_delete on storage.objects;
create policy kr_business_branding_delete on storage.objects for delete to authenticated using(bucket_id='kr-business-branding' and public.kr_business_branding_access(name,true));
revoke all on function public.kr_chat_preferences_get(uuid[]),public.kr_chat_preferences_set(uuid,boolean,boolean),public.kr_chat_push_permitted(uuid,text,uuid),public.kr_business_branding_get(uuid),public.kr_business_branding_set(uuid,text,boolean),public.kr_business_branding_access(text,boolean) from public,anon,authenticated;
grant execute on function public.kr_chat_preferences_get(uuid[]),public.kr_chat_preferences_set(uuid,boolean,boolean),public.kr_business_branding_get(uuid),public.kr_business_branding_set(uuid,text,boolean),public.kr_business_branding_access(text,boolean) to authenticated;
commit;
