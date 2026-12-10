-- Run separately as postgres after 034_messenger_timers.sql and enabling Supabase Cron (pg_cron).
select cron.schedule('kr-chat-timers-every-minute','* * * * *','select public.kr_chat_timer_run();');
select public.kr_chat_timer_run();
