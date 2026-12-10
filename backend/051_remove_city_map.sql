begin;
-- Retire interactive map endpoints while preserving organizations, addresses and historical records.
revoke all on function public.kr_city_map(),public.kr_map_publish(uuid,boolean),public.kr_map_status(uuid),public.kr_map_card(uuid) from public,anon,authenticated;
-- Preserve existing coordinates when changing hours or website. New clients send null coordinates.
create or replace function public.kr_city_detail_write(item uuid,lat double precision,lon double precision,hours_value text,website_value text)
returns void language plpgsql security definer set search_path='' as $
begin
 if not exists(select 1 from public.kr_city_entries e where e.id=item and e.author=public.kr_active_uid() and e.state='active' and e.category in('business','places','events')) then raise exception 'Недоступно' using errcode='42501';end if;
 if hours_value is null or char_length(hours_value)>200 or website_value is null or char_length(website_value)>300 or (website_value<>'' and website_value !~ '^https://[A-Za-z0-9][A-Za-z0-9.-]+(/[A-Za-z0-9_./?=&%~+#-]*)?
-- Refresh the migration inventory after retiring map endpoints.
create or replace function public.kr_admin_beta_readiness()
returns table(section text,check_name text,ok boolean)
language plpgsql stable security definer set search_path='' as $$
begin
 perform public.kr_admin_require(2);
 return query
 select 'migration'::text, m.migration,coalesce(m.installed,false)
 from (values
 ('001_accounts.sql',to_regclass('public.kr_profiles') is not null and to_regclass('public.kr_roles') is not null),
 ('002_profiles_pro.sql',to_regclass('public.kr_friendships') is not null and to_regprocedure('public.kr_people(text,text,integer)') is not null),
 ('003_publications_pro.sql',to_regclass('public.kr_posts') is not null and to_regprocedure('public.kr_post_publish(uuid)') is not null),
 ('004_messenger_pro.sql',to_regclass('public.kr_chats') is not null and to_regclass('public.kr_messages') is not null),
 ('005_communities_pro.sql',to_regclass('public.kr_communities') is not null and to_regclass('public.kr_community_posts') is not null),
 ('006_city_services.sql',to_regclass('public.kr_city_entries') is not null),
 ('007_admin_pro.sql',to_regclass('public.kr_admin_audit') is not null and to_regclass('public.kr_suspensions') is not null),
 ('008_technical_pro.sql',to_regclass('public.kr_push_queue') is not null and to_regprocedure('public.kr_push_claim()') is not null),
 ('009_governance.sql',to_regclass('public.kr_share_links') is not null and to_regclass('public.kr_official_chat') is not null),
 ('010_city_pro.sql',to_regclass('public.kr_city_alerts') is not null and to_regprocedure('public.kr_news_feed(text,text,integer,text)') is not null),
 ('011_social_pro.sql',to_regclass('public.kr_message_reactions') is not null and to_regclass('public.kr_chat_drafts') is not null),
 ('012_control_pro.sql',to_regclass('public.kr_spam_limits') is not null and to_regclass('public.kr_restore_queue') is not null),
 ('013_chat_design.sql',to_regclass('public.kr_chat_design') is not null and to_regclass('public.kr_business_branding') is not null),
 ('014_chat_experience.sql',to_regclass('public.kr_chat_hidden') is not null and to_regprocedure('public.kr_chat_hide_for_me(uuid)') is not null),
 ('015_urban_map.sql',to_regclass('public.kr_ad_banners') is not null and to_regclass('public.kr_map_curated') is not null),
 ('016_chat_documents.sql',exists(select 1 from pg_constraint where conrelid=to_regclass('public.kr_messages') and conname='kr_messages_kind_check' and pg_get_constraintdef(oid) like '%document%')),
 ('017_call_signaling.sql',to_regclass('public.kr_call_sessions') is not null),
 ('018_friend_request_notices.sql',to_regprocedure('public.kr_notice_friend_request_trigger()') is not null),
 ('019_social_design.sql',to_regclass('public.kr_community_preferences') is not null and to_regclass('public.kr_community_reviews') is not null and to_regprocedure('public.kr_admin_push_test(text)') is not null),
 ('020_experience.sql',to_regprocedure('public.kr_profile_identity_guard()') is not null and to_regprocedure('public.kr_banner_list_v2()') is not null and to_regprocedure('public.kr_chat_create_with_friends(text,uuid[])') is not null),
 ('021_release_push.sql',to_regprocedure('public.kr_push_claim_v2()') is not null and to_regprocedure('public.kr_notice_friend_reply(uuid,boolean)') is not null),
 ('022_release_management.sql',to_regprocedure('public.kr_public_profile(uuid)') is not null and to_regprocedure('public.kr_admin_communities(text,text,integer)') is not null),
 ('023_profile_community_polish.sql',to_regprocedure('public.kr_profile_connections(uuid,text,integer)') is not null and to_regprocedure('public.kr_c_create_auto(text,text,text,text)') is not null and to_regprocedure('public.kr_c_kick(uuid,uuid,text)') is not null),
 ('024_profile_media_purge.sql',to_regprocedure('public.kr_profile_posts(uuid,text,integer)') is not null and to_regprocedure('public.kr_admin_community_purge(uuid,text,boolean)') is not null),
 ('025_personal_posts.sql',to_regprocedure('public.kr_profile_post_create(text,text)') is not null),
 ('026_speed_outbox.sql',to_regprocedure('public.kr_chat_send_once(uuid,text,uuid,uuid,uuid)') is not null),
 ('027_profile_feed_isolation.sql',coalesce(pg_get_functiondef(to_regprocedure('public.kr_news_feed(text,text,integer,text)')) like '%not p.personal_post%',false)),
 ('028_profile_content_sections.sql',to_regprocedure('public.kr_profile_content_create(text,text,text)') is not null),
 ('029_profile_content_management.sql',to_regprocedure('public.kr_profile_content_edit(uuid,text)') is not null),
 ('030_profile_actions_pro.sql',to_regprocedure('public.kr_profile_content_batch(uuid[],text)') is not null and to_regprocedure('public.kr_profile_posts_v2(uuid,text,integer,boolean)') is not null),
 ('031_profile_album_management.sql',to_regprocedure('public.kr_profile_photo_remove(uuid,text)') is not null),
 ('032_messenger_actions.sql',to_regprocedure('public.kr_chat_batch(uuid,uuid[],text,uuid)') is not null and to_regprocedure('public.kr_chat_archive_list()') is not null),
 ('033_messenger_library.sql',to_regprocedure('public.kr_chat_context(uuid,uuid)') is not null and to_regprocedure('public.kr_chat_bookmarks_list(integer)') is not null and to_regprocedure('public.kr_chat_pin_set(uuid,uuid,boolean)') is not null),
 ('034_messenger_timers.sql',to_regprocedure('public.kr_chat_timer_run()') is not null and to_regprocedure('public.kr_chat_schedule(uuid,text,timestamptz)') is not null),
 ('035_messenger_preferences.sql',to_regprocedure('public.kr_chat_personal_set(uuid,text,boolean,integer)') is not null),
 ('036_community_pro.sql',to_regprocedure('public.kr_c_policy_set(uuid,text,boolean,boolean)') is not null and to_regprocedure('public.kr_c_requests_batch(uuid,uuid[],text)') is not null),
 ('037_community_media.sql',to_regprocedure('public.kr_c_media_publish(uuid)') is not null and to_regprocedure('public.kr_c_posts_media(uuid,text,boolean,integer,text)') is not null),
 ('038_community_polls.sql',to_regprocedure('public.kr_c_poll_create(uuid,text,text[],boolean)') is not null and to_regprocedure('public.kr_c_kick_history(uuid,integer)') is not null),
 ('039_community_management.sql',to_regprocedure('public.kr_c_invite_accept(uuid)') is not null and to_regprocedure('public.kr_c_restriction_set(uuid,uuid,integer,text)') is not null),
 ('040_community_reactions.sql',to_regprocedure('public.kr_c_react(uuid,text)') is not null),
 ('041_security_ultra.sql',to_regprocedure('public.kr_session_touch(text,text)') is not null and to_regprocedure('public.kr_my_sessions_v2()') is not null),
 ('042_security_mfa.sql',to_regprocedure('public.kr_mfa_required()') is not null and to_regprocedure('public.kr_security_alerts()') is not null and to_regprocedure('public.kr_friend_requests_set(boolean)') is not null),
 ('043_beta_support.sql',to_regprocedure('public.kr_support_create(text,text,text)') is not null and to_regprocedure('public.kr_service_info()') is not null),
 ('044_profile_gallery.sql',to_regprocedure('public.kr_profile_posts_v4(uuid,text,integer,boolean,text)') is not null and to_regprocedure('public.kr_profile_photo_albums(uuid,boolean)') is not null),
 ('045_publication_retry.sql',to_regprocedure('public.kr_publication_begin(uuid,text,jsonb)') is not null and to_regprocedure('public.kr_publication_finish(uuid)') is not null),
 ('046_stories_pro.sql',to_regclass('public.kr_stories') is not null and to_regprocedure('public.kr_story_list()') is not null),
 ('047_community_stories.sql',to_regprocedure('public.kr_story_list_v2(uuid)') is not null and to_regprocedure('public.kr_story_prepare_community(uuid,text,text)') is not null),
 ('048_market_story_tools.sql',to_regprocedure('public.kr_city_list_v2(text,text,text,text,text,integer,boolean,boolean,numeric,numeric)') is not null and to_regprocedure('public.kr_story_cleanup_candidates()') is not null and to_regprocedure('public.kr_story_list_v3(uuid)') is not null),
 ('049_story_security.sql',to_regprocedure('public.kr_story_access_status(uuid)') is not null),
 ('050_beta_readiness.sql',to_regprocedure('public.kr_admin_beta_readiness()') is not null),
 ('051_remove_city_map.sql',to_regprocedure('public.kr_city_map()') is not null and not has_function_privilege('authenticated','public.kr_city_map()','EXECUTE') and not has_function_privilege('authenticated','public.kr_map_publish(uuid,boolean)','EXECUTE') and not has_function_privilege('authenticated','public.kr_map_status(uuid)','EXECUTE') and not has_function_privilege('authenticated','public.kr_map_card(uuid)','EXECUTE'))
) as m(migration,installed)
 union all
 select 'storage'::text,b.bucket,exists(select 1 from storage.buckets s where s.id=b.bucket and s.public is false)
 from (values ('kr-profile-media'),('kr-community-media'),('kr-city-media'),('kr-chat-media'),('kr-story-media')) as b(bucket)
 union all
 select 'security'::text,'story_tables_rls',coalesce((select relrowsecurity from pg_catalog.pg_class where oid=to_regclass('public.kr_stories')),false) and coalesce((select relrowsecurity from pg_catalog.pg_class where oid=to_regclass('public.kr_story_views')),false)
 union all
 select 'security'::text,'story_cleanup_service_only',case when to_regprocedure('public.kr_story_cleanup_candidates()') is null then false else not has_function_privilege('authenticated','public.kr_story_cleanup_candidates()','EXECUTE') and not has_function_privilege('anon','public.kr_story_cleanup_candidates()','EXECUTE') end
 union all
 select 'security'::text,'story_probe_authenticated_only',case when to_regprocedure('public.kr_story_access_status(uuid)') is null then false else has_function_privilege('authenticated','public.kr_story_access_status(uuid)','EXECUTE') and not has_function_privilege('anon','public.kr_story_access_status(uuid)','EXECUTE') end
 order by 1,2;
end $$;
revoke all on function public.kr_admin_beta_readiness() from public,anon,authenticated;
grant execute on function public.kr_admin_beta_readiness() to authenticated;
commit;
) then raise exception 'Неверные данные';end if;
 insert into public.kr_city_details(entry_id,hours_text,website) values(item,btrim(hours_value),website_value) on conflict(entry_id) do update set hours_text=excluded.hours_text,website=excluded.website;
