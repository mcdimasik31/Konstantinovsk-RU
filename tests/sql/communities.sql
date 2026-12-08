\set ON_ERROR_STOP on
begin;
insert into auth.users(id) values ('00000000-0000-0000-0000-000000000031'),('00000000-0000-0000-0000-000000000032'),('00000000-0000-0000-0000-000000000033');
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000031',true);
insert into public.kr_profiles(id,display_name,username,bio) values(auth.uid(),'Owner','owner31','');
select public.kr_c_create('Closed city','closed_city','','channel','closed') as cid \gset
select set_config('test.cid', :'cid',true);
select public.kr_c_post(current_setting('test.cid')::uuid,'Private post',true) as pid \gset
select set_config('test.pid', :'pid',true);
select public.kr_c_post_action(current_setting('test.pid')::uuid,'pin','');
insert into storage.objects(bucket_id,name) values('kr-community-media',current_setting('test.cid')||'/avatar.jpg');
select public.kr_c_set_media(current_setting('test.cid')::uuid,'avatar',true);
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000032',true);
insert into public.kr_profiles(id,display_name,username,bio) values(auth.uid(),'Reader','reader32','');
do $$ begin
 if not exists(select 1 from public.kr_c_catalog('all','closed_city',0) where not can_read and not avatar) then raise exception 'directory visibility';end if;
 if exists(select 1 from public.kr_c_posts(current_setting('test.cid')::uuid,0)) then raise exception 'closed post leak';end if;
 if exists(select 1 from storage.objects where bucket_id='kr-community-media') then raise exception 'closed media leak';end if;
 begin perform public.kr_c_post(current_setting('test.cid')::uuid,'Unauthorized',true);raise exception 'unauthorized post';exception when raise_exception then if sqlerrm<>'Недостаточно прав' then raise;end if;end;
 begin perform count(*) from public.kr_community_members;raise exception 'direct table access';exception when insufficient_privilege then null;end;
end $$;
select public.kr_c_join(current_setting('test.cid')::uuid);
do $$ begin if exists(select 1 from public.kr_c_posts(current_setting('test.cid')::uuid,0)) then raise exception 'pending access';end if;end $$;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000031',true);
select public.kr_c_manage(current_setting('test.cid')::uuid,'00000000-0000-0000-0000-000000000032','approve');
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000032',true);
do $$ begin
 if not exists(select 1 from public.kr_c_posts(current_setting('test.cid')::uuid,0) where pinned and body='Private post' and author_id is null) then raise exception 'accepted access failed';end if;
 if not exists(select 1 from storage.objects where bucket_id='kr-community-media') then raise exception 'accepted media missing';end if;
 begin perform public.kr_c_post(current_setting('test.cid')::uuid,'Subscriber post',false);raise exception 'channel subscriber wrote';exception when raise_exception then if sqlerrm<>'Недостаточно прав' then raise;end if;end;
 begin perform public.kr_c_manage(current_setting('test.cid')::uuid,'00000000-0000-0000-0000-000000000031','admin');raise exception 'role escalation';exception when raise_exception then if sqlerrm<>'Недостаточно прав' then raise;end if;end;
end $$;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000031',true);
select public.kr_c_manage(current_setting('test.cid')::uuid,'00000000-0000-0000-0000-000000000032','moderator');
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000032',true);
select public.kr_c_post(current_setting('test.cid')::uuid,'Moderator post',true);
do $$ begin
 begin perform public.kr_c_update(current_setting('test.cid')::uuid,'Changed','','open');raise exception 'moderator changed privacy';exception when raise_exception then if sqlerrm<>'Недостаточно прав' then raise;end if;end;
end $$;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000031',true);
select public.kr_c_manage(current_setting('test.cid')::uuid,'00000000-0000-0000-0000-000000000032','ban');
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000032',true);
do $$ begin
 if exists(select 1 from public.kr_c_posts(current_setting('test.cid')::uuid,0)) then raise exception 'banned read';end if;
 if exists(select 1 from storage.objects where bucket_id='kr-community-media') then raise exception 'banned media';end if;
 begin perform public.kr_c_join(current_setting('test.cid')::uuid);raise exception 'banned join';exception when raise_exception then if sqlerrm<>'Сообщество недоступно' then raise;end if;end;
end $$;
reset role;
set local role anon;
do $$ begin
 begin perform public.kr_c_catalog('all','',0);raise exception 'anonymous catalog';exception when insufficient_privilege then null;end;
end $$;
rollback;
