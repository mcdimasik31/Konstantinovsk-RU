begin;
-- 001_accounts.sql must already be applied. Existing profiles are preserved.
alter table public.kr_profiles
 add column if not exists status text not null default '' check (char_length(status)<=100),
 add column if not exists visibility text not null default 'members' check (visibility in ('members','friends','private')),
 add column if not exists discoverable boolean not null default false,
 add column if not exists avatar boolean not null default false,
 add column if not exists cover boolean not null default false,
 add column if not exists verified boolean not null default false;
grant insert(status,visibility,discoverable,avatar,cover) on public.kr_profiles to authenticated;
grant update(status,visibility,discoverable,avatar,cover) on public.kr_profiles to authenticated;
-- Keep direct profile access owner-only. Never grant verified or role writes.
create table if not exists public.kr_follows (
 follower uuid references public.kr_profiles(id) on delete cascade,
 target uuid references public.kr_profiles(id) on delete cascade,
 created_at timestamptz not null default now(), primary key(follower,target),check(follower<>target)
);
create index if not exists kr_follows_target_idx on public.kr_follows(target);
create table if not exists public.kr_friendships (
 lo uuid references public.kr_profiles(id) on delete cascade,
 hi uuid references public.kr_profiles(id) on delete cascade,
 requester uuid not null, accepted boolean not null default false,
 created_at timestamptz not null default now(),primary key(lo,hi),check(lo<hi),check(requester in(lo,hi))
);
create index if not exists kr_friendships_hi_idx on public.kr_friendships(hi);
create table if not exists public.kr_blocks (
 blocker uuid references public.kr_profiles(id) on delete cascade,
 target uuid references public.kr_profiles(id) on delete cascade,
 created_at timestamptz not null default now(),primary key(blocker,target),check(blocker<>target)
);
create index if not exists kr_blocks_target_idx on public.kr_blocks(target);
create table if not exists public.kr_verification (
 user_id uuid primary key references public.kr_profiles(id) on delete cascade,
 reason text not null check(char_length(btrim(reason)) between 10 and 500),
 state text not null default 'pending' check(state in('pending','approved','rejected')),
 updated_at timestamptz not null default now(),
 reviewer uuid references auth.users(id) on delete set null
);
alter table public.kr_follows enable row level security;
alter table public.kr_friendships enable row level security;
alter table public.kr_blocks enable row level security;
alter table public.kr_verification enable row level security;
revoke all on public.kr_follows,public.kr_friendships,public.kr_blocks,public.kr_verification from public,anon,authenticated;
-- All relationship operations use explicitly granted RPCs, never direct writes.
create or replace function public.kr_can_view(target_id uuid)
returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.kr_profiles p where p.id=target_id and auth.uid() is not null and
 (p.id=auth.uid() or (
 not exists(select 1 from public.kr_blocks b where (b.blocker=auth.uid() and b.target=p.id) or (b.blocker=p.id and b.target=auth.uid()))
 and (p.visibility='members' or (p.visibility='friends' and exists(select 1 from public.kr_friendships f where f.lo=least(auth.uid(),p.id) and f.hi=greatest(auth.uid(),p.id) and f.accepted))))))
$$;
create or replace function public.kr_social_action(target_id uuid, operation text)
returns void language plpgsql security definer set search_path='' as $$
declare me uuid:=auth.uid(); a uuid; b uuid; allowed boolean; f public.kr_friendships%rowtype;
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
 select exists(select 1 from public.kr_profiles p where p.id=target_id and p.discoverable and p.visibility<>'private') into allowed;
 if not allowed and not coalesce(f.accepted,false) then raise exception 'Профиль недоступен'; end if;
 if operation='follow' then insert into public.kr_follows(follower,target) values(me,target_id) on conflict do nothing;
 elsif operation='request_friend' then insert into public.kr_friendships(lo,hi,requester) values(a,b,me) on conflict do nothing;
 else raise exception 'Неизвестное действие'; end if;
end $$;
create or replace function public.kr_people(section text, query text default '', page_offset integer default 0)
returns table(id uuid,display_name text,username text,bio text,status text,avatar boolean,cover boolean,verified boolean,full_profile boolean,following boolean,friend_state text,blocked boolean)
language sql stable security definer set search_path='' as $$
 select p.id,p.display_name,p.username,
 case when v.visible then p.bio else '' end,case when v.visible then p.status else '' end,
 v.visible and p.avatar,v.visible and p.cover,p.verified,v.visible,
 exists(select 1 from public.kr_follows x where x.follower=auth.uid() and x.target=p.id),
 case when f.accepted then 'friend' when f.requester=auth.uid() then 'outgoing' when f.requester=p.id then 'incoming' else 'none' end,
 exists(select 1 from public.kr_blocks x where x.blocker=auth.uid() and x.target=p.id)
 from public.kr_profiles p
 left join public.kr_friendships f on f.lo=least(auth.uid(),p.id) and f.hi=greatest(auth.uid(),p.id)
 cross join lateral (select public.kr_can_view(p.id) as visible) v
 where auth.uid() is not null and p.id<>auth.uid() and
 (case when section='blocked' then exists(select 1 from public.kr_blocks x where x.blocker=auth.uid() and x.target=p.id)
 else not exists(select 1 from public.kr_blocks x where (x.blocker=auth.uid() and x.target=p.id) or (x.blocker=p.id and x.target=auth.uid())) and
 case section
 when 'search' then p.discoverable and p.visibility<>'private' and char_length(btrim(query)) between 2 and 70 and char_length(ltrim(btrim(query),'@'))>=2 and
 (strpos(lower(p.display_name),lower(btrim(query)))>0 or strpos(p.username,lower(ltrim(btrim(query),'@')))>0)
 when 'friends' then coalesce(f.accepted,false)
 when 'incoming' then f.requester=p.id and not f.accepted
 when 'outgoing' then f.requester=auth.uid() and not f.accepted
 when 'followers' then exists(select 1 from public.kr_follows x where x.follower=p.id and x.target=auth.uid())
 when 'following' then exists(select 1 from public.kr_follows x where x.follower=auth.uid() and x.target=p.id)
 else false end end)
 order by p.display_name,p.id limit 30 offset greatest(0,least(coalesce(page_offset,0),3000))
