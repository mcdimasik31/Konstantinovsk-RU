begin;
create table if not exists public.kr_message_reactions(mid uuid references public.kr_messages on delete cascade,user_id uuid references public.kr_profiles on delete cascade,emoji text not null check(emoji in('like','love','fire')),primary key(mid,user_id));
create table if not exists public.kr_chat_pins(cid uuid primary key references public.kr_chats on delete cascade,mid uuid not null references public.kr_messages on delete cascade);
create table if not exists public.kr_chat_drafts(cid uuid references public.kr_chats on delete cascade,user_id uuid references public.kr_profiles on delete cascade,body text not null check(char_length(body)<=4000),primary key(cid,user_id));
alter table public.kr_message_reactions enable row level security;
alter table public.kr_chat_pins enable row level security;
alter table public.kr_chat_drafts enable row level security;
revoke all on public.kr_message_reactions,public.kr_chat_pins,public.kr_chat_drafts from public,anon,authenticated;
create or replace function public.kr_message_react(item uuid,emoji_value text)
returns void language plpgsql security definer set search_path='' as $$
declare me uuid:=public.kr_active_uid();
begin
 if not public.kr_chat_message_access(item) or emoji_value is null or emoji_value not in('','like','love','fire') then raise exception 'Недоступно' using errcode='42501';end if;
 if emoji_value='' then delete from public.kr_message_reactions where mid=item and user_id=me;
 else insert into public.kr_message_reactions values(item,me,emoji_value) on conflict(mid,user_id) do update set emoji=excluded.emoji;end if;
end $$;
create or replace function public.kr_chat_extras(cid_value uuid,items uuid[])
returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('pin',(select jsonb_build_object('id',m.id,'body',m.body,'kind',m.kind) from public.kr_chat_pins p join public.kr_messages m on m.id=p.mid where p.cid=cid_value and public.kr_chat_message_access(m.id)),
 'reactions',coalesce((select jsonb_agg(q) from (select r.mid,r.emoji,count(*) as count,bool_or(r.user_id=public.kr_active_uid()) as mine from public.kr_message_reactions r join public.kr_messages m on m.id=r.mid where m.chat_id=cid_value and cardinality(items)<=100 and r.mid=any(items) and public.kr_chat_message_access(r.mid) and not public.kr_chat_blocked(public.kr_active_uid(),r.user_id) group by r.mid,r.emoji) q),'[]'::jsonb))
 where public.kr_chat_access(cid_value)
$$;
create or replace function public.kr_chat_pin(cid_value uuid,item uuid)
returns void language plpgsql security definer set search_path='' as $$
declare me uuid:=public.kr_active_uid();
begin
 if not public.kr_chat_access(cid_value) or not exists(select 1 from public.kr_chats c where c.id=cid_value and (c.kind='direct' or c.owner=me or (public.kr_is_city_chat(c.id) and public.kr_admin_rank(me)>=1))) then raise exception 'Недостаточно прав' using errcode='42501';end if;
 if item is null then delete from public.kr_chat_pins where cid=cid_value;return;end if;
 if not public.kr_chat_message_access(item) or not exists(select 1 from public.kr_messages where id=item and chat_id=cid_value) then raise exception 'Недоступно' using errcode='42501';end if;
 insert into public.kr_chat_pins values(cid_value,item) on conflict(cid) do update set mid=excluded.mid;
end $$;
create or replace function public.kr_chat_search(cid_value uuid,query_text text)
returns table(id uuid,body text,sender_name text,sent_at timestamptz)
language sql stable security definer set search_path='' as $$
 select m.id,m.body,p.display_name,m.sent_at from public.kr_messages m join public.kr_profiles p on p.id=m.sender where m.chat_id=cid_value and char_length(btrim(query_text)) between 2 and 100 and strpos(lower(m.body),lower(btrim(query_text)))>0 and public.kr_chat_message_access(m.id) order by m.seq desc limit 50
