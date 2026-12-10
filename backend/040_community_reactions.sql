begin;
alter table public.kr_c_post_likes add column if not exists reaction text not null default 'heart' check(reaction in('heart','like','fire','laugh','sad','wow'));
create or replace function public.kr_c_react(item uuid,reaction_value text)
returns void language plpgsql security definer set search_path='' as $$
declare me uuid:=public.kr_active_uid();cid_value uuid;
begin
 select community_id into cid_value from public.kr_community_posts where id=item;
 if not public.kr_c_discussion_access(item) or public.kr_c_restricted(cid_value) or (reaction_value is not null and reaction_value not in('heart','like','fire','laugh','sad','wow')) then raise exception 'Недоступно' using errcode='42501';end if;
 if reaction_value is null then delete from public.kr_c_post_likes where pid=item and user_id=me;
 else insert into public.kr_c_post_likes(pid,user_id,reaction) values(item,me,reaction_value) on conflict(pid,user_id) do update set reaction=excluded.reaction;end if;
end $$;
create or replace function public.kr_c_reactions_get(items uuid[])
returns table(pid uuid,reactions jsonb,mine text)
language sql stable security definer set search_path='' as $$
 select p.id,coalesce((select jsonb_object_agg(t.reaction,t.n) from (select r.reaction,count(*) n from public.kr_c_post_likes r where r.pid=p.id group by r.reaction) t),'{}'::jsonb),(select r.reaction from public.kr_c_post_likes r where r.pid=p.id and r.user_id=public.kr_active_uid())
 from public.kr_community_posts p where p.id=any(items) and cardinality(items)<=100 and public.kr_c_discussion_access(p.id)
$$;
revoke all on function public.kr_c_react(uuid,text),public.kr_c_reactions_get(uuid[]) from public,anon,authenticated;
grant execute on function public.kr_c_react(uuid,text),public.kr_c_reactions_get(uuid[]) to authenticated;
commit;
