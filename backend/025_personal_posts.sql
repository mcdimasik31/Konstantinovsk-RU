begin;
-- Personal posts do not grant editorial/news publishing or pinning privileges.
alter table public.kr_posts add column if not exists personal_post boolean not null default false;
create or replace function public.kr_profile_post_create(content text,kind text)
returns uuid language plpgsql security definer set search_path='' as $$
declare me uuid:=public.kr_active_uid(); pid uuid;
begin
 if me is null or not exists(select 1 from public.kr_profiles where id=me) then raise exception 'Создайте профиль' using errcode='42501';end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(me::text||':post',0));
 if (select count(*) from public.kr_posts where author=me and created_at>now()-interval '1 minute')>=8 then raise exception 'Слишком много публикаций';end if;
 if content is null or char_length(content)>3000 or kind is null or kind not in('none','image','video') or (kind='none' and btrim(content)='') then raise exception 'Неверные параметры';end if;
 insert into public.kr_posts(author,body,audience,media,poll,personal_post,news_category,news_pinned,published_at)
 values(me,btrim(content),'members',kind,'{}',true,'general',false,case when kind='none' then now() else null end) returning id into pid;
 return pid;
end $$;
revoke all on function public.kr_profile_post_create(text,text) from public,anon,authenticated;
grant execute on function public.kr_profile_post_create(text,text) to authenticated;
create or replace function public.kr_post_gallery_prepare(pid uuid,extra integer)
returns void language plpgsql security definer set search_path='' as $$
begin
 if not exists(select 1 from public.kr_posts where id=pid and author=public.kr_active_uid() and personal_post and not deleted) then perform public.kr_admin_require(1);end if;
 if extra is null or extra not between 0 and 4 then raise exception 'Лимит фото';end if;
 update public.kr_posts set gallery_count=extra where id=pid and author=public.kr_active_uid() and not deleted and published_at is null and media='image';
 if not found then raise exception 'Недоступно' using errcode='42501';end if;
end $$;
create or replace function public.kr_post_publish(pid uuid)
returns void language plpgsql security definer set search_path='' as $$
declare p public.kr_posts%rowtype;
begin
 if not exists(select 1 from public.kr_posts where id=pid and author=public.kr_active_uid() and personal_post and not deleted) then perform public.kr_admin_require(1);end if;
 select * into p from public.kr_posts where id=pid and author=public.kr_active_uid() and not deleted for update;
 if not found then raise exception 'Публикация недоступна';end if;
 if p.media<>'none' and not exists(select 1 from storage.objects where bucket_id='kr-post-media' and name=public.kr_post_media_path(p.author,p.id,p.media)) then raise exception 'Медиа не загружено';end if;
 if exists(select 1 from generate_series(1,p.gallery_count) s where not exists(select 1 from storage.objects where bucket_id='kr-post-media' and name=p.author::text||'/'||p.id::text||'/gallery-'||s::text||'.jpg')) then raise exception 'Галерея не загружена';end if;
 update public.kr_posts set published_at=coalesce(published_at,now()) where id=pid;
end $$;
alter table public.kr_post_reactions drop constraint if exists kr_post_reactions_kind_check;
alter table public.kr_post_reactions add constraint kr_post_reactions_kind_check check(kind in('like','love','fire','laugh','wow','sad','angry','clap'));
create or replace function public.kr_post_action(pid uuid,operation text,value text default '')
returns void language plpgsql security definer set search_path='' as $$
declare me uuid:=public.kr_active_uid(); n integer;
begin
 if not public.kr_post_visible(pid) then raise exception 'Публикация недоступна';end if;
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
