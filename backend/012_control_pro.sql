begin;
-- Control PRO: aggregate analytics, controlled moderation, text scheduling and account tools.
create table if not exists public.kr_activity_days(user_id uuid references public.kr_profiles on delete cascade,day date not null,primary key(user_id,day));
alter table public.kr_activity_days enable row level security;
revoke all on public.kr_activity_days from public,anon,authenticated;
create or replace function public.kr_activity_ping()
returns void language sql security definer set search_path='' as $$
 insert into public.kr_activity_days(user_id,day) select id,(now() at time zone 'Europe/Moscow')::date from public.kr_profiles where id=public.kr_active_uid() on conflict do nothing
$$;
create or replace function public.kr_control_analytics(days_value integer default 7)
returns table(day date,registrations bigint,active_users bigint,posts bigint,messages bigint,city_entries bigint)
language plpgsql stable security definer set search_path='' as $$
begin
 perform public.kr_admin_require(2);
 return query select d::date,
 (select count(*) from public.kr_profiles p where (p.created_at at time zone 'Europe/Moscow')::date=d::date),
 (select count(*) from public.kr_activity_days a where a.day=d::date),
 (select count(*) from public.kr_posts p where not p.deleted and (p.published_at at time zone 'Europe/Moscow')::date=d::date),
 (select count(*) from public.kr_messages m where not m.deleted and (m.sent_at at time zone 'Europe/Moscow')::date=d::date),
 (select count(*) from public.kr_city_entries e where e.state='active' and (e.created_at at time zone 'Europe/Moscow')::date=d::date)
 from generate_series((now() at time zone 'Europe/Moscow')::date-(greatest(1,least(coalesce(days_value,7),30))-1),(now() at time zone 'Europe/Moscow')::date,interval '1 day') d order by d;
end $$;
create table if not exists public.kr_spam_limits(id integer primary key check(id=1),messages integer not null check(messages between 5 and 60),comments integer not null check(comments between 2 and 12),entries integer not null check(entries between 1 and 5));
insert into public.kr_spam_limits values(1,30,8,3) on conflict do nothing;
alter table public.kr_spam_limits enable row level security;
revoke all on public.kr_spam_limits from public,anon,authenticated;
create or replace function public.kr_spam_get()
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 perform public.kr_admin_require(2);
 return (select jsonb_build_object('messages',messages,'comments',comments,'entries',entries) from public.kr_spam_limits where id=1);
end $$;
create or replace function public.kr_spam_set(message_limit integer,comment_limit integer,entry_limit integer,reason_text text)
returns void language plpgsql security definer set search_path='' as $$
begin
 perform public.kr_admin_require(3);
 if reason_text is null or char_length(btrim(reason_text)) not between 5 and 500 then raise exception 'Укажите причину';end if;
 update public.kr_spam_limits set messages=message_limit,comments=comment_limit,entries=entry_limit where id=1;
 perform public.kr_admin_log('spam_limits','global',btrim(reason_text));
end $$;
create or replace function public.kr_spam_guard()
returns trigger language plpgsql security definer set search_path='' as $$
declare who uuid; n bigint; cap integer; key_value text;
begin
 if tg_table_name='kr_messages' then who:=new.sender;key_value:='messages';
 elsif tg_table_name='kr_city_entries' then who:=new.author;key_value:='entries';
 else who:=new.author;key_value:='comments';end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(who::text||':spam:'||key_value,0));
 if key_value='messages' then
 select messages into cap from public.kr_spam_limits where id=1;
 select count(*) into n from public.kr_messages where sender=who and created_at>now()-interval '1 minute';
 elsif key_value='entries' then
 select entries into cap from public.kr_spam_limits where id=1;
 select count(*) into n from public.kr_city_entries where author=who and created_at>now()-interval '1 minute';
 else
 select comments into cap from public.kr_spam_limits where id=1;
 select (select count(*) from public.kr_comments where author=who and created_at>now()-interval '1 minute')+(select count(*) from public.kr_c_comments where author=who and created_at>now()-interval '1 minute') into n;
 end if;
 if n>=cap then raise exception 'Слишком много действий. Повторите через минуту.' using errcode='P0001';end if;
 return new;
