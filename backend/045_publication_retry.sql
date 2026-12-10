begin;
-- Each operation belongs to one authenticated account. Replays never create a second post.
create table if not exists public.kr_publication_requests(
 user_id uuid not null references auth.users on delete cascade,request_id uuid not null,
 scope text not null check(scope in('profile','home','community')),payload_hash bytea not null,
 post_id uuid not null,created_at timestamptz not null default now(),primary key(user_id,request_id)
);
alter table public.kr_publication_requests enable row level security;
revoke all on public.kr_publication_requests from public,anon,authenticated;
create or replace function public.kr_publication_status(request_value uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare r public.kr_publication_requests%rowtype; p public.kr_posts%rowtype; d public.kr_c_media_drafts%rowtype; keys text[]; bucket text; completed boolean:=false;
begin
 select * into r from public.kr_publication_requests where user_id=public.kr_active_uid() and request_id=request_value;
 if not found then return null;end if;
 if r.scope='community' then
 if exists(select 1 from public.kr_community_posts x where x.id=r.post_id and x.author=r.user_id and not x.deleted) then completed:=true;keys:='{}';
 else
 select * into d from public.kr_c_media_drafts where id=r.post_id and author=r.user_id;
 if not found or not public.kr_c_can_publish(d.cid,d.official) then raise exception 'Запись недоступна' using errcode='42501';end if;
 keys:=public.kr_c_asset_paths(d.cid,d.id,d.kind,d.asset_count);
 end if;
 bucket:='kr-community-post-media';
 else
 select * into p from public.kr_posts where id=r.post_id and author=r.user_id and not deleted;
 if not found then raise exception 'Запись недоступна' using errcode='42501';end if;
 completed:=p.published_at is not null;
 keys:=case when completed or p.media='none' then array[]::text[] when p.media='image' then public.kr_profile_image_paths(p.author,p.id,p.gallery_count,p.profile_removed_slots) else array[public.kr_post_media_path(p.author,p.id,p.media)] end;
 bucket:='kr-post-media';
 end if;
 return jsonb_build_object('id',r.post_id,'published',completed,'bucket',bucket,'missing',array(select k from unnest(keys) with ordinality t(k,n) where not exists(select 1 from storage.objects o where o.bucket_id=bucket and o.name=k) order by n),'keys',keys);
end $$;
create or replace function public.kr_publication_begin(request_value uuid,scope_value text,payload_value jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare me uuid:=public.kr_active_uid();r public.kr_publication_requests%rowtype;pid uuid;kind text:=payload_value->>'kind';n integer;body text:=payload_value->>'body';cid uuid;
begin
 if me is null or request_value is null or scope_value is null or scope_value not in('profile','home','community') or payload_value is null or jsonb_typeof(payload_value)<>'object' or octet_length(payload_value::text)>16000 or kind is null or kind not in('none','image','video') then raise exception 'Недоступно' using errcode='42501';end if;
 n:=(payload_value->>'count')::integer;
 if n is null or (kind='none' and n<>0) or (kind='image' and n not between 1 and 5) or (kind='video' and n<>1) or body is null or char_length(body)>3000 then raise exception 'Неверные параметры';end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(me::text||':publication:'||request_value::text,0));
 select * into r from public.kr_publication_requests where user_id=me and request_id=request_value;
 if found then
 if r.scope<>scope_value or r.payload_hash<>pg_catalog.sha256(pg_catalog.convert_to(payload_value::text,'UTF8')) then raise exception 'Параметры повторной отправки изменились' using errcode='22023';end if;
 return public.kr_publication_status(request_value);
 end if;
 if scope_value='profile' then pid:=public.kr_profile_content_create(body,kind,payload_value->>'section');
 elsif scope_value='home' then pid:=public.kr_news_create(body,'members',kind,array(select jsonb_array_elements_text(coalesce(payload_value->'poll','[]'::jsonb))),(payload_value->>'source')::uuid,payload_value->>'news',(payload_value->>'pin')::boolean);
 else
 cid:=(payload_value->>'community')::uuid;
 if kind='none' then pid:=public.kr_c_post(cid,body,(payload_value->>'official')::boolean);
 else pid:=public.kr_c_media_prepare(cid,body,(payload_value->>'official')::boolean,kind,n);end if;
 end if;
 if scope_value<>'community' and kind='image' then perform public.kr_post_gallery_prepare(pid,n-1);end if;
 insert into public.kr_publication_requests(user_id,request_id,scope,payload_hash,post_id) values(me,request_value,scope_value,pg_catalog.sha256(pg_catalog.convert_to(payload_value::text,'UTF8')),pid);
 return public.kr_publication_status(request_value);
end $$;
create or replace function public.kr_publication_finish(request_value uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare me uuid:=public.kr_active_uid();r public.kr_publication_requests%rowtype;s jsonb;
begin
 if me is null or request_value is null then raise exception 'Недоступно' using errcode='42501';end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(me::text||':publication:'||request_value::text,0));
 select * into r from public.kr_publication_requests where user_id=me and request_id=request_value;
 if not found then raise exception 'Недоступно' using errcode='42501';end if;
 s:=public.kr_publication_status(request_value);
 if (s->>'published')::boolean then return s;end if;
 if jsonb_array_length(s->'missing')<>0 then raise exception 'Не все файлы загружены';end if;
 if r.scope='community' then perform public.kr_c_media_publish(r.post_id);else perform public.kr_post_publish(r.post_id);end if;
 return public.kr_publication_status(request_value);
end $$;
revoke all on function public.kr_publication_status(uuid),public.kr_publication_begin(uuid,text,jsonb),public.kr_publication_finish(uuid) from public,anon,authenticated;
grant execute on function public.kr_publication_status(uuid),public.kr_publication_begin(uuid,text,jsonb),public.kr_publication_finish(uuid) to authenticated;
commit;
