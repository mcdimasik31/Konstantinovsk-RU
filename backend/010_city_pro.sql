begin;
-- 010: City PRO. No destructive changes to existing rows.
alter table public.kr_posts add column if not exists news_category text not null default 'general' check(news_category in('general','city','culture','utilities','sport','official','poll'));
alter table public.kr_posts add column if not exists news_pinned boolean not null default false;
alter table public.kr_posts add column if not exists news_poll_closes_at timestamptz;
create or replace function public.kr_news_meta(pid uuid,news_kind text,pin boolean)
returns void language plpgsql security definer set search_path='' as $$
begin
 perform public.kr_admin_require(1);
 if news_kind is null or news_kind not in('general','city','culture','utilities','sport','official','poll') or pin is null then raise exception 'Неверная категория';end if;
 update public.kr_posts set news_category=case when news_poll_closes_at is not null then 'poll' else news_kind end,news_pinned=pin and audience='members' where id=pid and author=public.kr_active_uid() and not deleted;
 if not found then raise exception 'Запись недоступна' using errcode='42501';end if;
end $$;
create or replace function public.kr_news_create(content text,scope text,kind text,options text[],source_id uuid,news_kind text,pin boolean)
returns uuid language plpgsql security definer set search_path='' as $$
declare pid uuid;
begin
 pid:=public.kr_post_create(content,scope,kind,options,source_id);
 perform public.kr_news_meta(pid,news_kind,pin);return pid;
end $$;
create or replace function public.kr_news_edit(pid uuid,content text,scope text,news_kind text,pin boolean)
returns void language plpgsql security definer set search_path='' as $$
begin
 perform public.kr_post_edit(pid,content,scope);perform public.kr_news_meta(pid,news_kind,pin);
end $$;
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
 where public.kr_post_visible(p.id) and (coalesce(news_kind,'')='' or p.news_category=news_kind) and char_length(coalesce(query,''))<=100 and (coalesce(btrim(query),'')='' or strpos(lower(p.body||' '||a.display_name||' '||a.username||' '||coalesce(o.body,'')),lower(btrim(query)))>0)
 and case section when 'all' then true when 'mine' then p.author=public.kr_active_uid() when 'saved' then exists(select 1 from public.kr_post_saves s where s.post_id=p.id and s.user_id=public.kr_active_uid()) when 'following' then exists(select 1 from public.kr_follows f where f.follower=public.kr_active_uid() and f.target=p.author) else false end
 order by (p.news_pinned and p.audience='members' and public.kr_admin_rank(p.author)>0) desc,p.published_at desc,p.id desc limit 20 offset greatest(0,least(coalesce(page_offset,0),2000))
$$;

create table if not exists public.kr_city_alerts(
 id uuid primary key default gen_random_uuid(),author uuid references public.kr_profiles on delete set null,title text not null check(char_length(title) between 3 and 100),
 body text not null check(char_length(body) between 3 and 1000),source_text text not null check(char_length(source_text) between 5 and 200),
 category text not null check(category in('water','power','roads','other')),created_at timestamptz not null default now(),expires_at timestamptz not null,active boolean not null default true
);
alter table public.kr_city_alerts enable row level security;
revoke all on public.kr_city_alerts from public,anon,authenticated;
create or replace function public.kr_city_alert_list()
returns table(id uuid,title text,body text,source_text text,category text,expires_at timestamptz,can_retract boolean) language sql stable security definer set search_path='' as $$
 select a.id,a.title,a.body,a.source_text,a.category,a.expires_at,(a.author=public.kr_active_uid() or public.kr_admin_rank(public.kr_active_uid())>=2)
 from public.kr_city_alerts a where a.active and a.expires_at>now() and public.kr_active_uid() is not null and exists(select 1 from public.kr_profiles where id=public.kr_active_uid()) order by a.created_at desc limit 20
