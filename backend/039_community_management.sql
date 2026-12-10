begin;
create table if not exists public.kr_c_restrictions(
 cid uuid references public.kr_communities on delete cascade,user_id uuid references public.kr_profiles on delete cascade,
 until_at timestamptz not null,reason text not null check(char_length(reason) between 5 and 500),primary key(cid,user_id)
);
create table if not exists public.kr_c_invites(
 token uuid primary key default gen_random_uuid(),cid uuid not null references public.kr_communities on delete cascade,
 creator uuid references public.kr_profiles on delete set null,expires_at timestamptz not null,max_uses integer not null check(max_uses between 1 and 100),
 uses integer not null default 0,revoked boolean not null default false,created_at timestamptz not null default now()
);
create table if not exists public.kr_c_audit(
 id bigint generated always as identity primary key,cid uuid not null references public.kr_communities on delete cascade,
 actor uuid references public.kr_profiles on delete set null,target uuid,action text not null,created_at timestamptz not null default clock_timestamp()
);
create index if not exists kr_c_audit_order on public.kr_c_audit(cid,id desc);
alter table public.kr_c_restrictions enable row level security;
alter table public.kr_c_invites enable row level security;
alter table public.kr_c_audit enable row level security;
revoke all on public.kr_c_restrictions,public.kr_c_invites,public.kr_c_audit from public,anon,authenticated;
create or replace function public.kr_c_restricted(cid_value uuid)
returns boolean language sql stable security definer set search_path='' as $$
 select coalesce(public.kr_c_role(cid_value)='member' and exists(select 1 from public.kr_c_restrictions r where r.cid=cid_value and r.user_id=public.kr_active_uid() and r.until_at>now()),false)
$$;
create or replace function public.kr_c_restriction_set(cid_value uuid,target_id uuid,seconds_value integer,reason_value text)
returns void language plpgsql security definer set search_path='' as $$
declare me uuid:=public.kr_active_uid();
begin
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(cid_value::text||':community',0));
 if coalesce(public.kr_c_role(cid_value),'') not in('owner','admin','moderator') or target_id=me or seconds_value is null or seconds_value not in(0,3600,86400,604800) or not exists(select 1 from public.kr_community_members where community_id=cid_value and user_id=target_id and role='member' and state='active') then raise exception 'Недостаточно прав' using errcode='42501';end if;
 if seconds_value=0 then delete from public.kr_c_restrictions where cid=cid_value and user_id=target_id;
 else
 if reason_value is null or char_length(btrim(reason_value)) not between 5 and 500 then raise exception 'Укажите причину';end if;
 insert into public.kr_c_restrictions(cid,user_id,until_at,reason) values(cid_value,target_id,clock_timestamp()+make_interval(secs=>seconds_value),btrim(reason_value)) on conflict(cid,user_id) do update set until_at=excluded.until_at,reason=excluded.reason;
 end if;
 insert into public.kr_c_audit(cid,actor,target,action) values(cid_value,me,target_id,case when seconds_value=0 then 'restriction_removed' else 'restriction_set' end);
end $$;
create or replace function public.kr_c_restrictions_get(cid_value uuid)
returns table(user_id uuid,until_at timestamptz,reason text)
language sql stable security definer set search_path='' as $$
 select r.user_id,r.until_at,r.reason from public.kr_c_restrictions r where r.cid=cid_value and r.until_at>now() and public.kr_c_role(cid_value) is not null and (r.user_id=public.kr_active_uid() or public.kr_c_role(cid_value) in('owner','admin','moderator')) order by r.until_at limit 200
$$;
create or replace function public.kr_c_post(cid uuid,content text,official boolean default false)
returns uuid language plpgsql security definer set search_path='' as $$
declare actor text; pid uuid; category text;
begin
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(cid::text||':community',0));
 actor:=public.kr_c_role(cid);
 select kind into category from public.kr_communities where id=cid;
 if actor is null or public.kr_c_restricted(cid) or official is null or ((category<>'group' or official or exists(select 1 from public.kr_communities where id=cid and staff_posts_only)) and actor not in('owner','admin','moderator')) then raise exception 'Недостаточно прав';end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(public.kr_active_uid()::text||':community_post',0));
 if (select count(*) from public.kr_community_posts where author=public.kr_active_uid() and created_at>now()-interval '1 minute')>=8 then raise exception 'Слишком много публикаций';end if;
 insert into public.kr_community_posts(community_id,author,body,as_community) values(cid,public.kr_active_uid(),btrim(content),official) returning id into pid;return pid;
