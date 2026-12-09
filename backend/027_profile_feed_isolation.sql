begin;

-- Keep personal publications in profile tabs only. Preserve existing rows and media.

create or replace function public.kr_news_feed(section text default 'all',query text default '',page_offset integer default 0,news_kind text default '')
returns table(id uuid,author_id uuid,author_name text,username text,verified boolean,body text,audience text,media text,media_key text,poll text[],original_id uuid,original_body text,original_author text,published_at timestamptz,edited boolean,reactions bigint,comments bigint,my_reaction text,saved boolean,my_vote integer,votes bigint[],news_category text,news_pinned boolean,news_poll_closes_at timestamptz)
language sql stable security definer set search_path='' as $$
 select p.id,p.author,a.display_name,a.username,a.verified,p.body,p.audience,p.media,
 case when p.media<>'none' then public.kr_post_media_path(p.author,p.id,p.media) else '' end,p.poll,p.original,o.body,oa.display_name,p.published_at,p.edited_at is not null,
 (select count(*) from public.kr_post_reactions r where r.post_id=p.id and not exists(select 1 from public.kr_blocks b where (b.blocker=public.kr_active_uid() and b.target=r.user_id) or (b.blocker=r.user_id and b.target=public.kr_active_uid()))),
 (select count(*) from public.kr_comments c where c.post_id=p.id and not exists(select 1 from public.kr_blocks b where (b.blocker=public.kr_active_uid() and b.target=c.author) or (b.blocker=c.author and b.target=public.kr_active_uid()))),
 (select r.kind from public.kr_post_reactions r where r.post_id=p.id and r.user_id=public.kr_active_uid()),
 exists(select 1 from public.kr_post_saves s where s.post_id=p.id and s.user_id=public.kr_active_uid()),
 (select v.choice from public.kr_post_votes v where v.post_id=p.id and v.user_id=public.kr_active_uid()),
 array(select (select count(*) from public.kr_post_votes v where v.post_id=p.id and v.choice=i and not exists(select 1 from public.kr_blocks b where (b.blocker=public.kr_active_uid() and b.target=v.user_id) or (b.blocker=v.user_id and b.target=public.kr_active_uid()))) from generate_series(1,cardinality(p.poll)) i),p.news_category,p.news_pinned and p.audience='members' and public.kr_admin_rank(p.author)>0,p.news_poll_closes_at
 from public.kr_posts p join public.kr_profiles a on a.id=p.author left join public.kr_posts o on o.id=p.original left join public.kr_profiles oa on oa.id=o.author
 where not p.personal_post and (o.id is null or not o.personal_post) and public.kr_post_visible(p.id) and (coalesce(news_kind,'')='' or p.news_category=news_kind) and char_length(coalesce(query,''))<=100 and (coalesce(btrim(query),'')='' or strpos(lower(p.body||' '||a.display_name||' '||a.username||' '||coalesce(o.body,'')),lower(btrim(query)))>0)
 and case section when 'all' then true when 'mine' then p.author=public.kr_active_uid() when 'saved' then exists(select 1 from public.kr_post_saves s where s.post_id=p.id and s.user_id=public.kr_active_uid()) when 'following' then exists(select 1 from public.kr_follows f where f.follower=public.kr_active_uid() and f.target=p.author) else false end
 order by (p.news_pinned and p.audience='members' and public.kr_admin_rank(p.author)>0) desc,p.published_at desc,p.id desc limit 20 offset greatest(0,least(coalesce(page_offset,0),2000))
$$;

