-- Read-only inventory of schema markers. Run in Supabase SQL Editor.
-- Presence is not proof that every statement in a migration was executed.
select migration,case when installed then 'OK: объект найден' else 'НЕТ: проверьте миграцию' end as status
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
 ('029_profile_content_management.sql',to_regprocedure('public.kr_profile_content_edit(uuid,text)') is not null)
) as inventory(migration,installed) order by migration;
