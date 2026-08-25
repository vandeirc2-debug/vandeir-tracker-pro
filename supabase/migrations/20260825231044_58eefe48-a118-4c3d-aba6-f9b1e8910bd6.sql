CREATE EXTENSION IF NOT EXISTS pg_cron;
CREATE EXTENSION IF NOT EXISTS pg_net;

DO $$
BEGIN
  PERFORM cron.unschedule('telegram-reminders');
EXCEPTION WHEN OTHERS THEN NULL;
END $$;

SELECT cron.schedule(
  'telegram-reminders',
  '5 * * * *',
  $$
  SELECT net.http_post(
    url := 'https://project--3043ee6e-3179-4090-9098-89dbcd55624f.lovable.app/api/public/telegram/reminders',
    headers := '{"Content-Type": "application/json", "apikey": "sb_publishable_TS5FOTl6_otNJ0SrxBzLCw_dgs70idR"}'::jsonb,
    body := '{"source":"cron"}'::jsonb
  );
  $$
);