\set ON_ERROR_STOP on
begin;
do $$ declare fn text;role_name text;begin
 foreach fn in array array['public.kr_story_prepare(text,text,text)','public.kr_story_prepare_community(uuid,text,text)','public.kr_story_publish(uuid)','public.kr_story_remove(uuid)','public.kr_story_list()','public.kr_story_list_v2(uuid)','public.kr_story_list_v3(uuid)','public.kr_story_seen(uuid,text)','public.kr_story_viewers(uuid)','public.kr_story_caption_style(uuid,boolean)','public.kr_story_access_status(uuid)','public.kr_story_read(uuid)','public.kr_story_asset_access(text,text)'] loop
  foreach role_name in array array['anon','authenticated'] loop
   if has_function_privilege(role_name,fn,'EXECUTE') then raise exception 'retired story endpoint accessible: %',fn;end if;
  end loop;
 end loop;
 if public.kr_story_read(null::uuid) or public.kr_story_asset_access('test','read') or public.kr_story_asset_access('test','write') then raise exception 'retired story access enabled';end if;
 if exists(select 1 from pg_policies where schemaname='storage' and tablename='objects' and policyname in ('kr_story_asset_select','kr_story_asset_insert','kr_story_asset_delete')) then raise exception 'story storage policy remains';end if;
 if exists(select 1 from storage.buckets where id='kr-story-media' and public) then raise exception 'public story bucket';end if;
 if not has_function_privilege('authenticated','public.kr_city_list_v2(text,text,text,text,text,integer,boolean,boolean,numeric,numeric)','EXECUTE') then raise exception 'market filters lost';end if;
 if to_regclass('public.kr_stories') is null or to_regclass('public.kr_story_views') is null then raise exception 'historical rows structure lost';end if;
end $$;
rollback;
