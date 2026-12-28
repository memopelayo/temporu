alter table temporu_team_private.agenda_notifications drop constraint agenda_notifications_kind_check;
alter table temporu_team_private.agenda_notifications add constraint agenda_notifications_kind_check check(kind in ('new','rescheduled','cancelled','absence_accepted','absence_response'));
create function temporu_team_private.capture_absence_response_notice() returns trigger
language plpgsql security definer set search_path='' as $$
declare c temporu_team_private.absence_cases%rowtype;a public.appointments%rowtype;
begin
 if new.event not in ('accepted','request_other') or (new.event='accepted' and not coalesce((new.payload->>'online')::boolean,false)) then return new;end if;
 select * into c from temporu_team_private.absence_cases where id=new.case_id;
 select ap.* into a from temporu_team_private.absence_items i join public.appointments ap on ap.id=i.appointment_id where i.id=new.item_id;
 if not found or a.example then return new;end if;
 -- Same-branch change already created a routine event in this transaction:
 -- relabel the event rather than delivering two notices for one acceptance.
 if new.event='accepted' and a.business_id=c.business_id then
   update temporu_team_private.agenda_notifications set kind='absence_accepted'
    where id=(select n.id from temporu_team_private.agenda_notifications n where n.appointment_id=a.id and n.business_id=c.business_id and n.kind='rescheduled' and n.event_at>=transaction_timestamp() order by n.event_at desc limit 1);
   if found then return new;end if;
 end if;
 insert into temporu_team_private.agenda_notifications(business_id,appointment_id,kind,appointment_date,start_min,end_min)
 values(c.business_id,a.id,case when new.event='accepted' then 'absence_accepted' else 'absence_response' end,a.date,a.start_min,a.end_min);
 return new;
end $$;
revoke all on function temporu_team_private.capture_absence_response_notice() from public,anon,authenticated;
create trigger absence_response_notices after insert on temporu_team_private.absence_history for each row execute function temporu_team_private.capture_absence_response_notice();