$$;
create or replace function public.kr_city_alert_write(title_text text,body_text text,source_name text,alert_category text,hours integer)
returns uuid language plpgsql security definer set search_path='' as $$
declare result uuid; me uuid:=public.kr_active_uid();
begin
 perform public.kr_admin_require(1);
 if hours is null or hours not between 1 and 168 then raise exception 'Срок от 1 до 168 часов';end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(me::text||':alert',0));
 if (select count(*) from public.kr_city_alerts where author=me and created_at>now()-interval '1 hour')>=5 then raise exception 'Лимит оповещений';end if;
 insert into public.kr_city_alerts(author,title,body,source_text,category,expires_at) values(me,btrim(title_text),btrim(body_text),btrim(source_name),alert_category,now()+make_interval(hours=>hours)) returning id into result;
 perform public.kr_admin_log('city_alert',result::text,btrim(source_name));return result;
end $$;
create or replace function public.kr_city_alert_retract(item uuid,reason_text text)
returns void language plpgsql security definer set search_path='' as $$
declare rank_value integer:=public.kr_admin_require(1);
begin
 if reason_text is null or char_length(btrim(reason_text)) not between 5 and 500 then raise exception 'Укажите причину';end if;
 update public.kr_city_alerts set active=false where id=item and active and (author=public.kr_active_uid() or rank_value>=2);
 if not found then raise exception 'Недоступно' using errcode='42501';end if;
 perform public.kr_admin_log('city_alert_retract',item::text,btrim(reason_text));
end $$;
-- Optional published information. Only public place coordinates, never the device location.
create table if not exists public.kr_city_details(
 entry_id uuid primary key references public.kr_city_entries on delete cascade,
 latitude double precision,longitude double precision,hours_text text not null default '' check(char_length(hours_text)<=200),
 website text not null default '' check(char_length(website)<=300),
 check((latitude is null and longitude is null) or (latitude between -90 and 90 and longitude between -180 and 180 and latitude is not null and longitude is not null))
);
create table if not exists public.kr_event_attendance(entry_id uuid references public.kr_city_entries on delete cascade,user_id uuid references public.kr_profiles on delete cascade,primary key(entry_id,user_id));
create table if not exists public.kr_business_products(business_id uuid references public.kr_city_entries on delete cascade,product_id uuid references public.kr_city_entries on delete cascade,primary key(business_id,product_id));
create table if not exists public.kr_business_reviews(entry_id uuid references public.kr_city_entries on delete cascade,user_id uuid references public.kr_profiles on delete cascade,stars smallint not null check(stars between 1 and 5),body text not null default '' check(char_length(body)<=500),updated_at timestamptz not null default now(),hidden boolean not null default false,primary key(entry_id,user_id));
create table if not exists public.kr_city_gallery(entry_id uuid references public.kr_city_entries on delete cascade,slot smallint not null check(slot between 1 and 4),primary key(entry_id,slot));
alter table public.kr_city_details enable row level security;
alter table public.kr_event_attendance enable row level security;
alter table public.kr_business_products enable row level security;
alter table public.kr_business_reviews enable row level security;
alter table public.kr_city_gallery enable row level security;
revoke all on public.kr_city_details,public.kr_event_attendance,public.kr_business_products,public.kr_business_reviews,public.kr_city_gallery from public,anon,authenticated;
create or replace function public.kr_city_detail_write(item uuid,lat double precision,lon double precision,hours_value text,website_value text)
returns void language plpgsql security definer set search_path='' as $$
begin
 if not exists(select 1 from public.kr_city_entries e where e.id=item and e.author=public.kr_active_uid() and e.state='active' and e.category in('business','places','events')) then raise exception 'Недоступно' using errcode='42501';end if;
 if ((lat is null)<>(lon is null)) or (lat is not null and not (lat between -90 and 90 and lon between -180 and 180)) or hours_value is null or char_length(hours_value)>200 or website_value is null or char_length(website_value)>300 or (website_value<>'' and website_value !~ '^https://[A-Za-z0-9][A-Za-z0-9.-]+(/[A-Za-z0-9_./?=&%~+#-]*)?$') then raise exception 'Неверные данные';end if;
 insert into public.kr_city_details(entry_id,latitude,longitude,hours_text,website) values(item,lat,lon,btrim(hours_value),website_value) on conflict(entry_id) do update set latitude=excluded.latitude,longitude=excluded.longitude,hours_text=excluded.hours_text,website=excluded.website;
