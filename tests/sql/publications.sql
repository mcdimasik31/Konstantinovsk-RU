\set ON_ERROR_STOP on
begin;
insert into auth.users(id) values ('00000000-0000-0000-0000-000000000011'),('00000000-0000-0000-0000-000000000012');
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000011',true);
insert into public.kr_profiles(id,display_name,username,bio,discoverable) values(auth.uid(),'Author','author11','',true);
select public.kr_post_create('Городской опрос','members','none',array['Да','Нет'],null) as pid \gset
select set_config('test.pid', :'pid',true);
select public.kr_post_create('Личная запись','private','none','{}',null) as secret \gset
select set_config('test.secret', :'secret',true);
select public.kr_post_create('Фото','members','image','{}',null) as photo \gset
select set_config('test.photo', :'photo',true);
do $$ begin
 if (select count(*) from public.kr_feed('all','',0))<>2 then raise exception 'draft leaked';end if;
 begin perform public.kr_post_publish(current_setting('test.photo')::uuid);raise exception 'missing media accepted';exception when raise_exception then if sqlerrm<>'Медиа не загружено' then raise;end if;end;
end $$;
insert into storage.objects(bucket_id,name) values('kr-post-media',auth.uid()::text||'/'||current_setting('test.photo')||'/image.jpg');
select public.kr_post_publish(current_setting('test.photo')::uuid);
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000012',true);
insert into public.kr_profiles(id,display_name,username,bio,discoverable) values(auth.uid(),'Reader','reader12','',true);
do $$ begin
 if (select count(*) from public.kr_feed('all','',0))<>2 then raise exception 'private post leaked';end if;
 if not exists(select 1 from storage.objects where bucket_id='kr-post-media') then raise exception 'public media missing';end if;
 begin perform public.kr_post_edit(current_setting('test.pid')::uuid,'Foreign edit','members');raise exception 'foreign edit allowed';exception when raise_exception then if sqlerrm<>'Публикация недоступна' then raise;end if;end;
 begin perform public.kr_post_action(current_setting('test.secret')::uuid,'comment','Forbidden');raise exception 'private comment allowed';exception when raise_exception then if sqlerrm<>'Публикация недоступна' then raise;end if;end;
 begin perform public.kr_post_action(current_setting('test.pid')::uuid,'vote','3');raise exception 'invalid vote allowed';exception when raise_exception then if sqlerrm<>'Неверный голос' then raise;end if;end;
 begin perform public.kr_post_create('','members','none',array['Yes','YES'],null);raise exception 'duplicate options allowed';exception when raise_exception then if sqlerrm<>'Неверные варианты опроса' then raise;end if;end;
 begin perform count(*) from public.kr_posts;raise exception 'direct table read allowed';exception when insufficient_privilege then null;end;
end $$;
select public.kr_post_action(current_setting('test.pid')::uuid,'vote','1');
select public.kr_post_action(current_setting('test.pid')::uuid,'vote','2');
select public.kr_post_action(current_setting('test.pid')::uuid,'react','love');
select public.kr_post_action(current_setting('test.pid')::uuid,'save','');
select public.kr_post_action(current_setting('test.pid')::uuid,'comment','Привет');
select public.kr_post_create('Репост','members','none','{}',current_setting('test.pid')::uuid) as repost \gset
select set_config('test.repost', :'repost',true);
do $$ begin
 if not exists(select 1 from public.kr_feed('saved','',0) where my_vote=2 and votes=array[0,1]::bigint[] and my_reaction='love' and comments=1) then raise exception 'interaction state incorrect';end if;
 if (select count(*) from public.kr_post_comments(current_setting('test.pid')::uuid,0))<>1 then raise exception 'comment missing';end if;
end $$;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000011',true);
select public.kr_post_edit(current_setting('test.pid')::uuid,'Закрытая запись','private');
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000012',true);
do $$ begin
 if exists(select 1 from public.kr_feed('all','',0) where id in(current_setting('test.pid')::uuid,current_setting('test.repost')::uuid)) then raise exception 'repost bypassed privacy';end if;
 if exists(select 1 from public.kr_post_comments(current_setting('test.pid')::uuid,0)) then raise exception 'private comments leaked';end if;
end $$;
select public.kr_social_action('00000000-0000-0000-0000-000000000011','block');
do $$ begin
 if exists(select 1 from public.kr_feed('all','',0)) then raise exception 'blocked posts leaked';end if;
 if exists(select 1 from storage.objects where bucket_id='kr-post-media') then raise exception 'blocked media leaked';end if;
end $$;
reset role;
set local role anon;
do $$ begin
 begin perform public.kr_feed('all','',0);raise exception 'guest feed allowed';exception when insufficient_privilege then null;end;
end $$;
rollback;
