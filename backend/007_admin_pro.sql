begin;
create table if not exists public.kr_suspensions(
 user_id uuid primary key references auth.users(id) on delete cascade,
 reason text not null check(char_length(btrim(reason)) between 5 and 500),
 expires_at timestamptz, created_at timestamptz not null default now(), actor uuid references auth.users(id) on delete set null
);
create table if not exists public.kr_admin_audit(
 id bigint generated always as identity primary key, actor uuid references auth.users(id) on delete set null,
 action text not null, target text not null, reason text not null default '', created_at timestamptz not null default now()
);
create table if not exists public.kr_admin_resolved(
 kind text not null check(kind in('post','city')), target_id uuid not null, reporter uuid not null, outcome text not null check(outcome in('dismiss','hide')), primary key(kind,target_id,reporter)
);
create table if not exists public.kr_system_announcements(
 id uuid primary key default gen_random_uuid(), title text not null check(char_length(btrim(title)) between 3 and 100),
 body text not null check(char_length(btrim(body)) between 3 and 2000), active boolean not null default true,
 created_at timestamptz not null default now(),author uuid references auth.users(id) on delete set null
);
alter table public.kr_suspensions enable row level security;
alter table public.kr_admin_audit enable row level security;
alter table public.kr_admin_resolved enable row level security;
alter table public.kr_system_announcements enable row level security;
revoke all on public.kr_suspensions,public.kr_admin_audit,public.kr_admin_resolved,public.kr_system_announcements from public,anon,authenticated;
create or replace function public.kr_is_active()
returns boolean language sql stable security definer set search_path='' as $$
 select auth.uid() is not null and not exists(select 1 from public.kr_suspensions s where s.user_id=auth.uid() and (s.expires_at is null or s.expires_at>now()))
$$;
create or replace function public.kr_active_uid()
returns uuid language plpgsql stable security definer set search_path='' as $$
begin
 if auth.uid() is not null and not public.kr_is_active() then raise exception 'Аккаунт ограничен' using errcode='42501';end if;
 return auth.uid();
end $$;
revoke all on function public.kr_is_active(),public.kr_active_uid() from public,anon,authenticated;
grant execute on function public.kr_is_active() to authenticated;
-- Restrictive policies are combined with existing owner and media policies.
drop policy if exists kr_active_profile on public.kr_profiles;
create policy kr_active_profile on public.kr_profiles as restrictive for all to authenticated using(public.kr_is_active()) with check(public.kr_is_active());
drop policy if exists kr_active_signal on public.kr_chat_signal;
create policy kr_active_signal on public.kr_chat_signal as restrictive for select to authenticated using(public.kr_is_active());
drop policy if exists kr_active_storage on storage.objects;
create policy kr_active_storage on storage.objects as restrictive for all to authenticated using(bucket_id not in('kr-profile-media','kr-post-media','kr-chat-media','kr-community-media','kr-city-media') or public.kr_is_active()) with check(bucket_id not in('kr-profile-media','kr-post-media','kr-chat-media','kr-community-media','kr-city-media') or public.kr_is_active());
create or replace function public.kr_can_view(target_id uuid)
returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.kr_profiles p where p.id=target_id and public.kr_active_uid() is not null and
 (p.id=public.kr_active_uid() or (
 not exists(select 1 from public.kr_blocks b where (b.blocker=public.kr_active_uid() and b.target=p.id) or (b.blocker=p.id and b.target=public.kr_active_uid()))
 and (p.visibility='members' or (p.visibility='friends' and exists(select 1 from public.kr_friendships f where f.lo=least(public.kr_active_uid(),p.id) and f.hi=greatest(public.kr_active_uid(),p.id) and f.accepted))))))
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
 exists(select 1 from public.kr_follows x where x.follower=public.kr_active_uid() and x.target=p.id),
 case when f.accepted then 'friend' when f.requester=public.kr_active_uid() then 'outgoing' when f.requester=p.id then 'incoming' else 'none' end,
 exists(select 1 from public.kr_blocks x where x.blocker=public.kr_active_uid() and x.target=p.id)
 from public.kr_profiles p
 left join public.kr_friendships f on f.lo=least(public.kr_active_uid(),p.id) and f.hi=greatest(public.kr_active_uid(),p.id)
 cross join lateral (select public.kr_can_view(p.id) as visible) v
 where public.kr_active_uid() is not null and p.id<>public.kr_active_uid() and
 (case when section='blocked' then exists(select 1 from public.kr_blocks x where x.blocker=public.kr_active_uid() and x.target=p.id)
 else not exists(select 1 from public.kr_blocks x where (x.blocker=public.kr_active_uid() and x.target=p.id) or (x.blocker=p.id and x.target=public.kr_active_uid())) and
 case section
 when 'search' then p.discoverable and p.visibility<>'private' and char_length(btrim(query)) between 2 and 70 and char_length(ltrim(btrim(query),'@'))>=2 and
 (strpos(lower(p.display_name),lower(btrim(query)))>0 or strpos(p.username,lower(ltrim(btrim(query),'@')))>0)
 when 'friends' then coalesce(f.accepted,false)
 when 'incoming' then f.requester=p.id and not f.accepted
 when 'outgoing' then f.requester=public.kr_active_uid() and not f.accepted
 when 'followers' then exists(select 1 from public.kr_follows x where x.follower=p.id and x.target=public.kr_active_uid())
 when 'following' then exists(select 1 from public.kr_follows x where x.follower=public.kr_active_uid() and x.target=p.id)
 else false end end)
 order by p.display_name,p.id limit 30 offset greatest(0,least(coalesce(page_offset,0),3000))
$$;

create or replace function public.kr_profile_stats()
returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object(
 'friends',(select count(*) from public.kr_friendships where accepted and public.kr_active_uid() in(lo,hi)),
 'followers',(select count(*) from public.kr_follows where target=public.kr_active_uid()),
 'following',(select count(*) from public.kr_follows where follower=public.kr_active_uid()),
 'incoming',(select count(*) from public.kr_friendships where not accepted and public.kr_active_uid() in(lo,hi) and requester<>public.kr_active_uid()),
 'verification',coalesce((select state from public.kr_verification where user_id=public.kr_active_uid()),'none'),
 'can_review',exists(select 1 from public.kr_roles where user_id=public.kr_active_uid() and role in('admin','super_admin')))
$$;

create or replace function public.kr_request_verification(description text)
returns void language plpgsql security definer set search_path='' as $$
begin
 if public.kr_active_uid() is null or not exists(select 1 from public.kr_profiles where id=public.kr_active_uid() and not verified) then raise exception 'Профиль недоступен или уже подтверждён'; end if;
 if description is null or char_length(btrim(description)) not between 10 and 500 then raise exception 'Укажите описание'; end if;
 insert into public.kr_verification(user_id,reason) values(public.kr_active_uid(),btrim(description))
 on conflict(user_id) do update set reason=excluded.reason,state='pending',updated_at=now(),reviewer=null where kr_verification.state='rejected' and kr_verification.updated_at<now()-interval '1 day';
 if not found then raise exception 'Заявка уже существует или повторная подача пока недоступна'; end if;
end $$;

create or replace function public.kr_verification_queue()
returns table(id uuid,display_name text,username text,reason text) language sql stable security definer set search_path='' as $$
 select p.id,p.display_name,p.username,v.reason from public.kr_verification v join public.kr_profiles p on p.id=v.user_id
 where v.state='pending' and p.id<>public.kr_active_uid() and exists(select 1 from public.kr_roles where user_id=public.kr_active_uid() and role in('admin','super_admin'))
 order by v.updated_at limit 50
