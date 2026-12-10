begin;
-- Explicit access probe for the viewer. Keep internal ACL helper unexposed.
create or replace function public.kr_story_access_status(item uuid) returns boolean language sql stable security definer set search_path='' as $$
 select case when public.kr_is_active() then public.kr_story_read(item) else false end
$$;
revoke all on function public.kr_story_access_status(uuid) from public,anon,authenticated;
grant execute on function public.kr_story_access_status(uuid) to authenticated;
-- A refused or expired reaction must not look successful to the client.
create or replace function public.kr_story_seen(item uuid,reaction_value text default null) returns void language plpgsql security definer set search_path='' as $$
declare me uuid:=public.kr_active_uid();
begin
 if not public.kr_story_read(item) then raise exception 'История недоступна' using errcode='42501';end if;
 if exists(select 1 from public.kr_stories where id=item and author=me) then return;end if;
 if reaction_value is not null and reaction_value not in ('heart','fire','like') then raise exception 'Неверная реакция' using errcode='22023';end if;
 insert into public.kr_story_views(story_id,viewer,reaction) values(item,me,reaction_value) on conflict(story_id,viewer) do update set reaction=coalesce(excluded.reaction,kr_story_views.reaction);
end $$;
commit;
