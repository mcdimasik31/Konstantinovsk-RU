begin;
create table if not exists public.kr_map_curated(entry_id uuid primary key references public.kr_city_entries on delete cascade,approved_by uuid references public.kr_profiles on delete set null,approved_at timestamptz not null default now());
alter table public.kr_map_curated enable row level security;
revoke all on public.kr_map_curated from public,anon,authenticated;
create or replace function public.kr_map_publish(item uuid,enabled boolean)
returns void language plpgsql security definer set search_path='' as $$
begin
 perform public.kr_admin_require(1);
 if enabled is null then raise exception 'Недоступно';end if;
 if not enabled then delete from public.kr_map_curated where entry_id=item;return;end if;
 if not exists(select 1 from public.kr_city_entries e join public.kr_city_details d on d.entry_id=e.id join public.kr_profiles p on p.id=e.author where e.id=item and e.category in('business','places','events') and e.state='active' and p.visibility='members' and d.latitude between 47.50 and 47.66 and d.longitude between 40.99 and 41.20 and public.kr_city_visible(e.id)) then raise exception 'Нужна открытая активная карточка с координатами Константиновска';end if;
 insert into public.kr_map_curated(entry_id,approved_by) values(item,public.kr_active_uid()) on conflict(entry_id) do update set approved_by=excluded.approved_by,approved_at=now();
end $$;
create or replace function public.kr_map_status(item uuid)
returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.kr_map_curated q where q.entry_id=item and public.kr_city_visible(q.entry_id))
$$;
create or replace function public.kr_city_map()
returns table(id uuid,title text,category text,address text,latitude double precision,longitude double precision,verified boolean)
language sql stable security definer set search_path='' as $$
 select e.id,e.title,e.category,e.address,d.latitude,d.longitude,public.kr_entity_verified('city',e.id)
 from public.kr_city_entries e join public.kr_city_details d on d.entry_id=e.id join public.kr_map_curated q on q.entry_id=e.id join public.kr_profiles p on p.id=e.author where p.visibility='members' and d.latitude between 47.50 and 47.66 and d.longitude between 40.99 and 41.20 and e.category in('business','places','events') and e.state='active' and d.latitude is not null and public.kr_city_visible(e.id)
 order by public.kr_entity_verified('city',e.id) desc,e.updated_at desc,e.id limit 150
$$;
create or replace function public.kr_business_branding_get(item uuid)
returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('avatar',coalesce(b.avatar,false),'cover',coalesce(b.cover,false),'revision',coalesce(b.revision,0))
 from public.kr_city_entries e left join public.kr_business_branding b on b.entry_id=e.id where e.id=item and e.category in('business','places') and e.state='active' and public.kr_city_visible(e.id)
$$;
create or replace function public.kr_business_branding_access(object_name text,writing boolean)
returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.kr_city_entries e left join public.kr_business_branding b on b.entry_id=e.id where e.category in('business','places') and object_name in(e.id::text||'/avatar.jpg',e.id::text||'/cover.jpg') and
 case when writing then e.author=public.kr_active_uid() and e.state<>'removed'
 else (e.author=public.kr_active_uid() and e.state<>'removed') or (e.state='active' and public.kr_city_visible(e.id) and ((object_name=e.id::text||'/avatar.jpg' and b.avatar) or (object_name=e.id::text||'/cover.jpg' and b.cover))) end)
$$;
create or replace function public.kr_business_branding_set(item uuid,kind_value text,enabled boolean)
returns void language plpgsql security definer set search_path='' as $$
begin
 if not exists(select 1 from public.kr_city_entries e where e.id=item and e.category in('business','places') and e.state='active' and e.author=public.kr_active_uid()) or enabled is null or kind_value is null or kind_value not in('avatar','cover') then raise exception 'Недоступно' using errcode='42501';end if;
 if enabled and not exists(select 1 from storage.objects where bucket_id='kr-business-branding' and name=item::text||'/'||kind_value||'.jpg') then raise exception 'Файл не загружен';end if;
 insert into public.kr_business_branding(entry_id) values(item) on conflict do nothing;
 update public.kr_business_branding set avatar=case when kind_value='avatar' then enabled else avatar end,cover=case when kind_value='cover' then enabled else cover end,revision=revision+1 where entry_id=item;
end $$;
revoke all on function public.kr_map_publish(uuid,boolean),public.kr_map_status(uuid) from public,anon,authenticated;
grant execute on function public.kr_map_publish(uuid,boolean),public.kr_map_status(uuid) to authenticated;