$$;

create or replace function public.kr_review_verification(target_id uuid, approve boolean)
returns void language plpgsql security definer set search_path='' as $$
begin
 if public.kr_active_uid() is null or target_id=public.kr_active_uid() or approve is null or not exists(select 1 from public.kr_roles where user_id=public.kr_active_uid() and role in('admin','super_admin')) then raise exception 'Недостаточно прав'; end if;
 update public.kr_verification set state=case when approve then 'approved' else 'rejected' end,reviewer=public.kr_active_uid(),updated_at=now() where user_id=target_id and state='pending';
 if not found then raise exception 'Заявка не найдена'; end if;
 update public.kr_profiles set verified=approve where id=target_id;
end $$;

create or replace function public.kr_media_read(object_name text)
returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.kr_profiles p where object_name in(p.id::text||'/avatar.jpg',p.id::text||'/cover.jpg')
 and (p.id=public.kr_active_uid() or (public.kr_can_view(p.id) and ((p.avatar and object_name=p.id::text||'/avatar.jpg') or (p.cover and object_name=p.id::text||'/cover.jpg')))))
$$;

create or replace function public.kr_post_base_visible(owner_id uuid,scope text)
returns boolean language sql stable security definer set search_path='' as $$
 select public.kr_active_uid() is not null and exists(select 1 from public.kr_profiles where id=public.kr_active_uid()) and
 (owner_id=public.kr_active_uid() or (public.kr_can_view(owner_id) and (scope='members' or (scope='friends' and exists(select 1 from public.kr_friendships f where f.lo=least(public.kr_active_uid(),owner_id) and f.hi=greatest(public.kr_active_uid(),owner_id) and f.accepted)))))
$$;

create or replace function public.kr_post_create(content text,scope text,kind text,options text[],source_id uuid default null)
returns uuid language plpgsql security definer set search_path='' as $$
declare me uuid:=public.kr_active_uid(); pid uuid; opt text; normalized text[]:='{}';
begin
 if me is null or not exists(select 1 from public.kr_profiles where id=me) then raise exception 'Создайте профиль';end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(me::text||':post',0));
 if (select count(*) from public.kr_posts where author=me and created_at>now()-interval '1 minute')>=8 then raise exception 'Слишком много публикаций';end if;
 if content is null or char_length(content)>3000 or scope is null or scope not in('members','friends','private') or kind is null or kind not in('none','image','video') then raise exception 'Неверные параметры';end if;
 if coalesce(cardinality(options),0) not in(0,2,3,4,5) then raise exception 'Опрос: от двух до пяти вариантов';end if;
 foreach opt in array coalesce(options,'{}') loop
  if opt is null or char_length(btrim(opt)) not between 1 and 100 or lower(btrim(opt))=any(normalized) then raise exception 'Неверные варианты опроса';end if;
  normalized:=array_append(normalized,lower(btrim(opt)));
 end loop;
 if source_id is not null then
  if not public.kr_post_visible(source_id) or not exists(select 1 from public.kr_posts where id=source_id and original is null and audience='members') or kind<>'none' or cardinality(normalized)>0 then raise exception 'Репост недоступен';end if;
 elsif btrim(content)='' and kind='none' and cardinality(normalized)=0 then raise exception 'Пустая публикация';end if;
 insert into public.kr_posts(author,body,audience,media,poll,original,published_at)
 values(me,btrim(content),scope,kind,coalesce(options,'{}'),source_id,case when kind='none' then now() else null end) returning id into pid;
 return pid;
end $$;

create or replace function public.kr_post_publish(pid uuid)
returns void language plpgsql security definer set search_path='' as $$
declare p public.kr_posts%rowtype;
begin
 select * into p from public.kr_posts where id=pid and author=public.kr_active_uid() and not deleted for update;
 if not found then raise exception 'Публикация недоступна';end if;
 if p.media<>'none' and not exists(select 1 from storage.objects where bucket_id='kr-post-media' and name=public.kr_post_media_path(p.author,p.id,p.media)) then raise exception 'Медиа не загружено';end if;
 update public.kr_posts set published_at=coalesce(published_at,now()) where id=pid;
end $$;

create or replace function public.kr_post_edit(pid uuid,content text,scope text)
returns void language plpgsql security definer set search_path='' as $$
begin
 if content is null or char_length(content)>3000 or scope is null or scope not in('members','friends','private') then raise exception 'Неверные параметры';end if;
 update public.kr_posts set body=btrim(content),audience=scope,edited_at=now() where id=pid and author=public.kr_active_uid() and not deleted and published_at is not null and (btrim(content)<>'' or media<>'none' or cardinality(poll)>0 or original is not null);
 if not found then raise exception 'Публикация недоступна';end if;
end $$;

create or replace function public.kr_post_delete(pid uuid)
returns void language plpgsql security definer set search_path='' as $$
begin
 update public.kr_posts set deleted=true where id=pid and (author=public.kr_active_uid());
 if not found then raise exception 'Публикация недоступна';end if;
end $$;

create or replace function public.kr_post_action(pid uuid,operation text,value text default '')
returns void language plpgsql security definer set search_path='' as $$
declare me uuid:=public.kr_active_uid(); n integer;
begin
 if not public.kr_post_visible(pid) then raise exception 'Публикация недоступна';end if;
 if operation='react' and value in('like','love','fire') then
 insert into public.kr_post_reactions values(pid,me,value) on conflict(post_id,user_id) do update set kind=excluded.kind;
 elsif operation='unreact' then delete from public.kr_post_reactions where post_id=pid and user_id=me;
 elsif operation='save' then insert into public.kr_post_saves values(pid,me) on conflict do nothing;
 elsif operation='unsave' then delete from public.kr_post_saves where post_id=pid and user_id=me;
 elsif operation='vote' then
 if value is null or value !~ '^[1-5]$' then raise exception 'Неверный голос';end if;
 n:=value::integer;
 if n>(select cardinality(poll) from public.kr_posts where id=pid) then raise exception 'Неверный голос';end if;
 insert into public.kr_post_votes values(pid,me,n) on conflict(post_id,user_id) do update set choice=excluded.choice;
 elsif operation='comment' then
 if value is null or char_length(btrim(value)) not between 1 and 500 then raise exception 'Неверный комментарий';end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(me::text||':comment',0));
 if (select count(*) from public.kr_comments where author=me and created_at>now()-interval '1 minute')>=12 then raise exception 'Слишком много комментариев';end if;
 insert into public.kr_comments(post_id,author,body) values(pid,me,btrim(value));
 elsif operation='report' then
 if value is null or char_length(btrim(value)) not between 5 and 500 then raise exception 'Укажите причину';end if;
 insert into public.kr_post_reports(post_id,reporter,reason) values(pid,me,btrim(value)) on conflict do nothing;
 else raise exception 'Неизвестное действие';end if;
end $$;

