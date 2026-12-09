begin;

-- Older rows stay publications: their original upload tab was never stored.

alter table public.kr_posts add column if not exists profile_section text not null default 'post';

alter table public.kr_posts drop constraint if exists kr_posts_profile_section_check;

alter table public.kr_posts add constraint kr_posts_profile_section_check check(profile_section='post' or (personal_post and profile_section=media and profile_section in ('image','video')));

create or replace function public.kr_profile_content_create(content text,kind text,section_value text)
returns uuid language plpgsql security definer set search_path='' as $$
declare me uuid:=public.kr_active_uid(); pid uuid;
begin
 if me is null or not exists(select 1 from public.kr_profiles where id=me) then raise exception 'Создайте профиль' using errcode='42501';end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(me::text||':post',0));
 if (select count(*) from public.kr_posts where author=me and created_at>now()-interval '1 minute')>=8 then raise exception 'Слишком много публикаций';end if;
 if content is null or char_length(content)>3000 or kind is null or kind not in('none','image','video') or (kind='none' and btrim(content)='') then raise exception 'Неверные параметры';end if;
 if section_value is null or section_value not in ('post','image','video') or (section_value<>'post' and section_value<>kind) then raise exception 'Неверный раздел';end if;
 insert into public.kr_posts(author,body,audience,media,poll,personal_post,profile_section,news_category,news_pinned,published_at)
 values(me,btrim(content),'members',kind,'{}',true,section_value,'general',false,case when kind='none' then now() else null end) returning id into pid;
 return pid;
end $$;

revoke all on function public.kr_profile_content_create(text,text,text) from public,anon,authenticated;

grant execute on function public.kr_profile_content_create(text,text,text) to authenticated;

create or replace function public.kr_profile_posts(target_id uuid,section_value text default 'all',page_offset integer default 0)
returns table(id uuid,body text,media text,media_key text,published_at timestamptz,reactions bigint,comments bigint,my_reaction text)
language sql stable security definer set search_path='' as $$
 select p.id,p.body,p.media,case when p.media<>'none' then public.kr_post_media_path(p.author,p.id,p.media) else '' end,p.published_at,
 0::bigint,
 (select count(*) from public.kr_comments c where c.post_id=p.id and not public.kr_chat_blocked(public.kr_active_uid(),c.author)),
 null::text
 from public.kr_posts p where p.personal_post and p.author=target_id and public.kr_can_view(target_id) and public.kr_post_visible(p.id)
 and ((section_value='all' and p.profile_section='post') or (section_value in('image','video') and p.profile_section=section_value))
 order by p.published_at desc,p.id desc limit 20 offset greatest(0,least(coalesce(page_offset,0),2000))
$$;

create or replace function public.kr_post_action(pid uuid,operation text,value text default '')
returns void language plpgsql security definer set search_path='' as $$
declare me uuid:=public.kr_active_uid(); n integer;
begin
 if not public.kr_post_visible(pid) then raise exception 'Публикация недоступна';end if;
 if operation='react' and exists(select 1 from public.kr_posts where id=pid and personal_post) then raise exception 'Реакции в профиле отключены' using errcode='42501';end if;
 if operation='react' and value in('like','love','fire','laugh','wow','sad','angry','clap') then
 insert into public.kr_post_reactions values(pid,me,value) on conflict(post_id,user_id) do update set kind=excluded.kind;
 elsif operation='unreact' then delete from public.kr_post_reactions where post_id=pid and user_id=me;
 elsif operation='save' then insert into public.kr_post_saves values(pid,me) on conflict do nothing;
 elsif operation='unsave' then delete from public.kr_post_saves where post_id=pid and user_id=me;
 elsif operation='vote' then
 if exists(select 1 from public.kr_posts where id=pid and news_poll_closes_at is not null and news_poll_closes_at<=clock_timestamp()) then raise exception 'Голосование завершено';end if;
 if value is null or value !~ '^[1-5]$' then raise exception 'Неверный голос';end if;
 n:=value::integer;
 if n>(select cardinality(poll) from public.kr_posts where id=pid) then raise exception 'Неверный голос';end if;
 insert into public.kr_post_votes values(pid,me,n) on conflict(post_id,user_id) do update set choice=excluded.choice;
 elsif operation='comment' then
 if value is null or char_length(btrim(value)) not between 1 and 500 then raise exception 'Неверный комментарий';end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(me::text||':comment',0));
 if (select count(*) from public.kr_comments where author=me and created_at>now()-interval '1 minute')>=12 then raise exception 'Слишком много комментариев';end if;
 insert into public.kr_comments(post_id,author,body) values(pid,me,btrim(value));
 elsif operation='report' then
 if value is null or char_length(btrim(value)) not between 5 and 500 then raise exception 'Укажите причину';end if;
 insert into public.kr_post_reports(post_id,reporter,reason) values(pid,me,btrim(value)) on conflict do nothing;
 else raise exception 'Неизвестное действие';end if;
end $$;

commit;

