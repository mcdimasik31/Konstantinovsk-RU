begin;
-- Supabase Auth stores and verifies TOTP; the application never stores the shared secret.
create or replace function public.kr_mfa_required()
returns boolean language sql stable security definer set search_path='' as $$
 select auth.uid() is not null and coalesce(nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'aal','')<>'aal2'
 and exists(select 1 from auth.mfa_factors f where f.user_id=auth.uid() and f.status='verified')
$$;
create or replace function public.kr_is_active()
returns boolean language sql stable security definer set search_path='' as $$
 select auth.uid() is not null and coalesce(public.kr_session_valid(),true) and not public.kr_mfa_required() and not exists(select 1 from public.kr_suspensions s where s.user_id=auth.uid() and (s.expires_at is null or s.expires_at>now()))
$$;
create or replace function public.kr_session_touch(platform_value text,version_value text)
returns boolean language plpgsql security definer set search_path='' as $$
declare me uuid:=auth.uid(); valid boolean:=public.kr_session_valid(); sid uuid;
begin
 if valid is distinct from true then return valid;end if;
 if public.kr_mfa_required() then return null;end if;
 if platform_value is null or platform_value not in('android','ios','web','other') or version_value is null or version_value !~ '^[0-9]{1,5}\.[0-9]{1,5}\.[0-9]{1,5}$' then raise exception 'Недопустимые метаданные' using errcode='22023';end if;
 select s.id into sid from auth.sessions s where s.user_id=me and s.id::text=(nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'session_id') for key share;
 if not found then return false;end if;
 insert into public.kr_session_metadata(session_id,user_id,platform,app_version,last_seen) values(sid,me,platform_value,version_value,clock_timestamp()) on conflict(session_id) do update set platform=excluded.platform,app_version=excluded.app_version,last_seen=excluded.last_seen where kr_session_metadata.user_id=me and (kr_session_metadata.last_seen<now()-interval '1 minute' or kr_session_metadata.app_version<>excluded.app_version);
 insert into public.kr_session_history(session_id,user_id,platform) values(sid,me,platform_value) on conflict do nothing;
 delete from public.kr_session_history where user_id=me and (first_seen<now()-interval '90 days' or session_id in(select h.session_id from public.kr_session_history h where h.user_id=me order by h.first_seen desc,h.session_id offset 100));
 return true;
end $$;
create or replace function public.kr_my_sessions_v2()
returns table(id uuid,created_at timestamptz,updated_at timestamptz,is_current boolean,platform text,app_version text,last_seen timestamptz)
language sql stable security definer set search_path='' as $$
 select s.id,s.created_at,s.updated_at,s.id::text=coalesce(nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'session_id',''),m.platform,m.app_version,m.last_seen
 from auth.sessions s left join public.kr_session_metadata m on m.session_id=s.id and m.user_id=s.user_id
 where s.user_id=auth.uid() and coalesce(public.kr_session_valid(),true) and not public.kr_mfa_required() order by (s.id::text=coalesce(nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'session_id','')) desc,coalesce(m.last_seen,s.updated_at,s.created_at) desc limit 100
$$;
create or replace function public.kr_my_session_history()
returns table(id uuid,platform text,first_seen timestamptz)
language sql stable security definer set search_path='' as $$
 select h.session_id,h.platform,h.first_seen from public.kr_session_history h where h.user_id=auth.uid() and coalesce(public.kr_session_valid(),true) and not public.kr_mfa_required() and h.first_seen>=now()-interval '90 days' order by h.first_seen desc,h.session_id limit 100