$$;
create or replace function public.kr_profile_stats()
returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object(
 'friends',(select count(*) from public.kr_friendships where accepted and auth.uid() in(lo,hi)),
 'followers',(select count(*) from public.kr_follows where target=auth.uid()),
 'following',(select count(*) from public.kr_follows where follower=auth.uid()),
 'incoming',(select count(*) from public.kr_friendships where not accepted and auth.uid() in(lo,hi) and requester<>auth.uid()),
 'verification',coalesce((select state from public.kr_verification where user_id=auth.uid()),'none'),
 'can_review',exists(select 1 from public.kr_roles where user_id=auth.uid() and role in('admin','super_admin')))
$$;
create or replace function public.kr_request_verification(description text)
returns void language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null or not exists(select 1 from public.kr_profiles where id=auth.uid() and not verified) then raise exception 'Профиль недоступен или уже подтверждён'; end if;
 if description is null or char_length(btrim(description)) not between 10 and 500 then raise exception 'Укажите описание'; end if;
 insert into public.kr_verification(user_id,reason) values(auth.uid(),btrim(description))
 on conflict(user_id) do update set reason=excluded.reason,state='pending',updated_at=now(),reviewer=null where kr_verification.state='rejected' and kr_verification.updated_at<now()-interval '1 day';
 if not found then raise exception 'Заявка уже существует или повторная подача пока недоступна'; end if;
end $$;
create or replace function public.kr_verification_queue()
returns table(id uuid,display_name text,username text,reason text) language sql stable security definer set search_path='' as $$
 select p.id,p.display_name,p.username,v.reason from public.kr_verification v join public.kr_profiles p on p.id=v.user_id
 where v.state='pending' and p.id<>auth.uid() and exists(select 1 from public.kr_roles where user_id=auth.uid() and role in('admin','super_admin'))
 order by v.updated_at limit 50
$$;
create or replace function public.kr_review_verification(target_id uuid, approve boolean)
returns void language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null or target_id=auth.uid() or approve is null or not exists(select 1 from public.kr_roles where user_id=auth.uid() and role in('admin','super_admin')) then raise exception 'Недостаточно прав'; end if;
 update public.kr_verification set state=case when approve then 'approved' else 'rejected' end,reviewer=auth.uid(),updated_at=now() where user_id=target_id and state='pending';
 if not found then raise exception 'Заявка не найдена'; end if;
 update public.kr_profiles set verified=approve where id=target_id;
end $$;
-- Only authenticated viewers can access these RPCs.
revoke all on function public.kr_can_view(uuid),public.kr_social_action(uuid,text),public.kr_people(text,text,integer),public.kr_profile_stats(),public.kr_request_verification(text),public.kr_verification_queue(),public.kr_review_verification(uuid,boolean) from public,anon,authenticated;
grant execute on function public.kr_can_view(uuid),public.kr_social_action(uuid,text),public.kr_people(text,text,integer),public.kr_profile_stats(),public.kr_request_verification(text),public.kr_verification_queue(),public.kr_review_verification(uuid,boolean) to authenticated;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('kr-profile-media','kr-profile-media',false,5242880,array['image/jpeg'])
on conflict(id) do update set public=false,file_size_limit=5242880,allowed_mime_types=array['image/jpeg'];
create or replace function public.kr_media_read(object_name text)
returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.kr_profiles p where object_name in(p.id::text||'/avatar.jpg',p.id::text||'/cover.jpg')
 and (p.id=auth.uid() or (public.kr_can_view(p.id) and ((p.avatar and object_name=p.id::text||'/avatar.jpg') or (p.cover and object_name=p.id::text||'/cover.jpg')))))
$$;
revoke all on function public.kr_media_read(text) from public,anon,authenticated;
grant execute on function public.kr_media_read(text) to authenticated;
drop policy if exists kr_media_select on storage.objects;
create policy kr_media_select on storage.objects for select to authenticated using(bucket_id='kr-profile-media' and public.kr_media_read(name));
drop policy if exists kr_media_insert on storage.objects;
create policy kr_media_insert on storage.objects for insert to authenticated with check(bucket_id='kr-profile-media' and name in(auth.uid()::text||'/avatar.jpg',auth.uid()::text||'/cover.jpg'));
drop policy if exists kr_media_update on storage.objects;
create policy kr_media_update on storage.objects for update to authenticated using(bucket_id='kr-profile-media' and name in(auth.uid()::text||'/avatar.jpg',auth.uid()::text||'/cover.jpg')) with check(bucket_id='kr-profile-media' and name in(auth.uid()::text||'/avatar.jpg',auth.uid()::text||'/cover.jpg'));
drop policy if exists kr_media_delete on storage.objects;
create policy kr_media_delete on storage.objects for delete to authenticated using(bucket_id='kr-profile-media' and name in(auth.uid()::text||'/avatar.jpg',auth.uid()::text||'/cover.jpg'));
commit;
