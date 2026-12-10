\set ON_ERROR_STOP on
begin;
insert into auth.users(id) values ('00000000-0000-0000-0000-000000000991'),('00000000-0000-0000-0000-000000000992');
insert into auth.sessions(id,user_id) values ('00000000-0000-0000-0000-000000000993','00000000-0000-0000-0000-000000000992');
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000991',true);
insert into public.kr_profiles(id,display_name,username,visibility) values(auth.uid(),'Author','author991','members');
select public.kr_story_prepare('image','members','Test access') as sid \gset
select set_config('test.story',:'sid',true);
insert into storage.objects(bucket_id,name) values('kr-story-media',auth.uid()::text||'/'||:'sid'||'/image.jpg');
select public.kr_story_publish(:'sid'::uuid);
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000992',true);
select set_config('request.jwt.claims','{"session_id":"00000000-0000-0000-0000-000000000993","aal":"aal1"}',true);
insert into public.kr_profiles(id,display_name,username) values(auth.uid(),'Viewer','viewer992');
do $$ begin
 if not public.kr_story_access_status(current_setting('test.story')::uuid) then raise exception 'valid access refused';end if;
 perform public.kr_story_seen(current_setting('test.story')::uuid,'heart');
end $$;
reset role;
insert into auth.mfa_factors(id,user_id,status) values('00000000-0000-0000-0000-000000000994','00000000-0000-0000-0000-000000000992','verified');
set local role authenticated;
do $$ begin
 if public.kr_story_access_status(current_setting('test.story')::uuid) then raise exception 'MFA bypass';end if;
 begin perform public.kr_story_seen(current_setting('test.story')::uuid,'like');raise exception 'MFA reaction bypass';exception when insufficient_privilege then null;end;
end $$;
select set_config('request.jwt.claims','{"session_id":"00000000-0000-0000-0000-000000000993","aal":"aal2"}',true);
do $$ begin if not public.kr_story_access_status(current_setting('test.story')::uuid) then raise exception 'verified access refused';end if;end $$;
select public.kr_social_action('00000000-0000-0000-0000-000000000991','block');
do $$ begin
 if public.kr_story_access_status(current_setting('test.story')::uuid) then raise exception 'block bypass';end if;
 begin perform public.kr_story_seen(current_setting('test.story')::uuid,'like');raise exception 'blocked reaction bypass';exception when insufficient_privilege then null;end;
end $$;
reset role;
delete from auth.sessions where id='00000000-0000-0000-0000-000000000993';
set local role authenticated;
do $$ begin if public.kr_story_access_status(current_setting('test.story')::uuid) then raise exception 'revoked session bypass';end if;end $$;
reset role;
set local role anon;
do $$ begin
 begin perform public.kr_story_access_status(current_setting('test.story')::uuid);raise exception 'anonymous access';exception when insufficient_privilege then null;end;
end $$;
rollback;