$$;
create or replace function public.kr_chat_forward(item uuid,destination uuid)
returns uuid language plpgsql security definer set search_path='' as $$
declare content text;
begin
 if not public.kr_chat_message_access(item) or not public.kr_chat_access(destination) then raise exception 'Недоступно' using errcode='42501';end if;
 select body into content from public.kr_messages where id=item and kind='text' and not deleted;
 if content is null or char_length(btrim(content))=0 then raise exception 'Пересылка доступна только для текста';end if;
 return public.kr_chat_send(destination,left('Пересланное сообщение:'||E'\n'||content,4000),'text',null);
end $$;
create or replace function public.kr_chat_draft_get(cid_value uuid)
returns text language sql stable security definer set search_path='' as $$
 select coalesce((select body from public.kr_chat_drafts where cid=cid_value and user_id=public.kr_active_uid()),'') where public.kr_chat_access(cid_value)
$$;
create or replace function public.kr_chat_draft_set(cid_value uuid,body_value text)
returns void language plpgsql security definer set search_path='' as $$
declare me uuid:=public.kr_active_uid();
begin
 if not public.kr_chat_access(cid_value) or body_value is null or char_length(body_value)>4000 then raise exception 'Недоступно' using errcode='42501';end if;
 if body_value='' then delete from public.kr_chat_drafts where cid=cid_value and user_id=me;else insert into public.kr_chat_drafts values(cid_value,me,body_value) on conflict(cid,user_id) do update set body=excluded.body;end if;
end $$;
-- Community discussions respect membership, blocks, and author masking.
create table if not exists public.kr_c_comments(id uuid primary key default gen_random_uuid(),pid uuid not null references public.kr_community_posts on delete cascade,author uuid not null references public.kr_profiles on delete cascade,body text not null check(char_length(btrim(body)) between 1 and 500),created_at timestamptz not null default now(),hidden boolean not null default false);
create index if not exists kr_c_comments_pid on public.kr_c_comments(pid,created_at,id);
alter table public.kr_c_comments enable row level security;
revoke all on public.kr_c_comments from public,anon,authenticated;
create or replace function public.kr_c_discussion_access(item uuid)
returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.kr_community_posts p where p.id=item and not p.deleted and public.kr_c_read(p.community_id) and (p.as_community or p.author is null or not public.kr_chat_blocked(public.kr_active_uid(),p.author)))
$$;
create or replace function public.kr_c_comments_list(item uuid,page_offset integer default 0)
returns table(id uuid,author_id uuid,author_name text,body text,created_at timestamptz) language sql stable security definer set search_path='' as $$
 select r.id,r.author,p.display_name,r.body,r.created_at from public.kr_c_comments r join public.kr_profiles p on p.id=r.author where r.pid=item and not r.hidden and public.kr_c_discussion_access(item) and not public.kr_chat_blocked(public.kr_active_uid(),r.author) order by r.created_at desc,r.id limit 30 offset greatest(0,least(coalesce(page_offset,0),3000))
$$;
create or replace function public.kr_c_comment(item uuid,content text)
returns void language plpgsql security definer set search_path='' as $$
declare me uuid:=public.kr_active_uid();
begin
 if not public.kr_c_discussion_access(item) or not exists(select 1 from public.kr_community_posts p where p.id=item and public.kr_c_role(p.community_id) is not null) then raise exception 'Вступите в сообщество' using errcode='42501';end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(me::text||':c_comment',0));
 if (select count(*) from public.kr_c_comments where author=me and created_at>now()-interval '1 minute')>=12 then raise exception 'Слишком много комментариев';end if;
 insert into public.kr_c_comments(pid,author,body) values(item,me,btrim(content));
end $$;
create or replace function public.kr_c_comment_hide(item uuid)
returns void language plpgsql security definer set search_path='' as $$
begin
 update public.kr_c_comments r set hidden=true from public.kr_community_posts p where r.id=item and r.pid=p.id and not r.hidden and public.kr_c_discussion_access(p.id) and (r.author=public.kr_active_uid() or public.kr_c_role(p.community_id) in('owner','admin','moderator'));
 if not found then raise exception 'Недоступно' using errcode='42501';end if;
