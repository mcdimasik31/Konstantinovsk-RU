\set ON_ERROR_STOP on
begin;
insert into auth.users(id) values ('00000000-0000-0000-0000-000000000151'),('00000000-0000-0000-0000-000000000152');
insert into public.kr_roles(user_id,role) values('00000000-0000-0000-0000-000000000151','moderator');
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000151',true);
insert into public.kr_profiles(id,display_name,username,bio) values(auth.uid(),'Staff 151','staff151','');
select public.kr_city_write(null,'business','shop','Map test','Map description',null,'Test address',null,'') as item \gset
select public.kr_city_action(:'item','publish','');
select public.kr_city_detail_write(:'item',47.58,41.10,'09:00–18:00','');
select set_config('test.map_item',:'item',true);
do $test$ begin
 if exists(select 1 from public.kr_city_map() where id=current_setting('test.map_item')::uuid) then raise exception 'unapproved pin';end if;
end $test$;
select public.kr_map_publish(:'item',true);
do $test$ begin
 if public.kr_map_card(current_setting('test.map_item')::uuid)->>'hours'<>'09:00–18:00' then raise exception 'map card missing';end if;
end $test$;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000152',true);
insert into public.kr_profiles(id,display_name,username,bio) values(auth.uid(),'Member 152','member152','');
do $test$ begin
 begin perform public.kr_banner_add('Test','Unauthorized');raise exception 'member advertisement';exception when insufficient_privilege then null;end;
 if not exists(select 1 from public.kr_city_map() where id=current_setting('test.map_item')::uuid) then raise exception 'approved pin missing';end if;
 begin perform public.kr_map_publish(current_setting('test.map_item')::uuid,false);raise exception 'member changed map';exception when insufficient_privilege then null;end;
end $test$;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000151',true);
select public.kr_map_publish(:'item',false);
do $test$ begin
 if exists(select 1 from public.kr_city_map() where id=current_setting('test.map_item')::uuid) then raise exception 'removed pin remained';end if;
end $test$;
reset role;
update public.kr_roles set role='admin' where user_id='00000000-0000-0000-0000-000000000151';
set local role authenticated;
select public.kr_banner_add('Banner test','Test advertisement') as banner \gset
select set_config('test.banner',:'banner',true);
do $test$ begin
 if not exists(select 1 from public.kr_banner_list() where id=current_setting('test.banner')::uuid) then raise exception 'banner missing';end if;
end $test$;
select public.kr_banner_remove(:'banner');
rollback;
