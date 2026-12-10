\set ON_ERROR_STOP on
begin;
insert into auth.users(id) values ('00000000-0000-0000-0000-000000000981');
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000981',true);
insert into public.kr_profiles(id,display_name,username) values(auth.uid(),'Market test','market981');
select public.kr_city_write(null,'market','sell','Item test','Test description',100,'',null,'') as eid \gset
select public.kr_city_action(:'eid'::uuid,'publish','');
do $$ begin
 if not exists(select 1 from public.kr_city_list_v2('market','all','','','new',0,false,true,50,150)) then raise exception 'price filter missing';end if;
 if exists(select 1 from public.kr_city_list_v2('market','all','','','new',0,true,false,null,null)) then raise exception 'photo filter failed';end if;
 if exists(select 1 from public.kr_city_list_v2('market','all','','','new',0,false,false,200,300)) then raise exception 'price range failed';end if;
 begin perform public.kr_story_cleanup_candidates();raise exception 'cleanup permission leak';exception when insufficient_privilege then null;end;
end $$;
select public.kr_story_prepare('image','private','Overlay') as sid \gset
select public.kr_story_caption_style(:'sid'::uuid,true);
insert into storage.objects(bucket_id,name) values('kr-story-media',auth.uid()::text||'/'||:'sid'||'/image.jpg');
select public.kr_story_publish(:'sid'::uuid);
do $$ begin if not exists(select 1 from public.kr_story_list_v3(null) where caption_overlay) then raise exception 'overlay missing';end if;end $$;
rollback;
