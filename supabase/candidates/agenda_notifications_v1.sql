-- Notifications stay private; only authorized agenda roles can read or acknowledge them.
-- No historical backfill, no new external delivery, no customer contact fields in the event table.
create table if not exists temporu_team_private.agenda_notifications (
  id uuid primary key default pg_catalog.gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  appointment_id uuid not null,
  kind text not null check (kind in ('new','rescheduled','cancelled')),
  appointment_date date not null,
  start_min integer not null,
  end_min integer not null,
  event_at timestamptz not null default pg_catalog.clock_timestamp()
);
create index if not exists agenda_notifications_business_event_idx
  on temporu_team_private.agenda_notifications(business_id,event_at desc,id);
create table if not exists temporu_team_private.agenda_notification_reads (
  notification_id uuid not null references temporu_team_private.agenda_notifications(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  read_at timestamptz not null default pg_catalog.clock_timestamp(),
  primary key (notification_id,user_id)
);
create index if not exists agenda_notification_reads_user_idx
  on temporu_team_private.agenda_notification_reads(user_id,notification_id);
alter table temporu_team_private.agenda_notifications enable row level security;
alter table temporu_team_private.agenda_notification_reads enable row level security;
revoke all on temporu_team_private.agenda_notifications,temporu_team_private.agenda_notification_reads from public,anon,authenticated;
-- Trigger is internal; it uses the existing transaction but cannot be called by a client.
create or replace function temporu_team_private.capture_agenda_notification()
returns trigger language plpgsql security definer set search_path='' as $$
declare event_kind text;
begin
  if tg_table_schema <> 'public' or tg_table_name <> 'appointments' or new.example is true then
    return new;
  end if;
  if tg_op='INSERT' then
    if new.source='linea' and new.status='confirmada' then event_kind='new'; end if;
  elsif tg_op='UPDATE' then
    if new.status='cancelada' and old.status is distinct from new.status then
      event_kind='cancelled';
    elsif new.status='confirmada' and
      (new.date, new.start_min, new.end_min, new.staff_id) is distinct from
      (old.date, old.start_min, old.end_min, old.staff_id) then
      event_kind='rescheduled';
    end if;
  end if;
  if event_kind is not null then
    insert into temporu_team_private.agenda_notifications
      (business_id,appointment_id,kind,appointment_date,start_min,end_min)
      values(new.business_id,new.id,event_kind,new.date,new.start_min,new.end_min);
  end if;
  return new;
end;
$$;
revoke all on function temporu_team_private.capture_agenda_notification() from public,anon,authenticated;
create or replace trigger temporu_agenda_notifications_v1
after insert or update of status,date,start_min,end_min,staff_id on public.appointments
for each row execute function temporu_team_private.capture_agenda_notification();

create or replace function temporu_team_private.can_read_agenda_notifications(p_bid uuid)
returns boolean language sql stable security definer set search_path='' as $$
  select auth.uid() is not null and (
    exists(select 1 from public.business_members m where m.business_id=p_bid
      and m.user_id=auth.uid() and m.role='owner' and m.suspended_at is null)
    or temporu_team_private.has_permission(p_bid,'agenda.view')
  );
$$;
revoke all on function temporu_team_private.can_read_agenda_notifications(uuid) from public,anon,authenticated;

create or replace function temporu_team_private.agenda_notifications_feed(p_bid uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare payload jsonb;
begin
  if not coalesce(temporu_team_private.can_read_agenda_notifications(p_bid),false) then
    raise exception 'No tienes acceso a las notificaciones de esta agenda.' using errcode='42501';
  end if;
  select jsonb_build_object(
    'unread', (select count(*) from temporu_team_private.agenda_notifications n
      where n.business_id=p_bid and not exists(select 1 from temporu_team_private.agenda_notification_reads r
      where r.notification_id=n.id and r.user_id=auth.uid())),
    'items', coalesce((select jsonb_agg(to_jsonb(q) order by q.is_read,q.event_at desc,q.id) from (
      select n.id,n.kind,n.appointment_date,n.start_min,n.end_min,n.event_at,
        (r.notification_id is not null) as is_read, a.client_name,a.service_name
      from temporu_team_private.agenda_notifications n
      left join temporu_team_private.agenda_notification_reads r on r.notification_id=n.id and r.user_id=auth.uid()
      left join public.appointments a on a.id=n.appointment_id and a.business_id=n.business_id
      where n.business_id=p_bid
      order by (r.notification_id is not null),n.event_at desc,n.id
      limit 60
    ) q),'[]'::jsonb)
  ) into payload;
  return payload;
end;
$$;
revoke all on function temporu_team_private.agenda_notifications_feed(uuid) from public,anon,authenticated;
grant execute on function temporu_team_private.agenda_notifications_feed(uuid) to authenticated;

create or replace function temporu_team_private.agenda_notifications_ack(p_bid uuid,p_ids uuid[])
returns jsonb language plpgsql security definer set search_path='' as $$
begin
  if not coalesce(temporu_team_private.can_read_agenda_notifications(p_bid),false) then
    raise exception 'No tienes acceso a las notificaciones de esta agenda.' using errcode='42501';
  end if;
  if p_ids is null or cardinality(p_ids)>60 then
    raise exception 'Lista de notificaciones no válida.' using errcode='22023';
  end if;
  insert into temporu_team_private.agenda_notification_reads(notification_id,user_id)
    select n.id,auth.uid() from temporu_team_private.agenda_notifications n
      where n.business_id=p_bid and n.id=any(p_ids)
    on conflict do nothing;
  return temporu_team_private.agenda_notifications_feed(p_bid);
end;
$$;
revoke all on function temporu_team_private.agenda_notifications_ack(uuid,uuid[]) from public,anon,authenticated;
grant execute on function temporu_team_private.agenda_notifications_ack(uuid,uuid[]) to authenticated;

-- Public PostgREST wrappers execute with the caller's rights; private functions recheck auth.uid.
create or replace function public.agenda_notifications_feed(p_bid uuid)
returns jsonb language sql stable security invoker set search_path='' as $$
  select temporu_team_private.agenda_notifications_feed(p_bid);
$$;
create or replace function public.agenda_notifications_ack(p_bid uuid,p_ids uuid[])
returns jsonb language sql security invoker set search_path='' as $$
  select temporu_team_private.agenda_notifications_ack(p_bid,p_ids);
$$;
revoke all on function public.agenda_notifications_feed(uuid),public.agenda_notifications_ack(uuid,uuid[]) from public,anon,authenticated;
grant execute on function public.agenda_notifications_feed(uuid),public.agenda_notifications_ack(uuid,uuid[]) to authenticated;
