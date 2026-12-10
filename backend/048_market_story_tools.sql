begin;
create or replace function public.kr_city_list_v2(cat text,section text default 'all',query text default '',sub text default '',sort_by text default 'new',page_offset integer default 0,photo_only boolean default false,priced_only boolean default false,min_price numeric default null,max_price numeric default null)
returns table(id uuid,author_id uuid,author_name text,username text,category text,subtype text,title text,description text,price numeric,address text,event_date date,contact text,photo boolean,state text,created_at timestamptz,saved boolean,supported boolean,support_count bigint)
language sql stable security definer set search_path='' as $$
 select e.id,e.author,p.display_name,p.username,e.category,e.subtype,e.title,e.description,e.price,e.address,e.event_date,e.contact,e.photo,e.state,e.created_at,
 exists(select 1 from public.kr_city_saves s where s.entry_id=e.id and s.user_id=public.kr_active_uid()),
 exists(select 1 from public.kr_city_support s where s.entry_id=e.id and s.user_id=public.kr_active_uid()),
 (select count(*) from public.kr_city_support s where s.entry_id=e.id and not public.kr_chat_blocked(public.kr_active_uid(),s.user_id))
 from public.kr_city_entries e join public.kr_profiles p on p.id=e.author where e.category=cat and public.kr_city_visible(e.id)
 and case section when 'all' then e.state='active' when 'mine' then e.author=public.kr_active_uid() when 'saved' then e.state='active' and exists(select 1 from public.kr_city_saves s where s.entry_id=e.id and s.user_id=public.kr_active_uid()) else false end
 and (not coalesce(photo_only,false) or e.photo) and (not coalesce(priced_only,false) or e.price is not null)
 and (min_price is null or (min_price between 0 and 100000000 and e.price>=min_price)) and (max_price is null or (max_price between 0 and 100000000 and e.price<=max_price))
 and (min_price is null or max_price is null or min_price<=max_price)
 and (coalesce(sub,'')='' or e.subtype=sub) and char_length(coalesce(query,''))<=100
 and (coalesce(btrim(query),'')='' or strpos(lower(e.title||' '||e.description||' '||e.address),lower(btrim(query)))>0)
 order by case when sort_by='price_low' then e.price end asc nulls last,case when sort_by='price_high' then e.price end desc nulls last,
 case when cat='events' and sort_by='date' then e.event_date end asc nulls last,e.created_at desc,e.id limit 30 offset greatest(0,least(coalesce(page_offset,0),3000))
$$;
revoke all on function public.kr_city_list_v2(text,text,text,text,text,integer,boolean,boolean,numeric,numeric) from public,anon,authenticated;
grant execute on function public.kr_city_list_v2(text,text,text,text,text,integer,boolean,boolean,numeric,numeric) to authenticated;
create or replace function public.kr_story_cleanup_candidates() returns table(path text) language sql stable security definer set search_path='' as $$
 select o.name from storage.objects o join public.kr_stories s on o.name=s.author::text||'/'||s.id::text||case when s.kind='image' then '/image.jpg' else '/video.mp4' end
 where o.bucket_id='kr-story-media' and (s.deleted or s.expires_at<now()-interval '2 minutes')
 order by s.expires_at,s.id limit 100
$$;
revoke all on function public.kr_story_cleanup_candidates() from public,anon,authenticated;
do $$ begin if exists(select 1 from pg_roles where rolname='service_role') then execute 'grant execute on function public.kr_story_cleanup_candidates() to service_role';end if;end $$;
alter table public.kr_stories add column if not exists caption_overlay boolean not null default false;
create or replace function public.kr_story_caption_style(item uuid,overlay_value boolean) returns void language plpgsql security definer set search_path='' as $$
begin
 update public.kr_stories set caption_overlay=coalesce(overlay_value,false) where id=item and author=public.kr_active_uid() and not published and not deleted and expires_at>now();
 if not found then raise exception 'Недоступно' using errcode='42501';end if;
end $$;
create or replace function public.kr_story_list_v3(cid_value uuid default null) returns table(id uuid,author_id uuid,author_name text,kind text,caption text,created_at timestamptz,expires_at timestamptz,seen boolean,my_reaction text,community_id uuid,caption_overlay boolean) language sql stable security definer set search_path='' as $$
 select v.id,v.author_id,v.author_name,v.kind,v.caption,v.created_at,v.expires_at,v.seen,v.my_reaction,v.community_id,s.caption_overlay from public.kr_story_list_v2(cid_value) v join public.kr_stories s on s.id=v.id
 order by (v.author_id=public.kr_active_uid()) desc,v.created_at desc,v.id
$$;
revoke all on function public.kr_story_caption_style(uuid,boolean),public.kr_story_list_v3(uuid) from public,anon,authenticated;
grant execute on function public.kr_story_caption_style(uuid,boolean),public.kr_story_list_v3(uuid) to authenticated;
commit;