$$;
create or replace function public.kr_my_export(section_value text,page_offset integer default 0)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare me uuid:=auth.uid(); off_value integer:=greatest(0,coalesce(page_offset,0)); result jsonb;
begin
 if me is null or public.kr_session_valid() is false or public.kr_mfa_required() then raise exception 'Недоступно' using errcode='42501';end if;
 if section_value='profile' then select jsonb_build_object('id',id,'display_name',display_name,'username',username,'bio',bio,'created_at',created_at,'visibility',visibility) into result from public.kr_profiles where id=me;
 elsif section_value='posts' then select coalesce(jsonb_agg(q),'[]') into result from (select id,body,audience,created_at,published_at from public.kr_posts where author=me and not deleted order by id limit 100 offset off_value) q;
 elsif section_value='messages' then select coalesce(jsonb_agg(q),'[]') into result from (select m.id,m.chat_id,m.body,m.kind,m.sent_at from public.kr_messages m join public.kr_chat_members cm on cm.chat_id=m.chat_id and cm.user_id=me where m.sender=me and not m.deleted and (m.expires_at is null or m.expires_at>now()) and m.sent_at>=cm.joined_at order by m.id limit 100 offset off_value) q;
 elsif section_value='city' then select coalesce(jsonb_agg(q),'[]') into result from (select id,category,title,description,price,address,contact,state,created_at from public.kr_city_entries where author=me and state<>'removed' order by id limit 100 offset off_value) q;
 elsif section_value='comments' then select coalesce(jsonb_agg(q),'[]') into result from (select id,post_id,body,created_at from public.kr_comments where author=me order by id limit 100 offset off_value) q;
 elsif section_value='community_posts' then select coalesce(jsonb_agg(q),'[]') into result from (select id,community_id,body,created_at from public.kr_community_posts where author=me and not deleted order by id limit 100 offset off_value) q;
 else raise exception 'Неизвестный раздел';end if;
 return result;
end $$;
create or replace function public.kr_deletion_request(cancel_value boolean default false)
returns void language plpgsql security definer set search_path='' as $$
begin
 if public.kr_mfa_required() or public.kr_session_valid() is false or auth.uid() is null or public.kr_admin_rank(auth.uid())=3 then raise exception 'Для владельца системы требуется отдельная процедура' using errcode='42501';end if;
 if cancel_value then update public.kr_deletion_requests set state='cancelled' where user_id=auth.uid();
 else insert into public.kr_deletion_requests(user_id) values(auth.uid()) on conflict(user_id) do update set state='pending',requested_at=now();end if;
end $$;
create or replace function public.kr_deletion_status()
returns text language sql stable security definer set search_path='' as $$
 select coalesce((select state from public.kr_deletion_requests where user_id=auth.uid() and public.kr_session_valid() is not false and not public.kr_mfa_required()),'none')
$$;
-- Private alerts, retained with session history. No IP or device fingerprint.
do $$ begin
 if not exists(select 1 from information_schema.columns where table_schema='public' and table_name='kr_session_history' and column_name='reviewed_at') then
 alter table public.kr_session_history add column reviewed_at timestamptz;
 update public.kr_session_history set reviewed_at=now();
 end if;
end $$;
create or replace function public.kr_security_alerts()
returns table(id uuid,platform text,first_seen timestamptz)
language sql stable security definer set search_path='' as $$
 select h.session_id,h.platform,h.first_seen from public.kr_session_history h
 where h.user_id=auth.uid() and public.kr_session_valid() is not false and not public.kr_mfa_required()
 and h.reviewed_at is null and h.first_seen>=now()-interval '90 days'
 and h.session_id::text<>coalesce(nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'session_id','') order by h.first_seen desc limit 100
$$;
create or replace function public.kr_security_review(items uuid[])
returns void language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null or public.kr_session_valid() is false or public.kr_mfa_required() or items is null or cardinality(items)>100 then raise exception 'Недоступно' using errcode='42501';end if;
 update public.kr_session_history set reviewed_at=now() where user_id=auth.uid() and session_id=any(items) and reviewed_at is null;
end $$;
-- Bound successful invitation creation and voluntary community joins across all communities.
create table if not exists public.kr_security_limits(user_id uuid references auth.users on delete cascade,kind text,window_at timestamptz,count_value integer not null,primary key(user_id,kind,window_at));
alter table public.kr_security_limits enable row level security;
revoke all on public.kr_security_limits from public,anon,authenticated;
create or replace function public.kr_community_rate_guard()
returns trigger language plpgsql security definer set search_path='' as $$
declare me uuid:=auth.uid(); k text; cap integer; window_value timestamptz; n integer;
begin
 if me is null then return new;end if;
 if tg_table_name='kr_c_invites' then
 if new.creator is distinct from me then return new;end if;
 k:='invite';cap:=10;window_value:=date_trunc('hour',clock_timestamp());
 else
 if new.user_id is distinct from me or new.role<>'member' then return new;end if;
 k:='join';cap:=10;window_value:=date_trunc('minute',clock_timestamp());
 end if;
 if not public.kr_is_active() then raise exception 'Недоступно' using errcode='42501';end if;
 insert into public.kr_security_limits(user_id,kind,window_at,count_value) values(me,k,window_value,1)
 on conflict(user_id,kind,window_at) do update set count_value=kr_security_limits.count_value+1 returning count_value into n;
 if n>cap then raise exception 'Слишком много действий. Повторите позже.' using errcode='P0001';end if;
 delete from public.kr_security_limits where user_id=me and window_at<now()-interval '1 day';
 return new;