end $$;
create or replace function public.kr_c_comment(item uuid,content text)
returns void language plpgsql security definer set search_path='' as $$
declare me uuid:=public.kr_active_uid();
begin
 if not public.kr_c_discussion_access(item) or not exists(select 1 from public.kr_community_posts p where p.id=item and public.kr_c_role(p.community_id) is not null and not public.kr_c_restricted(p.community_id) and exists(select 1 from public.kr_communities c where c.id=p.community_id and c.comments_enabled)) then raise exception 'Вступите в сообщество' using errcode='42501';end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(me::text||':c_comment',0));
 if (select count(*) from public.kr_c_comments where author=me and created_at>now()-interval '1 minute')>=12 then raise exception 'Слишком много комментариев';end if;
 insert into public.kr_c_comments(pid,author,body) values(item,me,btrim(content));
end $$;
create or replace function public.kr_c_can_publish(cid uuid,official boolean)
returns boolean language sql stable security definer set search_path='' as $$
 select coalesce(public.kr_c_role(cid) is not null and not public.kr_c_restricted(cid) and exists(select 1 from public.kr_communities c where c.id=cid and (public.kr_c_role(cid) in('owner','admin','moderator') or (c.kind='group' and not c.staff_posts_only and not official))),false)
$$;
create or replace function public.kr_c_poll_vote(item uuid,slot_value integer)
returns void language plpgsql security definer set search_path='' as $$
declare me uuid:=public.kr_active_uid(); locked boolean;
begin
 if not public.kr_c_discussion_access(item) or not exists(select 1 from public.kr_community_posts p where p.id=item and public.kr_c_role(p.community_id) is not null and not public.kr_c_restricted(p.community_id)) then raise exception 'Недоступно' using errcode='42501';end if;
 select closed into locked from public.kr_c_polls where pid=item for update;
 if not found or locked or not exists(select 1 from public.kr_c_poll_options where pid=item and slot=slot_value) then raise exception 'Голосование недоступно';end if;
 insert into public.kr_c_poll_votes(pid,user_id,slot) values(item,me,slot_value) on conflict(pid,user_id) do update set slot=excluded.slot;
end $$;
create or replace function public.kr_c_post_like(pid_value uuid,enabled boolean)
returns void language plpgsql security definer set search_path='' as $$
begin
 if enabled is null or not public.kr_c_discussion_access(pid_value) or exists(select 1 from public.kr_community_posts p where p.id=pid_value and public.kr_c_restricted(p.community_id)) then raise exception 'Недоступно' using errcode='42501';end if;
 if enabled then insert into public.kr_c_post_likes(pid,user_id) values(pid_value,public.kr_active_uid()) on conflict do nothing;
 else delete from public.kr_c_post_likes where pid=pid_value and user_id=public.kr_active_uid();end if;
end $$;
create or replace function public.kr_c_invite_create(cid_value uuid,hours_value integer,uses_value integer)
returns uuid language plpgsql security definer set search_path='' as $$
declare result uuid;me uuid:=public.kr_active_uid();
begin
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(cid_value::text||':community',0));
 if coalesce(public.kr_c_role(cid_value),'') not in('owner','admin') or hours_value is null or hours_value not in(1,24,168) or uses_value is null or uses_value not in(1,10,100) then raise exception 'Недостаточно прав' using errcode='42501';end if;
 if (select count(*) from public.kr_c_invites where cid=cid_value and not revoked and expires_at>now() and uses<max_uses)>=20 then raise exception 'Лимит активных приглашений';end if;
 insert into public.kr_c_invites(cid,creator,expires_at,max_uses) values(cid_value,me,clock_timestamp()+make_interval(hours=>hours_value),uses_value) returning token into result;
 insert into public.kr_c_audit(cid,actor,action) values(cid_value,me,'invite_created');return result;