create or replace function public.kr_feed(section text default 'all',query text default '',page_offset integer default 0)
returns table(id uuid,author_id uuid,author_name text,username text,verified boolean,body text,audience text,media text,media_key text,poll text[],original_id uuid,original_body text,original_author text,published_at timestamptz,edited boolean,reactions bigint,comments bigint,my_reaction text,saved boolean,my_vote integer,votes bigint[])
language sql stable security definer set search_path='' as $$
 select p.id,p.author,a.display_name,a.username,a.verified,p.body,p.audience,p.media,
 case when p.media<>'none' then public.kr_post_media_path(p.author,p.id,p.media) else '' end,p.poll,p.original,o.body,oa.display_name,p.published_at,p.edited_at is not null,
 (select count(*) from public.kr_post_reactions r where r.post_id=p.id and not exists(select 1 from public.kr_blocks b where (b.blocker=public.kr_active_uid() and b.target=r.user_id) or (b.blocker=r.user_id and b.target=public.kr_active_uid()))),
 (select count(*) from public.kr_comments c where c.post_id=p.id and not exists(select 1 from public.kr_blocks b where (b.blocker=public.kr_active_uid() and b.target=c.author) or (b.blocker=c.author and b.target=public.kr_active_uid()))),
 (select r.kind from public.kr_post_reactions r where r.post_id=p.id and r.user_id=public.kr_active_uid()),
 exists(select 1 from public.kr_post_saves s where s.post_id=p.id and s.user_id=public.kr_active_uid()),
 (select v.choice from public.kr_post_votes v where v.post_id=p.id and v.user_id=public.kr_active_uid()),
 array(select (select count(*) from public.kr_post_votes v where v.post_id=p.id and v.choice=i and not exists(select 1 from public.kr_blocks b where (b.blocker=public.kr_active_uid() and b.target=v.user_id) or (b.blocker=v.user_id and b.target=public.kr_active_uid()))) from generate_series(1,cardinality(p.poll)) i)
 from public.kr_posts p join public.kr_profiles a on a.id=p.author left join public.kr_posts o on o.id=p.original left join public.kr_profiles oa on oa.id=o.author
 where not p.personal_post and (o.id is null or not o.personal_post) and public.kr_post_visible(p.id) and char_length(coalesce(query,''))<=100 and (coalesce(btrim(query),'')='' or strpos(lower(p.body||' '||a.display_name||' '||a.username||' '||coalesce(o.body,'')),lower(btrim(query)))>0)
 and case section when 'all' then true when 'mine' then p.author=public.kr_active_uid() when 'saved' then exists(select 1 from public.kr_post_saves s where s.post_id=p.id and s.user_id=public.kr_active_uid()) when 'following' then exists(select 1 from public.kr_follows f where f.follower=public.kr_active_uid() and f.target=p.author) else false end
 order by p.published_at desc,p.id desc limit 20 offset greatest(0,least(coalesce(page_offset,0),2000))
$$;

create or replace function public.kr_global_search(query_text text,kind_filter text default '')
returns table(kind text,id uuid,title text,subtitle text,category text)
language sql stable security definer set search_path='' as $$
 with q as(select lower(btrim(query_text)) as term where char_length(btrim(query_text)) between 2 and 70 and public.kr_active_uid() is not null),
 hits as (
 (select 'profile'::text as kind,p.id,p.display_name as title,'@'||p.username as subtitle,''::text as category from public.kr_profiles p,q where (kind_filter='' or kind_filter='profile') and p.discoverable and public.kr_can_view(p.id) and (strpos(lower(p.display_name),q.term)>0 or strpos(p.username,ltrim(q.term,'@'))>0) and char_length(ltrim(q.term,'@'))>=2 order by p.display_name,p.id limit 20)
 union all
 (select 'post',p.id,left(p.body,120),a.display_name,p.news_category from public.kr_posts p join public.kr_profiles a on a.id=p.author,q where (kind_filter='' or kind_filter='post') and not p.personal_post and not exists(select 1 from public.kr_posts original_post where original_post.id=p.original and original_post.personal_post) and public.kr_post_visible(p.id) and strpos(lower(p.body),q.term)>0 order by p.published_at desc,p.id limit 20)
 union all
 (select 'community',c.id,c.name,'@'||c.slug,c.kind from public.kr_communities c,q where (kind_filter='' or kind_filter='community') and public.kr_c_visible(c.id) and (strpos(lower(c.name),q.term)>0 or (char_length(ltrim(q.term,'@'))>=2 and strpos(c.slug,ltrim(q.term,'@'))>0)) order by c.name,c.id limit 20)
 union all
 (select 'city',e.id,e.title,left(e.address,120),e.category from public.kr_city_entries e,q where (kind_filter='' or kind_filter='city' or kind_filter=e.category) and e.state='active' and public.kr_city_visible(e.id) and strpos(lower(e.title||' '||e.description||' '||e.address),q.term)>0 order by e.updated_at desc,e.id limit 30)
 ) select h.kind,h.id,h.title,h.subtitle,h.category from hits h