-- Native card details; coordinates are the only content sent to the map WebView.
create or replace function public.kr_map_card(item uuid)
returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('id',e.id,'author_id',e.author,'category',e.category,'title',e.title,'description',e.description,'address',e.address,'photo',e.photo,'hours',d.hours_text,'website',d.website)
 from public.kr_city_entries e join public.kr_city_details d on d.entry_id=e.id join public.kr_map_curated q on q.entry_id=e.id join public.kr_profiles p on p.id=e.author
 where e.id=item and e.category in('business','places','events') and e.state='active' and p.visibility='members' and d.latitude between 47.50 and 47.66 and d.longitude between 40.99 and 41.20 and public.kr_city_visible(e.id)
$$;
create table if not exists public.kr_ad_banners(id uuid primary key default gen_random_uuid(),title text not null check(char_length(btrim(title)) between 3 and 90),body text not null check(char_length(btrim(body)) between 3 and 200),created_at timestamptz not null default now(),author uuid references public.kr_profiles on delete set null);
alter table public.kr_ad_banners enable row level security;
revoke all on public.kr_ad_banners from public,anon,authenticated;
create or replace function public.kr_banner_list()
returns table(id uuid,title text,body text) language sql stable security definer set search_path='' as $$
 select b.id,b.title,b.body from public.kr_ad_banners b where public.kr_active_uid() is not null order by b.created_at desc,b.id limit 10
$$;
create or replace function public.kr_banner_add(title_value text,body_value text)
returns uuid language plpgsql security definer set search_path='' as $$
declare item uuid;
begin
 perform public.kr_admin_require(2);
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('kr:banner',0));
 if (select count(*) from public.kr_ad_banners)>=10 then raise exception 'Не более 10 баннеров';end if;
 insert into public.kr_ad_banners(title,body,author) values(btrim(title_value),btrim(body_value),public.kr_active_uid()) returning id into item;
 perform public.kr_admin_log('banner_add',item::text,'Добавлен рекламный баннер');
 return item;
end $$;
create or replace function public.kr_banner_remove(item uuid)
returns void language plpgsql security definer set search_path='' as $$
begin
 perform public.kr_admin_require(2);
 delete from public.kr_ad_banners where id=item;
 if found then perform public.kr_admin_log('banner_remove',item::text,'Снят рекламный баннер');end if;
end $$;
revoke all on function public.kr_map_card(uuid),public.kr_banner_list(),public.kr_banner_add(text,text),public.kr_banner_remove(uuid) from public,anon,authenticated;
grant execute on function public.kr_map_card(uuid),public.kr_banner_list(),public.kr_banner_add(text,text),public.kr_banner_remove(uuid) to authenticated;

create or replace function public.kr_message_react(item uuid,emoji_value text)
returns void language plpgsql security definer set search_path='' as $$
declare me uuid:=public.kr_active_uid();
begin
 if not public.kr_chat_message_access(item) or emoji_value is null or emoji_value not in('','like','love','fire') then raise exception 'Недоступно' using errcode='42501';end if;
 if emoji_value='' then delete from public.kr_message_reactions where mid=item and user_id=me;
 else insert into public.kr_message_reactions values(item,me,emoji_value) on conflict(mid,user_id) do update set emoji=excluded.emoji;end if;
 if not public.kr_is_city_chat((select chat_id from public.kr_messages where id=item)) then perform public.kr_chat_notify((select chat_id from public.kr_messages where id=item));end if;
end $$;
create or replace function public.kr_chat_pin(cid_value uuid,item uuid)
returns void language plpgsql security definer set search_path='' as $$
declare me uuid:=public.kr_active_uid();
begin
 if not public.kr_chat_access(cid_value) or not exists(select 1 from public.kr_chats c where c.id=cid_value and (c.kind='direct' or c.owner=me or (public.kr_is_city_chat(c.id) and public.kr_admin_rank(me)>=1))) then raise exception 'Недостаточно прав' using errcode='42501';end if;
 if item is null then delete from public.kr_chat_pins where cid=cid_value;perform public.kr_chat_notify(cid_value);return;end if;
 if not public.kr_chat_message_access(item) or not exists(select 1 from public.kr_messages where id=item and chat_id=cid_value) then raise exception 'Недоступно' using errcode='42501';end if;
 insert into public.kr_chat_pins values(cid_value,item) on conflict(cid) do update set mid=excluded.mid;
 perform public.kr_chat_notify(cid_value);
end $$;
commit;