end $;

-- Refresh the migration inventory after retiring map endpoints.
create or replace function public.kr_admin_beta_readiness()
returns table(section text,check_name text,ok boolean)
language plpgsql stable security definer set search_path='' as $$
begin
 perform public.kr_admin_require(2);
 return query
 select 'migration'::text, m.migration,coalesce(m.installed,false)
 from (values
 ('001_accounts.sql',to_regclass('public.kr_profiles') is not null and to_regclass('public.kr_roles') is not null),
 ('002_profiles_pro.sql',to_regclass('public.kr_friendships') is not null and to_regprocedure('public.kr_people(text,text,integer)') is not null),
 ('003_publications_pro.sql',to_regclass('public.kr_posts') is not null and to_regprocedure('public.kr_post_publish(uuid)') is not null),
 ('004_messenger_pro.sql',to_regclass('public.kr_chats') is not null and to_regclass('public.kr_messages') is not null),
 ('005_communities_pro.sql',to_regclass('public.kr_communities') is not null and to_regclass('public.kr_community_posts') is not null),
 ('006_city_services.sql',to_regclass('public.kr_city_entries') is not null),
 ('007_admin_pro.sql',to_regclass('public.kr_admin_audit') is not null and to_regclass('public.kr_suspensions') is not null),
 ('008_technical_pro.sql',to_regclass('public.kr_push_queue') is not null and to_regprocedure('public.kr_push_claim()') is not null),
 ('009_governance.sql',to_regclass('public.kr_share_links') is not null and to_regclass('public.kr_official_chat') is not null),
 ('010_city_pro.sql',to_regclass('public.kr_city_alerts') is not null and to_regprocedure('public.kr_news_feed(text,text,integer,text)') is not null),
 ('011_social_pro.sql',to_regclass('public.kr_message_reactions') is not null and to_regclass('public.kr_chat_drafts') is not null),
 ('012_control_pro.sql',to_regclass('public.kr_spam_limits') is not null and to_regclass('public.kr_restore_queue') is not null),
 ('013_chat_design.sql',to_regclass('public.kr_chat_design') is not null and to_regclass('public.kr_business_branding') is not null),
 ('014_chat_experience.sql',to_regclass('public.kr_chat_hidden') is not null and to_regprocedure('public.kr_chat_hide_for_me(uuid)') is not null),
 ('015_urban_map.sql',to_regclass('public.kr_ad_banners') is not null and to_regclass('public.kr_map_curated') is not null),
 ('016_chat_documents.sql',exists(select 1 from pg_constraint where conrelid=to_regclass('public.kr_messages') and conname='kr_messages_kind_check' and pg_get_constraintdef(oid) like '%document%')),
 ('017_call_signaling.sql',to_regclass('public.kr_call_sessions') is not null),
 ('018_friend_request_notices.sql',to_regprocedure('public.kr_notice_friend_request_trigger()') is not null),
 ('019_social_design.sql',to_regclass('public.kr_community_preferences') is not null and to_regclass('public.kr_community_reviews') is not null and to_regprocedure('public.kr_admin_push_test(text)') is not null),
 ('020_experience.sql',to_regprocedure('public.kr_profile_identity_guard()') is not null and to_regprocedure('public.kr_banner_list_v2()') is not null and to_regprocedure('public.kr_chat_create_with_friends(text,uuid[])') is not null),
 ('021_release_push.sql',to_regprocedure('public.kr_push_claim_v2()') is not null and to_regprocedure('public.kr_notice_friend_reply(uuid,boolean)') is not null),
 ('022_release_management.sql',to_regprocedure('public.kr_public_profile(uuid)') is not null and to_regprocedure('public.kr_admin_communities(text,text,integer)') is not null),
 ('023_profile_community_polish.sql',to_regprocedure('public.kr_profile_connections(uuid,text,integer)') is not null and to_regprocedure('public.kr_c_create_auto(text,text,text,text)') is not null and to_regprocedure('public.kr_c_kick(uuid,uuid,text)') is not null),
 ('024_profile_media_purge.sql',to_regprocedure('public.kr_profile_posts(uuid,text,integer)') is not null and to_regprocedure('public.kr_admin_community_purge(uuid,text,boolean)') is not null),
 ('025_personal_posts.sql',to_regprocedure('public.kr_profile_post_create(text,text)') is not null),
 ('026_speed_outbox.sql',to_regprocedure('public.kr_chat_send_once(uuid,text,uuid,uuid,uuid)') is not null),
 ('027_profile_feed_isolation.sql',coalesce(pg_get_functiondef(to_regprocedure('public.kr_news_feed(text,text,integer,text)')) like '%not p.personal_post%',false)),
 ('028_profile_content_sections.sql',to_regprocedure('public.kr_profile_content_create(text,text,text)') is not null),
 ('029_profile_content_management.sql',to_regprocedure('public.kr_profile_content_edit(uuid,text)') is not null),
 ('030_profile_actions_pro.sql',to_regprocedure('public.kr_profile_content_batch(uuid[],text)') is not null and to_regprocedure('public.kr_profile_posts_v2(uuid,text,integer,boolean)') is not null),
 ('031_profile_album_management.sql',to_regprocedure('public.kr_profile_photo_remove(uuid,text)') is not null),
 ('032_messenger_actions.sql',to_regprocedure('public.kr_chat_batch(uuid,uuid[],text,uuid)') is not null and to_regprocedure('public.kr_chat_archive_list()') is not null),
 ('033_messenger_library.sql',to_regprocedure('public.kr_chat_context(uuid,uuid)') is not null and to_regprocedure('public.kr_chat_bookmarks_list(integer)') is not null and to_regprocedure('public.kr_chat_pin_set(uuid,uuid,boolean)') is not null),
 ('034_messenger_timers.sql',to_regprocedure('public.kr_chat_timer_run()') is not null and to_regprocedure('public.kr_chat_schedule(uuid,text,timestamptz)') is not null),
 ('035_messenger_preferences.sql',to_regprocedure('public.kr_chat_personal_set(uuid,text,boolean,integer)') is not null),
 ('036_community_pro.sql',to_regprocedure('public.kr_c_policy_set(uuid,text,boolean,boolean)') is not null and to_regprocedure('public.kr_c_requests_batch(uuid,uuid[],text)') is not null),
 ('037_community_media.sql',to_regprocedure('public.kr_c_media_publish(uuid)') is not null and to_regprocedure('public.kr_c_posts_media(uuid,text,boolean,integer,text)') is not null),
 ('038_community_polls.sql',to_regprocedure('public.kr_c_poll_create(uuid,text,text[],boolean)') is not null and to_regprocedure('public.kr_c_kick_history(uuid,integer)') is not null),
 ('039_community_management.sql',to_regprocedure('public.kr_c_invite_accept(uuid)') is not null and to_regprocedure('public.kr_c_restriction_set(uuid,uuid,integer,text)') is not null),
 ('040_community_reactions.sql',to_regprocedure('public.kr_c_react(uuid,text)') is not null),
 ('041_security_ultra.sql',to_regprocedure('public.kr_session_touch(text,text)') is not null and to_regprocedure('public.kr_my_sessions_v2()') is not null),
 ('042_security_mfa.sql',to_regprocedure('public.kr_mfa_required()') is not null and to_regprocedure('public.kr_security_alerts()') is not null and to_regprocedure('public.kr_friend_requests_set(boolean)') is not null),
 ('043_beta_support.sql',to_regprocedure('public.kr_support_create(text,text,text)') is not null and to_regprocedure('public.kr_service_info()') is not null),
 ('044_profile_gallery.sql',to_regprocedure('public.kr_profile_posts_v4(uuid,text,integer,boolean,text)') is not null and to_regprocedure('public.kr_profile_photo_albums(uuid,boolean)') is not null),
 ('045_publication_retry.sql',to_regprocedure('public.kr_publication_begin(uuid,text,jsonb)') is not null and to_regprocedure('public.kr_publication_finish(uuid)') is not null),
 ('046_stories_pro.sql',to_regclass('public.kr_stories') is not null and to_regprocedure('public.kr_story_list()') is not null),
 ('047_community_stories.sql',to_regprocedure('public.kr_story_list_v2(uuid)') is not null and to_regprocedure('public.kr_story_prepare_community(uuid,text,text)') is not null),
 ('048_market_story_tools.sql',to_regprocedure('public.kr_city_list_v2(text,text,text,text,text,integer,boolean,boolean,numeric,numeric)') is not null and to_regprocedure('public.kr_story_cleanup_candidates()') is not null and to_regprocedure('public.kr_story_list_v3(uuid)') is not null),
 ('049_story_security.sql',to_regprocedure('public.kr_story_access_status(uuid)') is not null),
 ('050_beta_readiness.sql',to_regprocedure('public.kr_admin_beta_readiness()') is not null),
 ('051_remove_city_map.sql',to_regprocedure('public.kr_city_map()') is not null and not has_function_privilege('authenticated','public.kr_city_map()','EXECUTE') and not has_function_privilege('authenticated','public.kr_map_publish(uuid,boolean)','EXECUTE') and not has_function_privilege('authenticated','public.kr_map_status(uuid)','EXECUTE') and not has_function_privilege('authenticated','public.kr_map_card(uuid)','EXECUTE'))
) as m(migration,installed)
 union all
 select 'storage'::text,b.bucket,exists(select 1 from storage.buckets s where s.id=b.bucket and s.public is false)
 from (values ('kr-profile-media'),('kr-community-media'),('kr-city-media'),('kr-chat-media'),('kr-story-media')) as b(bucket)
 union all
 select 'security'::text,'story_tables_rls',coalesce((select relrowsecurity from pg_catalog.pg_class where oid=to_regclass('public.kr_stories')),false) and coalesce((select relrowsecurity from pg_catalog.pg_class where oid=to_regclass('public.kr_story_views')),false)
 union all
 select 'security'::text,'story_cleanup_service_only',case when to_regprocedure('public.kr_story_cleanup_candidates()') is null then false else not has_function_privilege('authenticated','public.kr_story_cleanup_candidates()','EXECUTE') and not has_function_privilege('anon','public.kr_story_cleanup_candidates()','EXECUTE') end
 union all
 select 'security'::text,'story_probe_authenticated_only',case when to_regprocedure('public.kr_story_access_status(uuid)') is null then false else has_function_privilege('authenticated','public.kr_story_access_status(uuid)','EXECUTE') and not has_function_privilege('anon','public.kr_story_access_status(uuid)','EXECUTE') end
 order by 1,2;
end $$;
revoke all on function public.kr_admin_beta_readiness() from public,anon,authenticated;
grant execute on function public.kr_admin_beta_readiness() to authenticated;
commit;