create or replace function public.kr_feed(section text default 'all',query text default '',page_offset integer default 0)
returns table(id uuid,author_id uuid,author_name text,username text,verified boolean,body text,audience text,media text,media_key text,poll text[],original_id uuid,original_body text,original_author text,published_at timestamptz,edited boolean,reactions bigint,comments bigint,my_reaction text,saved boolean,my_vote integer,votes bigint[])
language sql stable security definer set search_path='' as $$
 select p.id,p.author,a.display_name,a.username,a.verified,p.body,p.audience,p.media,
 case when p.media<>'none' then public.kr_post_media_path(p.author,p.id,p.media) else '' end,p.poll,p.original,o.body,oa.display_name,p.published_at,p.edited_at is not null,
 (select count(*) from public.kr_post_reactions r where r.post_id=p.id and not exists(select 1 from public.kr_blocks b where (b.blocker=public.kr_active_uid() and b.target=r.user_id) or (b.blocker=r.user_id and b.target=public.kr_active_uid()))),
 (select count(*) from public.kr_comments c where c.post_id=p.id and not exists(select 1 from public.kr_blocks b where (b.blocker=public.kr_active_uid() and b.target=c.author) or (b.blocker=c.author and b.target=public.kr_active_uid()))),
 (select r.kind from public.kr_post_reactions r where r.post_id=p.id and r.user_id=public.kr_active_uid()),
 exists(select 1 from public.kr_post_saves s where s.post_id=p.id and s.user_id=public.kr_active_uid()),
 (select v.choice from public.kr_post_votes v where v.post_id=p.id and v.user_id=public.kr_active_uid()),
 array(select (select count(*) from public.kr_post_votes v where v.post_id=p.id and v.choice=i and not exists(select 1 from public.kr_blocks b where (b.blocker=public.kr_active_uid() and b.target=v.user_id) or (b.blocker=v.user_id and b.target=public.kr_active_uid()))) from generate_series(1,cardinality(p.poll)) i)
 from public.kr_posts p join public.kr_profiles a on a.id=p.author left join public.kr_posts o on o.id=p.original left join public.kr_profiles oa on oa.id=o.author
 where public.kr_post_visible(p.id) and char_length(coalesce(query,''))<=100 and (coalesce(btrim(query),'')='' or strpos(lower(p.body||' '||a.display_name||' '||a.username||' '||coalesce(o.body,'')),lower(btrim(query)))>0)
 and case section when 'all' then true when 'mine' then p.author=public.kr_active_uid() when 'saved' then exists(select 1 from public.kr_post_saves s where s.post_id=p.id and s.user_id=public.kr_active_uid()) when 'following' then exists(select 1 from public.kr_follows f where f.follower=public.kr_active_uid() and f.target=p.author) else false end
 order by p.published_at desc,p.id desc limit 20 offset greatest(0,least(coalesce(page_offset,0),2000))
$$;

create or replace function public.kr_post_comments(pid uuid,page_offset integer default 0)
returns table(id uuid,author_id uuid,author_name text,body text,created_at timestamptz)
language sql stable security definer set search_path='' as $$
 select c.id,c.author,a.display_name,c.body,c.created_at from public.kr_comments c join public.kr_profiles a on a.id=c.author
 where c.post_id=pid and public.kr_post_visible(pid) and not exists(select 1 from public.kr_blocks b where (b.blocker=public.kr_active_uid() and b.target=c.author) or (b.blocker=c.author and b.target=public.kr_active_uid()))
 order by c.created_at desc,c.id desc limit 30 offset greatest(0,least(coalesce(page_offset,0),3000))
$$;

create or replace function public.kr_comment_delete(cid uuid)
returns void language plpgsql security definer set search_path='' as $$
begin
 delete from public.kr_comments c where c.id=cid and (c.author=public.kr_active_uid() or exists(select 1 from public.kr_posts p where p.id=c.post_id and p.author=public.kr_active_uid()) or exists(select 1 from public.kr_roles where user_id=public.kr_active_uid() and role in('moderator','admin','super_admin')));
 if not found then raise exception 'Комментарий недоступен';end if;
end $$;

create or replace function public.kr_post_media_access(object_name text,write_access boolean)
returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.kr_posts p where p.media<>'none' and object_name=public.kr_post_media_path(p.author,p.id,p.media)
 and (case when write_access then p.author=public.kr_active_uid() and not p.deleted and p.published_at is null else p.author=public.kr_active_uid() or public.kr_post_visible(p.id) end))
$$;

create or replace function public.kr_chat_access(cid uuid)
returns boolean language sql stable security definer set search_path='' as $$
 select public.kr_active_uid() is not null and exists(select 1 from public.kr_chat_members m join public.kr_chats c on c.id=m.chat_id
 where m.chat_id=cid and m.user_id=public.kr_active_uid() and (c.kind='group' or (not public.kr_chat_blocked(c.direct_lo,c.direct_hi) and exists(select 1 from public.kr_chat_members other where other.chat_id=cid and other.user_id<>public.kr_active_uid()))))
$$;

create or replace function public.kr_chat_message_access(mid uuid)
returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.kr_messages x join public.kr_chat_members m on m.chat_id=x.chat_id and m.user_id=public.kr_active_uid()
 where x.id=mid and not x.deleted and x.sent_at is not null and x.sent_at>=m.joined_at and public.kr_chat_access(x.chat_id) and not public.kr_chat_blocked(public.kr_active_uid(),x.sender))
$$;

create or replace function public.kr_chat_open(target_id uuid)
returns uuid language plpgsql security definer set search_path='' as $$
declare me uuid:=public.kr_active_uid(); cid uuid; a uuid:=least(me,target_id); b uuid:=greatest(me,target_id);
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
declare me uuid:=public.kr_active_uid(); cid uuid;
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
 if not exists(select 1 from public.kr_chats where id=cid and owner=public.kr_active_uid() and kind='group') or not public.kr_chat_access(cid) or not public.kr_chat_friends(public.kr_active_uid(),target_id) then raise exception 'Приглашение недоступно';end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(cid::text,0));
 if exists(select 1 from public.kr_chat_members where chat_id=cid and user_id=target_id) then return;end if;
 if (select count(*) from public.kr_chat_members where chat_id=cid)+(select count(*) from public.kr_chat_invites where chat_id=cid)>=50 then raise exception 'Лимит участников';end if;
 insert into public.kr_chat_invites(chat_id,user_id,inviter) values(cid,target_id,public.kr_active_uid()) on conflict do nothing;
 insert into public.kr_chat_signal(user_id,version) values(target_id,1) on conflict(user_id) do update set version=kr_chat_signal.version+1;
end $$;

create or replace function public.kr_chat_invitations()
returns table(id uuid,title text,inviter_name text) language sql stable security definer set search_path='' as $$
 select c.id,c.title,p.display_name from public.kr_chat_invites i join public.kr_chats c on c.id=i.chat_id join public.kr_profiles p on p.id=i.inviter
 where i.user_id=public.kr_active_uid() and public.kr_chat_friends(i.user_id,i.inviter) order by i.created_at desc limit 50
$$;

create or replace function public.kr_chat_invitation_answer(cid uuid,accept boolean)
returns void language plpgsql security definer set search_path='' as $$
declare i public.kr_chat_invites%rowtype;
begin
 if public.kr_active_uid() is null or accept is null then raise exception 'Недоступно';end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(cid::text,0));
 select * into i from public.kr_chat_invites where chat_id=cid and user_id=public.kr_active_uid() for update;
 if not found then raise exception 'Приглашение не найдено';end if;
 if accept then
 if not public.kr_chat_friends(public.kr_active_uid(),i.inviter) or not exists(select 1 from public.kr_chat_members where chat_id=cid and user_id=i.inviter) then raise exception 'Приглашение недоступно';end if;
 if (select count(*) from public.kr_chat_members where chat_id=cid)>=50 then raise exception 'Лимит участников';end if;
 insert into public.kr_chat_members(chat_id,user_id) values(cid,public.kr_active_uid()) on conflict do nothing;
 end if;
 delete from public.kr_chat_invites where chat_id=cid and user_id=public.kr_active_uid();perform public.kr_chat_notify(cid);