end $$;
create or replace function public.kr_city_detail(item uuid)
returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('latitude',d.latitude,'longitude',d.longitude,'hours',coalesce(d.hours_text,''),'website',coalesce(d.website,''),'going',exists(select 1 from public.kr_event_attendance r where r.entry_id=e.id and r.user_id=public.kr_active_uid()),'going_count',(select count(*) from public.kr_event_attendance r where r.entry_id=e.id and not public.kr_chat_blocked(public.kr_active_uid(),r.user_id)),'rating',(select round(avg(r.stars),1) from public.kr_business_reviews r where r.entry_id=e.id and not r.hidden and not public.kr_chat_blocked(public.kr_active_uid(),r.user_id)),'review_count',(select count(*) from public.kr_business_reviews r where r.entry_id=e.id and not r.hidden and not public.kr_chat_blocked(public.kr_active_uid(),r.user_id)),'my_review',(select jsonb_build_object('stars',r.stars,'body',r.body) from public.kr_business_reviews r where r.entry_id=e.id and r.user_id=public.kr_active_uid() and not r.hidden),'gallery',coalesce((select jsonb_agg(g.slot order by g.slot) from public.kr_city_gallery g where g.entry_id=e.id),'[]'::jsonb))
 from public.kr_city_entries e left join public.kr_city_details d on d.entry_id=e.id where e.id=item and e.state='active' and public.kr_city_visible(e.id)
$$;
create or replace function public.kr_city_map()
returns table(id uuid,title text,category text,address text,latitude double precision,longitude double precision,verified boolean)
language sql stable security definer set search_path='' as $$
 select e.id,e.title,e.category,e.address,d.latitude,d.longitude,public.kr_entity_verified('city',e.id)
 from public.kr_city_entries e join public.kr_city_details d on d.entry_id=e.id where e.category in('business','places','events') and e.state='active' and d.latitude is not null and public.kr_city_visible(e.id)
 order by public.kr_entity_verified('city',e.id) desc,e.updated_at desc,e.id limit 150
$$;
create or replace function public.kr_events_month(first_day date)
returns table(id uuid,title text,event_date date,address text,going boolean,going_count bigint,saved boolean)
language sql stable security definer set search_path='' as $$
 select e.id,e.title,e.event_date,e.address,exists(select 1 from public.kr_event_attendance r where r.entry_id=e.id and r.user_id=public.kr_active_uid()),(select count(*) from public.kr_event_attendance r where r.entry_id=e.id and not public.kr_chat_blocked(public.kr_active_uid(),r.user_id)),exists(select 1 from public.kr_city_saves r where r.entry_id=e.id and r.user_id=public.kr_active_uid())
 from public.kr_city_entries e where first_day is not null and extract(day from first_day)=1 and e.category='events' and e.state='active' and e.event_date>=first_day and e.event_date<first_day+interval '1 month' and public.kr_city_visible(e.id) order by e.event_date,e.id limit 200
$$;
create or replace function public.kr_event_going(item uuid,attend boolean)
returns void language plpgsql security definer set search_path='' as $$
declare me uuid:=public.kr_active_uid();
begin
 if attend is null or me is null then raise exception 'Недоступно';end if;
 if not attend then delete from public.kr_event_attendance where entry_id=item and user_id=me;return;end if;
 if not public.kr_city_visible(item) or not exists(select 1 from public.kr_city_entries where id=item and category='events' and state='active' and event_date>=(now() at time zone 'Europe/Moscow')::date) then raise exception 'Событие недоступно';end if;
 insert into public.kr_event_attendance values(item,me) on conflict do nothing;