end $$;
create or replace function public.kr_c_stats(cid_value uuid)
returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('members',(select count(*) from public.kr_community_members where community_id=cid_value and state='active'),'pending',(select count(*) from public.kr_community_members where community_id=cid_value and state='pending'),'posts',(select count(*) from public.kr_community_posts where community_id=cid_value and not deleted),'comments',(select count(*) from public.kr_c_comments r join public.kr_community_posts p on p.id=r.pid where p.community_id=cid_value and not p.deleted and not r.hidden)) where public.kr_c_role(cid_value) in('owner','admin','moderator')
$$;
-- Feed photo galleries: first photo keeps legacy key; additional photos are uploaded before publication.
alter table public.kr_posts add column if not exists gallery_count integer not null default 0 check(gallery_count between 0 and 4);
create or replace function public.kr_post_gallery_prepare(pid uuid,extra integer)
returns void language plpgsql security definer set search_path='' as $$
begin
 perform public.kr_admin_require(1);
 if extra is null or extra not between 0 and 4 then raise exception 'Лимит фото';end if;
 update public.kr_posts set gallery_count=extra where id=pid and author=public.kr_active_uid() and not deleted and published_at is null and media='image';
 if not found then raise exception 'Недоступно' using errcode='42501';end if;
end $$;
create or replace function public.kr_post_gallery(pid uuid)
returns text[] language sql stable security definer set search_path='' as $$
 select array(select p.author::text||'/'||p.id::text||'/gallery-'||s::text||'.jpg' from generate_series(1,p.gallery_count) s) from public.kr_posts p where p.id=pid and not p.deleted and p.media='image' and public.kr_post_visible(pid)
$$;
create or replace function public.kr_post_media_access(object_name text,write_access boolean)
returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.kr_posts p where p.media<>'none' and (object_name=public.kr_post_media_path(p.author,p.id,p.media) or (p.media='image' and object_name in(select p.author::text||'/'||p.id::text||'/gallery-'||s::text||'.jpg' from generate_series(1,p.gallery_count) s)))
 and (case when write_access then p.author=public.kr_active_uid() and not p.deleted and p.published_at is null else p.author=public.kr_active_uid() or public.kr_post_visible(p.id) end))
$$;
create or replace function public.kr_post_publish(pid uuid)
returns void language plpgsql security definer set search_path='' as $$
declare p public.kr_posts%rowtype;
begin
 perform public.kr_admin_require(1);
 select * into p from public.kr_posts where id=pid and author=public.kr_active_uid() and not deleted for update;
 if not found then raise exception 'Публикация недоступна';end if;
 if p.media<>'none' and not exists(select 1 from storage.objects where bucket_id='kr-post-media' and name=public.kr_post_media_path(p.author,p.id,p.media)) then raise exception 'Медиа не загружено';end if;
 if exists(select 1 from generate_series(1,p.gallery_count) s where not exists(select 1 from storage.objects where bucket_id='kr-post-media' and name=p.author::text||'/'||p.id::text||'/gallery-'||s::text||'.jpg')) then raise exception 'Галерея не загружена';end if;
 update public.kr_posts set published_at=coalesce(published_at,now()) where id=pid;
end $$;

-- Per-user dismissals. Marking dismissed as read also removes them from the existing badge count.
create table if not exists public.kr_notice_dismissals(user_id uuid references public.kr_profiles on delete cascade,item uuid not null,system_notice boolean not null,primary key(user_id,item,system_notice));
alter table public.kr_notice_dismissals enable row level security;
revoke all on public.kr_notice_dismissals from public,anon,authenticated;
create or replace function public.kr_notice_dismiss(item uuid default null,system_notice boolean default false)
returns void language plpgsql security definer set search_path='' as $$
declare me uuid:=public.kr_active_uid();
begin
 if me is null then raise exception 'Недоступно';end if;
 insert into public.kr_notice_dismissals select me,n.id,false from public.kr_notices n where n.recipient=me and (item is null or (not system_notice and n.id=item)) on conflict do nothing;
 insert into public.kr_notice_dismissals select me,a.id,true from public.kr_system_announcements a where a.active and (item is null or (system_notice and a.id=item)) on conflict do nothing;
 perform public.kr_notice_read(item,system_notice);
