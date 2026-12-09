begin;
-- Edit the caption without changing its destination, visibility or attachments.
create or replace function public.kr_profile_content_edit(pid uuid,content text)
returns void language plpgsql security definer set search_path='' as $$
begin
 if content is null or char_length(content)>3000 then raise exception 'Неверные параметры';end if;
 update public.kr_posts set body=btrim(content),edited_at=now()
 where id=pid and author=public.kr_active_uid() and personal_post and not deleted and published_at is not null
 and (btrim(content)<>'' or media<>'none');
 if not found then raise exception 'Публикация недоступна' using errcode='42501';end if;
end $$;
revoke all on function public.kr_profile_content_edit(uuid,text) from public,anon,authenticated;
grant execute on function public.kr_profile_content_edit(uuid,text) to authenticated;
commit;