end $$;
drop trigger if exists kr_security_invite_guard on public.kr_c_invites;
create trigger kr_security_invite_guard after insert on public.kr_c_invites for each row execute function public.kr_community_rate_guard();
drop trigger if exists kr_security_join_guard on public.kr_community_members;
create trigger kr_security_join_guard after insert on public.kr_community_members for each row execute function public.kr_community_rate_guard();
revoke all on function public.kr_mfa_required(),public.kr_security_alerts(),public.kr_security_review(uuid[]),public.kr_community_rate_guard() from public,anon,authenticated;
grant execute on function public.kr_mfa_required(),public.kr_security_alerts(),public.kr_security_review(uuid[]) to authenticated;
-- Friend request policy is separate from profile visibility and enforced for older clients too.
create table if not exists public.kr_friend_request_settings(user_id uuid primary key references public.kr_profiles on delete cascade,accept_requests boolean not null default true);
alter table public.kr_friend_request_settings enable row level security;
revoke all on public.kr_friend_request_settings from public,anon,authenticated;
create or replace function public.kr_friend_requests_get()
returns boolean language sql stable security definer set search_path='' as $$
 select coalesce((select s.accept_requests from public.kr_friend_request_settings s where s.user_id=public.kr_active_uid()),true)
$$;
create or replace function public.kr_friend_requests_set(enabled boolean)
returns void language plpgsql security definer set search_path='' as $$
declare me uuid:=public.kr_active_uid();
begin
 if me is null or enabled is null then raise exception 'Недоступно' using errcode='42501';end if;
 insert into public.kr_friend_request_settings(user_id,accept_requests) values(me,enabled) on conflict(user_id) do update set accept_requests=excluded.accept_requests;
end $$;
create or replace function public.kr_friend_request_guard()
returns trigger language plpgsql security definer set search_path='' as $$
declare recipient uuid;
begin
 if new.accepted or new.requester is null then return new;end if;
 recipient:=case when new.requester=new.lo then new.hi else new.lo end;
 if exists(select 1 from public.kr_friend_request_settings s where s.user_id=recipient and not s.accept_requests) then raise exception 'Пользователь не принимает новые заявки' using errcode='P0001';end if;
 return new;
end $$;
drop trigger if exists kr_friend_request_privacy on public.kr_friendships;
create trigger kr_friend_request_privacy after insert on public.kr_friendships for each row execute function public.kr_friend_request_guard();
create or replace function public.kr_blocked_search(query_text text default '',page_offset integer default 0)
returns table(id uuid,display_name text,username text,bio text,status text,avatar boolean,cover boolean,verified boolean,full_profile boolean,following boolean,friend_state text,blocked boolean)
language sql stable security definer set search_path='' as $$
 select p.id,p.display_name,p.username,''::text,''::text,false,false,p.verified,false,false,'none'::text,true
 from public.kr_blocks b join public.kr_profiles p on p.id=b.target
 where b.blocker=public.kr_active_uid() and char_length(btrim(query_text))<=70 and (btrim(query_text)='' or (char_length(ltrim(btrim(query_text),'@'))>=2 and (strpos(lower(p.display_name),lower(btrim(query_text)))>0 or strpos(lower(p.username),lower(ltrim(btrim(query_text),'@')))>0)))
 order by p.display_name,p.id limit 30 offset greatest(0,least(coalesce(page_offset,0),3000))
$$;
revoke all on function public.kr_friend_requests_get(),public.kr_friend_requests_set(boolean),public.kr_friend_request_guard(),public.kr_blocked_search(text,integer) from public,anon,authenticated;
grant execute on function public.kr_friend_requests_get(),public.kr_friend_requests_set(boolean),public.kr_blocked_search(text,integer) to authenticated;
commit;
