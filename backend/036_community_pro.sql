begin;
alter table public.kr_communities add column if not exists rules_text text not null default '' check(char_length(rules_text)<=3000);
alter table public.kr_communities add column if not exists staff_posts_only boolean not null default false;
alter table public.kr_communities add column if not exists comments_enabled boolean not null default true;
create or replace function public.kr_c_policy_get(cid uuid)
returns table(rules text,staff_only boolean,comments boolean)
language sql stable security definer set search_path='' as $$
 select c.rules_text,c.staff_posts_only,c.comments_enabled from public.kr_communities c where c.id=cid and public.kr_c_read(cid)
$$;
create or replace function public.kr_c_policy_set(cid uuid,rules_value text,staff_only boolean,comments_value boolean)
returns void language plpgsql security definer set search_path='' as $$
begin
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(cid::text||':community',0));
 if coalesce(public.kr_c_role(cid),'') not in('owner','admin') or rules_value is null or char_length(rules_value)>3000 or staff_only is null or comments_value is null then raise exception 'Недостаточно прав' using errcode='42501';end if;
 update public.kr_communities set rules_text=btrim(rules_value),staff_posts_only=staff_only,comments_enabled=comments_value where id=cid;
end $$;
create or replace function public.kr_c_post(cid uuid,content text,official boolean default false)
returns uuid language plpgsql security definer set search_path='' as $$
declare actor text; pid uuid; category text;
begin
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(cid::text||':community',0));
 actor:=public.kr_c_role(cid);
 select kind into category from public.kr_communities where id=cid;
 if actor is null or official is null or ((category<>'group' or official or exists(select 1 from public.kr_communities where id=cid and staff_posts_only)) and actor not in('owner','admin','moderator')) then raise exception 'Недостаточно прав';end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(public.kr_active_uid()::text||':community_post',0));
 if (select count(*) from public.kr_community_posts where author=public.kr_active_uid() and created_at>now()-interval '1 minute')>=8 then raise exception 'Слишком много публикаций';end if;
 insert into public.kr_community_posts(community_id,author,body,as_community) values(cid,public.kr_active_uid(),btrim(content),official) returning id into pid;return pid;
end $$;
create or replace function public.kr_c_comment(item uuid,content text)
returns void language plpgsql security definer set search_path='' as $$
declare me uuid:=public.kr_active_uid();
begin
 if not public.kr_c_discussion_access(item) or not exists(select 1 from public.kr_community_posts p where p.id=item and public.kr_c_role(p.community_id) is not null and exists(select 1 from public.kr_communities c where c.id=p.community_id and c.comments_enabled)) then raise exception 'Вступите в сообщество' using errcode='42501';end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(me::text||':c_comment',0));
 if (select count(*) from public.kr_c_comments where author=me and created_at>now()-interval '1 minute')>=12 then raise exception 'Слишком много комментариев';end if;
 insert into public.kr_c_comments(pid,author,body) values(item,me,btrim(content));
end $$;
create or replace function public.kr_c_posts_search(cid uuid,query_text text default '',pinned_only boolean default false,page_offset integer default 0)
returns table(id uuid,author_id uuid,author_name text,body text,as_community boolean,pinned boolean,created_at timestamptz,edited boolean)
language sql stable security definer set search_path='' as $$
 select p.id,case when p.author=public.kr_active_uid() or public.kr_c_role(cid) in('owner','admin','moderator') or not p.as_community then p.author else null end,
 case when p.as_community then c.name else coalesce(a.display_name,'Удалённый аккаунт') end,p.body,p.as_community,p.pinned,p.created_at,p.edited_at is not null
 from public.kr_community_posts p join public.kr_communities c on c.id=p.community_id left join public.kr_profiles a on a.id=p.author
 where p.community_id=cid and not p.deleted and (not pinned_only or p.pinned) and char_length(btrim(query_text))<=100 and (btrim(query_text)='' or (char_length(btrim(query_text))>=2 and strpos(lower(p.body),lower(btrim(query_text)))>0)) and public.kr_c_read(cid) and (p.as_community or p.author is null or not public.kr_chat_blocked(public.kr_active_uid(),p.author))
 order by p.pinned desc,p.created_at desc,p.id limit 20 offset greatest(0,least(coalesce(page_offset,0),2000))
$$;
create or replace function public.kr_c_members_search(cid uuid,section text default 'active',query_text text default '',page_offset integer default 0)
returns table(id uuid,display_name text,username text,role text,state text)
language sql stable security definer set search_path='' as $$
 select p.id,p.display_name,p.username,m.role,m.state from public.kr_community_members m join public.kr_profiles p on p.id=m.user_id
 where m.community_id=cid and m.state=section and char_length(btrim(query_text))<=100 and (btrim(query_text)='' or strpos(lower(p.display_name),lower(btrim(query_text)))>0 or strpos(lower(p.username),lower(ltrim(btrim(query_text),'@')))>0) and public.kr_c_role(cid) is not null
 and (public.kr_c_role(cid) in('owner','admin','moderator') or (section='active' and not public.kr_chat_blocked(public.kr_active_uid(),m.user_id)))
 order by m.created_at,m.user_id limit 40 offset greatest(0,least(coalesce(page_offset,0),3000))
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
 if operation='pin' and not p.pinned and (select count(*) from public.kr_community_posts where community_id=p.community_id and pinned and not deleted)>=5 then raise exception 'Можно закрепить до 5 записей';end if;
 update public.kr_community_posts set pinned=(operation='pin') where id=pid;
 else raise exception 'Недостаточно прав';end if;
end $$;
create or replace function public.kr_c_requests_batch(cid uuid,items uuid[],operation text)
returns integer language plpgsql security definer set search_path='' as $$
declare n integer; found_count integer;
begin
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(cid::text||':community',0));
 if coalesce(public.kr_c_role(cid),'') not in('owner','admin','moderator') or items is null or cardinality(items) not between 1 and 40 or array_position(items,null) is not null or operation is null or operation not in('approve','reject') then raise exception 'Недостаточно прав' using errcode='42501';end if;
 select count(distinct x) into n from unnest(items) x;
 perform 1 from public.kr_community_members m where m.community_id=cid and m.user_id=any(items) and m.role='member' and m.state='pending' order by m.user_id for update;
 get diagnostics found_count=row_count;
 if found_count<>n then raise exception 'Список заявок изменился' using errcode='42501';end if;
 if operation='approve' then update public.kr_community_members set state='active' where community_id=cid and user_id=any(items);
 else delete from public.kr_community_members where community_id=cid and user_id=any(items);end if;
 return n;
end $$;
revoke all on function public.kr_c_policy_get(uuid),public.kr_c_policy_set(uuid,text,boolean,boolean),public.kr_c_posts_search(uuid,text,boolean,integer),public.kr_c_members_search(uuid,text,text,integer),public.kr_c_requests_batch(uuid,uuid[],text) from public,anon,authenticated;
grant execute on function public.kr_c_policy_get(uuid),public.kr_c_policy_set(uuid,text,boolean,boolean),public.kr_c_posts_search(uuid,text,boolean,integer),public.kr_c_members_search(uuid,text,text,integer),public.kr_c_requests_batch(uuid,uuid[],text) to authenticated;
commit;