end $$;
create or replace function public.kr_business_link(business uuid,product uuid,enabled boolean)
returns void language plpgsql security definer set search_path='' as $$
declare me uuid:=public.kr_active_uid();
begin
 if not exists(select 1 from public.kr_city_entries where id=business and category='business' and author=me and state='active') then raise exception 'Недоступно' using errcode='42501';end if;
 if enabled is false then delete from public.kr_business_products where business_id=business and product_id=product;return;end if;
 if enabled is null or not exists(select 1 from public.kr_city_entries where id=product and category='market' and author=me and state='active') then raise exception 'Выберите собственный активный товар' using errcode='42501';end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(business::text||':products',0));
 if (select count(*) from public.kr_business_products where business_id=business)>=50 and not exists(select 1 from public.kr_business_products where business_id=business and product_id=product) then raise exception 'Лимит товаров';end if;
 insert into public.kr_business_products values(business,product) on conflict do nothing;
end $$;
create or replace function public.kr_business_catalog(business uuid)
returns table(id uuid,title text,price numeric,description text) language sql stable security definer set search_path='' as $$
 select e.id,e.title,e.price,e.description from public.kr_business_products b join public.kr_city_entries e on e.id=b.product_id join public.kr_city_entries org on org.id=b.business_id
 where b.business_id=business and org.category='business' and org.state='active' and e.state='active' and e.category='market' and e.author=org.author and public.kr_city_visible(org.id) and public.kr_city_visible(e.id) order by e.created_at desc,e.id limit 50
$$;
create or replace function public.kr_business_review(item uuid,stars_value integer,body_value text)
returns void language plpgsql security definer set search_path='' as $$
declare me uuid:=public.kr_active_uid();
begin
 if not public.kr_city_visible(item) or not exists(select 1 from public.kr_city_entries where id=item and category='business' and state='active' and author<>me) or stars_value is null or stars_value not between 1 and 5 or body_value is null or char_length(body_value)>500 then raise exception 'Недоступно' using errcode='42501';end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(me::text||':reviews',0));
 if exists(select 1 from public.kr_business_reviews where entry_id=item and user_id=me and hidden) then raise exception 'Отзыв снят модерацией';end if;
 if (select count(*) from public.kr_business_reviews where user_id=me and updated_at>now()-interval '1 hour')>=10 then raise exception 'Лимит отзывов';end if;
 insert into public.kr_business_reviews(entry_id,user_id,stars,body) values(item,me,stars_value,btrim(body_value)) on conflict(entry_id,user_id) do update set stars=excluded.stars,body=excluded.body,updated_at=now() where not kr_business_reviews.hidden;
end $$;
create or replace function public.kr_business_reviews_list(item uuid,page_offset integer default 0)
returns table(user_id uuid,display_name text,stars smallint,body text,updated_at timestamptz)
language sql stable security definer set search_path='' as $$
 select r.user_id,p.display_name,r.stars,r.body,r.updated_at from public.kr_business_reviews r join public.kr_profiles p on p.id=r.user_id join public.kr_city_entries e on e.id=r.entry_id
 where r.entry_id=item and e.category='business' and e.state='active' and public.kr_city_visible(item) and not r.hidden and not public.kr_chat_blocked(public.kr_active_uid(),r.user_id) order by r.updated_at desc,r.user_id limit 20 offset greatest(0,least(coalesce(page_offset,0),2000))
$$;
create or replace function public.kr_business_review_remove(item uuid,reviewer uuid,reason_text text)
returns void language plpgsql security definer set search_path='' as $$
declare me uuid:=public.kr_active_uid();
begin
 if me is null then raise exception 'Недоступно' using errcode='42501';end if;
 if reviewer=me then delete from public.kr_business_reviews where entry_id=item and user_id=me and not hidden;return;end if;
 perform public.kr_admin_require(1);
 if not public.kr_staff_can_manage(public.kr_admin_rank(me),reviewer) or reason_text is null or char_length(btrim(reason_text)) not between 5 and 500 then raise exception 'Недоступно' using errcode='42501';end if;
 update public.kr_business_reviews set hidden=true where entry_id=item and user_id=reviewer and not hidden;
 if not found then raise exception 'Недоступно';end if;
 perform public.kr_admin_log('hide_business_review',item::text||':'||reviewer::text,btrim(reason_text));
