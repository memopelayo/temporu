-- QA dispatcher only. Every minute wakes up pending events; no backup jobs.
create extension if not exists pg_net;
create extension if not exists pg_cron;
create function temporu_team_private.appointment_mail_dispatch() returns integer
language plpgsql security definer set search_path='' as $$
declare r record; n integer:=0;
begin
 -- A sending claim that never finished is ambiguous; don't send twice.
 update temporu_team_private.appointment_mail_outbox set state='unknown',last_error='claim_expired'
  where state='sending' and claimed_at<now()-interval '10 minutes';
 for r in select m.id from temporu_team_private.appointment_mail_outbox m
  where m.state in ('pending','failed') and m.attempts<5 and (m.claimed_at is null or m.claimed_at<now()-interval '2 minutes')
  order by m.created_at,m.id limit 30 loop
  perform net.http_post(url:='https://rtvtfhdwfemyjfqjpnrm.supabase.co/functions/v1/appointment-updates',body:=jsonb_build_object('dispatch',r.id),headers:='{"Content-Type":"application/json"}'::jsonb,timeout_milliseconds:=15000);
  n:=n+1;
 end loop;
 return n;
end $$;
revoke all on function temporu_team_private.appointment_mail_dispatch() from public,anon,authenticated;
select cron.schedule('temporu-appointment-updates-qa','* * * * *','select temporu_team_private.appointment_mail_dispatch()');