end $$;

create or replace function public.kr_chat_leave(cid uuid,target_id uuid default null)
returns void language plpgsql security definer set search_path='' as $$
declare me uuid:=public.kr_active_uid(); who uuid:=coalesce(target_id,me); new_owner uuid;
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
 (select count(*) from public.kr_messages x where x.chat_id=c.id and x.seq>m.last_read and x.sender<>public.kr_active_uid() and public.kr_chat_message_access(x.id)),
 coalesce(last.body,''),coalesce(last.kind,''),last.sent_at,
 (select count(*) from public.kr_chat_members z where z.chat_id=c.id)
 from public.kr_chat_members m join public.kr_chats c on c.id=m.chat_id
 left join public.kr_profiles p on p.id=case when c.direct_lo=public.kr_active_uid() then c.direct_hi else c.direct_lo end
 left join lateral(select x.body,x.kind,x.sent_at from public.kr_messages x where x.chat_id=c.id and public.kr_chat_message_access(x.id) order by x.seq desc limit 1) last on true
 where m.user_id=public.kr_active_uid() and public.kr_chat_access(c.id)
 order by coalesce(last.sent_at,c.created_at) desc,c.id limit 100
$$;

create or replace function public.kr_chat_roster(cid uuid)
returns table(id uuid,display_name text,username text,is_owner boolean)
language sql stable security definer set search_path='' as $$
 select p.id,p.display_name,p.username,c.owner=p.id from public.kr_chat_members m join public.kr_chats c on c.id=m.chat_id join public.kr_profiles p on p.id=m.user_id
 where m.chat_id=cid and public.kr_chat_access(cid) and not public.kr_chat_blocked(public.kr_active_uid(),m.user_id) order by m.joined_at limit 50
$$;

create or replace function public.kr_chat_send(cid uuid,content text,media_kind text,reply uuid default null)
returns uuid language plpgsql security definer set search_path='' as $$
declare me uuid:=public.kr_active_uid(); mid uuid;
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
 select * into x from public.kr_messages where id=mid and sender=public.kr_active_uid() and not deleted for update;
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
 update public.kr_messages set body=btrim(content),edited_at=clock_timestamp() where id=mid and sender=public.kr_active_uid() and public.kr_chat_message_access(mid) and (kind<>'text' or btrim(content)<>'') returning chat_id into cid;
 if not found then raise exception 'Сообщение недоступно';end if;perform public.kr_chat_notify(cid);
end $$;

create or replace function public.kr_chat_delete(mid uuid)
returns void language plpgsql security definer set search_path='' as $$
declare cid uuid;
begin
 update public.kr_messages set deleted=true,body='' where id=mid and sender=public.kr_active_uid() returning chat_id into cid;
 if not found then raise exception 'Сообщение недоступно';end if;perform public.kr_chat_notify(cid);
end $$;

create or replace function public.kr_chat_messages(cid uuid,before_seq bigint default null)
returns table(id uuid,seq bigint,sender_id uuid,sender_name text,body text,kind text,media_key text,reply_body text,reply_name text,sent_at timestamptz,edited boolean,read_by bigint)
language sql stable security definer set search_path='' as $$
 select x.id,x.seq,x.sender,p.display_name,x.body,x.kind,case when x.kind<>'text' then public.kr_chat_media_key(x.sender,x.id,x.kind) else '' end,
 case when public.kr_chat_message_access(r.id) then r.body else null end,case when public.kr_chat_message_access(r.id) then rp.display_name else null end,
 x.sent_at,x.edited_at is not null,
 case when x.sender=public.kr_active_uid() then (select count(*) from public.kr_chat_members m where m.chat_id=cid and m.user_id<>public.kr_active_uid() and m.joined_at<=x.sent_at and m.last_read>=x.seq and not public.kr_chat_blocked(public.kr_active_uid(),m.user_id)) else 0 end
 from public.kr_messages x join public.kr_profiles p on p.id=x.sender left join public.kr_messages r on r.id=x.reply_to left join public.kr_profiles rp on rp.id=r.sender
 where x.chat_id=cid and (before_seq is null or x.seq<before_seq) and public.kr_chat_message_access(x.id) order by x.seq desc limit 40
$$;

create or replace function public.kr_chat_read(cid uuid,through_seq bigint)
returns void language plpgsql security definer set search_path='' as $$
begin
 if not public.kr_chat_access(cid) then raise exception 'Чат недоступен';end if;
 update public.kr_chat_members set last_read=greatest(last_read,through_seq) where chat_id=cid and user_id=public.kr_active_uid() and last_read<through_seq and exists(select 1 from public.kr_messages x where x.chat_id=cid and x.seq=through_seq and public.kr_chat_message_access(x.id));
 if found then perform public.kr_chat_notify(cid);end if;
end $$;

create or replace function public.kr_chat_set_typing(cid uuid)
returns void language plpgsql security definer set search_path='' as $$
begin
 if not public.kr_chat_access(cid) then return;end if;
 if exists(select 1 from public.kr_chat_typing where chat_id=cid and user_id=public.kr_active_uid() and until_at>now()+interval '2 seconds') then return;end if;
 insert into public.kr_chat_typing(chat_id,user_id,until_at) values(cid,public.kr_active_uid(),now()+interval '6 seconds') on conflict(chat_id,user_id) do update set until_at=excluded.until_at;
end $$;

create or replace function public.kr_chat_typing_names(cid uuid)
returns table(display_name text) language sql stable security definer set search_path='' as $$
 select p.display_name from public.kr_chat_typing t join public.kr_profiles p on p.id=t.user_id join public.kr_chat_members m on m.chat_id=t.chat_id and m.user_id=t.user_id
 where t.chat_id=cid and t.user_id<>public.kr_active_uid() and t.until_at>now() and public.kr_chat_access(cid) and not public.kr_chat_blocked(public.kr_active_uid(),t.user_id) limit 5
$$;

create or replace function public.kr_chat_media_access(object_name text,writing boolean)
returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.kr_messages x where x.kind<>'text' and object_name=public.kr_chat_media_key(x.sender,x.id,x.kind) and
 case when writing then x.sender=public.kr_active_uid() and not x.deleted and x.sent_at is null and public.kr_chat_access(x.chat_id)
 else public.kr_chat_message_access(x.id) end)
$$;

create or replace function public.kr_c_role(cid uuid)
returns text language sql stable security definer set search_path='' as $$
 select m.role from public.kr_community_members m join public.kr_communities c on c.id=m.community_id where m.community_id=cid and m.user_id=public.kr_active_uid() and m.state='active' and not c.archived
$$;

create or replace function public.kr_c_visible(cid uuid)
returns boolean language sql stable security definer set search_path='' as $$
 select public.kr_active_uid() is not null and exists(select 1 from public.kr_profiles where id=public.kr_active_uid()) and exists(select 1 from public.kr_communities c where c.id=cid and not c.archived and not exists(select 1 from public.kr_community_members m where m.community_id=cid and m.user_id=public.kr_active_uid() and m.state='banned'))
$$;

create or replace function public.kr_c_create(title_text text,handle text,about text,category text,scope text)
returns uuid language plpgsql security definer set search_path='' as $$
declare cid uuid; me uuid:=public.kr_active_uid();
begin
 if me is null or not exists(select 1 from public.kr_profiles where id=me) then raise exception 'Создайте профиль';end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(me::text||':community',0));
 if (select count(*) from public.kr_communities where owner=me)>=20 then raise exception 'Лимит сообществ';end if;
 insert into public.kr_communities(owner,name,slug,description,kind,privacy) values(me,btrim(title_text),lower(btrim(handle)),btrim(about),category,scope) returning id into cid;
 insert into public.kr_community_members(community_id,user_id,role,state) values(cid,me,'owner','active');return cid;