end $$;
drop trigger if exists kr_control_spam on public.kr_messages;
create trigger kr_control_spam before insert on public.kr_messages for each row execute function public.kr_spam_guard();
drop trigger if exists kr_control_spam on public.kr_comments;
create trigger kr_control_spam before insert on public.kr_comments for each row execute function public.kr_spam_guard();
drop trigger if exists kr_control_spam on public.kr_c_comments;
create trigger kr_control_spam before insert on public.kr_c_comments for each row execute function public.kr_spam_guard();
drop trigger if exists kr_control_spam on public.kr_city_entries;
create trigger kr_control_spam before insert on public.kr_city_entries for each row execute function public.kr_spam_guard();
-- Only text-only items explicitly hidden by a staff member are eligible for restoration.
create table if not exists public.kr_restore_queue(kind text not null check(kind in('post','community_post')),item uuid not null,author uuid references public.kr_profiles on delete cascade,hidden_at timestamptz not null default now(),primary key(kind,item));
alter table public.kr_restore_queue enable row level security;
revoke all on public.kr_restore_queue from public,anon,authenticated;
create or replace function public.kr_restore_list()
returns table(kind text,item uuid,preview text,hidden_at timestamptz)
language plpgsql stable security definer set search_path='' as $$
declare rank_value integer:=public.kr_admin_require(2);
begin
 return query select q.kind,q.item,case q.kind when 'post' then left(p.body,150) else left(cp.body,150) end,q.hidden_at
 from public.kr_restore_queue q left join public.kr_posts p on q.kind='post' and p.id=q.item left join public.kr_community_posts cp on q.kind='community_post' and cp.id=q.item join public.kr_profiles a on a.id=q.author
 where public.kr_staff_can_manage(rank_value,q.author) and a.visibility='members' and ((q.kind='post' and p.deleted and p.audience='members' and p.media='none' and p.original is null) or (q.kind='community_post' and cp.deleted and exists(select 1 from public.kr_communities c where c.id=cp.community_id and c.privacy='open' and not c.archived))) order by q.hidden_at desc limit 50;
end $$;
create or replace function public.kr_restore_item(kind_value text,item_value uuid,reason_text text)
returns void language plpgsql security definer set search_path='' as $$
declare rank_value integer; who uuid;
begin
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('kr:admin:roles',0));
 rank_value:=public.kr_admin_require(2);
 if reason_text is null or char_length(btrim(reason_text)) not between 5 and 500 then raise exception 'Укажите причину';end if;
 select author into who from public.kr_restore_queue where kind=kind_value and item=item_value for update;
 if exists(select 1 from public.kr_suspensions where user_id=who and (expires_at is null or expires_at>now())) or not public.kr_staff_can_manage(rank_value,who) or not exists(select 1 from public.kr_profiles where id=who and visibility='members') then raise exception 'Недоступно' using errcode='42501';end if;
 if kind_value='post' then update public.kr_posts set deleted=false where id=item_value and author=who and deleted and audience='members' and media='none' and original is null;
 elsif kind_value='community_post' then update public.kr_community_posts set deleted=false where id=item_value and author=who and deleted and exists(select 1 from public.kr_communities c where c.id=community_id and c.privacy='open' and not c.archived);
 else raise exception 'Недоступно';end if;
 if not found then raise exception 'Недоступно';end if;
 delete from public.kr_restore_queue where kind=kind_value and item=item_value;
 perform public.kr_admin_log('restore_'||kind_value,item_value::text,btrim(reason_text));
end $$;
create or replace function public.kr_admin_hide(content_kind text,item_id uuid,reason_text text)
returns void language plpgsql security definer set search_path='' as $$
declare actor_rank integer; owner_id uuid;
begin
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('kr:admin:roles',0));
 actor_rank:=public.kr_admin_require(1);
 if reason_text is null or char_length(btrim(reason_text)) not between 5 and 500 then raise exception 'Укажите причину';end if;
 owner_id:=public.kr_admin_public_target(content_kind,item_id);
 if not public.kr_staff_can_manage(actor_rank,owner_id) then raise exception 'Недостаточно прав' using errcode='42501';end if;
 case content_kind
 when 'post' then update public.kr_posts set deleted=true where id=item_id and audience='members' and not deleted;
 when 'city' then update public.kr_city_entries set state='removed',updated_at=now() where id=item_id and state='active';
 when 'community' then update public.kr_communities set archived=true where id=item_id and not archived;
 when 'community_post' then update public.kr_community_posts set deleted=true where id=item_id and not deleted and exists(select 1 from public.kr_communities c where c.id=community_id and c.privacy='open' and not c.archived);
 when 'comment' then delete from public.kr_comments where id=item_id;
 else raise exception 'Запись недоступна';end case;
 if not found then raise exception 'Запись недоступна';end if;
 if (content_kind='post' and exists(select 1 from public.kr_posts where id=item_id and media='none' and original is null)) or content_kind='community_post' then
 insert into public.kr_restore_queue(kind,item,author) values(content_kind,item_id,owner_id) on conflict(kind,item) do update set hidden_at=now();
 end if;
 perform public.kr_admin_log('hide_'||content_kind,item_id::text,btrim(reason_text));
