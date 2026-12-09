begin;
-- Keep retry IDs independent of message deletion, so a lost response cannot create duplicates.
create table if not exists public.kr_chat_send_receipts(
 sender uuid not null references public.kr_profiles(id) on delete cascade,
 request_id uuid not null, chat_id uuid not null, message_id uuid not null,
 created_at timestamptz not null default now(),primary key(sender,request_id)
);
alter table public.kr_chat_send_receipts enable row level security;
revoke all on public.kr_chat_send_receipts from public,anon,authenticated;
create index if not exists kr_chat_send_receipts_age on public.kr_chat_send_receipts(sender,created_at);
create or replace function public.kr_chat_send_once(cid uuid,content text,reply uuid,request_id uuid,sender_id uuid)
returns uuid language plpgsql security definer set search_path='' as $$
declare me uuid:=public.kr_active_uid(); receipt public.kr_chat_send_receipts%rowtype; mid uuid;
begin
 if me is null or me is distinct from sender_id or request_id is null or cid is null then raise exception 'Недоступно' using errcode='42501';end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(me::text||':retry:'||request_id::text,0));
 select r.* into receipt from public.kr_chat_send_receipts r where r.sender=me and r.request_id=kr_chat_send_once.request_id;
 if found then
  if receipt.chat_id<>cid then raise exception 'Неверный идентификатор отправки' using errcode='22023';end if;
  return receipt.message_id;
 end if;
 mid:=public.kr_chat_send(cid,content,'text',reply);
 -- Clear only the same saved draft, never a new draft composed on another device.
 delete from public.kr_chat_drafts d where d.cid=kr_chat_send_once.cid and d.user_id=me and btrim(d.body)=btrim(content);
 insert into public.kr_chat_send_receipts(sender,request_id,chat_id,message_id) values(me,kr_chat_send_once.request_id,cid,mid);
 delete from public.kr_chat_send_receipts where sender=me and created_at<now()-interval '7 days';
 return mid;
end $$;
revoke all on function public.kr_chat_send_once(uuid,text,uuid,uuid,uuid) from public,anon,authenticated;
grant execute on function public.kr_chat_send_once(uuid,text,uuid,uuid,uuid) to authenticated;
commit;