end $$;

create or replace function public.kr_c_catalog(section text default 'all',query text default '',page_offset integer default 0)
returns table(id uuid,name text,slug text,description text,kind text,privacy text,avatar boolean,cover boolean,member_count bigint,my_role text,my_state text,can_read boolean)
language sql stable security definer set search_path='' as $$
 select c.id,c.name,c.slug,c.description,c.kind,c.privacy,c.avatar and public.kr_c_read(c.id),c.cover and public.kr_c_read(c.id),
 (select count(*) from public.kr_community_members x where x.community_id=c.id and x.state='active'),m.role,m.state,public.kr_c_read(c.id)
 from public.kr_communities c left join public.kr_community_members m on m.community_id=c.id and m.user_id=public.kr_active_uid()
 where public.kr_c_visible(c.id) and char_length(coalesce(query,''))<=100 and (coalesce(btrim(query),'')='' or strpos(lower(c.name||' '||c.slug||' '||c.description),lower(btrim(query)))>0)
 and case section when 'all' then true when 'mine' then m.state in('active','pending') when 'managed' then m.state='active' and m.role in('owner','admin','moderator') else false end
 order by c.created_at desc,c.id limit 30 offset greatest(0,least(coalesce(page_offset,0),3000))
$$;

create or replace function public.kr_c_join(cid uuid)
returns void language plpgsql security definer set search_path='' as $$
declare scope text;
begin
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(cid::text||':community',0));
 if not public.kr_c_visible(cid) then raise exception 'Сообщество недоступно';end if;
 select privacy into scope from public.kr_communities where id=cid;
 insert into public.kr_community_members(community_id,user_id,state) values(cid,public.kr_active_uid(),case when scope='open' then 'active' else 'pending' end) on conflict do nothing;
end $$;

create or replace function public.kr_c_leave(cid uuid)
returns void language plpgsql security definer set search_path='' as $$
begin
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(cid::text||':community',0));
 delete from public.kr_community_members where community_id=cid and user_id=public.kr_active_uid() and role<>'owner' and state<>'banned';
 if not found then raise exception 'Владелец должен сначала передать права или архивировать сообщество';end if;
end $$;

create or replace function public.kr_c_manage(cid uuid,target_id uuid,operation text)
returns void language plpgsql security definer set search_path='' as $$
declare me uuid:=public.kr_active_uid(); actor text; target public.kr_community_members%rowtype;
begin
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(cid::text||':community',0));
 actor:=public.kr_c_role(cid);
 if actor is null or actor not in('owner','admin','moderator') or target_id=me then raise exception 'Недостаточно прав';end if;
 select * into target from public.kr_community_members where community_id=cid and user_id=target_id for update;
 if not found or target.role='owner' or (actor<>'owner' and target.role<>'member') then raise exception 'Недостаточно прав';end if;
 if operation='approve' and target.state='pending' then update public.kr_community_members set state='active' where community_id=cid and user_id=target_id;
 elsif operation='reject' and target.state='pending' then delete from public.kr_community_members where community_id=cid and user_id=target_id;
 elsif operation='ban' and target.state='active' then update public.kr_community_members set state='banned',role='member' where community_id=cid and user_id=target_id;
 elsif operation='unban' and target.state='banned' then delete from public.kr_community_members where community_id=cid and user_id=target_id;
 elsif actor='owner' and operation in('admin','moderator','member') and target.state='active' then update public.kr_community_members set role=operation where community_id=cid and user_id=target_id;
 elsif actor='owner' and operation='transfer' and target.state='active' then
 update public.kr_community_members set role='member' where community_id=cid and user_id=me;
 update public.kr_community_members set role='owner' where community_id=cid and user_id=target_id;
 update public.kr_communities set owner=target_id where id=cid;
 else raise exception 'Действие недоступно';end if;
end $$;

create or replace function public.kr_c_members(cid uuid,section text default 'active',page_offset integer default 0)
returns table(id uuid,display_name text,username text,role text,state text)
language sql stable security definer set search_path='' as $$
 select p.id,p.display_name,p.username,m.role,m.state from public.kr_community_members m join public.kr_profiles p on p.id=m.user_id
 where m.community_id=cid and m.state=section and public.kr_c_role(cid) is not null
 and (public.kr_c_role(cid) in('owner','admin','moderator') or (section='active' and not public.kr_chat_blocked(public.kr_active_uid(),m.user_id)))
 order by m.created_at,m.user_id limit 40 offset greatest(0,least(coalesce(page_offset,0),3000))
$$;

create or replace function public.kr_c_post(cid uuid,content text,official boolean default false)
returns uuid language plpgsql security definer set search_path='' as $$
declare actor text; pid uuid; category text;
begin
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(cid::text||':community',0));
 actor:=public.kr_c_role(cid);
 select kind into category from public.kr_communities where id=cid;
 if actor is null or official is null or ((category<>'group' or official) and actor not in('owner','admin','moderator')) then raise exception 'Недостаточно прав';end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(public.kr_active_uid()::text||':community_post',0));
 if (select count(*) from public.kr_community_posts where author=public.kr_active_uid() and created_at>now()-interval '1 minute')>=8 then raise exception 'Слишком много публикаций';end if;
 insert into public.kr_community_posts(community_id,author,body,as_community) values(cid,public.kr_active_uid(),btrim(content),official) returning id into pid;return pid;
end $$;

create or replace function public.kr_c_posts(cid uuid,page_offset integer default 0)
returns table(id uuid,author_id uuid,author_name text,body text,as_community boolean,pinned boolean,created_at timestamptz,edited boolean)
language sql stable security definer set search_path='' as $$
 select p.id,case when p.author=public.kr_active_uid() or public.kr_c_role(cid) in('owner','admin','moderator') or not p.as_community then p.author else null end,
 case when p.as_community then c.name else coalesce(a.display_name,'Удалённый аккаунт') end,p.body,p.as_community,p.pinned,p.created_at,p.edited_at is not null
 from public.kr_community_posts p join public.kr_communities c on c.id=p.community_id left join public.kr_profiles a on a.id=p.author
 where p.community_id=cid and not p.deleted and public.kr_c_read(cid) and (p.as_community or p.author is null or not public.kr_chat_blocked(public.kr_active_uid(),p.author))
 order by p.pinned desc,p.created_at desc,p.id limit 20 offset greatest(0,least(coalesce(page_offset,0),2000))
$$;

create or replace function public.kr_c_post_action(pid uuid,operation text,content text default '')
returns void language plpgsql security definer set search_path='' as $$
declare p public.kr_community_posts%rowtype; actor text;
begin
 select * into p from public.kr_community_posts where id=pid and not deleted;
 if not found then raise exception 'Запись недоступна';end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p.community_id::text||':community',0));
 actor:=public.kr_c_role(p.community_id);
 if actor is null then raise exception 'Недостаточно прав';end if;
 if operation='edit' and p.author=public.kr_active_uid() and (not p.as_community or actor in('owner','admin','moderator')) then update public.kr_community_posts set body=btrim(content),edited_at=now() where id=pid;
 elsif operation='delete' and (p.author=public.kr_active_uid() or actor in('owner','admin','moderator')) then update public.kr_community_posts set deleted=true where id=pid;
 elsif operation in('pin','unpin') and actor in('owner','admin','moderator') then
 if operation='pin' then update public.kr_community_posts set pinned=false where community_id=p.community_id and pinned;end if;
 update public.kr_community_posts set pinned=(operation='pin') where id=pid;
 else raise exception 'Недостаточно прав';end if;
