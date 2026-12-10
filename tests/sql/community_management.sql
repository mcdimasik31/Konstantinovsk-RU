\set ON_ERROR_STOP on
begin;
insert into auth.users(id) values ('00000000-0000-0000-0000-000000000a51'),('00000000-0000-0000-0000-000000000a52');
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000a51',true);
insert into public.kr_profiles(id,display_name,username) values(auth.uid(),'Owner','ownera51');
select set_config('test.cid',public.kr_c_create_auto('Invite group','','group','closed')::text,true);
select set_config('test.inv',public.kr_c_invite_create(current_setting('test.cid')::uuid,24,1)::text,true);
select set_config('test.pid',public.kr_c_post(current_setting('test.cid')::uuid,'Post',true)::text,true);
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000a52',true);
insert into public.kr_profiles(id,display_name,username) values(auth.uid(),'Reader','readera52');
select public.kr_c_invite_accept(current_setting('test.inv')::uuid);
do $$ begin
 if exists(select 1 from public.kr_c_posts(current_setting('test.cid')::uuid,0)) or exists(select 1 from public.kr_c_audit_list(current_setting('test.cid')::uuid,0)) then raise exception 'pending data leak';end if;
end $$;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000a51',true);
select public.kr_c_manage(current_setting('test.cid')::uuid,'00000000-0000-0000-0000-000000000a52','approve');
select public.kr_c_restriction_set(current_setting('test.cid')::uuid,'00000000-0000-0000-0000-000000000a52',3600,'Rule violation');
do $$ begin
 if not exists(select 1 from public.kr_c_audit_list(current_setting('test.cid')::uuid,0) where action='restriction_set') then raise exception 'audit missing';end if;
 if not exists(select 1 from public.kr_c_invites_list(current_setting('test.cid')::uuid) where uses=1) then raise exception 'invite use missing';end if;
end $$;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000a52',true);
do $$ begin
 if not exists(select 1 from public.kr_c_posts(current_setting('test.cid')::uuid,0)) then raise exception 'restricted reader cannot read';end if;
 begin perform public.kr_c_post(current_setting('test.cid')::uuid,'Blocked',false);raise exception 'restriction bypassed';exception when raise_exception then if sqlerrm<>'Недостаточно прав' then raise;end if;end;
 begin perform public.kr_c_comment(current_setting('test.pid')::uuid,'Blocked');raise exception 'comment bypassed';exception when insufficient_privilege then null;end;
 begin perform public.kr_c_media_prepare(current_setting('test.cid')::uuid,'Blocked',false,'image',1);raise exception 'media bypassed';exception when insufficient_privilege then null;end;
end $$;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000a51',true);
select public.kr_c_restriction_set(current_setting('test.cid')::uuid,'00000000-0000-0000-0000-000000000a52',0,'');
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000a52',true);
select public.kr_c_post(current_setting('test.cid')::uuid,'Allowed',false);
rollback;