end $$;
create or replace function public.kr_c_invites_list(cid_value uuid)
returns table(token uuid,expires_at timestamptz,max_uses integer,uses integer,revoked boolean)
language sql stable security definer set search_path='' as $$
 select i.token,i.expires_at,i.max_uses,i.uses,i.revoked from public.kr_c_invites i where i.cid=cid_value and public.kr_c_role(cid_value) in('owner','admin') order by i.created_at desc limit 40
$$;
create or replace function public.kr_c_invite_revoke(item uuid)
returns void language plpgsql security definer set search_path='' as $$
declare cid_value uuid;
begin
 select cid into cid_value from public.kr_c_invites where token=item;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(cid_value::text||':community',0));
 if coalesce(public.kr_c_role(cid_value),'') not in('owner','admin') then raise exception 'Недостаточно прав' using errcode='42501';end if;
 update public.kr_c_invites set revoked=true where token=item;
 insert into public.kr_c_audit(cid,actor,action) values(cid_value,public.kr_active_uid(),'invite_revoked');
end $$;
create or replace function public.kr_c_invite_preview(item uuid)
returns table(cid uuid,name text,kind text,privacy text)
language sql stable security definer set search_path='' as $$
 select c.id,c.name,c.kind,c.privacy from public.kr_c_invites i join public.kr_communities c on c.id=i.cid where i.token=item and not i.revoked and i.expires_at>now() and i.uses<i.max_uses and public.kr_c_visible(c.id)
$$;
create or replace function public.kr_c_invite_accept(item uuid)
returns uuid language plpgsql security definer set search_path='' as $$
declare i public.kr_c_invites%rowtype;me uuid:=public.kr_active_uid();cid_value uuid;
begin
 select cid into cid_value from public.kr_c_invites where token=item;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(cid_value::text||':community',0));
 select * into i from public.kr_c_invites where token=item for update;
 if not found or i.revoked or i.expires_at<=clock_timestamp() or i.uses>=i.max_uses or not public.kr_c_visible(i.cid) then raise exception 'Приглашение недоступно' using errcode='42501';end if;
 if public.kr_c_role(i.cid) is not null then return i.cid;end if;
 -- Invitation does not bypass approval in a closed community.
 if exists(select 1 from public.kr_community_members where community_id=i.cid and user_id=me) then return i.cid;end if;
 perform public.kr_c_join(i.cid);
 update public.kr_c_invites set uses=uses+1 where token=item;
 insert into public.kr_c_audit(cid,actor,action) values(i.cid,me,'invite_accepted');
 return i.cid;
end $$;
create or replace function public.kr_c_audit_trigger()
returns trigger language plpgsql security definer set search_path='' as $$
declare cid_value uuid; target_value uuid; event_value text; me uuid:=auth.uid();
begin
 if tg_table_name='kr_community_members' then
 if tg_op='DELETE' then cid_value:=old.community_id;target_value:=old.user_id;event_value:='member_removed';
 elsif tg_op='INSERT' then cid_value:=new.community_id;target_value:=new.user_id;event_value:='member_'||new.state;
 elsif old.state is distinct from new.state or old.role is distinct from new.role then cid_value:=new.community_id;target_value:=new.user_id;event_value:='member_'||new.state||'_'||new.role;end if;
 elsif tg_table_name='kr_community_posts' then
 cid_value:=new.community_id;target_value:=new.id;
 if tg_op='INSERT' then event_value:='post_created';
 elsif old.deleted is distinct from new.deleted then event_value:=case when new.deleted then 'post_deleted' else 'post_restored' end;
 elsif old.pinned is distinct from new.pinned then event_value:=case when new.pinned then 'post_pinned' else 'post_unpinned' end;
 elsif old.edited_at is distinct from new.edited_at then event_value:='post_edited';end if;
 elsif tg_table_name='kr_communities' then
 cid_value:=new.id;
 if old.archived is distinct from new.archived then event_value:='community_archive_changed';
 elsif (old.name,old.description,old.privacy,old.rules_text,old.staff_posts_only,old.comments_enabled,old.avatar,old.cover,old.owner) is distinct from (new.name,new.description,new.privacy,new.rules_text,new.staff_posts_only,new.comments_enabled,new.avatar,new.cover,new.owner) then event_value:='community_updated';end if;
 elsif tg_table_name='kr_c_comments' then
 if old.hidden is distinct from new.hidden and new.hidden then select community_id into cid_value from public.kr_community_posts where id=new.pid;target_value:=new.id;event_value:='comment_hidden';end if;
 end if;
 if event_value is not null and exists(select 1 from public.kr_communities where id=cid_value) then
 insert into public.kr_c_audit(cid,actor,target,action) values(cid_value,(select id from public.kr_profiles where id=me),target_value,event_value);
 end if;
 return null;