end $$;
create or replace function public.kr_notice_target(item uuid)
returns jsonb language sql stable security definer set search_path='' as $$
 select case n.kind when 'message' then jsonb_build_object('chat',n.target_id) else jsonb_build_object('post',n.target_id) end from public.kr_notices n where n.id=item and n.recipient=public.kr_active_uid() and public.kr_notice_allowed(n.recipient,n.actor,n.kind,n.target_id,n.source_id)
$$;
create or replace function public.kr_notice_list(page_offset integer default 0)
returns table(id uuid,kind text,title text,body text,created_at timestamptz,is_read boolean)
language sql stable security definer set search_path='' as $$
 select q.id,q.kind,q.title,q.body,q.created_at,q.is_read from (
 select n.id,n.kind,case n.kind when 'message' then 'Новое сообщение' when 'comment' then 'Новый комментарий' else 'Новая реакция' end as title,
 case n.kind when 'message' then 'Откройте раздел «Чаты».' else 'Откройте свою ленту публикаций.' end as body,n.created_at,n.read_at is not null as is_read
 from public.kr_notices n where not exists(select 1 from public.kr_notice_dismissals d where d.user_id=public.kr_active_uid() and d.item=n.id and not d.system_notice) and n.recipient=public.kr_active_uid() and public.kr_notice_allowed(n.recipient,n.actor,n.kind,n.target_id,n.source_id)
 union all select a.id,'system',a.title,a.body,a.created_at,exists(select 1 from public.kr_announcement_reads r where r.user_id=public.kr_active_uid() and r.announcement_id=a.id)
 from public.kr_system_announcements a where not exists(select 1 from public.kr_notice_dismissals d where d.user_id=public.kr_active_uid() and d.item=a.id and d.system_notice) and a.active and public.kr_is_active() and exists(select 1 from public.kr_profiles p where p.id=public.kr_active_uid())
 ) q order by q.created_at desc,q.id limit 30 offset greatest(0,least(coalesce(page_offset,0),3000))
$$;
revoke all on function public.kr_message_react(uuid,text),public.kr_chat_extras(uuid,uuid[]),public.kr_chat_pin(uuid,uuid),public.kr_chat_search(uuid,text),public.kr_chat_forward(uuid,uuid),public.kr_chat_draft_get(uuid),public.kr_chat_draft_set(uuid,text),public.kr_c_discussion_access(uuid),public.kr_c_comments_list(uuid,integer),public.kr_c_comment(uuid,text),public.kr_c_comment_hide(uuid),public.kr_c_stats(uuid),public.kr_post_gallery_prepare(uuid,integer),public.kr_post_gallery(uuid),public.kr_notice_dismiss(uuid,boolean),public.kr_notice_target(uuid) from public,anon,authenticated;
grant execute on function public.kr_message_react(uuid,text),public.kr_chat_extras(uuid,uuid[]),public.kr_chat_pin(uuid,uuid),public.kr_chat_search(uuid,text),public.kr_chat_forward(uuid,uuid),public.kr_chat_draft_get(uuid),public.kr_chat_draft_set(uuid,text),public.kr_c_comments_list(uuid,integer),public.kr_c_comment(uuid,text),public.kr_c_comment_hide(uuid),public.kr_c_stats(uuid),public.kr_post_gallery_prepare(uuid,integer),public.kr_post_gallery(uuid),public.kr_notice_dismiss(uuid,boolean),public.kr_notice_target(uuid) to authenticated;
commit;
