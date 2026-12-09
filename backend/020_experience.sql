begin;
-- Keep existing rows, permissions and private audiences intact.
alter table public.kr_profiles drop constraint if exists kr_profiles_bio_check;
alter table public.kr_profiles add constraint kr_profiles_bio_check check(char_length(bio)<=500);
alter table public.kr_profiles add column if not exists identity_changed_at timestamptz;
create or replace function public.kr_profile_identity_guard()
returns trigger language plpgsql set search_path='' as $$
begin
 if new.display_name is distinct from old.display_name or new.username is distinct from old.username then
  if old.identity_changed_at is not null and old.identity_changed_at>now()-interval '7 days' then
   raise exception 'Имя и @адрес можно менять раз в 7 дней' using errcode='P0001';
  end if;
  new.identity_changed_at:=now();
 else new.identity_changed_at:=old.identity_changed_at;
 end if;
 return new;
end $$;
revoke all on function public.kr_profile_identity_guard() from public,anon,authenticated;
drop trigger if exists kr_profile_identity_guard on public.kr_profiles;
create trigger kr_profile_identity_guard before update on public.kr_profiles for each row execute function public.kr_profile_identity_guard();
alter table public.kr_communities drop constraint if exists kr_communities_description_check;
alter table public.kr_communities add constraint kr_communities_description_check check(char_length(description)<=1000);
alter table public.kr_chat_design drop constraint if exists kr_chat_design_description_check;
alter table public.kr_chat_design add constraint kr_chat_design_description_check check(char_length(description)<=1000);
create or replace function public.kr_chat_design_save(cid uuid,title_value text,description_value text,rules_value text,handle_value text)
returns void language plpgsql security definer set search_path='' as $$
declare h text:=nullif(lower(ltrim(btrim(handle_value),'@')),'');
begin
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(cid::text||':chat-design',0));
 if not public.kr_chat_design_manage(cid) then raise exception 'Недостаточно прав' using errcode='42501';end if;
 if title_value is null or char_length(btrim(title_value)) not between 2 and 70 or description_value is null or char_length(description_value)>1000 or rules_value is null or char_length(rules_value)>1000 or (h is not null and h !~ '^[a-z0-9_]{3,30}$') then raise exception 'Проверьте поля';end if;
 update public.kr_chats set title=btrim(title_value) where id=cid;
 insert into public.kr_chat_design(chat_id,description,rules,handle) values(cid,btrim(description_value),btrim(rules_value),h)
 on conflict(chat_id) do update set description=excluded.description,rules=excluded.rules,handle=excluded.handle,revision=kr_chat_design.revision+1;
 exception when unique_violation then raise exception 'Этот @адрес чата уже занят' using errcode='23505';
end $$;

-- Photo banners: a pending row is not visible until its object has been uploaded.
alter table public.kr_ad_banners add column if not exists photo boolean not null default false;
alter table public.kr_ad_banners add column if not exists published boolean not null default true;
alter table public.kr_ad_banners drop constraint if exists kr_ad_banners_title_check;
alter table public.kr_ad_banners drop constraint if exists kr_ad_banners_body_check;
alter table public.kr_ad_banners drop constraint if exists kr_ad_banners_content_check;
alter table public.kr_ad_banners add constraint kr_ad_banners_title_check check(char_length(btrim(title))<=90);
alter table public.kr_ad_banners add constraint kr_ad_banners_body_check check(char_length(btrim(body))<=200);
alter table public.kr_ad_banners add constraint kr_ad_banners_content_check check(photo or (char_length(btrim(title))>=3 and char_length(btrim(body))>=3));
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values('kr-banner-media','kr-banner-media',false,5242880,array['image/jpeg']) on conflict(id) do nothing;
create or replace function public.kr_banner_media_access(object_name text,writing boolean)
returns boolean language sql stable security definer set search_path='' as $$
 select public.kr_active_uid() is not null and exists(select 1 from public.kr_ad_banners b where object_name=b.id::text||'/photo.jpg' and b.photo and (public.kr_admin_rank(public.kr_active_uid())>=2 or (not writing and b.published)))