end $$;

create or replace function public.kr_city_visible(eid uuid)
returns boolean language sql stable security definer set search_path='' as $$
 select public.kr_active_uid() is not null and exists(select 1 from public.kr_profiles where id=public.kr_active_uid()) and exists(select 1 from public.kr_city_entries e where e.id=eid and e.state<>'removed' and (e.author=public.kr_active_uid() or (e.state='active' and not public.kr_chat_blocked(public.kr_active_uid(),e.author) and public.kr_can_view(e.author))))
$$;

create or replace function public.kr_city_write(eid uuid,cat text,sub text,headline text,details text,amount numeric,location_text text,day_date date,contact_text text)
returns uuid language plpgsql security definer set search_path='' as $$
declare me uuid:=public.kr_active_uid(); result_id uuid;
begin
 if me is null or not exists(select 1 from public.kr_profiles where id=me) or not public.kr_city_valid(cat,sub) then raise exception 'Недопустимая категория или профиль';end if;
 if cat='events' and day_date is null then raise exception 'Укажите дату события';end if;
 if cat<>'events' and day_date is not null then raise exception 'Дата только для событий';end if;
 if cat not in('market','jobs','events','business') and amount is not null then raise exception 'Цена недоступна';end if;
 if eid is null then
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(me::text||':city',0));
 if (select count(*) from public.kr_city_entries where author=me and created_at>now()-interval '1 minute')>=5 then raise exception 'Слишком много записей';end if;
 if (select count(*) from public.kr_city_entries where author=me and state in('active','draft'))>=100 then raise exception 'Лимит записей';end if;
 insert into public.kr_city_entries(author,category,subtype,title,description,price,address,event_date,contact) values(me,cat,sub,btrim(headline),btrim(details),amount,btrim(location_text),day_date,btrim(contact_text)) returning id into result_id;
 else
 update public.kr_city_entries set subtype=sub,title=btrim(headline),description=btrim(details),price=amount,address=btrim(location_text),event_date=day_date,contact=btrim(contact_text),updated_at=now() where id=eid and author=me and category=cat and state<>'removed' returning id into result_id;
 if not found then raise exception 'Запись недоступна';end if;
 end if;
 return result_id;
end $$;

create or replace function public.kr_city_action(eid uuid,operation text,value text default '')
returns void language plpgsql security definer set search_path='' as $$
declare me uuid:=public.kr_active_uid(); e public.kr_city_entries%rowtype;
begin
 if me is null then raise exception 'Недоступно';end if;
 select * into e from public.kr_city_entries where id=eid for update;
 if not found or e.state='removed' then raise exception 'Запись недоступна';end if;
 if operation='remove' and e.author=me then update public.kr_city_entries set state='removed',updated_at=now() where id=eid;return;end if;
 if e.author=me then
 if operation='publish' and e.state='draft' then update public.kr_city_entries set state='active',updated_at=now() where id=eid;return;
 elsif operation='close' and e.state='active' then update public.kr_city_entries set state='closed',updated_at=now() where id=eid;return;
 elsif operation='reopen' and e.state='closed' then update public.kr_city_entries set state='active',updated_at=now() where id=eid;return;
 elsif operation='photo_on' then
 if not exists(select 1 from storage.objects where bucket_id='kr-city-media' and name=me::text||'/'||eid::text||'/image.jpg') then raise exception 'Фото не загружено';end if;
 update public.kr_city_entries set photo=true where id=eid;return;
 elsif operation='photo_off' then update public.kr_city_entries set photo=false where id=eid;return;
 end if;
 end if;
 if operation='unsave' then delete from public.kr_city_saves where entry_id=eid and user_id=me;return;end if;
 if not public.kr_city_visible(eid) or e.state<>'active' then raise exception 'Запись недоступна';end if;
 if operation='save' then insert into public.kr_city_saves values(eid,me) on conflict do nothing;
 elsif operation='support' and e.category='ideas' then insert into public.kr_city_support values(eid,me) on conflict do nothing;
 elsif operation='unsupport' then delete from public.kr_city_support where entry_id=eid and user_id=me;
 elsif operation='report' and e.author<>me and value is not null and char_length(btrim(value)) between 5 and 500 then insert into public.kr_city_reports(entry_id,reporter,reason) values(eid,me,btrim(value)) on conflict do nothing;
 else raise exception 'Действие недоступно';end if;
end $$;

create or replace function public.kr_city_list(cat text,section text default 'all',query text default '',sub text default '',sort_by text default 'new',page_offset integer default 0)
returns table(id uuid,author_id uuid,author_name text,username text,category text,subtype text,title text,description text,price numeric,address text,event_date date,contact text,photo boolean,state text,created_at timestamptz,saved boolean,supported boolean,support_count bigint)
language sql stable security definer set search_path='' as $$
 select e.id,e.author,p.display_name,p.username,e.category,e.subtype,e.title,e.description,e.price,e.address,e.event_date,e.contact,e.photo,e.state,e.created_at,
 exists(select 1 from public.kr_city_saves s where s.entry_id=e.id and s.user_id=public.kr_active_uid()),
 exists(select 1 from public.kr_city_support s where s.entry_id=e.id and s.user_id=public.kr_active_uid()),
 (select count(*) from public.kr_city_support s where s.entry_id=e.id and not public.kr_chat_blocked(public.kr_active_uid(),s.user_id))
 from public.kr_city_entries e join public.kr_profiles p on p.id=e.author where e.category=cat and public.kr_city_visible(e.id)
 and case section when 'all' then e.state='active' when 'mine' then e.author=public.kr_active_uid() when 'saved' then e.state='active' and exists(select 1 from public.kr_city_saves s where s.entry_id=e.id and s.user_id=public.kr_active_uid()) else false end
 and (coalesce(sub,'')='' or e.subtype=sub) and char_length(coalesce(query,''))<=100
 and (coalesce(btrim(query),'')='' or strpos(lower(e.title||' '||e.description||' '||e.address),lower(btrim(query)))>0)
 order by case when sort_by='price_low' then e.price end asc nulls last,case when sort_by='price_high' then e.price end desc nulls last,
 case when cat='events' and sort_by='date' then e.event_date end asc nulls last,e.created_at desc,e.id limit 30 offset greatest(0,least(coalesce(page_offset,0),3000))
$$;

create or replace function public.kr_city_media_access(object_name text,writing boolean)
returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.kr_city_entries e where object_name=e.author::text||'/'||e.id::text||'/image.jpg' and case when writing then e.author=public.kr_active_uid() and e.state<>'removed' else (e.author=public.kr_active_uid() and e.state<>'removed') or (e.photo and public.kr_city_visible(e.id)) end)
$$;
-- Admin APIs are separate from regular APIs; role changes never use user metadata.
create or replace function public.kr_admin_rank(who uuid)
returns integer language sql stable security definer set search_path='' as $$
 select coalesce((select case role when 'super_admin' then 3 when 'admin' then 2 when 'moderator' then 1 else 0 end from public.kr_roles where user_id=who),0)
