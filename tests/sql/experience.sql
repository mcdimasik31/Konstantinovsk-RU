\set ON_ERROR_STOP on
begin;
insert into auth.users(id) values ('00000000-0000-0000-0000-000000000871'),('00000000-0000-0000-0000-000000000872'),('00000000-0000-0000-0000-000000000873');
insert into public.kr_roles(user_id,role) values('00000000-0000-0000-0000-000000000871','admin');
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000871',true);
insert into public.kr_profiles(id,display_name,username,bio,discoverable) values(auth.uid(),'Owner','owner871',repeat('a',500),true);
update public.kr_profiles set display_name='Changed',username='changed871' where id=auth.uid();
update public.kr_profiles set bio='Edited description' where id=auth.uid();
do $$ begin
 begin update public.kr_profiles set username='again871' where id=auth.uid();raise exception 'cooldown bypass';exception when raise_exception then if sqlerrm<>'Имя и @адрес можно менять раз в 7 дней' then raise;end if;end;
 begin update public.kr_profiles set bio=repeat('a',501) where id=auth.uid();raise exception 'oversize bio accepted';exception when check_violation then null;end;
end $$;
select set_config('test.banner',public.kr_banner_photo_prepare('','')::text,true);
insert into storage.objects(bucket_id,name) values('kr-banner-media',current_setting('test.banner')||'/photo.jpg');
select set_config('test.community',public.kr_c_create('Test group','expgroup871',repeat('b',1000),'group','open')::text,true);
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000872',true);
insert into public.kr_profiles(id,display_name,username,discoverable) values(auth.uid(),'Friend','friend872',true);
do $$ begin
 if exists(select 1 from public.kr_banner_list_v2() where id=current_setting('test.banner')::uuid) or exists(select 1 from storage.objects where bucket_id='kr-banner-media') then raise exception 'unpublished banner leaked';end if;
 begin perform public.kr_banner_photo_prepare('','');raise exception 'unauthorized banner';exception when insufficient_privilege then null;end;
end $$;
select public.kr_social_action('00000000-0000-0000-0000-000000000871','request_friend');
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000871',true);
select public.kr_social_action('00000000-0000-0000-0000-000000000872','accept_friend');
select public.kr_banner_photo_publish(current_setting('test.banner')::uuid);
select set_config('test.direct',public.kr_chat_open('00000000-0000-0000-0000-000000000872')::text,true);
select set_config('test.group',public.kr_chat_create_with_friends('New group',array['00000000-0000-0000-0000-000000000872'::uuid])::text,true);
select public.kr_chat_design_save(current_setting('test.group')::uuid,'New group',repeat('a',1000),'','');
do $$ begin if public.kr_chat_peer_profile(current_setting('test.direct')::uuid)->>'username'<>'friend872' then raise exception 'peer profile missing';end if;end $$;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000872',true);
do $$ begin
 if not exists(select 1 from public.kr_banner_list_v2() where id=current_setting('test.banner')::uuid and photo and published) or not exists(select 1 from storage.objects where bucket_id='kr-banner-media') then raise exception 'published photo unavailable';end if;
 if not exists(select 1 from public.kr_chat_invitations() where id=current_setting('test.group')::uuid) then raise exception 'group invitation missing';end if;
end $$;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000873',true);
insert into public.kr_profiles(id,display_name,username) values(auth.uid(),'Outsider','outsider873');
do $$ begin
 if public.kr_chat_peer_profile(current_setting('test.direct')::uuid) is not null then raise exception 'private peer leaked';end if;
 if exists(select 1 from public.kr_chat_mention_search(current_setting('test.group')::uuid,'')) then raise exception 'foreign roster leaked';end if;
 begin perform public.kr_chat_transfer_owner(current_setting('test.group')::uuid,auth.uid());raise exception 'unauthorized transfer';exception when insufficient_privilege then null;end;
end $$;
rollback;
