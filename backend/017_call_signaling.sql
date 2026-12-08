begin;
-- Foreground, one-to-one call signaling; clients never read the tables directly.
create table if not exists public.kr_call_sessions(
 id uuid primary key default gen_random_uuid(), chat_id uuid not null references public.kr_chats(id) on delete cascade,
 caller uuid not null references public.kr_profiles(id) on delete cascade, callee uuid not null references public.kr_profiles(id) on delete cascade,
 mode text not null check(mode in('audio','video')), state text not null default 'ringing' check(state in('ringing','accepted','ended')),
 created_at timestamptz not null default now(), expires_at timestamptz not null default now()+interval '60 seconds',
 offer jsonb not null, answer jsonb, check(caller<>callee)
);
alter table public.kr_call_sessions enable row level security;
revoke all on public.kr_call_sessions from public,anon,authenticated;
create index if not exists kr_call_sessions_participants on public.kr_call_sessions(caller,callee,expires_at);
create or replace function public.kr_call_allowed(cid uuid,peer uuid)
returns boolean language sql stable security definer set search_path='' as $$
 select public.kr_active_uid() is not null and peer<>public.kr_active_uid() and public.kr_chat_access(cid) and public.kr_chat_friends(public.kr_active_uid(),peer)
 and exists(select 1 from public.kr_chats c where c.id=cid and c.kind='direct' and ((c.direct_lo=public.kr_active_uid() and c.direct_hi=peer) or (c.direct_hi=public.kr_active_uid() and c.direct_lo=peer)))
$$;
create or replace function public.kr_call_start(cid uuid,peer uuid,mode_value text,offer_value jsonb)
returns uuid language plpgsql security definer set search_path='' as $$
declare me uuid:=public.kr_active_uid(); result uuid;
begin
 if not coalesce(public.kr_call_allowed(cid,peer),false) then raise exception 'Звонок недоступен';end if;
 if mode_value is null or mode_value not in('audio','video') or offer_value is null or jsonb_typeof(offer_value)<>'object' or offer_value->>'type' is distinct from 'offer' or coalesce(length(offer_value->>'sdp'),0) not between 1 and 65536 or octet_length(offer_value::text)>131072 then raise exception 'Неверный сигнал';end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(least(me,peer)::text||':call',0));
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(greatest(me,peer)::text||':call',0));
 if not coalesce(public.kr_call_allowed(cid,peer),false) then raise exception 'Звонок недоступен';end if;
 delete from public.kr_call_sessions where expires_at<=now();
 if exists(select 1 from public.kr_call_sessions where state<>'ended' and (caller in(me,peer) or callee in(me,peer))) then raise exception 'Абонент занят';end if;
 if (select count(*) from public.kr_call_sessions where caller=me and created_at>now()-interval '1 minute')>=5 then raise exception 'Слишком много звонков';end if;
 insert into public.kr_call_sessions(chat_id,caller,callee,mode,offer) values(cid,me,peer,mode_value,offer_value) returning id into result;
 return result;
end $$;
create or replace function public.kr_call_list()
returns table(id uuid,chat_id uuid,caller uuid,callee uuid,mode text,state text,offer jsonb,answer jsonb,expires_at timestamptz)
language sql stable security definer set search_path='' as $$
 select s.id,s.chat_id,s.caller,s.callee,s.mode,s.state,s.offer,s.answer,s.expires_at from public.kr_call_sessions s
 where s.expires_at>now() and public.kr_active_uid() in(s.caller,s.callee) and coalesce(public.kr_call_allowed(s.chat_id,case when s.caller=public.kr_active_uid() then s.callee else s.caller end),false)
$$;
create or replace function public.kr_call_answer(item uuid,answer_value jsonb)
returns void language plpgsql security definer set search_path='' as $$
begin
 if answer_value is null or jsonb_typeof(answer_value)<>'object' or answer_value->>'type' is distinct from 'answer' or coalesce(length(answer_value->>'sdp'),0) not between 1 and 65536 or octet_length(answer_value::text)>131072 then raise exception 'Неверный сигнал';end if;
 update public.kr_call_sessions s set answer=answer_value,state='accepted',expires_at=now()+interval '2 hours' where s.id=item and s.callee=public.kr_active_uid() and s.state='ringing' and s.expires_at>now() and coalesce(public.kr_call_allowed(s.chat_id,s.caller),false);
 if not found then raise exception 'Звонок недоступен';end if;
end $$;
create or replace function public.kr_call_end(item uuid)
returns void language plpgsql security definer set search_path='' as $$
begin
 update public.kr_call_sessions s set state='ended',offer='{}'::jsonb,answer=null,expires_at=least(s.expires_at,now()+interval '60 seconds') where s.id=item and public.kr_active_uid() in(s.caller,s.callee);
end $$;
revoke all on function public.kr_call_allowed(uuid,uuid),public.kr_call_start(uuid,uuid,text,jsonb),public.kr_call_list(),public.kr_call_answer(uuid,jsonb),public.kr_call_end(uuid) from public,anon,authenticated;
grant execute on function public.kr_call_start(uuid,uuid,text,jsonb),public.kr_call_list(),public.kr_call_answer(uuid,jsonb),public.kr_call_end(uuid) to authenticated;
commit;
