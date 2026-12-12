-- 알림 함수를 5분마다 실행한다.
-- <PROJECT_REF> 와 <CRON_SECRET> 을 자기 값으로 바꾼 뒤 SQL Editor 에서 실행한다.

create extension if not exists pg_cron;
create extension if not exists pg_net;

select cron.unschedule('send-notifications')
where exists (select 1 from cron.job where jobname = 'send-notifications');

select cron.schedule(
  'send-notifications',
  '*/5 * * * *',
  $$
  select net.http_post(
    url := 'https://<PROJECT_REF>.supabase.co/functions/v1/send-notifications',
    headers := '{"Content-Type": "application/json", "x-cron-secret": "<CRON_SECRET>"}'::jsonb,
    body := '{}'::jsonb
  );
  $$
);
