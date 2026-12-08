\set ON_ERROR_STOP on
begin;
insert into auth.users(id) values ('00000000-0000-0000-0000-000000000001'),('00000000-0000-0000-0000-000000000002'),('00000000-0000-0000-0000-000000000003');
insert into public.kr_roles(user_id,role) values('00000000-0000-0000-0000-000000000003','admin');
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',true);
insert into public.kr_profiles(id,display_name,username,bio) values(auth.uid(),'Alice','alice','Private Alice');
do $$ begin
 if (select count(*) from public.kr_people('search','al',0))<>0 then raise exception 'unexpected search result'; end if;
 if (select discoverable from public.kr_profiles where id=auth.uid()) then raise exception 'default discoverability'; end if;
 begin update public.kr_profiles set verified=true where id=auth.uid();raise exception 'self verification allowed';exception when insufficient_privilege then null;end;
 begin insert into public.kr_roles values(auth.uid(),'super_admin');raise exception 'role escalation allowed';exception when insufficient_privilege then null;end;
end $$;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000002',true);
insert into public.kr_profiles(id,display_name,username,bio,status,visibility,discoverable,avatar) values(auth.uid(),'Boris','boris','Friends only','Hello','friends',true,true);
insert into storage.objects(bucket_id,name) values('kr-profile-media',auth.uid()::text||'/avatar.jpg');
do $$ begin
 begin insert into storage.objects(bucket_id,name) values('kr-profile-media','00000000-0000-0000-0000-000000000001/cover.jpg');raise exception 'foreign upload allowed';exception when insufficient_privilege then null;end;
end $$;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',true);
do $$ begin
 if (select count(*) from public.kr_profiles)<>1 then raise exception 'direct profile read leaked';end if;
 if (select count(*) from public.kr_people('search','@@@',0))<>0 then raise exception 'empty handle allowed';end if;
 if not exists(select 1 from public.kr_people('search','bor',0) where username='boris' and not full_profile and bio='' and not avatar) then raise exception 'friends-only masking';end if;
 if exists(select 1 from storage.objects where bucket_id='kr-profile-media') then raise exception 'private media leaked';end if;
 begin perform public.kr_review_verification('00000000-0000-0000-0000-000000000002',true);raise exception 'review allowed';exception when raise_exception then if sqlerrm<>'Недостаточно прав' then raise;end if;end;
end $$;
select public.kr_social_action('00000000-0000-0000-0000-000000000002','request_friend');
select public.kr_social_action('00000000-0000-0000-0000-000000000002','follow');
select public.kr_request_verification('Test account verification');
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000002',true);
do $$ begin if not exists(select 1 from public.kr_people('incoming','',0) where username='alice' and friend_state='incoming') then raise exception 'missing request';end if;end $$;
select public.kr_social_action('00000000-0000-0000-0000-000000000001','accept_friend');
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',true);
do $$ begin
 if not exists(select 1 from public.kr_people('friends','',0) where username='boris' and full_profile and bio='Friends only') then raise exception 'friend access missing';end if;
 if not exists(select 1 from storage.objects where bucket_id='kr-profile-media') then raise exception 'friend media missing';end if;
end $$;
select public.kr_social_action('00000000-0000-0000-0000-000000000002','block');
do $$ begin
 if (select count(*) from public.kr_people('friends','',0))<>0 then raise exception 'friend survived block';end if;
 if (select count(*) from public.kr_people('following','',0))<>0 then raise exception 'follow survived block';end if;
 if (select count(*) from public.kr_people('search','bor',0))<>0 then raise exception 'blocked person leaked in search';end if;
 if exists(select 1 from storage.objects where bucket_id='kr-profile-media') then raise exception 'blocked media leaked';end if;
 if not exists(select 1 from public.kr_people('blocked','',0) where username='boris' and blocked and not full_profile) then raise exception 'block list missing';end if;
end $$;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000002',true);
do $$ begin
 if exists(select 1 from public.kr_people('incoming','',0)) then raise exception 'blocked request leaked';end if;
 begin perform public.kr_social_action('00000000-0000-0000-0000-000000000001','follow');raise exception 'blocked follow allowed';exception when raise_exception then if sqlerrm<>'Профиль недоступен' then raise;end if;end;
end $$;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000003',true);
do $$ begin if not exists(select 1 from public.kr_verification_queue() where username='alice') then raise exception 'admin queue missing';end if;end $$;
select public.kr_review_verification('00000000-0000-0000-0000-000000000001',true);
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',true);
do $$ begin if not (select verified from public.kr_profiles where id=auth.uid()) then raise exception 'approved badge missing';end if;end $$;
select public.kr_social_action('00000000-0000-0000-0000-000000000002','unblock');
do $$ begin if exists(select 1 from public.kr_people('blocked','',0)) then raise exception 'unblock failed';end if;end $$;
reset role;
set local role anon;
do $$ begin
 begin perform public.kr_people('search','bor',0);raise exception 'anonymous RPC allowed';exception when insufficient_privilege then null;end;
end $$;
rollback;