end $$;

-- Separate private queue: never insert a scheduled post in the visible feed before its due time.
create table if not exists public.kr_scheduled_posts(
 id uuid primary key default gen_random_uuid(),author uuid not null references public.kr_profiles on delete cascade,community_id uuid references public.kr_communities on delete cascade,
 body text not null check(char_length(btrim(body)) between 1 and 3000),due_at timestamptz not null,created_at timestamptz not null default now(),
 state text not null default 'pending' check(state in('pending','published','cancelled','denied')),result_id uuid
);
create index if not exists kr_scheduled_due on public.kr_scheduled_posts(due_at) where state='pending';
alter table public.kr_scheduled_posts enable row level security;
revoke all on public.kr_scheduled_posts from public,anon,authenticated;
create or replace function public.kr_schedule_create(body_value text,due_value timestamptz,community_value uuid default null)
returns uuid language plpgsql security definer set search_path='' as $$
declare me uuid:=public.kr_active_uid(); result uuid;
begin
 if me is null or due_value is null or due_value<now()+interval '1 minute' or due_value>now()+interval '30 days' then raise exception 'Выберите время от минуты до 30 дней';end if;
 if community_value is null then perform public.kr_admin_require(1);
 elsif coalesce(public.kr_c_role(community_value),'') not in('owner','admin','moderator') then raise exception 'Недостаточно прав' using errcode='42501';end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(me::text||':schedule',0));
 if (select count(*) from public.kr_scheduled_posts where author=me and state='pending')>=20 then raise exception 'Лимит отложенных записей';end if;
 insert into public.kr_scheduled_posts(author,community_id,body,due_at) values(me,community_value,btrim(body_value),due_value) returning id into result;
 return result;
end $$;
create or replace function public.kr_schedule_list(community_value uuid default null)
returns table(id uuid,body text,due_at timestamptz,state text)
language sql stable security definer set search_path='' as $$
 select s.id,s.body,s.due_at,s.state from public.kr_scheduled_posts s where s.author=public.kr_active_uid() and s.community_id is not distinct from community_value order by s.due_at desc,s.id limit 50
$$;
create or replace function public.kr_schedule_cancel(item uuid)
returns void language plpgsql security definer set search_path='' as $$
begin
 update public.kr_scheduled_posts set state='cancelled' where id=item and author=public.kr_active_uid() and state='pending';
 if not found then raise exception 'Недоступно';end if;
end $$;
create or replace function public.kr_schedule_run()
returns integer language plpgsql security definer set search_path='' as $$
declare r public.kr_scheduled_posts%rowtype; result uuid; n integer:=0;
begin
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('kr:admin:roles',0));
 for r in select * from public.kr_scheduled_posts where state='pending' and due_at<=clock_timestamp() order by due_at,id limit 40 for update skip locked loop
 if r.community_id is not null then perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(r.community_id::text||':community',0));end if;
 if exists(select 1 from public.kr_suspensions s where s.user_id=r.author and (s.expires_at is null or s.expires_at>now())) or
 (r.community_id is null and public.kr_admin_rank(r.author)<1) or
 (r.community_id is not null and not exists(select 1 from public.kr_communities c join public.kr_community_members m on m.community_id=c.id where c.id=r.community_id and not c.archived and m.user_id=r.author and m.state='active' and m.role in('owner','admin','moderator'))) then
 update public.kr_scheduled_posts set state='denied' where id=r.id;
 else
 if r.community_id is null then insert into public.kr_posts(author,body,audience,media,published_at,news_category) values(r.author,r.body,'members','none',clock_timestamp(),'general') returning id into result;
 else insert into public.kr_community_posts(community_id,author,body,as_community) values(r.community_id,r.author,r.body,true) returning id into result;end if;
 update public.kr_scheduled_posts set state='published',result_id=result where id=r.id;n:=n+1;
 end if;
 end loop;
 delete from public.kr_activity_days where day<(now() at time zone 'Europe/Moscow')::date-90;
 return n;
end $$;
-- Read only session metadata for the authenticated owner; no token, IP or user agent.
create or replace function public.kr_my_sessions()
returns table(id uuid,created_at timestamptz,updated_at timestamptz,is_current boolean)
language sql stable security definer set search_path='' as $$
 select s.id,s.created_at,s.updated_at,s.id::text=coalesce(nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'session_id','') from auth.sessions s where s.user_id=auth.uid() order by s.created_at desc limit 100
