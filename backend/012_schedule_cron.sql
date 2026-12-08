-- Execute separately as database owner after migration 012 and enabling Supabase Cron.
select cron.schedule('kr-scheduled-posts-every-minute','* * * * *','select public.kr_schedule_run();');
