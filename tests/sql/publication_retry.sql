\set ON_ERROR_STOP on
begin;
insert into auth.users(id) values ('00000000-0000-0000-0000-000000000a81'),('00000000-0000-0000-0000-000000000a82');
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000a81',true);
insert into public.kr_profiles(id,display_name,username) values(auth.uid(),'Retry owner','retrya81');
select set_config('test.req','00000000-0000-0000-0000-000000000b81',true);
select set_config('test.payload','{"body":"Retry album","kind":"image","count":2,"section":"post"}',true);
select set_config('test.result',public.kr_publication_begin(current_setting('test.req')::uuid,'profile',current_setting('test.payload')::jsonb)::text,true);
do $$ begin
 if public.kr_publication_begin(current_setting('test.req')::uuid,'profile',current_setting('test.payload')::jsonb)<>current_setting('test.result')::jsonb then raise exception 'duplicate begin';end if;
 begin perform public.kr_publication_begin(current_setting('test.req')::uuid,'profile',current_setting('test.payload')::jsonb||'{"body":"changed"}');raise exception 'changed payload accepted';exception when invalid_parameter_value then null;end;
 begin perform public.kr_publication_finish(current_setting('test.req')::uuid);raise exception 'partial publish accepted';exception when raise_exception then if sqlerrm<>'Не все файлы загружены' then raise;end if;end;
end $$;
insert into storage.objects(bucket_id,name) values('kr-post-media',current_setting('test.result')::jsonb->'keys'->>0);
do $$ begin
 if jsonb_array_length(public.kr_publication_status(current_setting('test.req')::uuid)->'missing')<>1 then raise exception 'resume status wrong';end if;
end $$;
insert into storage.objects(bucket_id,name) values('kr-post-media',current_setting('test.result')::jsonb->'keys'->>1);
select public.kr_publication_finish(current_setting('test.req')::uuid);
do $$ begin
 if (public.kr_publication_finish(current_setting('test.req')::uuid)->>'published')::boolean is not true then raise exception 'replay finish failed';end if;
 if (select count(*) from public.kr_profile_posts_v4(auth.uid(),'all',0,false,'all'))<>1 then raise exception 'duplicate post';end if;
end $$;
select set_config('test.cid',public.kr_c_create_auto('Retry group','','group','open')::text,true);
select set_config('test.cpayload',jsonb_build_object('body','Community text','kind','none','count',0,'community',current_setting('test.cid'),'official',true)::text,true);
select public.kr_publication_begin('00000000-0000-0000-0000-000000000b82','community',current_setting('test.cpayload')::jsonb);
select public.kr_publication_begin('00000000-0000-0000-0000-000000000b82','community',current_setting('test.cpayload')::jsonb);
do $$ begin
 if (select count(*) from public.kr_c_posts_media(current_setting('test.cid')::uuid,'',false,0,'all'))<>1 then raise exception 'duplicate community post';end if;
end $$;
select set_config('test.cmedia',jsonb_build_object('body','Community album','kind','image','count',2,'community',current_setting('test.cid'),'official',true)::text,true);
select set_config('test.cresult',public.kr_publication_begin('00000000-0000-0000-0000-000000000b83','community',current_setting('test.cmedia')::jsonb)::text,true);
insert into storage.objects(bucket_id,name) values('kr-community-post-media',current_setting('test.cresult')::jsonb->'keys'->>0);
do $$ begin
 if jsonb_array_length(public.kr_publication_begin('00000000-0000-0000-0000-000000000b83','community',current_setting('test.cmedia')::jsonb)->'missing')<>1 then raise exception 'community resume failed';end if;
end $$;
insert into storage.objects(bucket_id,name) values('kr-community-post-media',current_setting('test.cresult')::jsonb->'keys'->>1);
select public.kr_publication_finish('00000000-0000-0000-0000-000000000b83');
select public.kr_publication_finish('00000000-0000-0000-0000-000000000b83');
do $$ begin
 if (select count(*) from public.kr_c_posts_media(current_setting('test.cid')::uuid,'',false,0,'image'))<>1 then raise exception 'duplicate media';end if;
end $$;
reset role;
insert into public.kr_roles(user_id,role) values('00000000-0000-0000-0000-000000000a81','super_admin');
set local role authenticated;
select set_config('test.news','{"body":"City test","kind":"none","count":0,"poll":[],"source":null,"news":"general","pin":false}',true);
select public.kr_publication_begin('00000000-0000-0000-0000-000000000b84','home',current_setting('test.news')::jsonb);
select public.kr_publication_begin('00000000-0000-0000-0000-000000000b84','home',current_setting('test.news')::jsonb);
do $$ begin
 if not (public.kr_publication_status('00000000-0000-0000-0000-000000000b84')->>'published')::boolean then raise exception 'home publish failed';end if;
end $$;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000a82',true);
insert into public.kr_profiles(id,display_name,username) values(auth.uid(),'Retry reader','retrya82');
do $$ begin
 if public.kr_publication_status(current_setting('test.req')::uuid) is not null or has_table_privilege('authenticated','public.kr_publication_requests','select') then raise exception 'foreign request exposed';end if;
 begin perform public.kr_publication_finish(current_setting('test.req')::uuid);raise exception 'foreign finish accepted';exception when insufficient_privilege then null;end;
end $$;
rollback;
