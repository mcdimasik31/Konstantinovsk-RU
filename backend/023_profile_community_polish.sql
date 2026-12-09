begin;
-- Explicit opt-in to a visible minimal card. Existing private profiles stay private.
alter table public.kr_profiles add column if not exists closed_card boolean not null default false;
create or replace function public.kr_profile_privacy_set(mode_value text)
returns void language plpgsql security definer set search_path='' as $$
begin
 if public.kr_active_uid() is null or mode_value is null or mode_value not in ('open','closed') then raise exception 'Недоступно' using errcode='42501';end if;
 update public.kr_profiles set visibility=case when mode_value='open' then 'members' else 'private' end,closed_card=mode_value='closed' where id=public.kr_active_uid();
end $$;
create or replace function public.kr_public_profile(target_id uuid)
returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('id',p.id,'display_name',p.display_name,'username',p.username,
 'bio',case when v.allowed then p.bio else '' end,'status',case when v.allowed then p.status else '' end,
 'avatar',(v.allowed or p.closed_card) and p.avatar,'cover',(v.allowed or p.closed_card) and p.cover,'full_profile',v.allowed,'verified',p.verified,
 'following',exists(select 1 from public.kr_follows x where x.follower=public.kr_active_uid() and x.target=p.id),
 'friend_state',case when f.accepted then 'friend' when f.requester=public.kr_active_uid() then 'outgoing' when f.requester=p.id then 'incoming' else 'none' end,
 'friends',case when v.allowed then (select count(*) from public.kr_friendships x where x.accepted and p.id in(x.lo,x.hi)) else null end,
 'followers',case when v.allowed then (select count(*) from public.kr_follows x where x.target=p.id) else null end,
 'following_count',case when v.allowed then (select count(*) from public.kr_follows x where x.follower=p.id) else null end)
 from public.kr_profiles p left join public.kr_friendships f on f.lo=least(public.kr_active_uid(),p.id) and f.hi=greatest(public.kr_active_uid(),p.id)
 cross join lateral (select public.kr_can_view(p.id) as allowed) v
 where p.id=target_id and public.kr_active_uid() is not null and p.id<>public.kr_active_uid()
 and not public.kr_chat_blocked(public.kr_active_uid(),p.id)
 and (v.allowed or p.closed_card or (p.discoverable and p.visibility<>'private') or f.lo is not null or exists(select 1 from public.kr_chats c where c.kind='direct' and ((c.direct_lo=public.kr_active_uid() and c.direct_hi=p.id) or (c.direct_hi=public.kr_active_uid() and c.direct_lo=p.id)) and public.kr_chat_access(c.id)))
$$;
create or replace function public.kr_media_read(object_name text)
returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.kr_profiles p where object_name in(p.id::text||'/avatar.jpg',p.id::text||'/cover.jpg')
 and (p.id=public.kr_active_uid() or ((public.kr_can_view(p.id) or (p.closed_card and public.kr_active_uid() is not null and not public.kr_chat_blocked(public.kr_active_uid(),p.id))) and ((p.avatar and object_name=p.id::text||'/avatar.jpg') or (p.cover and object_name=p.id::text||'/cover.jpg')))))
