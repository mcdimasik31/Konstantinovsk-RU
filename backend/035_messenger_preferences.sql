begin;
alter table public.kr_chat_members add column if not exists mute_until timestamptz;
alter table public.kr_chat_members add column if not exists chat_background text not null default 'default' check(chat_background in('default','graphite','midnight','forest','plum'));
alter table public.kr_chat_members add column if not exists data_saver boolean not null default false;
create or replace function public.kr_chat_preferences_get(items uuid[])
returns table(id uuid,pinned boolean,muted boolean) language sql stable security definer set search_path='' as $$
 select m.chat_id,m.pinned,(m.muted or coalesce(m.mute_until>now(),false)) from public.kr_chat_members m where m.user_id=public.kr_active_uid() and m.chat_id=any(items) and cardinality(items)<=100 and public.kr_chat_access(m.chat_id)
$$;
create or replace function public.kr_chat_preferences_set(cid uuid,pin_value boolean,mute_value boolean)
returns void language plpgsql security definer set search_path='' as $$
begin
 if not public.kr_chat_access(cid) or pin_value is null or mute_value is null then raise exception 'Недоступно' using errcode='42501';end if;
 update public.kr_chat_members set pinned=pin_value,muted=case when mute_value=(muted or coalesce(mute_until>now(),false)) then muted else mute_value end,mute_until=case when mute_value then mute_until else null end where chat_id=cid and user_id=public.kr_active_uid();
 if not found then raise exception 'Недоступно' using errcode='42501';end if;
end $$;
create or replace function public.kr_chat_push_permitted(who uuid,event_kind text,item uuid)
returns boolean language sql stable security definer set search_path='' as $$
 select event_kind<>'message' or not exists(select 1 from public.kr_chat_members m where m.chat_id=item and m.user_id=who and (m.muted or m.mute_until>now()))
$$;
create or replace function public.kr_chat_personal_get(items uuid[])
returns table(id uuid,background text,data_saver boolean,muted boolean,mute_until timestamptz)
language sql stable security definer set search_path='' as $$
 select m.chat_id,m.chat_background,m.data_saver,m.muted,m.mute_until from public.kr_chat_members m where m.user_id=public.kr_active_uid() and m.chat_id=any(items) and cardinality(items)<=100 and public.kr_chat_access(m.chat_id)
$$;
create or replace function public.kr_chat_personal_set(cid uuid,background_value text,saver_value boolean,mute_seconds integer)
returns void language plpgsql security definer set search_path='' as $$
begin
 if not public.kr_chat_access(cid) or background_value is not null and background_value not in('default','graphite','midnight','forest','plum') or mute_seconds is not null and mute_seconds not in(-1,0,3600,28800,86400,604800) then raise exception 'Недоступно' using errcode='42501';end if;
 update public.kr_chat_members set chat_background=coalesce(background_value,chat_background),data_saver=coalesce(saver_value,data_saver),
 muted=case when mute_seconds is null then muted else mute_seconds=-1 end,
 mute_until=case when mute_seconds is null then mute_until when mute_seconds>0 then clock_timestamp()+make_interval(secs=>mute_seconds) else null end
 where chat_id=cid and user_id=public.kr_active_uid();
 if not found then raise exception 'Недоступно' using errcode='42501';end if;
 insert into public.kr_chat_signal(user_id,version) values(public.kr_active_uid(),1) on conflict(user_id) do update set version=kr_chat_signal.version+1;
end $$;
revoke all on function public.kr_chat_personal_get(uuid[]),public.kr_chat_personal_set(uuid,text,boolean,integer) from public,anon,authenticated;
grant execute on function public.kr_chat_personal_get(uuid[]),public.kr_chat_personal_set(uuid,text,boolean,integer) to authenticated;
commit;
