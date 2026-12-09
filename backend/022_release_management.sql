begin;
-- Same profile card for friends and direct chats, with privacy-aware counters.
create or replace function public.kr_public_profile(target_id uuid)
returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('id',p.id,'display_name',p.display_name,'username',p.username,
 'bio',case when v.allowed then p.bio else '' end,'status',case when v.allowed then p.status else '' end,
 'avatar',v.allowed and p.avatar,'cover',v.allowed and p.cover,'full_profile',v.allowed,'verified',p.verified,
 'following',exists(select 1 from public.kr_follows x where x.follower=public.kr_active_uid() and x.target=p.id),
 'friend_state',case when f.accepted then 'friend' when f.requester=public.kr_active_uid() then 'outgoing' when f.requester=p.id then 'incoming' else 'none' end,
 'friends',case when v.allowed then (select count(*) from public.kr_friendships x where x.accepted and p.id in(x.lo,x.hi)) else null end,
 'followers',case when v.allowed then (select count(*) from public.kr_follows x where x.target=p.id) else null end,
 'following_count',case when v.allowed then (select count(*) from public.kr_follows x where x.follower=p.id) else null end)
 from public.kr_profiles p left join public.kr_friendships f on f.lo=least(public.kr_active_uid(),p.id) and f.hi=greatest(public.kr_active_uid(),p.id)
 cross join lateral (select public.kr_can_view(p.id) as allowed) v
 where p.id=target_id and public.kr_active_uid() is not null and p.id<>public.kr_active_uid()
 and not public.kr_chat_blocked(public.kr_active_uid(),p.id)
 and (v.allowed or (p.discoverable and p.visibility<>'private') or f.lo is not null or exists(select 1 from public.kr_chats c where c.kind='direct' and ((c.direct_lo=public.kr_active_uid() and c.direct_hi=p.id) or (c.direct_hi=public.kr_active_uid() and c.direct_lo=p.id)) and public.kr_chat_access(c.id)))
$$;
revoke all on function public.kr_public_profile(uuid) from public,anon,authenticated;
grant execute on function public.kr_public_profile(uuid) to authenticated;
-- Distinguish archived communities from deleted (recoverable) records.
alter table public.kr_communities add column if not exists deleted_at timestamptz;
create or replace function public.kr_c_delete(cid uuid)
returns void language plpgsql security definer set search_path='' as $$
begin
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(cid::text||':community',0));
 if public.kr_c_role(cid) is distinct from 'owner' then raise exception 'Недостаточно прав' using errcode='42501';end if;
 update public.kr_communities set archived=true,deleted_at=now() where id=cid;
end $$;
create or replace function public.kr_admin_communities(state_value text default 'all',query text default '',page_offset integer default 0)
returns table(id uuid,name text,slug text,kind text,privacy text,state text,owner_id uuid,created_at timestamptz,can_manage boolean)
language plpgsql stable security definer set search_path='' as $$
declare rank_value integer:=public.kr_admin_require(2);
begin
 return query select c.id,c.name,c.slug,c.kind,c.privacy,case when c.deleted_at is not null then 'deleted' when c.archived then 'archived' else 'active' end,c.owner,c.created_at,
 coalesce(public.kr_staff_can_manage(rank_value,c.owner),false)
 from public.kr_communities c
 where char_length(coalesce(query,''))<=100 and (coalesce(btrim(query),'')='' or strpos(lower(c.name||' '||c.slug),lower(btrim(query)))>0)
 and (state_value='all' or state_value=case when c.deleted_at is not null then 'deleted' when c.archived then 'archived' else 'active' end)
 order by c.created_at desc,c.id limit 30 offset greatest(0,least(coalesce(page_offset,0),3000));
end $$;
create or replace function public.kr_admin_community_state(cid uuid,operation text,reason_text text)
returns void language plpgsql security definer set search_path='' as $$
declare rank_value integer:=public.kr_admin_require(2); target uuid;
begin
 if operation is null or operation not in('restore','archive','delete') or reason_text is null or char_length(btrim(reason_text)) not between 5 and 500 then raise exception 'Укажите действие и причину';end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(cid::text||':community',0));
 select c.owner into target from public.kr_communities c where c.id=cid for update;
 if not found or not coalesce(public.kr_staff_can_manage(rank_value,target),false) then raise exception 'Недостаточно прав' using errcode='42501';end if;
 update public.kr_communities set archived=operation<>'restore',deleted_at=case when operation='delete' then coalesce(deleted_at,now()) else null end where id=cid;
 perform public.kr_admin_log('community_'||operation,cid::text,btrim(reason_text));
end $$;
revoke all on function public.kr_c_delete(uuid),public.kr_admin_communities(text,text,integer),public.kr_admin_community_state(uuid,text,text) from public,anon,authenticated;
grant execute on function public.kr_c_delete(uuid),public.kr_admin_communities(text,text,integer),public.kr_admin_community_state(uuid,text,text) to authenticated;
commit;
