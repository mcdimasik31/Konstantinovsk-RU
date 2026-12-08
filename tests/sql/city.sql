\set ON_ERROR_STOP on
begin;
insert into auth.users(id) values ('00000000-0000-0000-0000-000000000041'),('00000000-0000-0000-0000-000000000042');
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000041',true);
insert into public.kr_profiles(id,display_name,username,bio) values(auth.uid(),'Seller','seller41','');
select public.kr_city_write(null,'market','sell','Test market','Synthetic description',123,'Test address',null,'') as eid \gset
select set_config('test.eid', :'eid',true);
insert into storage.objects(bucket_id,name) values('kr-city-media',auth.uid()::text||'/'||current_setting('test.eid')||'/image.jpg');
select public.kr_city_action(current_setting('test.eid')::uuid,'photo_on','');
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000042',true);
insert into public.kr_profiles(id,display_name,username,bio) values(auth.uid(),'Reader','reader42','');
do $$ begin
 if exists(select 1 from public.kr_city_list('market','all','') ) then raise exception 'draft leak';end if;
 if exists(select 1 from storage.objects where bucket_id='kr-city-media') then raise exception 'draft media leak';end if;
 begin perform public.kr_city_action(current_setting('test.eid')::uuid,'publish','');raise exception 'unauthorized publish';exception when raise_exception then if sqlerrm<>'Запись недоступна' then raise;end if;end;
 begin perform count(*) from public.kr_city_entries;raise exception 'direct table access';exception when insufficient_privilege then null;end;
end $$;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000041',true);
select public.kr_city_action(current_setting('test.eid')::uuid,'publish','');
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000042',true);
do $$ begin
 if not exists(select 1 from public.kr_city_list('market','all','Test') where price=123 and photo) then raise exception 'catalog lookup';end if;
 if not exists(select 1 from storage.objects where bucket_id='kr-city-media') then raise exception 'published media missing';end if;
 begin perform public.kr_city_write(current_setting('test.eid')::uuid,'market','sell','Changed','Wrong editor',123,'',null,'');raise exception 'unauthorized edit';exception when raise_exception then if sqlerrm<>'Запись недоступна' then raise;end if;end;
 begin perform public.kr_city_write(null,'jobs','sell','Test','Invalid subtype',123,'',null,'');raise exception 'category mismatch';exception when raise_exception then if sqlerrm<>'Недопустимая категория или профиль' then raise;end if;end;
end $$;
select public.kr_city_action(current_setting('test.eid')::uuid,'save','');
select public.kr_city_action(current_setting('test.eid')::uuid,'report','Synthetic report');
do $$ begin if not exists(select 1 from public.kr_city_list('market','saved','') where saved) then raise exception 'saved missing';end if;end $$;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000041',true);
select public.kr_city_action(current_setting('test.eid')::uuid,'close','');
select public.kr_city_write(null,'ideas','idea','Test idea','Synthetic proposal',null,'',null,'') as idea \gset
select set_config('test.idea', :'idea',true);
select public.kr_city_action(current_setting('test.idea')::uuid,'publish','');
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000042',true);
do $$ begin
 if exists(select 1 from public.kr_city_list('market','saved','')) then raise exception 'closed saved leak';end if;
 if exists(select 1 from storage.objects where bucket_id='kr-city-media') then raise exception 'closed media leak';end if;
end $$;
select public.kr_city_action(current_setting('test.idea')::uuid,'support','');
select public.kr_city_action(current_setting('test.idea')::uuid,'support','');
do $$ begin if not exists(select 1 from public.kr_city_list('ideas','all','') where supported and support_count=1) then raise exception 'support dedup';end if;end $$;
select public.kr_social_action('00000000-0000-0000-0000-000000000041','block');
do $$ begin if exists(select 1 from public.kr_city_list('ideas','all','')) then raise exception 'blocked author leak';end if;end $$;
reset role;
set local role anon;
do $$ begin
 begin perform public.kr_city_list('market','all','');raise exception 'anonymous access';exception when insufficient_privilege then null;end;
end $$;
rollback;