$$;
create or replace function public.kr_social_action(target_id uuid, operation text)
returns void language plpgsql security definer set search_path='' as $$
declare me uuid:=public.kr_active_uid(); a uuid; b uuid; allowed boolean; f public.kr_friendships%rowtype;
begin
 if me is null or target_id is null or target_id=me or not exists(select 1 from public.kr_profiles where id=me) then raise exception 'Недопустимое действие'; end if;
 a:=least(me,target_id); b:=greatest(me,target_id);
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(a::text||':'||b::text,0));
 if operation='unblock' then delete from public.kr_blocks where blocker=me and target=target_id; return; end if;
 if operation='block' then
  if not exists(select 1 from public.kr_profiles where id=target_id) then raise exception 'Профиль недоступен'; end if;
  insert into public.kr_blocks(blocker,target) values(me,target_id) on conflict do nothing;
  delete from public.kr_follows where (follower=me and target=target_id) or (follower=target_id and target=me);
  delete from public.kr_friendships where lo=a and hi=b; return;
 end if;
 if operation='unfollow' then delete from public.kr_follows where follower=me and target=target_id; return; end if;
 if operation='remove_friend' then delete from public.kr_friendships where lo=a and hi=b; return; end if;
 if exists(select 1 from public.kr_blocks where (blocker=me and target=target_id) or (blocker=target_id and target=me)) then raise exception 'Профиль недоступен'; end if;
 select * into f from public.kr_friendships where lo=a and hi=b;
 if operation='accept_friend' then
  update public.kr_friendships set accepted=true where lo=a and hi=b and requester=target_id and not accepted;
  if not found then raise exception 'Входящая заявка не найдена'; end if;
  return;
 end if;
 select exists(select 1 from public.kr_profiles p where p.id=target_id and ((p.discoverable and p.visibility<>'private') or p.closed_card)) into allowed;
 if not allowed and not coalesce(f.accepted,false) then raise exception 'Профиль недоступен'; end if;
 if operation='follow' then insert into public.kr_follows(follower,target) values(me,target_id) on conflict do nothing;
 elsif operation='request_friend' then insert into public.kr_friendships(lo,hi,requester) values(a,b,me) on conflict do nothing;
 else raise exception 'Неизвестное действие'; end if;
end $$;
create or replace function public.kr_profile_connections(target_id uuid,section_value text,page_offset integer default 0)
returns table(id uuid,display_name text,username text,avatar boolean)
language sql stable security definer set search_path='' as $$
 select p.id,p.display_name,p.username,p.avatar and (public.kr_can_view(p.id) or p.closed_card)
 from public.kr_profiles p where public.kr_can_view(target_id) and public.kr_active_uid() is not null
 and not public.kr_chat_blocked(public.kr_active_uid(),p.id)
 and (public.kr_can_view(p.id) or p.closed_card or (p.discoverable and p.visibility<>'private'))
 and case section_value when 'friends' then exists(select 1 from public.kr_friendships f where f.lo=least(target_id,p.id) and f.hi=greatest(target_id,p.id) and f.accepted)
 when 'followers' then exists(select 1 from public.kr_follows f where f.target=target_id and f.follower=p.id)
 when 'following' then exists(select 1 from public.kr_follows f where f.follower=target_id and f.target=p.id) else false end
 order by lower(p.display_name),p.id limit 30 offset greatest(0,least(coalesce(page_offset,0),3000))
$$;
revoke all on function public.kr_profile_privacy_set(text),public.kr_profile_connections(uuid,text,integer) from public,anon,authenticated;
grant execute on function public.kr_profile_privacy_set(text),public.kr_profile_connections(uuid,text,integer) to authenticated;
-- Generated IDs reserve a separate namespace and remain unique after concurrent creation.
alter table public.kr_communities drop constraint if exists kr_communities_slug_check;
alter table public.kr_communities add constraint kr_communities_slug_check check(slug ~ '^[a-z0-9_]{3,30}$' or slug ~ '^ksp-[0-9]{1,10}$');
create sequence if not exists public.kr_community_number maxvalue 9999999999;
revoke all on sequence public.kr_community_number from public,anon,authenticated;
create or replace function public.kr_c_create_auto(title_text text,about text,category text,scope text)
returns uuid language plpgsql security definer set search_path='' as $$
declare cid uuid; me uuid:=public.kr_active_uid(); handle text;
begin
 if me is null or not exists(select 1 from public.kr_profiles where id=me) then raise exception 'Создайте профиль';end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(me::text||':community',0));
 if (select count(*) from public.kr_communities where owner=me)>=20 then raise exception 'Лимит сообществ';end if;
 loop
 handle:='ksp-'||nextval('public.kr_community_number'::regclass)::text;
 insert into public.kr_communities(owner,name,slug,description,kind,privacy) values(me,btrim(title_text),handle,btrim(about),category,scope) on conflict(slug) do nothing returning id into cid;
 exit when cid is not null;
 end loop;
 insert into public.kr_community_members(community_id,user_id,role,state) values(cid,me,'owner','active');return cid;