end $$;
drop trigger if exists kr_c_audit_members on public.kr_community_members;
create trigger kr_c_audit_members after insert or update or delete on public.kr_community_members for each row execute function public.kr_c_audit_trigger();
drop trigger if exists kr_c_audit_posts on public.kr_community_posts;
create trigger kr_c_audit_posts after insert or update on public.kr_community_posts for each row execute function public.kr_c_audit_trigger();
drop trigger if exists kr_c_audit_community on public.kr_communities;
create trigger kr_c_audit_community after update on public.kr_communities for each row execute function public.kr_c_audit_trigger();
drop trigger if exists kr_c_audit_comments on public.kr_c_comments;
create trigger kr_c_audit_comments after update of hidden on public.kr_c_comments for each row execute function public.kr_c_audit_trigger();
create or replace function public.kr_c_audit_list(cid_value uuid,page_offset integer default 0)
returns table(id bigint,actor_name text,action text,target uuid,created_at timestamptz)
language sql stable security definer set search_path='' as $$
 select a.id,coalesce(p.display_name,'Система'),a.action,a.target,a.created_at from public.kr_c_audit a left join public.kr_profiles p on p.id=a.actor where a.cid=cid_value and public.kr_c_role(cid_value) in('owner','admin','moderator') order by a.id desc limit 40 offset greatest(0,least(coalesce(page_offset,0),2000))
$$;
create or replace function public.kr_c_stats(cid_value uuid)
returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('members',(select count(*) from public.kr_community_members where community_id=cid_value and state='active'),'pending',(select count(*) from public.kr_community_members where community_id=cid_value and state='pending'),'posts',(select count(*) from public.kr_community_posts where community_id=cid_value and not deleted),'comments',(select count(*) from public.kr_c_comments r join public.kr_community_posts p on p.id=r.pid where p.community_id=cid_value and not p.deleted and not r.hidden),'views',(select count(*) from public.kr_c_post_views v join public.kr_community_posts p on p.id=v.pid where p.community_id=cid_value and not p.deleted),'likes',(select count(*) from public.kr_c_post_likes r join public.kr_community_posts p on p.id=r.pid where p.community_id=cid_value and not p.deleted),'posts7',(select count(*) from public.kr_community_posts where community_id=cid_value and not deleted and created_at>=now()-interval '7 days'),'polls',(select count(*) from public.kr_c_polls r join public.kr_community_posts p on p.id=r.pid where p.community_id=cid_value and not p.deleted)) where public.kr_c_role(cid_value) in('owner','admin','moderator')
$$;
revoke all on function public.kr_c_restricted(uuid),public.kr_c_restriction_set(uuid,uuid,integer,text),public.kr_c_restrictions_get(uuid),public.kr_c_invite_create(uuid,integer,integer),public.kr_c_invites_list(uuid),public.kr_c_invite_revoke(uuid),public.kr_c_invite_preview(uuid),public.kr_c_invite_accept(uuid),public.kr_c_audit_trigger(),public.kr_c_audit_list(uuid,integer) from public,anon,authenticated;
grant execute on function public.kr_c_restriction_set(uuid,uuid,integer,text),public.kr_c_restrictions_get(uuid),public.kr_c_invite_create(uuid,integer,integer),public.kr_c_invites_list(uuid),public.kr_c_invite_revoke(uuid),public.kr_c_invite_preview(uuid),public.kr_c_invite_accept(uuid),public.kr_c_audit_list(uuid,integer) to authenticated;
commit;