$$;
-- Owner-only paged text export. Never export credentials or other people's messages.
create or replace function public.kr_my_export(section_value text,page_offset integer default 0)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare me uuid:=auth.uid(); off_value integer:=greatest(0,coalesce(page_offset,0)); result jsonb;
begin
 if me is null then raise exception 'Недоступно' using errcode='42501';end if;
 if section_value='profile' then select jsonb_build_object('id',id,'display_name',display_name,'username',username,'bio',bio,'created_at',created_at,'visibility',visibility) into result from public.kr_profiles where id=me;
 elsif section_value='posts' then select coalesce(jsonb_agg(q),'[]') into result from (select id,body,audience,created_at,published_at from public.kr_posts where author=me and not deleted order by id limit 100 offset off_value) q;
 elsif section_value='messages' then select coalesce(jsonb_agg(q),'[]') into result from (select m.id,m.chat_id,m.body,m.kind,m.sent_at from public.kr_messages m join public.kr_chat_members cm on cm.chat_id=m.chat_id and cm.user_id=me where m.sender=me and not m.deleted and m.sent_at>=cm.joined_at order by m.id limit 100 offset off_value) q;
 elsif section_value='city' then select coalesce(jsonb_agg(q),'[]') into result from (select id,category,title,description,price,address,contact,state,created_at from public.kr_city_entries where author=me and state<>'removed' order by id limit 100 offset off_value) q;
 elsif section_value='comments' then select coalesce(jsonb_agg(q),'[]') into result from (select id,post_id,body,created_at from public.kr_comments where author=me order by id limit 100 offset off_value) q;
 elsif section_value='community_posts' then select coalesce(jsonb_agg(q),'[]') into result from (select id,community_id,body,created_at from public.kr_community_posts where author=me and not deleted order by id limit 100 offset off_value) q;
 else raise exception 'Неизвестный раздел';end if;
 return result;
end $$;
create table if not exists public.kr_deletion_requests(user_id uuid primary key references auth.users on delete cascade,requested_at timestamptz not null default now(),state text not null default 'pending' check(state in('pending','cancelled')));
alter table public.kr_deletion_requests enable row level security;
revoke all on public.kr_deletion_requests from public,anon,authenticated;
create or replace function public.kr_deletion_request(cancel_value boolean default false)
returns void language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null or public.kr_admin_rank(auth.uid())=3 then raise exception 'Для владельца системы требуется отдельная процедура' using errcode='42501';end if;
 if cancel_value then update public.kr_deletion_requests set state='cancelled' where user_id=auth.uid();
 else insert into public.kr_deletion_requests(user_id) values(auth.uid()) on conflict(user_id) do update set state='pending',requested_at=now();end if;
end $$;
create or replace function public.kr_deletion_status()
returns text language sql stable security definer set search_path='' as $$
 select coalesce((select state from public.kr_deletion_requests where user_id=auth.uid()),'none')
$$;
create or replace function public.kr_deletion_queue()
returns table(user_id uuid,requested_at timestamptz) language plpgsql stable security definer set search_path='' as $$
begin
 perform public.kr_admin_require(3);
 return query select r.user_id,r.requested_at from public.kr_deletion_requests r where r.state='pending' order by r.requested_at limit 100;
end $$;
revoke all on function public.kr_activity_ping(),public.kr_control_analytics(integer),public.kr_spam_get(),public.kr_spam_set(integer,integer,integer,text),public.kr_spam_guard(),public.kr_restore_list(),public.kr_restore_item(text,uuid,text),public.kr_schedule_create(text,timestamptz,uuid),public.kr_schedule_list(uuid),public.kr_schedule_cancel(uuid),public.kr_schedule_run(),public.kr_my_sessions(),public.kr_my_export(text,integer),public.kr_deletion_request(boolean),public.kr_deletion_status(),public.kr_deletion_queue() from public,anon,authenticated;
grant execute on function public.kr_activity_ping(),public.kr_control_analytics(integer),public.kr_spam_get(),public.kr_spam_set(integer,integer,integer,text),public.kr_restore_list(),public.kr_restore_item(text,uuid,text),public.kr_schedule_create(text,timestamptz,uuid),public.kr_schedule_list(uuid),public.kr_schedule_cancel(uuid),public.kr_my_sessions(),public.kr_my_export(text,integer),public.kr_deletion_request(boolean),public.kr_deletion_status(),public.kr_deletion_queue() to authenticated;
create or replace function public.kr_post_delete(pid uuid)
returns void language plpgsql security definer set search_path='' as $$
begin
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('kr:admin:roles',0));
 update public.kr_posts set deleted=true where id=pid and author=public.kr_active_uid();
 if not found then raise exception 'Публикация недоступна';end if;
 delete from public.kr_restore_queue where kind='post' and item=pid and author=public.kr_active_uid();
end $$;
commit;