end $$;
-- Additional market photos use the existing private bucket and the same visibility rules.
create or replace function public.kr_city_media_access(object_name text,writing boolean)
returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.kr_city_entries e where
 (object_name=e.author::text||'/'||e.id::text||'/image.jpg' and case when writing then e.author=public.kr_active_uid() and e.state<>'removed' else (e.author=public.kr_active_uid() and e.state<>'removed') or (e.photo and public.kr_city_visible(e.id)) end)
 or (e.category='market' and object_name in(select e.author::text||'/'||e.id::text||'/gallery-'||slot::text||'.jpg' from generate_series(1,4) slot) and
 case when writing then e.author=public.kr_active_uid() and e.state<>'removed' else (e.author=public.kr_active_uid() and e.state<>'removed') or (public.kr_city_visible(e.id) and exists(select 1 from public.kr_city_gallery g where g.entry_id=e.id and object_name=e.author::text||'/'||e.id::text||'/gallery-'||g.slot::text||'.jpg')) end))
$$;
create or replace function public.kr_city_gallery_set(item uuid,slot_value integer,enabled boolean)
returns void language plpgsql security definer set search_path='' as $$
declare me uuid:=public.kr_active_uid();
begin
 if enabled is null or slot_value is null or slot_value not between 1 and 4 or not exists(select 1 from public.kr_city_entries where id=item and author=me and category='market' and state='active') then raise exception 'Недоступно' using errcode='42501';end if;
 if enabled then
 if not exists(select 1 from storage.objects where bucket_id='kr-city-media' and name=me::text||'/'||item::text||'/gallery-'||slot_value::text||'.jpg') then raise exception 'Файл не загружен';end if;
 insert into public.kr_city_gallery values(item,slot_value) on conflict do nothing;
 else delete from public.kr_city_gallery where entry_id=item and slot=slot_value;end if;
end $$;
-- Search only data accessible through the original privacy predicates.
create or replace function public.kr_global_search(query_text text,kind_filter text default '')
returns table(kind text,id uuid,title text,subtitle text,category text)
language sql stable security definer set search_path='' as $$
 with q as(select lower(btrim(query_text)) as term where char_length(btrim(query_text)) between 2 and 70 and public.kr_active_uid() is not null),
 hits as (
 (select 'profile'::text as kind,p.id,p.display_name as title,'@'||p.username as subtitle,''::text as category from public.kr_profiles p,q where (kind_filter='' or kind_filter='profile') and p.discoverable and public.kr_can_view(p.id) and (strpos(lower(p.display_name),q.term)>0 or strpos(p.username,ltrim(q.term,'@'))>0) and char_length(ltrim(q.term,'@'))>=2 order by p.display_name,p.id limit 20)
 union all
 (select 'post',p.id,left(p.body,120),a.display_name,p.news_category from public.kr_posts p join public.kr_profiles a on a.id=p.author,q where (kind_filter='' or kind_filter='post') and public.kr_post_visible(p.id) and strpos(lower(p.body),q.term)>0 order by p.published_at desc,p.id limit 20)
 union all
 (select 'community',c.id,c.name,'@'||c.slug,c.kind from public.kr_communities c,q where (kind_filter='' or kind_filter='community') and public.kr_c_visible(c.id) and (strpos(lower(c.name),q.term)>0 or (char_length(ltrim(q.term,'@'))>=2 and strpos(c.slug,ltrim(q.term,'@'))>0)) order by c.name,c.id limit 20)
 union all
 (select 'city',e.id,e.title,left(e.address,120),e.category from public.kr_city_entries e,q where (kind_filter='' or kind_filter='city' or kind_filter=e.category) and e.state='active' and public.kr_city_visible(e.id) and strpos(lower(e.title||' '||e.description||' '||e.address),q.term)>0 order by e.updated_at desc,e.id limit 30)
 ) select h.kind,h.id,h.title,h.subtitle,h.category from hits h