$$;
revoke all on function public.kr_banner_media_access(text,boolean) from public,anon,authenticated;
grant execute on function public.kr_banner_media_access(text,boolean) to authenticated;
drop policy if exists kr_banner_photo_read on storage.objects;
create policy kr_banner_photo_read on storage.objects for select to authenticated using(bucket_id='kr-banner-media' and public.kr_banner_media_access(name,false));
drop policy if exists kr_banner_photo_insert on storage.objects;
create policy kr_banner_photo_insert on storage.objects for insert to authenticated with check(bucket_id='kr-banner-media' and public.kr_banner_media_access(name,true));
drop policy if exists kr_banner_photo_delete on storage.objects;
create policy kr_banner_photo_delete on storage.objects for delete to authenticated using(bucket_id='kr-banner-media' and public.kr_banner_media_access(name,true));
create or replace function public.kr_banner_list()
returns table(id uuid,title text,body text) language sql stable security definer set search_path='' as $$
 select b.id,b.title,b.body from public.kr_ad_banners b where public.kr_active_uid() is not null and b.published order by b.created_at desc,b.id limit 10
$$;
create or replace function public.kr_banner_list_v2()
returns table(id uuid,title text,body text,photo boolean,published boolean) language sql stable security definer set search_path='' as $$
 select b.id,b.title,b.body,b.photo,b.published from public.kr_ad_banners b where public.kr_active_uid() is not null and (b.published or public.kr_admin_rank(public.kr_active_uid())>=2) order by b.created_at desc,b.id limit 10
$$;
create or replace function public.kr_banner_photo_prepare(title_value text,body_value text)
returns uuid language plpgsql security definer set search_path='' as $$
declare item uuid;
begin
 perform public.kr_admin_require(2);
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('kr:banner',0));
 if (select count(*) from public.kr_ad_banners)>=10 then raise exception 'Не более 10 баннеров';end if;
 insert into public.kr_ad_banners(title,body,author,photo,published) values(btrim(coalesce(title_value,'')),btrim(coalesce(body_value,'')),public.kr_active_uid(),true,false) returning id into item;
 return item;
end $$;
create or replace function public.kr_banner_photo_publish(item uuid)
returns void language plpgsql security definer set search_path='' as $$
begin
 perform public.kr_admin_require(2);
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('kr:banner',0));
 if not exists(select 1 from storage.objects where bucket_id='kr-banner-media' and name=item::text||'/photo.jpg') then raise exception 'Фото не загружено';end if;
 update public.kr_ad_banners set published=true where id=item and photo and not published;
 if found then perform public.kr_admin_log('banner_add',item::text,'Добавлен фотобаннер');end if;
end $$;
revoke all on function public.kr_banner_list_v2(),public.kr_banner_photo_prepare(text,text),public.kr_banner_photo_publish(uuid) from public,anon,authenticated;
grant execute on function public.kr_banner_list_v2(),public.kr_banner_photo_prepare(text,text),public.kr_banner_photo_publish(uuid) to authenticated;
-- Safe group creation: send invitations rather than enrolling friends without consent.
create or replace function public.kr_chat_create_with_friends(title_text text,people uuid[])
returns uuid language plpgsql security definer set search_path='' as $$
declare cid uuid; person uuid;
begin
 if people is null or cardinality(people) not between 1 and 49 then raise exception 'Выберите от 1 до 49 друзей';end if;
 if exists(select 1 from unnest(people) as t(id) where id is null or id=public.kr_active_uid() or not public.kr_chat_friends(public.kr_active_uid(),id) or public.kr_chat_blocked(public.kr_active_uid(),id)) then raise exception 'Приглашение недоступно';end if;
 cid:=public.kr_chat_create(title_text);
 for person in select distinct id from unnest(people) as t(id) loop
 perform public.kr_chat_invite(cid,person);
 end loop;
 return cid;