$$;
create or replace function public.kr_admin_require(minimum integer)
returns integer language plpgsql stable security definer set search_path='' as $$
declare rank_value integer:=public.kr_admin_rank(public.kr_active_uid());
begin
 if rank_value<minimum then raise exception 'Недостаточно прав' using errcode='42501';end if;
 return rank_value;
end $$;
create or replace function public.kr_admin_log(action_name text,target_value text,reason_text text)
returns void language sql security definer set search_path='' as $$
 insert into public.kr_admin_audit(actor,action,target,reason) values(auth.uid(),action_name,target_value,coalesce(reason_text,''))
$$;
create or replace function public.kr_account_status()
returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('role',case when public.kr_is_active() then coalesce((select role from public.kr_roles where user_id=auth.uid()),'member') else 'member' end,
 'suspended',not public.kr_is_active(),'reason',coalesce((select reason from public.kr_suspensions where user_id=auth.uid() and (expires_at is null or expires_at>now())),''),'expires_at',(select expires_at from public.kr_suspensions where user_id=auth.uid() and (expires_at is null or expires_at>now())))
$$;
create or replace function public.kr_admin_users(query text default '',page_offset integer default 0)
returns table(id uuid,display_name text,username text,role text,verified boolean,suspended boolean,expires_at timestamptz)
language plpgsql stable security definer set search_path='' as $$
begin
 perform public.kr_admin_require(1);
 return query select p.id,p.display_name,p.username,coalesce(r.role,'member'),p.verified,s.user_id is not null,s.expires_at
 from public.kr_profiles p left join public.kr_roles r on r.user_id=p.id left join public.kr_suspensions s on s.user_id=p.id and (s.expires_at is null or s.expires_at>now())
 where char_length(coalesce(query,''))<=100 and (coalesce(btrim(query),'')='' or strpos(lower(p.display_name||' '||p.username),lower(btrim(query)))>0)
 order by p.created_at desc,p.id limit 30 offset greatest(0,least(coalesce(page_offset,0),3000));
end $$;
create or replace function public.kr_admin_user_action(target_id uuid,operation text,reason_text text,days integer default null)
returns void language plpgsql security definer set search_path='' as $$
declare actor_rank integer; target_rank integer;
begin
 -- Serialize role/ban changes and re-check the acting role under the lock.
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('kr:admin:roles',0));
 actor_rank:=public.kr_admin_require(2); target_rank:=public.kr_admin_rank(target_id);
 if target_id is null or target_id=auth.uid() or target_rank>=actor_rank or not exists(select 1 from public.kr_profiles where id=target_id) then raise exception 'Недостаточно прав' using errcode='42501';end if;
 if reason_text is null or char_length(btrim(reason_text)) not between 5 and 500 then raise exception 'Укажите причину';end if;
 if operation='suspend' then
 if days is not null and (days<1 or days>365) then raise exception 'Неверный срок';end if;
 insert into public.kr_suspensions(user_id,reason,expires_at,actor) values(target_id,btrim(reason_text),case when days is null then null else now()+make_interval(days=>days) end,auth.uid())
 on conflict(user_id) do update set reason=excluded.reason,expires_at=excluded.expires_at,actor=excluded.actor,created_at=now();
 elsif operation='unsuspend' then delete from public.kr_suspensions where user_id=target_id;
 elsif operation in('member','moderator','admin') and actor_rank=3 then
 if operation='member' then delete from public.kr_roles where user_id=target_id;
 else insert into public.kr_roles(user_id,role) values(target_id,operation) on conflict(user_id) do update set role=excluded.role;end if;
 elsif operation='unverify' then update public.kr_profiles set verified=false where id=target_id;delete from public.kr_verification where user_id=target_id;
 else raise exception 'Недостаточно прав' using errcode='42501';end if;
 perform public.kr_admin_log(operation,target_id::text,btrim(reason_text));
end $$;
create or replace function public.kr_admin_reports(page_offset integer default 0)
returns table(kind text,target_id uuid,reporter uuid,reason text,preview text,author_id uuid,created_at timestamptz)
language plpgsql stable security definer set search_path='' as $$
begin
 perform public.kr_admin_require(1);
 return query
 select q.kind,q.target_id,q.reporter,q.reason,q.preview,q.author_id,q.created_at from (
 select 'post'::text as kind,r.post_id as target_id,r.reporter,r.reason,case when p.audience='members' and exists(select 1 from public.kr_profiles a where a.id=p.author and a.visibility='members') then left(p.body,500) else 'Запись с ограниченной аудиторией' end as preview,p.author as author_id,r.created_at from public.kr_post_reports r join public.kr_posts p on p.id=r.post_id
 union all select 'city'::text,r.entry_id,r.reporter,r.reason,case when exists(select 1 from public.kr_profiles a where a.id=e.author and a.visibility='members') then left(e.title||': '||e.description,500) else 'Запись с ограниченной аудиторией' end,e.author,r.created_at from public.kr_city_reports r join public.kr_city_entries e on e.id=r.entry_id
 ) q where not exists(select 1 from public.kr_admin_resolved z where z.kind=q.kind and z.target_id=q.target_id and z.reporter=q.reporter)
 order by q.created_at desc,q.target_id limit 40 offset greatest(0,least(coalesce(page_offset,0),3000));
end $$;
create or replace function public.kr_admin_resolve(report_kind text,item_id uuid,reporter_id uuid,outcome_text text,reason_text text)
returns void language plpgsql security definer set search_path='' as $$
declare actor_rank integer; owner_id uuid;
begin
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('kr:admin:roles',0));
 actor_rank:=public.kr_admin_require(1);
 if outcome_text is null or outcome_text not in('hide','dismiss') or reason_text is null or char_length(btrim(reason_text)) not between 5 and 500 then raise exception 'Укажите решение и причину';end if;
 if report_kind='post' then select p.author into owner_id from public.kr_posts p join public.kr_post_reports r on r.post_id=p.id where p.id=item_id and r.reporter=reporter_id;
 elsif report_kind='city' then select e.author into owner_id from public.kr_city_entries e join public.kr_city_reports r on r.entry_id=e.id where e.id=item_id and r.reporter=reporter_id;
 else raise exception 'Жалоба недоступна';end if;
 if owner_id is null or owner_id=auth.uid() or public.kr_admin_rank(owner_id)>=actor_rank then raise exception 'Недостаточно прав' using errcode='42501';end if;
 insert into public.kr_admin_resolved(kind,target_id,reporter,outcome) values(report_kind,item_id,reporter_id,outcome_text) on conflict do nothing;
 if not found then raise exception 'Жалоба уже рассмотрена';end if;
 if outcome_text='hide' then
 if report_kind='post' then update public.kr_posts set deleted=true where id=item_id;
 else update public.kr_city_entries set state='removed',updated_at=now() where id=item_id;end if;
 end if;
 perform public.kr_admin_log('report_'||outcome_text,report_kind||':'||item_id::text,btrim(reason_text));
end $$;
create or replace function public.kr_admin_content(content_kind text,query text default '',page_offset integer default 0)
returns table(id uuid,author_id uuid,headline text,created_at timestamptz)
language plpgsql stable security definer set search_path='' as $$
begin
 perform public.kr_admin_require(1);
 return query select q.id,q.author_id,q.headline,q.created_at from (
 select p.id,p.author as author_id,left(p.body,500) as headline,p.created_at from public.kr_posts p join public.kr_profiles a on a.id=p.author where content_kind='post' and not p.deleted and p.published_at is not null and p.audience='members' and a.visibility='members' and p.original is null
 union all select e.id,e.author,left(e.title||': '||e.description,500),e.created_at from public.kr_city_entries e join public.kr_profiles a on a.id=e.author where content_kind='city' and e.state='active' and a.visibility='members'
 union all select c.id,c.owner,c.name||': '||c.description,c.created_at from public.kr_communities c where content_kind='community' and not c.archived
 ) q where char_length(coalesce(query,''))<=100 and (coalesce(btrim(query),'')='' or strpos(lower(q.headline),lower(btrim(query)))>0)
 order by q.created_at desc,q.id limit 30 offset greatest(0,least(coalesce(page_offset,0),3000));