$$;
revoke all on function public.kr_news_meta(uuid,text,boolean),public.kr_news_create(text,text,text,text[],uuid,text,boolean),public.kr_news_edit(uuid,text,text,text,boolean),public.kr_news_feed(text,text,integer,text),public.kr_city_alert_list(),public.kr_city_alert_write(text,text,text,text,integer),public.kr_city_alert_retract(uuid,text),public.kr_city_detail_write(uuid,double precision,double precision,text,text),public.kr_city_detail(uuid),public.kr_city_map(),public.kr_events_month(date),public.kr_event_going(uuid,boolean),public.kr_business_link(uuid,uuid,boolean),public.kr_business_catalog(uuid),public.kr_business_review(uuid,integer,text),public.kr_business_reviews_list(uuid,integer),public.kr_business_review_remove(uuid,uuid,text),public.kr_city_gallery_set(uuid,integer,boolean),public.kr_global_search(text,text) from public,anon,authenticated;
grant execute on function public.kr_news_create(text,text,text,text[],uuid,text,boolean),public.kr_news_edit(uuid,text,text,text,boolean),public.kr_news_feed(text,text,integer,text),public.kr_city_alert_list(),public.kr_city_alert_write(text,text,text,text,integer),public.kr_city_alert_retract(uuid,text),public.kr_city_detail_write(uuid,double precision,double precision,text,text),public.kr_city_detail(uuid),public.kr_city_map(),public.kr_events_month(date),public.kr_event_going(uuid,boolean),public.kr_business_link(uuid,uuid,boolean),public.kr_business_catalog(uuid),public.kr_business_review(uuid,integer,text),public.kr_business_reviews_list(uuid,integer),public.kr_business_review_remove(uuid,uuid,text),public.kr_city_gallery_set(uuid,integer,boolean),public.kr_global_search(text,text) to authenticated;
create or replace function public.kr_post_action(pid uuid,operation text,value text default '')
returns void language plpgsql security definer set search_path='' as $$
declare me uuid:=public.kr_active_uid(); n integer;
begin
 if not public.kr_post_visible(pid) then raise exception 'Публикация недоступна';end if;
 if operation='react' and value in('like','love','fire') then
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

create or replace function public.kr_city_poll_create(question text,options text[],days integer)
returns uuid language plpgsql security definer set search_path='' as $$
declare pid uuid;
begin
 perform public.kr_admin_require(1);
 if question is null or char_length(btrim(question)) not between 5 and 300 or days is null or days not between 1 and 30 or coalesce(cardinality(options),0) not between 2 and 5 then raise exception 'Неверные параметры голосования';end if;
 pid:=public.kr_news_create(question,'members','none',options,null,'poll',false);
 update public.kr_posts set news_poll_closes_at=clock_timestamp()+make_interval(days=>days) where id=pid;
 return pid;
end $$;
create or replace function public.kr_city_poll_close(pid uuid)
returns void language plpgsql security definer set search_path='' as $$
declare rank_value integer:=public.kr_admin_require(1); target uuid;
begin
 select author into target from public.kr_posts where id=pid and not deleted and news_poll_closes_at>clock_timestamp() for update;
 if target is null or not public.kr_staff_can_manage(rank_value,target) then raise exception 'Недоступно' using errcode='42501';end if;
 update public.kr_posts set news_poll_closes_at=clock_timestamp() where id=pid;
 perform public.kr_admin_log('city_poll_close',pid::text,'Досрочное завершение голосования');
end $$;
revoke all on function public.kr_city_poll_create(text,text[],integer),public.kr_city_poll_close(uuid) from public,anon,authenticated;
grant execute on function public.kr_city_poll_create(text,text[],integer),public.kr_city_poll_close(uuid) to authenticated;
commit;