$$;

create or replace function public.kr_profile_posts(target_id uuid,section_value text default 'all',page_offset integer default 0)
returns table(id uuid,body text,media text,media_key text,published_at timestamptz,reactions bigint,comments bigint,my_reaction text)
language sql stable security definer set search_path='' as $$
 select p.id,p.body,p.media,case when p.media<>'none' then public.kr_post_media_path(p.author,p.id,p.media) else '' end,p.published_at,
 (select count(*) from public.kr_post_reactions r where r.post_id=p.id and not public.kr_chat_blocked(public.kr_active_uid(),r.user_id)),
 (select count(*) from public.kr_comments c where c.post_id=p.id and not public.kr_chat_blocked(public.kr_active_uid(),c.author)),
 (select r.kind from public.kr_post_reactions r where r.post_id=p.id and r.user_id=public.kr_active_uid())
 from public.kr_posts p where p.personal_post and p.author=target_id and public.kr_can_view(target_id) and public.kr_post_visible(p.id)
 and (section_value='all' or section_value=p.media and section_value in('image','video'))
 order by p.published_at desc,p.id desc limit 20 offset greatest(0,least(coalesce(page_offset,0),2000))
$$;

create or replace function public.kr_post_create(content text,scope text,kind text,options text[],source_id uuid default null)
returns uuid language plpgsql security definer set search_path='' as $$
declare me uuid:=public.kr_active_uid(); pid uuid; opt text; normalized text[]:='{}';
begin
 perform public.kr_admin_require(1);
 if me is null or not exists(select 1 from public.kr_profiles where id=me) then raise exception 'Создайте профиль';end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(me::text||':post',0));
 if (select count(*) from public.kr_posts where author=me and created_at>now()-interval '1 minute')>=8 then raise exception 'Слишком много публикаций';end if;
 if content is null or char_length(content)>3000 or scope is null or scope not in('members','friends','private') or kind is null or kind not in('none','image','video') then raise exception 'Неверные параметры';end if;
 if coalesce(cardinality(options),0) not in(0,2,3,4,5) then raise exception 'Опрос: от двух до пяти вариантов';end if;
 foreach opt in array coalesce(options,'{}') loop
  if opt is null or char_length(btrim(opt)) not between 1 and 100 or lower(btrim(opt))=any(normalized) then raise exception 'Неверные варианты опроса';end if;
  normalized:=array_append(normalized,lower(btrim(opt)));
 end loop;
 if source_id is not null then
  if not public.kr_post_visible(source_id) or not exists(select 1 from public.kr_posts where id=source_id and original is null and not personal_post and audience='members') or kind<>'none' or cardinality(normalized)>0 then raise exception 'Репост недоступен';end if;
 elsif btrim(content)='' and kind='none' and cardinality(normalized)=0 then raise exception 'Пустая публикация';end if;
 insert into public.kr_posts(author,body,audience,media,poll,original,published_at)
 values(me,btrim(content),scope,kind,coalesce(options,'{}'),source_id,case when kind='none' then now() else null end) returning id into pid;
 return pid;
end $$;

create or replace function public.kr_news_meta(pid uuid,news_kind text,pin boolean)
returns void language plpgsql security definer set search_path='' as $$
begin
 perform public.kr_admin_require(1);
 if news_kind is null or news_kind not in('general','city','culture','utilities','sport','official','poll') or pin is null then raise exception 'Неверная категория';end if;
 update public.kr_posts set news_category=case when news_poll_closes_at is not null then 'poll' else news_kind end,news_pinned=pin and audience='members' where id=pid and author=public.kr_active_uid() and not deleted and not personal_post;
 if not found then raise exception 'Запись недоступна' using errcode='42501';end if;
end $$;

commit;

