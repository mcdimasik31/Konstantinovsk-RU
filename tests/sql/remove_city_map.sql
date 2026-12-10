\set ON_ERROR_STOP on
begin;
do $$ declare fn text;role_name text;begin
 foreach fn in array array['public.kr_city_map()','public.kr_map_publish(uuid,boolean)','public.kr_map_status(uuid)','public.kr_map_card(uuid)'] loop
  foreach role_name in array array['anon','authenticated'] loop
   if has_function_privilege(role_name,fn,'EXECUTE') then raise exception 'retired map endpoint still accessible: %',fn;end if;
  end loop;
 end loop;
 if to_regclass('public.kr_map_curated') is null or to_regclass('public.kr_city_entries') is null then raise exception 'historical data structures removed';end if;
 if not has_function_privilege('authenticated','public.kr_city_detail_write(uuid,double precision,double precision,text,text)','EXECUTE') then raise exception 'city detail editing lost';end if;
end $$;
rollback;
