begin;
create table if not exists public.kr_support_requests(
 id uuid primary key default gen_random_uuid(),user_id uuid not null references public.kr_profiles on delete cascade,
 category text not null check(category in('bug','idea','account','other')),
 body text not null check(char_length(body) between 10 and 1500),
 app_version text not null check(app_version ~ '^[0-9]{1,5}\.[0-9]{1,5}\.[0-9]{1,5}$'),
 state text not null default 'new' check(state in('new','review','closed')),
 reply text not null default '' check(char_length(reply)<=1500),
 created_at timestamptz not null default now(),updated_at timestamptz not null default now()
);
create index if not exists kr_support_user on public.kr_support_requests(user_id,created_at desc);
create index if not exists kr_support_queue on public.kr_support_requests(state,created_at desc);
alter table public.kr_support_requests enable row level security;
revoke all on public.kr_support_requests from public,anon,authenticated;
create or replace function public.kr_support_create(category_value text,body_value text,version_value text)
returns uuid language plpgsql security definer set search_path='' as $$
declare me uuid:=public.kr_active_uid(); result uuid;
begin
 if me is null or category_value is null or category_value not in('bug','idea','account','other') or body_value is null or char_length(btrim(body_value)) not between 10 and 1500 or version_value is null or version_value !~ '^[0-9]{1,5}\.[0-9]{1,5}\.[0-9]{1,5}$' then raise exception 'Недоступно или неверные данные' using errcode='22023';end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(me::text||':support',0));
 if (select count(*) from public.kr_support_requests where user_id=me and created_at>now()-interval '24 hours')>=5 or (select count(*) from public.kr_support_requests where user_id=me and state<>'closed')>=10 then raise exception 'Лимит обращений. Повторите позже.';end if;
 insert into public.kr_support_requests(user_id,category,body,app_version) values(me,category_value,btrim(body_value),version_value) returning id into result;
 return result;
end $$;
create or replace function public.kr_support_mine(page_offset integer default 0)
returns table(id uuid,category text,body text,state text,reply text,created_at timestamptz,updated_at timestamptz)
language sql stable security definer set search_path='' as $$
 select r.id,r.category,r.body,r.state,r.reply,r.created_at,r.updated_at from public.kr_support_requests r where r.user_id=public.kr_active_uid() order by r.created_at desc,r.id limit 20 offset greatest(0,least(coalesce(page_offset,0),2000))
$$;
create or replace function public.kr_support_queue(state_value text default 'new',page_offset integer default 0)
returns table(id uuid,category text,body text,state text,reply text,created_at timestamptz,updated_at timestamptz,app_version text,username text)
language plpgsql stable security definer set search_path='' as $$
begin
 perform public.kr_admin_require(2);
 return query select r.id,r.category,r.body,r.state,r.reply,r.created_at,r.updated_at,r.app_version,p.username from public.kr_support_requests r join public.kr_profiles p on p.id=r.user_id where r.state=state_value order by r.created_at desc,r.id limit 20 offset greatest(0,least(coalesce(page_offset,0),2000));
end $$;
create or replace function public.kr_support_reply(item uuid,state_value text,reply_value text)
returns void language plpgsql security definer set search_path='' as $$
begin
 perform public.kr_admin_require(2);
 if state_value is null or state_value not in('review','closed') or reply_value is null or char_length(reply_value)>1500 or (state_value='closed' and char_length(btrim(reply_value))<3) then raise exception 'Укажите ответ и статус';end if;
 update public.kr_support_requests set state=state_value,reply=btrim(reply_value),updated_at=clock_timestamp() where id=item and state<>'closed';
 if not found then raise exception 'Обращение уже закрыто или не найдено';end if;
 perform public.kr_admin_log('support_'||state_value,item::text,'Обращение обработано');
end $$;
create table if not exists public.kr_service_status(
 id integer primary key check(id=1),message text not null default '' check(char_length(message)<=500),
 until_at timestamptz,updated_at timestamptz not null default now()
);
insert into public.kr_service_status(id) values(1) on conflict do nothing;
alter table public.kr_service_status enable row level security;
revoke all on public.kr_service_status from public,anon,authenticated;
create or replace function public.kr_service_info()
returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('active',until_at is not null and until_at>now(),'message',case when until_at>now() then message else '' end,'until_at',case when until_at>now() then until_at else null end) from public.kr_service_status where id=1
$$;
create or replace function public.kr_service_set(message_value text,minutes_value integer)
returns void language plpgsql security definer set search_path='' as $$
begin
 perform public.kr_admin_require(3);
 if minutes_value is null or minutes_value not in(0,30,60,180,1440) or message_value is null or char_length(message_value)>500 or (minutes_value<>0 and char_length(btrim(message_value))<5) then raise exception 'Укажите сообщение и срок';end if;
 update public.kr_service_status set message=case when minutes_value=0 then '' else btrim(message_value) end,until_at=case when minutes_value=0 then null else clock_timestamp()+make_interval(mins=>minutes_value) end,updated_at=clock_timestamp() where id=1;
 perform public.kr_admin_log('service_status','1',case when minutes_value=0 then 'Выключено' else 'Объявление о работах' end);
end $$;
revoke all on function public.kr_support_create(text,text,text),public.kr_support_mine(integer),public.kr_support_queue(text,integer),public.kr_support_reply(uuid,text,text),public.kr_service_info(),public.kr_service_set(text,integer) from public,anon,authenticated;
grant execute on function public.kr_support_create(text,text,text),public.kr_support_mine(integer),public.kr_support_queue(text,integer),public.kr_support_reply(uuid,text,text),public.kr_service_set(text,integer) to authenticated;
grant execute on function public.kr_service_info() to anon,authenticated;
commit;
