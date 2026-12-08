begin;
-- PDF only; preserve existing message access, membership and rate limits.
alter table public.kr_messages drop constraint if exists kr_messages_kind_check;
alter table public.kr_messages add constraint kr_messages_kind_check check(kind in('text','image','video','voice','document'));
create or replace function public.kr_chat_media_key(sender_id uuid,mid uuid,kind text)
returns text language sql immutable set search_path='' as $$
 select sender_id::text||'/'||mid::text||case kind when 'image' then '/image.jpg' when 'video' then '/video.mp4' when 'voice' then '/voice.m4a' when 'document' then '/document.pdf' else '/none' end
$$;
create or replace function public.kr_chat_send(cid uuid,content text,media_kind text,reply uuid default null)
returns uuid language plpgsql security definer set search_path='' as $$
declare me uuid:=public.kr_active_uid(); mid uuid;
begin
 if not public.kr_chat_access(cid) then raise exception 'Чат недоступен';end if;
 if exists(select 1 from public.kr_chats where id=cid and kind='direct' and not public.kr_chat_friends(direct_lo,direct_hi)) then raise exception 'Отправка доступна только друзьям';end if;
 if content is null or char_length(content)>4000 or media_kind is null or media_kind not in('text','image','video','voice','document') or (media_kind='text' and btrim(content)='') then raise exception 'Неверное сообщение';end if;
 if reply is not null and (not public.kr_chat_message_access(reply) or not exists(select 1 from public.kr_messages where id=reply and chat_id=cid)) then raise exception 'Ответ недоступен';end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(me::text||':message',0));
 if (select count(*) from public.kr_messages where sender=me and created_at>now()-interval '1 minute')>=60 then raise exception 'Слишком много сообщений';end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(cid::text,0));
 if not public.kr_chat_access(cid) then raise exception 'Чат недоступен';end if;
 insert into public.kr_messages(chat_id,sender,body,kind,reply_to,sent_at) values(cid,me,btrim(content),media_kind,reply,case when media_kind='text' then clock_timestamp() else null end) returning id into mid;
 if media_kind='text' then perform public.kr_chat_notify(cid);end if;
 return mid;
end $$;
update storage.buckets set allowed_mime_types=array['image/jpeg','video/mp4','audio/mp4','audio/m4a','audio/x-m4a','application/pdf'] where id='kr-chat-media';
commit;
