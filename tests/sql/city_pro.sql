\set ON_ERROR_STOP on
begin;
insert into auth.users(id) values ('00000000-0000-0000-0000-000000000101'),('00000000-0000-0000-0000-000000000102'),('00000000-0000-0000-0000-000000000103');
insert into public.kr_roles(user_id,role) values('00000000-0000-0000-0000-000000000101','admin');
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000101',true);
insert into public.kr_profiles(id,display_name,username,bio) values(auth.uid(),'Admin 101','admin101','');
select public.kr_news_create('City news test','members','none','{}',null,'city',true) as news \gset
select public.kr_city_poll_create('Test city poll',array['Yes','No'],2) as poll \gset
select set_config('test.poll',:'poll',true);
select public.kr_city_alert_write('Test alert','Test utility alert','Test source','water',24) as alert \gset
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000102',true);
insert into public.kr_profiles(id,display_name,username,bio) values(auth.uid(),'Member 102','member102','');
select public.kr_city_write(null,'business','shop','Test business','Test shop description',null,'Test address',null,'') as business \gset
select public.kr_city_action(:'business','publish','');
select public.kr_city_detail_write(:'business',47.58,41.10,'09:00–18:00','https://example.com');
select public.kr_city_write(null,'market','sell','Test product','Test product description',100,'',null,'') as product \gset
select public.kr_city_action(:'product','publish','');
select public.kr_business_link(:'business',:'product',true);
insert into storage.objects(bucket_id,name) values('kr-city-media',auth.uid()::text||'/'||:'product'||'/gallery-1.jpg');
select public.kr_city_gallery_set(:'product',1,true);
select public.kr_city_write(null,'events','event','Test event','Test event description',null,'',(now() at time zone 'Europe/Moscow')::date+1,'') as event \gset
select public.kr_city_action(:'event','publish','');
select set_config('test.business',:'business',true),set_config('test.product',:'product',true),set_config('test.event',:'event',true),set_config('test.news',:'news',true);
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000103',true);
insert into public.kr_profiles(id,display_name,username,bio) values(auth.uid(),'Member 103','member103','');
select public.kr_event_going(:'event',true);
select public.kr_business_review(:'business',5,'Test review');
select public.kr_post_action(:'poll','vote','1');
do $test$ begin
 if not exists(select 1 from public.kr_news_feed('all','',0,'city') where id=current_setting('test.news')::uuid and news_pinned) then raise exception 'news missing';end if;
 if (select count(*) from public.kr_city_alert_list())<>1 then raise exception 'alert missing';end if;
 if not exists(select 1 from public.kr_city_map() where id=current_setting('test.business')::uuid) then raise exception 'map missing';end if;
 if not exists(select 1 from public.kr_business_catalog(current_setting('test.business')::uuid) where id=current_setting('test.product')::uuid) then raise exception 'catalog missing';end if;
 if public.kr_city_detail(current_setting('test.event')::uuid)->>'going'<>'true' then raise exception 'attendance missing';end if;
 if public.kr_city_detail(current_setting('test.business')::uuid)->>'rating'<>'5.0' then raise exception 'rating missing';end if;
 if not exists(select 1 from public.kr_global_search('Test product','market') where id=current_setting('test.product')::uuid) then raise exception 'search missing';end if;
 if not exists(select 1 from storage.objects where name='00000000-0000-0000-0000-000000000102/'||current_setting('test.product')||'/gallery-1.jpg') then raise exception 'gallery missing';end if;
 begin perform public.kr_city_alert_write('Bypass','Bypass alert','Fake source','power',24);raise exception 'member alert';exception when insufficient_privilege then null;end;
 begin perform public.kr_city_detail_write(current_setting('test.business')::uuid,0,0,'','');raise exception 'foreign edit';exception when insufficient_privilege then null;end;
 begin perform public.kr_city_gallery_set(current_setting('test.product')::uuid,1,false);raise exception 'foreign gallery';exception when insufficient_privilege then null;end;
end $test$;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000102',true);
update public.kr_profiles set visibility='private' where id=auth.uid();
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000101',true);
select public.kr_city_poll_close(:'poll');
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000103',true);
do $test$ begin
 begin perform public.kr_post_action(current_setting('test.poll')::uuid,'vote','2');raise exception 'closed poll accepted';exception when raise_exception then if sqlerrm<>'Голосование завершено' then raise;end if;end;
 if public.kr_city_detail(current_setting('test.business')::uuid) is not null or exists(select 1 from public.kr_global_search('Test product','market')) or exists(select 1 from public.kr_city_map() where id=current_setting('test.business')::uuid) or exists(select 1 from storage.objects where name='00000000-0000-0000-0000-000000000102/'||current_setting('test.product')||'/gallery-1.jpg') then raise exception 'private data leaked';end if;
end $test$;
rollback;
