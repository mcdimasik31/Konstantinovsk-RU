begin;
create table if not exists public.kr_c_polls(pid uuid primary key references public.kr_community_posts on delete cascade,closed boolean not null default false);
create table if not exists public.kr_c_poll_options(pid uuid references public.kr_c_polls on delete cascade,slot integer check(slot between 1 and 6),label text not null check(char_length(btrim(label)) between 1 and 100),primary key(pid,slot));
create table if not exists public.kr_c_poll_votes(pid uuid,user_id uuid references public.kr_profiles on delete cascade,slot integer not null,primary key(pid,user_id),foreign key(pid,slot) references public.kr_c_poll_options(pid,slot) on delete cascade);
alter table public.kr_c_polls enable row level security;
alter table public.kr_c_poll_options enable row level security;
alter table public.kr_c_poll_votes enable row level security;
revoke all on public.kr_c_polls,public.kr_c_poll_options,public.kr_c_poll_votes from public,anon,authenticated;
create or replace function public.kr_c_poll_create(cid_value uuid,question text,options_value text[],official_value boolean)
returns uuid language plpgsql security definer set search_path='' as $$
declare result uuid;
begin
 if question is null or char_length(btrim(question)) not between 1 and 3000 or options_value is null or cardinality(options_value) not between 2 and 6 or exists(select 1 from unnest(options_value) v where v is null or char_length(btrim(v)) not between 1 and 100) or (select count(distinct lower(btrim(v))) from unnest(options_value) v)<>cardinality(options_value) then raise exception 'Нужны разные варианты ответа (2–6)' using errcode='22023';end if;
 result:=public.kr_c_post(cid_value,question,official_value);
 insert into public.kr_c_polls(pid) values(result);
 insert into public.kr_c_poll_options(pid,slot,label) select result,ord::integer,btrim(value) from unnest(options_value) with ordinality as t(value,ord);
 return result;
end $$;
create or replace function public.kr_c_polls_get(items uuid[])
returns table(pid uuid,closed boolean,mine integer,options jsonb)
language sql stable security definer set search_path='' as $$
 select p.pid,p.closed,(select v.slot from public.kr_c_poll_votes v where v.pid=p.pid and v.user_id=public.kr_active_uid()),
 (select jsonb_agg(jsonb_build_object('slot',o.slot,'label',o.label,'votes',(select count(*) from public.kr_c_poll_votes v where v.pid=o.pid and v.slot=o.slot)) order by o.slot) from public.kr_c_poll_options o where o.pid=p.pid)
 from public.kr_c_polls p where p.pid=any(items) and cardinality(items)<=100 and public.kr_c_discussion_access(p.pid)
$$;
create or replace function public.kr_c_poll_vote(item uuid,slot_value integer)
returns void language plpgsql security definer set search_path='' as $$
declare me uuid:=public.kr_active_uid(); locked boolean;
begin
 if not public.kr_c_discussion_access(item) or not exists(select 1 from public.kr_community_posts p where p.id=item and public.kr_c_role(p.community_id) is not null) then raise exception 'Недоступно' using errcode='42501';end if;
 select closed into locked from public.kr_c_polls where pid=item for update;
 if not found or locked or not exists(select 1 from public.kr_c_poll_options where pid=item and slot=slot_value) then raise exception 'Голосование недоступно';end if;
 insert into public.kr_c_poll_votes(pid,user_id,slot) values(item,me,slot_value) on conflict(pid,user_id) do update set slot=excluded.slot;
end $$;
create or replace function public.kr_c_poll_close(item uuid)
returns void language plpgsql security definer set search_path='' as $$
begin
 if not public.kr_c_discussion_access(item) or not exists(select 1 from public.kr_community_posts p where p.id=item and public.kr_c_role(p.community_id) is not null and (p.author=public.kr_active_uid() or public.kr_c_role(p.community_id) in('owner','admin','moderator'))) then raise exception 'Недоступно' using errcode='42501';end if;
 update public.kr_c_polls set closed=true where pid=item;
end $$;
create or replace function public.kr_c_post_counters(item uuid)
returns table(views bigint,likes bigint,mine boolean)
language sql stable security definer set search_path='' as $$
 select (select count(*) from public.kr_c_post_views where pid=item),(select count(*) from public.kr_c_post_likes where pid=item),exists(select 1 from public.kr_c_post_likes where pid=item and user_id=public.kr_active_uid()) where public.kr_c_discussion_access(item)
$$;
create or replace function public.kr_c_kick_history(cid uuid,page_offset integer default 0)
returns table(id uuid,actor_name text,target_name text,reason text,created_at timestamptz)
language sql stable security definer set search_path='' as $$
 select k.id,coalesce(a.display_name,'Удалённый аккаунт'),coalesce(t.display_name,'Удалённый аккаунт'),k.reason,k.created_at from public.kr_community_kick_log k left join public.kr_profiles a on a.id=k.actor left join public.kr_profiles t on t.id=k.target_id
 where k.community_id=cid and public.kr_c_role(cid) in('owner','admin','moderator') order by k.created_at desc,k.id limit 40 offset greatest(0,least(coalesce(page_offset,0),2000))
$$;
revoke all on function public.kr_c_poll_create(uuid,text,text[],boolean),public.kr_c_polls_get(uuid[]),public.kr_c_poll_vote(uuid,integer),public.kr_c_poll_close(uuid),public.kr_c_post_counters(uuid),public.kr_c_kick_history(uuid,integer) from public,anon,authenticated;
grant execute on function public.kr_c_poll_create(uuid,text,text[],boolean),public.kr_c_polls_get(uuid[]),public.kr_c_poll_vote(uuid,integer),public.kr_c_poll_close(uuid),public.kr_c_post_counters(uuid),public.kr_c_kick_history(uuid,integer) to authenticated;
commit;