end $$;
create or replace function public.kr_admin_hide(content_kind text,item_id uuid,reason_text text)
returns void language plpgsql security definer set search_path='' as $$
declare actor_rank integer; owner_id uuid;
begin
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('kr:admin:roles',0));
 actor_rank:=public.kr_admin_require(1);
 if reason_text is null or char_length(btrim(reason_text)) not between 5 and 500 then raise exception 'Укажите причину';end if;
 if content_kind='post' then select p.author into owner_id from public.kr_posts p join public.kr_profiles a on a.id=p.author where p.id=item_id and not p.deleted and p.published_at is not null and p.audience='members' and a.visibility='members' and p.original is null;
 elsif content_kind='city' then select e.author into owner_id from public.kr_city_entries e join public.kr_profiles a on a.id=e.author where e.id=item_id and e.state='active' and a.visibility='members';
 elsif content_kind='community' then select owner into owner_id from public.kr_communities where id=item_id and not archived;
 else raise exception 'Запись недоступна';end if;
 if owner_id is null or owner_id=auth.uid() or public.kr_admin_rank(owner_id)>=actor_rank then raise exception 'Недостаточно прав' using errcode='42501';end if;
 if content_kind='post' then update public.kr_posts set deleted=true where id=item_id;
 elsif content_kind='city' then update public.kr_city_entries set state='removed',updated_at=now() where id=item_id;
 else update public.kr_communities set archived=true where id=item_id;end if;
 perform public.kr_admin_log('hide_'||content_kind,item_id::text,btrim(reason_text));
end $$;
create or replace function public.kr_admin_stats()
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 perform public.kr_admin_require(1);
 return jsonb_build_object('profiles',(select count(*) from public.kr_profiles),'new_week',(select count(*) from public.kr_profiles where created_at>now()-interval '7 days'),'posts',(select count(*) from public.kr_posts where not deleted and published_at is not null),'communities',(select count(*) from public.kr_communities where not archived),'city',(select count(*) from public.kr_city_entries where state='active'),'suspended',(select count(*) from public.kr_suspensions where expires_at is null or expires_at>now()),'reports',((select count(*) from public.kr_post_reports r where not exists(select 1 from public.kr_admin_resolved z where z.kind='post' and z.target_id=r.post_id and z.reporter=r.reporter))+(select count(*) from public.kr_city_reports r where not exists(select 1 from public.kr_admin_resolved z where z.kind='city' and z.target_id=r.entry_id and z.reporter=r.reporter))),'server_time',now());
end $$;
create or replace function public.kr_admin_history(page_offset integer default 0)
returns table(id bigint,actor uuid,action text,target text,reason text,created_at timestamptz)
language plpgsql stable security definer set search_path='' as $$
begin
 perform public.kr_admin_require(2);
 return query select a.id,a.actor,a.action,a.target,a.reason,a.created_at from public.kr_admin_audit a order by a.id desc limit 40 offset greatest(0,least(coalesce(page_offset,0),3000));
end $$;
create or replace function public.kr_admin_announce(title_text text,body_text text)
returns uuid language plpgsql security definer set search_path='' as $$
declare item_id uuid;
begin
 perform public.kr_admin_require(2);
 insert into public.kr_system_announcements(title,body,author) values(btrim(title_text),btrim(body_text),auth.uid()) returning id into item_id;
 perform public.kr_admin_log('announce',item_id::text,'');return item_id;
end $$;
create or replace function public.kr_admin_retract(item_id uuid)
returns void language plpgsql security definer set search_path='' as $$
begin
 perform public.kr_admin_require(2);
 update public.kr_system_announcements set active=false where id=item_id and active and (author=auth.uid() or public.kr_admin_rank(auth.uid())>public.kr_admin_rank(author));
 if not found then raise exception 'Недостаточно прав' using errcode='42501';end if;
 perform public.kr_admin_log('retract',item_id::text,'');
end $$;
create or replace function public.kr_announcements()
returns table(id uuid,title text,body text,created_at timestamptz)
language sql stable security definer set search_path='' as $$
 select n.id,n.title,n.body,n.created_at from public.kr_system_announcements n where n.active and public.kr_is_active() order by n.created_at desc limit 30
$$;
-- Route the old global moderation endpoints through the new hierarchy.
create or replace function public.kr_post_delete(pid uuid)
returns void language plpgsql security definer set search_path='' as $$
begin
 update public.kr_posts set deleted=true where id=pid and author=public.kr_active_uid();
 if not found then raise exception 'Публикация недоступна';end if;
end $$;
create or replace function public.kr_review_verification(target_id uuid,approve boolean)
returns void language plpgsql security definer set search_path='' as $$
declare actor_rank integer;
begin
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('kr:admin:roles',0));
 actor_rank:=public.kr_admin_require(2);
 if target_id is null or target_id=auth.uid() or approve is null or public.kr_admin_rank(target_id)>=actor_rank then raise exception 'Недостаточно прав' using errcode='42501';end if;
 update public.kr_verification set state=case when approve then 'approved' else 'rejected' end,reviewer=auth.uid(),updated_at=now() where user_id=target_id and state='pending';
 if not found then raise exception 'Заявка не найдена';end if;
 update public.kr_profiles set verified=approve where id=target_id;
 perform public.kr_admin_log(case when approve then 'verify' else 'reject_verification' end,target_id::text,'');
end $$;
create or replace function public.kr_verification_queue()
returns table(id uuid,display_name text,username text,reason text) language sql stable security definer set search_path='' as $$
 select p.id,p.display_name,p.username,v.reason from public.kr_verification v join public.kr_profiles p on p.id=v.user_id
 where v.state='pending' and p.id<>public.kr_active_uid() and public.kr_admin_rank(public.kr_active_uid())>=2 and public.kr_admin_rank(p.id)<public.kr_admin_rank(public.kr_active_uid())
 order by v.updated_at limit 50
$$;
revoke all on function public.kr_admin_rank(uuid),public.kr_admin_require(integer),public.kr_admin_log(text,text,text),public.kr_account_status(),public.kr_admin_users(text,integer),public.kr_admin_user_action(uuid,text,text,integer),public.kr_admin_reports(integer),public.kr_admin_resolve(text,uuid,uuid,text,text),public.kr_admin_content(text,text,integer),public.kr_admin_hide(text,uuid,text),public.kr_admin_stats(),public.kr_admin_history(integer),public.kr_admin_announce(text,text),public.kr_admin_retract(uuid),public.kr_announcements() from public,anon,authenticated;
grant execute on function public.kr_account_status(),public.kr_admin_users(text,integer),public.kr_admin_user_action(uuid,text,text,integer),public.kr_admin_reports(integer),public.kr_admin_resolve(text,uuid,uuid,text,text),public.kr_admin_content(text,text,integer),public.kr_admin_hide(text,uuid,text),public.kr_admin_stats(),public.kr_admin_history(integer),public.kr_admin_announce(text,text),public.kr_admin_retract(uuid),public.kr_announcements() to authenticated;
commit;