end $$;
create or replace function public.kr_chat_transfer_owner(cid uuid,target_id uuid)
returns void language plpgsql security definer set search_path='' as $$
begin
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(cid::text,0));
 if public.kr_is_city_chat(cid) or not exists(select 1 from public.kr_chats c where c.id=cid and c.kind='group' and c.owner=public.kr_active_uid()) or target_id=public.kr_active_uid() or not exists(select 1 from public.kr_chat_members m where m.chat_id=cid and m.user_id=target_id) or public.kr_chat_blocked(public.kr_active_uid(),target_id) then raise exception 'Передача недоступна' using errcode='42501';end if;
 update public.kr_chats set owner=target_id where id=cid;
 perform public.kr_chat_notify(cid);
end $$;
revoke all on function public.kr_chat_create_with_friends(text,uuid[]),public.kr_chat_transfer_owner(uuid,uuid) from public,anon,authenticated;
grant execute on function public.kr_chat_create_with_friends(text,uuid[]),public.kr_chat_transfer_owner(uuid,uuid) to authenticated;
-- Direct profile is only available to participants; preserve profile visibility and blocks.
create or replace function public.kr_chat_peer_profile(cid uuid)
returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('id',p.id,'display_name',p.display_name,'username',p.username,'bio',case when public.kr_can_view(p.id) then p.bio else '' end,'status',case when public.kr_can_view(p.id) then p.status else '' end,'avatar',public.kr_can_view(p.id) and p.avatar,'cover',public.kr_can_view(p.id) and p.cover,'full_profile',public.kr_can_view(p.id),'verified',p.verified)
 from public.kr_chats c join public.kr_profiles p on p.id=case when c.direct_lo=public.kr_active_uid() then c.direct_hi else c.direct_lo end
 where c.id=cid and c.kind='direct' and public.kr_chat_access(cid)
$$;
revoke all on function public.kr_chat_peer_profile(uuid) from public,anon,authenticated;
grant execute on function public.kr_chat_peer_profile(uuid) to authenticated;
-- A new mention in the official chat generates a personal message notification,
-- but ordinary messages in the official chat still do not fan out.
create or replace function public.kr_notice_message_trigger()
returns trigger language plpgsql security definer set search_path='' as $$
declare recipient_id uuid;
begin
 if new.sent_at is null or new.deleted then return new;end if;
 if tg_op='UPDATE' then if old.sent_at is not null then return new;end if;end if;
 for recipient_id in select m.user_id from public.kr_chat_members m join public.kr_profiles p on p.id=m.user_id where m.chat_id=new.chat_id and m.user_id<>new.sender and (not public.kr_is_city_chat(new.chat_id) or new.body ~* ('(^|[^a-zA-Z0-9_])@'||p.username||'([^a-zA-Z0-9_]|$)')) order by m.user_id loop
 perform public.kr_notice_emit(recipient_id,new.sender,'message',new.chat_id,new.id);
 end loop;return new;
end $$;

create or replace function public.kr_chat_mention_search(cid uuid,query text default '')
returns table(id uuid,display_name text,username text)
language sql stable security definer set search_path='' as $$
 select p.id,p.display_name,p.username from public.kr_chat_members m join public.kr_profiles p on p.id=m.user_id
 where m.chat_id=cid and public.kr_chat_access(cid) and p.id<>public.kr_active_uid() and not public.kr_chat_blocked(public.kr_active_uid(),p.id)
 and char_length(coalesce(query,''))<=24 and strpos(p.username,lower(coalesce(query,'')))=1
 order by p.username,p.id limit 12
$$;
revoke all on function public.kr_chat_mention_search(uuid,text) from public,anon,authenticated;
grant execute on function public.kr_chat_mention_search(uuid,text) to authenticated;

commit;
