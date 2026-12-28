-- REVIEW ONLY. DO NOT run as a migration or while PRO/Team are being tested.
-- Prerequisites: approved production release; Vault secret named
-- temporu_appointment_dispatch_secret matching Edge APPOINTMENT_DISPATCH_SECRET;
-- APPOINTMENT_UPDATES_ENABLED=true only after approved end-to-end test.
-- Creates a dedicated job, never modifies backup or reset jobs.
begin;
create extension if not exists pg_net;
create extension if not exists pg_cron;
create or replace function temporu_team_private.appointment_mail_dispatch()
returns integer language plpgsql security definer set search_path='' as $$
declare r record; n integer:=0; dispatch_secret text;
begin
 select decrypted_secret into dispatch_secret from vault.decrypted_secrets
 where name='temporu_appointment_dispatch_secret' limit 1;
 if dispatch_secret is null or length(dispatch_secret)<32 then return 0;end if;
 -- An abandoned send is ambiguous. Don't retry it blindly.
 update temporu_team_private.appointment_mail_outbox set state='unknown',last_error='claim_expired'
 where state='sending' and claimed_at<now()-interval '10 minutes';
 for r in select distinct on (m.appointment_id) m.id,m.appointment_id,m.created_at
 from temporu_team_private.appointment_mail_outbox m
 where m.state in ('pending','failed') and m.attempts<5
 and (m.claimed_at is null or m.claimed_at<now()-interval '2 minutes')
 and not exists(select 1 from temporu_team_private.appointment_mail_outbox x
 where x.appointment_id=m.appointment_id and x.state='sending')
 order by m.appointment_id,m.created_at,m.id limit 30 loop
  perform net.http_post(
    url:='https://akykvhposjgtfuferewp.supabase.co/functions/v1/appointment-updates',
    body:=jsonb_build_object('dispatch',r.id),
    headers:=jsonb_build_object('Content-Type','application/json','x-temporu-dispatch',dispatch_secret),
    timeout_milliseconds:=15000);
  n:=n+1;
 end loop;
 return n;
end $$;
revoke all on function temporu_team_private.appointment_mail_dispatch() from public,anon,authenticated;
-- Only this job, and only when the release is explicitly approved.
select cron.schedule('temporu-appointment-updates-production','* * * * *','select temporu_team_private.appointment_mail_dispatch()');
commit;