end $$;
create table if not exists public.kr_community_kick_log(id uuid primary key default gen_random_uuid(),community_id uuid not null references public.kr_communities on delete cascade,actor uuid references public.kr_profiles on delete set null,target_id uuid references public.kr_profiles on delete set null,reason text not null check(char_length(btrim(reason)) between 5 and 500),created_at timestamptz not null default now());
alter table public.kr_community_kick_log enable row level security;
revoke all on public.kr_community_kick_log from public,anon,authenticated;
create or replace function public.kr_c_kick(cid uuid,target_id uuid,reason_text text)
returns void language plpgsql security definer set search_path='' as $$
begin
 if reason_text is null or char_length(btrim(reason_text)) not between 5 and 500 then raise exception 'Причина от 5 до 500 символов';end if;
 perform public.kr_c_manage(cid,target_id,'ban');
 insert into public.kr_community_kick_log(community_id,actor,target_id,reason) values(cid,public.kr_active_uid(),target_id,btrim(reason_text));
end $$;
create or replace function public.kr_entity_review(entity_kind text,item uuid,decision text,reason_text text default '')
returns void language plpgsql security definer set search_path='' as $$
declare me uuid:=public.kr_active_uid(); owner uuid;
begin
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('kr:admin:roles',0));
 perform public.kr_admin_require(1);
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('kr:entity:'||entity_kind||':'||item::text,0));
 owner:=public.kr_entity_owner(entity_kind,item);
 if owner is null or (owner=me and public.kr_admin_rank(me)<2) then raise exception 'Нельзя рассматривать собственную заявку' using errcode='42501';end if;
 if decision is null or decision not in('approved','rejected','revoked') or reason_text is null or char_length(reason_text)>500 or (decision<>'approved' and char_length(btrim(reason_text))<5) then raise exception 'Укажите причину от 5 до 500 символов';end if;
 update public.kr_entity_verification set state=decision,reviewer=me,review_reason=btrim(reason_text),updated_at=now()
 where kind=entity_kind and target_id=item and owner_id=owner and ((state='pending' and decision in('approved','rejected')) or (state='approved' and decision='revoked'));
 if not found then raise exception 'Заявка недоступна';end if;
 perform public.kr_admin_log('entity_'||decision,entity_kind||':'||item::text,btrim(reason_text));
end $$;
create or replace function public.kr_admin_community_handle(cid uuid,handle_value text)
returns void language plpgsql security definer set search_path='' as $$
declare handle text:=lower(btrim(handle_value)); owner_id uuid;
begin
 perform public.kr_admin_require(2);
 if handle is null or handle !~ '^[a-z0-9_]{3,30}$' or not public.kr_entity_verified('community',cid) then raise exception 'Требуется верификация и допустимый @адрес';end if;
 select owner into owner_id from public.kr_communities where id=cid;
 if not coalesce(public.kr_staff_can_manage(public.kr_admin_rank(public.kr_active_uid()),owner_id),false) then raise exception 'Недостаточно прав' using errcode='42501';end if;
 update public.kr_communities set slug=handle where id=cid;
 perform public.kr_admin_log('community_handle',cid::text,handle);
end $$;
revoke all on function public.kr_c_create_auto(text,text,text,text),public.kr_c_kick(uuid,uuid,text),public.kr_admin_community_handle(uuid,text) from public,anon,authenticated;
grant execute on function public.kr_c_create_auto(text,text,text,text),public.kr_c_kick(uuid,uuid,text),public.kr_admin_community_handle(uuid,text) to authenticated;
commit;
