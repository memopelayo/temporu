do $guard$ begin
if pg_get_functiondef('public.slot_free(uuid,uuid,date,integer,integer,uuid)'::regprocedure) is distinct from $previous$CREATE OR REPLACE FUNCTION public.slot_free(p_business uuid, p_staff uuid, p_date date, p_start integer, p_dur integer, p_ignore uuid)
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE
 SET search_path TO 'public'
AS $function$
declare
  b businesses%rowtype;
  v_open int;
  v_close int;
  v_closed boolean;
  v_end int;
  v_dow int;
begin
  if p_dur is null or p_dur <= 0 or p_start is null or p_start < 0 or p_staff is null then
    return false;
  end if;
  v_end := p_start + p_dur;
  if v_end > 1440 or v_end <= p_start then
    return false;
  end if;
  select * into b from businesses where id = p_business;
  if not found then
    return false;
  end if;
  v_dow := extract(dow from p_date)::int;
  select
    coalesce((h->>'closed')::boolean, false),
    public.hhmm_min(h->>'open'),
    public.hhmm_min(h->>'close')
  into v_closed, v_open, v_close
  from jsonb_array_elements(b.hours) h
  where (h->>'dow')::int = v_dow
  limit 1;
  if v_closed is null or v_closed or v_open is null or v_close is null or v_close <= v_open then
    return false;
  end if;
  if p_start < v_open or v_end > v_close or (p_start - v_open) % 15 <> 0 then
    return false;
  end if;
  if public.slot_is_past(p_date, p_start) then
    return false;
  end if;
  if exists (
    select 1 from blocks bl
    where bl.business_id = p_business
      and (bl.staff_id is null or bl.staff_id = p_staff)
      and (
        (bl.kind = 'comida' and bl.start_min is not null and bl.end_min > bl.start_min
          and int4range(bl.start_min, bl.end_min, '[)') && int4range(p_start, v_end, '[)'))
        or (bl.kind = 'dia' and bl.block_date = p_date)
        or (bl.kind = 'horas' and bl.block_date = p_date and bl.start_min is not null
          and bl.end_min > bl.start_min
          and int4range(bl.start_min, bl.end_min, '[)') && int4range(p_start, v_end, '[)'))
      )
  ) then
    return false;
  end if;
  if exists (
    select 1 from appointments a
    where a.business_id = p_business
      and a.staff_id = p_staff
      and a.date = p_date
      and a.status <> 'cancelada'
      and (p_ignore is null or a.id <> p_ignore)
      and int4range(a.start_min, a.end_min, '[)') && int4range(p_start, v_end, '[)')
  ) then
    return false;
  end if;
  return true;
end;
$function$
$previous$ then raise exception 'Unexpected drift: public.slot_free'; end if;
if pg_get_functiondef('temporu_team_private.admin_agenda(uuid,date,date)'::regprocedure) is distinct from $previous$CREATE OR REPLACE FUNCTION temporu_team_private.admin_agenda(p_bid uuid, p_from date, p_to date)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare j jsonb;
begin
  if not temporu_team_private.has_permission(p_bid,'agenda.view') then
    raise exception 'No tienes permiso para consultar esta agenda.' using errcode='42501';
  end if;
  if p_from is null or p_to is null or p_to < p_from or p_to-p_from>30 then
    raise exception 'Revisa el rango de fechas.';
  end if;
  select jsonb_build_object(
    'business',jsonb_build_object('id',b.id,'name',b.name,'slug',b.slug,'giro_id',b.giro_id,'hours',b.hours,
       'read_only',b.plan_status<>'activo' or (b.plan_expires_at is not null and b.plan_expires_at<(now() at time zone 'America/Mexico_City')::date)),
    'appointments',coalesce((select jsonb_agg(jsonb_build_object(
        'id',a.id,'client_name',a.client_name,'staff_id',a.staff_id,'staff_name',a.staff_name,
        'service_id',a.service_id,'service_name',a.service_name,'date',a.date,'start_min',a.start_min,'end_min',a.end_min,
        'duration_min',a.duration_min,'status',a.status,'source',a.source,'example',a.example,'updated_at',a.updated_at
      ) || case when temporu_team_private.has_permission(p_bid,'clients.manage') then jsonb_build_object('whatsapp',a.whatsapp,'client_id',a.client_id) else '{}'::jsonb end || case when temporu_team_private.has_permission(p_bid,'finance.income') then jsonb_build_object('price_mxn',a.price_mxn) else '{}'::jsonb end order by a.date,a.start_min,a.id) from public.appointments a where a.business_id=b.id and a.date between p_from and p_to),'[]'::jsonb),
    'staff',coalesce((select jsonb_agg(jsonb_build_object('id',s.id,'name',s.name,'role',s.role,'color',s.color,'active',s.active) order by s.name)
      from public.staff s where s.business_id=b.id),'[]'::jsonb),
    'services',coalesce((select jsonb_agg(jsonb_build_object('id',s.id,'name',s.name,'category',s.category,'duration_min',s.duration_min,'active',s.active) order by s.name)
      from public.services s where s.business_id=b.id),'[]'::jsonb),
    'blocks',coalesce((select jsonb_agg(jsonb_build_object('id',v.id,'staff_id',v.staff_id,'kind',v.kind,'date',v.block_date,'start_min',v.start_min,'end_min',v.end_min))
      from public.blocks v where v.business_id=b.id and (v.block_date is null or v.block_date between p_from and p_to)),'[]'::jsonb)
  ) || case when temporu_team_private.has_permission(p_bid,'finance.reports') then jsonb_build_object('confirmed_booking_value_mxn',coalesce((select sum(a.price_mxn) from public.appointments a where a.business_id=b.id and a.date between p_from and p_to and a.status='confirmada' and not a.example),0)) else '{}'::jsonb end into j from public.businesses b where b.id=p_bid;
  return j;
end $function$
$previous$ then raise exception 'Unexpected drift: temporu_team_private.admin_agenda'; end if;
if pg_get_functiondef('temporu_team_private.admin_staff(uuid)'::regprocedure) is distinct from $previous$CREATE OR REPLACE FUNCTION temporu_team_private.admin_staff(p_bid uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
 if not (temporu_team_private.has_permission(p_bid,'professionals.manage') or temporu_team_private.has_permission(p_bid,'professionals.disable')) then raise exception 'No tienes permiso para gestionar profesionales.' using errcode='42501'; end if;
 return coalesce((select jsonb_agg(jsonb_build_object('id',id,'name',name,'role',role,'color',color,'active',active,'team_version',team_version) order by name,id) from public.staff where business_id=p_bid),'[]'::jsonb);
end $function$
$previous$ then raise exception 'Unexpected drift: temporu_team_private.admin_staff'; end if;
if pg_get_functiondef('public.public_snapshot(uuid,text)'::regprocedure) is distinct from $previous$CREATE OR REPLACE FUNCTION public.public_snapshot(p_business uuid, p_code text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  b businesses%rowtype;
  v_today date := public.city_today();
  v_appt jsonb;
  v_state jsonb;
begin
  select * into b from businesses where id = p_business;
  if not found then
    return null;
  end if;
  if p_code is not null and p_code ~ '^([ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{12}|[0-9A-F]{32})$' then
    select public.appt_public(a) into v_appt
    from appointments a
    where a.business_id = b.id and a.code = p_code;
  end if;
  select jsonb_build_object(
    'v', 1,
    'business', jsonb_build_object(
      'id', b.id,
      'name', b.name,
      'slug', b.slug,
      'giroId', b.giro_id,
      'address', b.address,
      'lat', b.lat,
      'lng', b.lng,
      'whatsapp', coalesce(b.whatsapp, ''),
      'hours', b.hours,
      'cancelHours', b.cancel_hours,
      'plan', b.plan,
      'planStatus', b.plan_status,
      'planExpiresAt', b.plan_expires_at,
      'brandColor', b.brand_color,
      'logoPath', b.logo_path
    ),
    'services', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', s.id,
        'name', s.name,
        'category', s.category,
        'durationMin', s.duration_min,
        'price', s.price_mxn,
        'icon', s.icon,
        'note', s.note,
        'active', s.active
      ) order by s.name)
      from services s where s.business_id = b.id
    ), '[]'::jsonb),
    'staff', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', st.id,
        'name', st.name,
        'role', st.role,
        'color', st.color,
        'active', st.active
      ) order by st.created_at)
      from staff st where st.business_id = b.id
    ), '[]'::jsonb),
    'clients', '[]'::jsonb,
    'appointments', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', ap.id,
        'staffId', ap.staff_id,
        'date', ap.date,
        'start', public.min_hhmm(ap.start_min),
        'end', public.min_hhmm(ap.end_min),
        'durationMin', ap.duration_min,
        'status', ap.status
      ))
      from appointments ap
      where ap.business_id = b.id
        and ap.status = 'confirmada'
        and ap.date between v_today - 1 and v_today + 21
    ), '[]'::jsonb),
    'blocks', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', bl.id,
        'staffId', case when bl.staff_id is null then 'all' else bl.staff_id::text end,
        'kind', bl.kind,
        'date', bl.block_date,
        'from', case when bl.start_min is null then null else public.min_hhmm(bl.start_min) end,
        'to', case when bl.end_min is null then null else public.min_hhmm(bl.end_min) end,
        'example', bl.example
      ))
      from blocks bl where bl.business_id = b.id
    ), '[]'::jsonb),
    'exampleLoaded', false
  ) into v_state;
  if v_appt is not null and not exists (
    select 1 from jsonb_array_elements(v_state->'appointments') el
    where el->>'id' = v_appt->>'id'
  ) then
    v_state := jsonb_set(
      v_state,
      '{appointments}',
      (v_state->'appointments') || jsonb_build_array(v_appt)
    );
  end if;
  return jsonb_build_object('state', v_state, 'appt', v_appt);
end;
$function$
$previous$ then raise exception 'Unexpected drift: public.public_snapshot'; end if;
end $guard$;
-- Solo/Team only. Preserve existing booking, public privacy, and actor scope.

-- Source supabase/migrations/20261228132026_absence_management_v1.sql
-- Candidate, QA first. Absence blocks are normal availability blocks with
-- a protected incident link. Appointment identity/reference never changes.
create table temporu_team_private.absence_cases (
 id uuid primary key default gen_random_uuid(), business_id uuid not null references public.businesses(id) on delete cascade,
 staff_id uuid references public.staff(id) on delete set null, staff_name text not null,
 start_date date not null, end_date date not null, start_min integer not null check(start_min between 0 and 1439),
 end_min integer not null check(end_min between 1 and 1440), reason text not null check(reason in ('imprevisto','salud','otro')),
 created_by uuid,created_at timestamptz not null default now(),released_at timestamptz,closed_at timestamptz,
 check(end_date>=start_date and end_date<=start_date+31 and (end_date>start_date or end_min>start_min))
);
create index absence_cases_business_idx on temporu_team_private.absence_cases(business_id,created_at desc);
create table temporu_team_private.absence_blocks (
 case_id uuid not null references temporu_team_private.absence_cases(id) on delete cascade,
 block_id uuid primary key references public.blocks(id) on delete cascade
);
create index absence_blocks_case_idx on temporu_team_private.absence_blocks(case_id);
create table temporu_team_private.absence_items (
 id uuid primary key default gen_random_uuid(),case_id uuid not null references temporu_team_private.absence_cases(id) on delete cascade,
 appointment_id uuid not null references public.appointments(id) on delete cascade, original jsonb not null, 
 outcome text not null default 'pending' check(outcome in ('pending','proposal','response','reassigned','rescheduled','transferred','cancelled','external')),
 contact_method text check(contact_method in ('email','whatsapp','phone','in_person','other','online')),
 contacted_at timestamptz,contacted_by uuid,accepted boolean not null default false,finished_at timestamptz,
 unique(case_id,appointment_id)
);
create index absence_items_appointment_idx on temporu_team_private.absence_items(appointment_id);
create table temporu_team_private.absence_offers (
 id uuid primary key default gen_random_uuid(),item_id uuid not null references temporu_team_private.absence_items(id) on delete cascade,
 token text not null unique default (replace(gen_random_uuid()::text,'-','')||replace(gen_random_uuid()::text,'-','')),
 expected jsonb not null, created_at timestamptz not null default now(),expires_at timestamptz not null,
 created_by uuid not null, withdrawn_at timestamptz, answered_at timestamptz, selected_id uuid,
 check(expires_at>created_at)
);
create unique index absence_offer_one_open on temporu_team_private.absence_offers(item_id) where withdrawn_at is null and answered_at is null;
create table temporu_team_private.absence_options (
 id uuid primary key default gen_random_uuid(),offer_id uuid not null references temporu_team_private.absence_offers(id) on delete cascade,
 business_id uuid not null references public.businesses(id) on delete cascade,staff_id uuid not null references public.staff(id) on delete cascade,
 service_id uuid not null references public.services(id) on delete cascade, day date not null,start_min integer not null check(start_min between 0 and 1439),
 duration integer not null check(duration>0 and start_min+duration<=1440),price integer not null check(price>=0),
 business_name text not null,staff_name text not null, service_name text not null,
 unique(offer_id,business_id,staff_id,day,start_min)
);
create table temporu_team_private.absence_history (
 id bigint generated always as identity primary key,item_id uuid references temporu_team_private.absence_items(id) on delete cascade,
 case_id uuid not null references temporu_team_private.absence_cases(id) on delete cascade,
 event text not null,actor uuid,at timestamptz not null default now(),payload jsonb not null default '{}'::jsonb
);
create index absence_history_case_idx on temporu_team_private.absence_history(case_id,at desc);
-- A durable, immutable snapshot per actual change or proposal, not a one-time
-- confirmation flag. Delivery is separate from the reservation transaction.
create table temporu_team_private.appointment_mail_outbox (
 id uuid primary key default gen_random_uuid(),appointment_id uuid not null references public.appointments(id) on delete cascade,
 kind text not null check(kind in ('change','cancelled','proposal')), event_key text not null unique,
 recipient text not null,payload jsonb not null,created_at timestamptz not null default now(),
 state text not null default 'pending' check(state in ('pending','sending','sent','failed','unknown')),
 attempts integer not null default 0,claimed_at timestamptz,sent_at timestamptz,last_error text
);
create index appointment_mail_queue_idx on temporu_team_private.appointment_mail_outbox(state,created_at);
create index appointment_mail_appt_idx on temporu_team_private.appointment_mail_outbox(appointment_id,created_at desc);
do $$ declare t text; begin
 foreach t in array array['absence_cases','absence_blocks','absence_items','absence_offers','absence_options','absence_history','appointment_mail_outbox'] loop
 execute format('alter table temporu_team_private.%I enable row level security',t);
 execute format('revoke all on temporu_team_private.%I from public, anon, authenticated',t);
 end loop;
end $$;

create function temporu_team_private.absence_can(p_bid uuid,p_write boolean default false) returns boolean
language sql stable security definer set search_path='' as $$
 select auth.uid() is not null and (
  exists(select 1 from public.business_members m where m.business_id=p_bid and m.user_id=auth.uid() and m.role='owner' and m.suspended_at is null)
  or (temporu_team_private.has_permission(p_bid,'agenda.view') and
   (not p_write or (temporu_team_private.has_permission(p_bid,'agenda.manage') and temporu_team_private.has_permission(p_bid,'availability.manage'))))
 )
$$;
create function temporu_team_private.absence_require(p_bid uuid,p_write boolean) returns void
language plpgsql security definer set search_path='' as $$
begin
 if not temporu_team_private.absence_can(p_bid,p_write) then raise exception 'No tienes permiso para gestionar ausencias.' using errcode='42501';end if;
 if p_write then
  perform 1 from public.businesses b where b.id=p_bid and b.plan_status='activo' and not public.booking_closed(b,public.city_today()) for update;
  if not found or not temporu_team_private.absence_can(p_bid,true) then raise exception 'Negocio no disponible.' using errcode='42501';end if;
 end if;
end $$;
create function temporu_team_private.absence_block_guard() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if coalesce(auth.jwt()->>'role','')<>'service_role' and exists(select 1 from temporu_team_private.absence_blocks x join temporu_team_private.absence_cases c on c.id=x.case_id where x.block_id=old.id and c.released_at is null) then
  raise exception 'Este bloqueo pertenece a una ausencia. Gestiona el regreso desde Ausencias.';
 end if;
 return case when tg_op='DELETE' then old else new end;
end $$;
create trigger absence_protected_blocks before update or delete on public.blocks for each row execute function temporu_team_private.absence_block_guard();
create function temporu_team_private.absence_appointment_guard() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.status<>'confirmada' then return new;end if;
 if tg_op='UPDATE' then
  if (new.business_id,new.staff_id,new.date,new.start_min,new.end_min,new.status) is not distinct from (old.business_id,old.staff_id,old.date,old.start_min,old.end_min,old.status) then return new;end if;
 end if;
 -- Serialize with registration and with public booking's existing per-day lock.
 perform pg_advisory_xact_lock(hashtext(new.business_id::text),hashtext(new.date::text));
 if exists(select 1 from temporu_team_private.absence_blocks ab join public.blocks bl on bl.id=ab.block_id
 where bl.business_id=new.business_id and bl.staff_id=new.staff_id and bl.block_date=new.date
 and (bl.kind='dia' or (bl.start_min<new.end_min and bl.end_min>new.start_min))) then
  raise exception 'El profesional está ausente en ese horario. Elige otro.';
 end if;
 return new;
end $$;
create trigger absence_appointment_guard before insert or update of business_id,staff_id,date,start_min,end_min,status on public.appointments
 for each row execute function temporu_team_private.absence_appointment_guard();

create function temporu_team_private.absence_snapshot(a public.appointments) returns jsonb
language sql stable security definer set search_path='' as $$
 select jsonb_build_object('id',a.id,'business_id',a.business_id,'business_name',(select b.name from public.businesses b where b.id=a.business_id),
 'staff_id',a.staff_id,'staff_name',a.staff_name,'service_id',a.service_id,'service_name',a.service_name,'date',a.date,'start_min',a.start_min,'end_min',a.end_min,
 'duration',a.duration_min,'price',a.price_mxn,'status',a.status,'reference',a.reference_code,'version',a.updated_at)
$$;

create function temporu_team_private.absence_list(p_bid uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare v jsonb;
begin
 if not temporu_team_private.absence_can(p_bid,false) then raise exception 'Sin acceso' using errcode='42501';end if;
 select coalesce(jsonb_agg(to_jsonb(c) || jsonb_build_object('items',coalesce((select jsonb_agg(
  jsonb_build_object('id',i.id,'outcome',i.outcome,'original',i.original,'current',temporu_team_private.absence_snapshot(a),
    'client_name',a.client_name,'whatsapp',a.whatsapp,'has_email',a.client_email is not null,'contacted_at',i.contacted_at,
    'contact_method',i.contact_method,'accepted',i.accepted,'finished_at',i.finished_at,
    'offer',(select jsonb_build_object('token',o.token,'expires_at',o.expires_at,'answered_at',o.answered_at) from temporu_team_private.absence_offers o where o.item_id=i.id and o.withdrawn_at is null order by o.created_at desc limit 1),
    'mail',(select m.state from temporu_team_private.appointment_mail_outbox m where m.appointment_id=a.id order by m.created_at desc limit 1))
  order by i.original->>'date', (i.original->>'start_min')::int)
  from temporu_team_private.absence_items i join public.appointments a on a.id=i.appointment_id where i.case_id=c.id),'[]'::jsonb))
  order by c.closed_at is null desc,c.created_at desc),'[]'::jsonb) into v
 from (select id,business_id,staff_id,staff_name,start_date,end_date,start_min,end_min,reason,created_at,released_at,closed_at
 from temporu_team_private.absence_cases where business_id=p_bid and (closed_at is null or created_at>now()-interval '90 days') order by created_at desc limit 100) c;
 return v;
end $$;

create function temporu_team_private.absence_register(p_bid uuid,p_staff uuid,p_from date,p_start integer,p_to date,p_end integer,p_reason text,p_id uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare d date; lo integer; hi integer; bl uuid; st text; a public.appointments%rowtype; v_now timestamp:=clock_timestamp() at time zone 'America/Mexico_City';
begin
 perform temporu_team_private.absence_require(p_bid,true);
 if p_id is null or p_staff is null or p_from is null or p_to is null or p_from<public.city_today() or p_to<p_from or p_to>p_from+31
   or p_start is null or p_end is null or p_reason is null or p_start not between 0 and 1439 or p_end not between 1 and 1440 or (p_from=p_to and p_end<=p_start)
   or p_reason not in ('imprevisto','salud','otro') then raise exception 'Revisa el periodo de ausencia.';end if;
 if exists(select 1 from temporu_team_private.absence_cases c where c.id=p_id and c.business_id=p_bid) then return temporu_team_private.absence_list(p_bid);end if;
 select s.name into st from public.staff s where s.id=p_staff and s.business_id=p_bid and s.active;
 if st is null then raise exception 'Profesional no disponible';end if;
 if exists(select 1 from temporu_team_private.absence_cases c where c.business_id=p_bid and c.staff_id=p_staff and c.released_at is null
 and (c.start_date::timestamp+make_interval(mins=>c.start_min)) < p_to::timestamp+make_interval(mins=>p_end)
 and (c.end_date::timestamp+make_interval(mins=>c.end_min)) > p_from::timestamp+make_interval(mins=>p_start)) then raise exception 'Ya existe una ausencia en ese periodo.';end if;
 insert into temporu_team_private.absence_cases(id,business_id,staff_id,staff_name,start_date,end_date,start_min,end_min,reason,created_by)
 values(p_id,p_bid,p_staff,st,p_from,p_to,p_start,p_end,p_reason,auth.uid());
 for d in select gs::date from generate_series(p_from,p_to,interval '1 day') gs loop
  perform pg_advisory_xact_lock(hashtext(p_bid::text),hashtext(d::text));
  lo:=case when d=p_from then p_start else 0 end;hi:=case when d=p_to then p_end else 1440 end;bl:=gen_random_uuid();
  insert into public.blocks(id,business_id,staff_id,kind,block_date,start_min,end_min)
  values(bl,p_bid,p_staff,case when lo=0 and hi=1440 then 'dia' else 'horas' end,d,lo,hi);
  insert into temporu_team_private.absence_blocks(case_id,block_id) values(p_id,bl);
  for a in select * from public.appointments x where x.business_id=p_bid and x.staff_id=p_staff and x.date=d and x.status='confirmada'
    and x.start_min<hi and x.end_min>lo and x.date::timestamp+make_interval(mins=>x.end_min)>v_now loop
   insert into temporu_team_private.absence_items(case_id,appointment_id,original) values(p_id,a.id,temporu_team_private.absence_snapshot(a)) on conflict do nothing;
  end loop;
 end loop;
 insert into temporu_team_private.absence_history(case_id,event,actor) values(p_id,'registered',auth.uid());
 update temporu_team_private.absence_cases set closed_at=now() where id=p_id and not exists(select 1 from temporu_team_private.absence_items where case_id=p_id);
 return temporu_team_private.absence_list(p_bid);
end $$;

create function temporu_team_private.absence_release(p_bid uuid,p_case uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare r record;
begin
 perform temporu_team_private.absence_require(p_bid,true);
 update temporu_team_private.absence_cases set released_at=coalesce(released_at,now()) where id=p_case and business_id=p_bid;
 if not found then raise exception 'Ausencia no disponible.' using errcode='42501';end if;
 for r in select b.id,b.block_date from temporu_team_private.absence_blocks ab join public.blocks b on b.id=ab.block_id where ab.case_id=p_case order by b.block_date loop
  perform pg_advisory_xact_lock(hashtext(p_bid::text),hashtext(r.block_date::text));
  delete from temporu_team_private.absence_blocks where block_id=r.id;
  delete from public.blocks where id=r.id and business_id=p_bid;
 end loop;
 insert into temporu_team_private.absence_history(case_id,event,actor) values(p_case,'released',auth.uid());
 return temporu_team_private.absence_list(p_bid);
end $$;

-- All proposed service mappings are validated against the real catalog.
-- Same branch retains original duration/price; transfer requires exact normalized
-- service name and an active destination service, whose price/duration is shown.
create function temporu_team_private.absence_targets(p_bid uuid,p_item uuid)
returns table(bid uuid, sid uuid, svc uuid, dur integer, price integer,bname text,sname text,vname text)
language sql stable security definer set search_path='' as $$
 select b.id,st.id,s.id,case when b.id=a.business_id then a.duration_min else s.duration_min end,
 case when b.id=a.business_id then a.price_mxn else s.price_mxn end,b.name,st.name,s.name
 from temporu_team_private.absence_items i join temporu_team_private.absence_cases c on c.id=i.case_id
 join public.appointments a on a.id=i.appointment_id
 join public.businesses b on b.id=a.business_id
 join public.services s on s.business_id=b.id and s.active and
  ( (b.id=a.business_id and s.id=a.service_id) or (b.id<>a.business_id and lower(trim(s.name))=lower(trim(a.service_name))))
 join public.staff st on st.business_id=b.id and st.active
 where c.business_id=p_bid and i.id=p_item and i.finished_at is null and a.status='confirmada'
  and b.plan_status='activo' and not public.booking_closed(b,public.city_today())
  and (b.plan<>'solo' or st.id=a.staff_id)
$$;

create function temporu_team_private.absence_candidates(p_bid uuid,p_item uuid,p_day date)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare v jsonb; a public.appointments%rowtype;
begin
 if not temporu_team_private.absence_can(p_bid,false) then raise exception 'Sin acceso' using errcode='42501';end if;
 select ap.* into a from temporu_team_private.absence_items i join temporu_team_private.absence_cases c on c.id=i.case_id join public.appointments ap on ap.id=i.appointment_id where c.business_id=p_bid and i.id=p_item;
 if not found or p_day is null or p_day<public.city_today() or p_day>public.city_today()+30 then raise exception 'Revisa la fecha.';end if;
 select coalesce(jsonb_agg(to_jsonb(x) order by x.rank,x.load,x.start_min,x.staff_name),'[]'::jsonb) into v from (
  select t.bid business_id,t.sid staff_id,t.svc service_id,t.dur duration,t.price,
    t.bname business_name,t.sname staff_name,t.vname service_name,p_day as day,g start_min,
    case when t.bid=a.business_id and g=a.start_min and p_day=a.date then 0 when t.bid=a.business_id then 1 else 2 end rank,
    (select count(*) from public.appointments ap where ap.business_id=t.bid and ap.staff_id=t.sid and ap.date=p_day and ap.status='confirmada') load
  from temporu_team_private.absence_targets(p_bid,p_item) t cross join lateral (select h from public.businesses b cross join lateral jsonb_array_elements(b.hours) h where b.id=t.bid and (h->>'dow')::int=extract(dow from p_day)::int and not coalesce((h->>'closed')::boolean,false) limit 1) hours cross join lateral generate_series(public.hhmm_min(hours.h->>'open'),1439,15) g
  where public.slot_free(t.bid,t.sid,p_day,g,t.dur,a.id)
  order by rank,load,g,t.sname limit 250
 ) x;
 return v;
end $$;

-- Server-side mail payload snapshots. No provider call takes place inside SQL.
create function temporu_team_private.absence_mail_payload(a public.appointments,prev jsonb default null) returns jsonb
language sql stable security definer set search_path='' as $$
 select temporu_team_private.absence_snapshot(a)||jsonb_build_object('code',a.code,'client_name',a.client_name,'before',prev)
$$;
create function temporu_team_private.capture_appointment_change_mail() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.example or new.client_email is null or
  (new.business_id,new.staff_id,new.service_id,new.date,new.start_min,new.end_min,new.price_mxn,new.status) is not distinct from
  (old.business_id,old.staff_id,old.service_id,old.date,old.start_min,old.end_min,old.price_mxn,old.status) then return new;end if;
 insert into temporu_team_private.appointment_mail_outbox(appointment_id,kind,event_key,recipient,payload)
 values(new.id,case when new.status='cancelada' then 'cancelled' else 'change' end,
 new.id::text||':'||gen_random_uuid()::text,new.client_email,temporu_team_private.absence_mail_payload(new,temporu_team_private.absence_snapshot(old)));
 return new;
end $$;
create trigger appointment_change_mail_v1 after update of business_id,staff_id,service_id,date,start_min,end_min,price_mxn,status on public.appointments
 for each row execute function temporu_team_private.capture_appointment_change_mail();

create function temporu_team_private.absence_offer_create(p_bid uuid,p_item uuid,p_options jsonb,p_request uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare a public.appointments%rowtype; o temporu_team_private.absence_offers%rowtype; opt jsonb;t record; d date; m integer; c_id uuid;
begin
 perform temporu_team_private.absence_require(p_bid,true);
 if p_request is null or jsonb_typeof(p_options) is distinct from 'array' or jsonb_array_length(p_options) not between 1 and 12 then raise exception 'Selecciona entre 1 y 12 alternativas.';end if;
 select ap.* into a from temporu_team_private.absence_items i join temporu_team_private.absence_cases c on c.id=i.case_id join public.appointments ap on ap.id=i.appointment_id where c.business_id=p_bid and i.id=p_item and i.finished_at is null for update of ap;
 if not found or a.status<>'confirmada' then raise exception 'La cita ya no está disponible.';end if;
 select case_id into c_id from temporu_team_private.absence_items where id=p_item;
 if exists(select 1 from temporu_team_private.absence_offers where id=p_request and item_id=p_item) then return temporu_team_private.absence_list(p_bid);end if;
 update temporu_team_private.absence_offers set withdrawn_at=now() where item_id=p_item and withdrawn_at is null and answered_at is null;
 insert into temporu_team_private.absence_offers(id,item_id,expected,expires_at,created_by) values(p_request,p_item,temporu_team_private.absence_snapshot(a)-'version',now()+interval '7 days',auth.uid()) returning * into o;
 for opt in select value from jsonb_array_elements(p_options) loop
  d:=(opt->>'day')::date;m:=(opt->>'start_min')::integer;
  select * into t from temporu_team_private.absence_targets(p_bid,p_item) x where x.bid=(opt->>'business_id')::uuid and x.sid=(opt->>'staff_id')::uuid and x.svc=(opt->>'service_id')::uuid;
  if not found or d<public.city_today() or d>public.city_today()+30 or not public.slot_free(t.bid,t.sid,d,m,t.dur,a.id) then raise exception 'Una alternativa ya no está disponible. Actualiza los horarios.';end if;
  insert into temporu_team_private.absence_options(offer_id,business_id,staff_id,service_id,day,start_min,duration,price,business_name,staff_name,service_name)
  values(o.id,t.bid,t.sid,t.svc,d,m,t.dur,t.price,t.bname,t.sname,t.vname);
 end loop;
 update temporu_team_private.absence_items set outcome='proposal',accepted=false,contacted_at=null,contacted_by=null,contact_method=null where id=p_item;
 insert into temporu_team_private.absence_history(case_id,item_id,event,actor,payload) values(c_id,p_item,'proposal',auth.uid(),jsonb_build_object('offer',o.id));
 if a.client_email is not null and not a.example then
  insert into temporu_team_private.appointment_mail_outbox(appointment_id,kind,event_key,recipient,payload)
  values(a.id,'proposal',o.id::text,a.client_email,temporu_team_private.absence_mail_payload(a)||jsonb_build_object('token',o.token,
   'options',(select jsonb_agg(to_jsonb(x)-'id'-'offer_id'-'business_id'-'staff_id'-'service_id') from temporu_team_private.absence_options x where x.offer_id=o.id)));
 end if;
 return temporu_team_private.absence_list(p_bid);
end $$;

create function temporu_team_private.absence_public_offer(p_token text) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare o temporu_team_private.absence_offers%rowtype;a public.appointments%rowtype; b uuid; opts jsonb;
begin
 if p_token is null or p_token!~'^[a-f0-9]{64}$' then return null;end if;
 select * into o from temporu_team_private.absence_offers where token=p_token;
 if not found then return null;end if;
 select ap.* into a from temporu_team_private.absence_items i join public.appointments ap on ap.id=i.appointment_id where i.id=o.item_id;
 if not found then return null;end if;
 select c.business_id into b from temporu_team_private.absence_items i join temporu_team_private.absence_cases c on c.id=i.case_id where i.id=o.item_id;
 if o.answered_at is not null then return jsonb_build_object('status',case when o.selected_id is null then 'response' else 'confirmed' end,'appointment',temporu_team_private.absence_snapshot(a));end if;
 if o.withdrawn_at is not null or o.expires_at<=now() or a.status<>'confirmada' or (temporu_team_private.absence_snapshot(a)-'version') is distinct from o.expected then
  return jsonb_build_object('status','expired');end if;
 select coalesce(jsonb_agg(jsonb_build_object('id',x.id,'business_name',x.business_name,'staff_name',x.staff_name,'service_name',x.service_name,
 'day',x.day,'start_min',x.start_min,'duration',x.duration,'price',x.price,
 'available',exists(select 1 from temporu_team_private.absence_targets(b,o.item_id) t where t.bid=x.business_id and t.sid=x.staff_id and t.svc=x.service_id and t.price=x.price and t.dur=x.duration)
  and public.slot_free(x.business_id,x.staff_id,x.day,x.start_min,x.duration,a.id)) order by x.day,x.start_min),'[]'::jsonb) into opts
 from temporu_team_private.absence_options x where x.offer_id=o.id;
 return jsonb_build_object('status','open','appointment',temporu_team_private.absence_snapshot(a)-'version'-'id'-'business_id'-'staff_id'-'service_id','options',opts);
end $$;

create function temporu_team_private.absence_apply_option(p_offer uuid,p_option uuid,p_online boolean) returns jsonb
language plpgsql security definer set search_path='' as $$
declare o temporu_team_private.absence_offers%rowtype;x temporu_team_private.absence_options%rowtype;a public.appointments%rowtype;
 i temporu_team_private.absence_items%rowtype;c temporu_team_private.absence_cases%rowtype;t record; before_data jsonb; lk record;
begin
 select * into o from temporu_team_private.absence_offers where id=p_offer;
 if not found then raise exception 'Propuesta no disponible.';end if;
 select * into i from temporu_team_private.absence_items where id=o.item_id;
 select * into c from temporu_team_private.absence_cases where id=i.case_id;
 select * into x from temporu_team_private.absence_options where id=p_option and offer_id=p_offer;
 if not found then raise exception 'Alternativa no disponible.';end if;
 -- Existing booking locks business then appointment; take both business locks in UUID order.
 select * into a from public.appointments where id=i.appointment_id;
 perform 1 from public.businesses b where b.id in (a.business_id,x.business_id) order by b.id for update;
 select * into a from public.appointments where id=i.appointment_id for update;
 select * into o from temporu_team_private.absence_offers where id=p_offer for update;
 if o.answered_at is not null and o.selected_id=p_option then return jsonb_build_object('status','confirmed','appointment',temporu_team_private.absence_snapshot(a));end if;
 if not p_online then perform temporu_team_private.absence_require(c.business_id,true);end if;
 if o.withdrawn_at is not null or o.answered_at is not null or o.expires_at<=now() or (temporu_team_private.absence_snapshot(a)-'version') is distinct from o.expected or a.status<>'confirmada' then raise exception 'Esta propuesta ya no está vigente.';end if;
 for lk in select distinct q.b,q.d from (values(a.business_id,a.date),(x.business_id,x.day)) q(b,d) order by q.b,q.d loop
  perform pg_advisory_xact_lock(hashtext(lk.b::text),hashtext(lk.d::text));
 end loop;
 select * into t from temporu_team_private.absence_targets(c.business_id,i.id) z where z.bid=x.business_id and z.sid=x.staff_id and z.svc=x.service_id and z.price=x.price and z.dur=x.duration;
 if not found or not public.slot_free(x.business_id,x.staff_id,x.day,x.start_min,x.duration,a.id) then raise exception 'El horario ya no está disponible. Elige otra alternativa.';end if;
 before_data:=temporu_team_private.absence_snapshot(a);
 update public.appointments set business_id=x.business_id,staff_id=x.staff_id,staff_name=t.sname,service_id=x.service_id,service_name=t.vname,
  client_id=case when business_id=x.business_id then client_id else null end,date=x.day,start_min=x.start_min,end_min=x.start_min+x.duration,duration_min=x.duration,price_mxn=x.price
 where id=a.id returning * into a;
 update temporu_team_private.absence_offers set answered_at=now(),selected_id=x.id where id=o.id;
 update temporu_team_private.absence_items set outcome=case when before_data->>'business_id'<>a.business_id::text then 'transferred'
  when before_data->>'date'=a.date::text and (before_data->>'start_min')::int=a.start_min then 'reassigned' else 'rescheduled' end,
  accepted=true,contacted_at=case when p_online then now() else contacted_at end,contact_method=case when p_online then 'online' else contact_method end
 where id=i.id;
 insert into temporu_team_private.absence_history(case_id,item_id,event,actor,payload) values(c.id,i.id,'accepted',case when p_online then null else auth.uid() end,
 jsonb_build_object('before',before_data,'after',temporu_team_private.absence_snapshot(a),'online',p_online));
 return jsonb_build_object('status','confirmed','appointment',temporu_team_private.absence_snapshot(a));
exception when exclusion_violation or unique_violation then raise exception 'El horario o la reservación ya no está disponible. Vuelve a consultar.';
end $$;

create function temporu_team_private.absence_accept(p_token text,p_option uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare o temporu_team_private.absence_offers%rowtype;
begin
 if p_token is null or p_token!~'^[a-f0-9]{64}$' then raise exception 'Propuesta no disponible.';end if;
 select * into o from temporu_team_private.absence_offers where token=p_token;
 if not found then raise exception 'Propuesta no disponible.';end if;
 return temporu_team_private.absence_apply_option(o.id,p_option,true);
end $$;

create function temporu_team_private.absence_request_other(p_token text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare o temporu_team_private.absence_offers%rowtype;i temporu_team_private.absence_items%rowtype;
begin
 if p_token is null or p_token!~'^[a-f0-9]{64}$' then raise exception 'Propuesta no disponible.';end if;
 select * into o from temporu_team_private.absence_offers where token=p_token for update;
 if not found or o.withdrawn_at is not null or o.expires_at<=now() or o.answered_at is not null then raise exception 'Propuesta no disponible.';end if;
 update temporu_team_private.absence_offers set answered_at=now() where id=o.id;
 update temporu_team_private.absence_items set outcome='response',contact_method='online',contacted_at=now() where id=o.item_id returning * into i;
 insert into temporu_team_private.absence_history(case_id,item_id,event) values(i.case_id,i.id,'request_other');
 return jsonb_build_object('status','response');
end $$;

create function temporu_team_private.absence_manual(p_bid uuid,p_item uuid,p_action text,p_option uuid default null,p_method text default null,p_accepted boolean default false)
returns jsonb language plpgsql security definer set search_path='' as $$
declare i temporu_team_private.absence_items%rowtype;a public.appointments%rowtype; o uuid; before_data jsonb;
begin
 perform temporu_team_private.absence_require(p_bid,true);
 select x.* into i from temporu_team_private.absence_items x join temporu_team_private.absence_cases c on c.id=x.case_id where x.id=p_item and c.business_id=p_bid for update of x;
 if not found then raise exception 'Sin acceso' using errcode='42501';end if;
 if i.finished_at is not null then return temporu_team_private.absence_list(p_bid);end if;
 select * into a from public.appointments where id=i.appointment_id for update;
 if p_action='choose' then
  if p_accepted is not true or p_method not in ('email','whatsapp','phone','in_person','other') then raise exception 'Confirma que el cliente aceptó la propuesta.';end if;
  select f.id into o from temporu_team_private.absence_offers f join temporu_team_private.absence_options x on x.offer_id=f.id where f.item_id=i.id and x.id=p_option and f.withdrawn_at is null and f.answered_at is null;
  if o is null then raise exception 'Propuesta no disponible.';end if;
  perform temporu_team_private.absence_apply_option(o,p_option,false);
  update temporu_team_private.absence_items set contacted_at=now(),contacted_by=auth.uid(),contact_method=p_method,accepted=true where id=i.id;
 elsif p_action='cancel' then
  if a.business_id<>p_bid then raise exception 'La cita ya pertenece a otra sucursal.';end if;
  if a.status='confirmada' then
   before_data:=temporu_team_private.absence_snapshot(a);
   update public.appointments set status='cancelada' where id=a.id returning * into a;
   insert into temporu_team_private.absence_history(case_id,item_id,event,actor,payload) values(i.case_id,i.id,'business_absence_cancel',auth.uid(),jsonb_build_object('before',before_data));
   update temporu_team_private.absence_items set outcome='cancelled',accepted=false where id=i.id;
  else update temporu_team_private.absence_items set outcome='external' where id=i.id;end if;
  update temporu_team_private.absence_offers set withdrawn_at=now() where item_id=i.id and withdrawn_at is null and answered_at is null;
 elsif p_action='contact' then
  if p_method not in ('email','whatsapp','phone','in_person','other') then raise exception 'Selecciona el medio de contacto.';end if;
  update temporu_team_private.absence_items set contacted_at=now(),contacted_by=auth.uid(),contact_method=p_method where id=i.id;
 elsif p_action='review_external' then
  if a.status='confirmada' and a.business_id::text=i.original->>'business_id' and a.staff_id::text=i.original->>'staff_id' and a.date::text=i.original->>'date' and a.start_min=(i.original->>'start_min')::integer then raise exception 'La cita todavía necesita una solución.';end if;
  if a.status='confirmada' and p_accepted is not true then raise exception 'Confirma que el cliente aceptó el cambio.';end if;
  update temporu_team_private.absence_items set outcome='external',accepted=p_accepted where id=i.id;
  update temporu_team_private.absence_offers set withdrawn_at=now() where item_id=i.id and withdrawn_at is null and answered_at is null;
 elsif p_action='finish' then
  if i.contacted_at is null or i.outcome not in ('reassigned','rescheduled','transferred','cancelled','external') or (a.status='confirmada' and not i.accepted) then raise exception 'Falta resolver la cita y confirmar el contacto.';end if;
  update temporu_team_private.absence_items set finished_at=now() where id=i.id;
 else raise exception 'Acción no válida';end if;
 insert into temporu_team_private.absence_history(case_id,item_id,event,actor,payload) values(i.case_id,i.id,p_action,auth.uid(),jsonb_build_object('method',p_method));
 update temporu_team_private.absence_cases set closed_at=coalesce(closed_at,now()) where id=i.case_id and not exists(select 1 from temporu_team_private.absence_items x where x.case_id=i.case_id and x.finished_at is null);
 return temporu_team_private.absence_list(p_bid);
end $$;

-- Public wrappers only. Private helper execution not available to clients.
do $$ declare f record; begin
 for f in select p.oid::regprocedure sig from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='temporu_team_private' and (p.proname like 'absence\_%' escape '\' or p.proname='capture_appointment_change_mail') loop
 execute 'revoke all on function '||f.sig||' from public,anon,authenticated';
 end loop;
end $$;

-- Versioned authenticated owner/admin RPCs. Public offer access is by opaque
-- 256-bit random capability, without contact information or private reasons.
create function public.absence_list(p_bid uuid) returns jsonb language sql stable security invoker set search_path='' as $$ select temporu_team_private.absence_list(p_bid) $$;
create function public.absence_register(p_bid uuid,p_staff uuid,p_from date,p_start integer,p_to date,p_end integer,p_reason text,p_id uuid) returns jsonb language sql security invoker set search_path='' as $$ select temporu_team_private.absence_register(p_bid,p_staff,p_from,p_start,p_to,p_end,p_reason,p_id) $$;
create function public.absence_release(p_bid uuid,p_case uuid) returns jsonb language sql security invoker set search_path='' as $$ select temporu_team_private.absence_release(p_bid,p_case) $$;
create function public.absence_candidates(p_bid uuid,p_item uuid,p_day date) returns jsonb language sql stable security invoker set search_path='' as $$ select temporu_team_private.absence_candidates(p_bid,p_item,p_day) $$;
create function public.absence_offer_create(p_bid uuid,p_item uuid,p_options jsonb,p_request uuid) returns jsonb language sql security invoker set search_path='' as $$ select temporu_team_private.absence_offer_create(p_bid,p_item,p_options,p_request) $$;
create function public.absence_manual(p_bid uuid,p_item uuid,p_action text,p_option uuid default null,p_method text default null,p_accepted boolean default false) returns jsonb language sql security invoker set search_path='' as $$ select temporu_team_private.absence_manual(p_bid,p_item,p_action,p_option,p_method,p_accepted) $$;
-- Exposed anonymous surfaces need narrowly bounded SECURITY DEFINER wrappers
-- because anon has no usage on the internal schema.
create function public.absence_public_offer(p_token text) returns jsonb language sql stable security definer set search_path='' as $$ select temporu_team_private.absence_public_offer(p_token) $$;
create function public.absence_accept(p_token text,p_option uuid) returns jsonb language sql security definer set search_path='' as $$ select temporu_team_private.absence_accept(p_token,p_option) $$;
create function public.absence_request_other(p_token text) returns jsonb language sql security definer set search_path='' as $$ select temporu_team_private.absence_request_other(p_token) $$;

do $$ declare f record;begin
 for f in select p.oid::regprocedure sig,n.nspname,p.proname from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname in ('public','temporu_team_private') and p.proname in ('absence_list','absence_register','absence_release','absence_candidates','absence_offer_create','absence_manual','absence_public_offer','absence_accept','absence_request_other') loop
  execute 'revoke all on function '||f.sig||' from public,anon,authenticated';
  if f.proname in ('absence_public_offer','absence_accept','absence_request_other') then
   if f.nspname='public' then execute 'grant execute on function '||f.sig||' to anon,authenticated';end if;
  else execute 'grant execute on function '||f.sig||' to authenticated';end if;
 end loop;
end $$;

-- Provider worker authentication: user access is proved through a user-JWT RPC
-- before using the service role. Public invocations use only a booking code or offer token.
create function public.appointment_mail_access(p_bid uuid,p_appt uuid) returns boolean language sql stable security definer set search_path='' as $$
 select temporu_team_private.absence_can(p_bid,false) and (exists(select 1 from public.appointments a where a.id=p_appt and a.business_id=p_bid)
  or exists(select 1 from temporu_team_private.absence_items i join temporu_team_private.absence_cases c on c.id=i.case_id where i.appointment_id=p_appt and c.business_id=p_bid))
$$;
revoke all on function public.appointment_mail_access(uuid,uuid) from public,anon,authenticated;
grant execute on function public.appointment_mail_access(uuid,uuid) to authenticated;

create function public.appointment_mail_claim(p_code text default null,p_token text default null,p_appt uuid default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare aid uuid; outbox temporu_team_private.appointment_mail_outbox%rowtype; 
begin
 if p_appt is not null then aid:=p_appt;
 elsif p_token~'^[a-f0-9]{64}$' then select i.appointment_id into aid from temporu_team_private.absence_offers o join temporu_team_private.absence_items i on i.id=o.item_id where o.token=p_token;
 elsif p_code~'^([ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{12}|[0-9A-F]{32})$' then select id into aid from public.appointments where code=p_code;
 end if;
 if aid is null then return null;end if;
 -- Discard stale proposal mail if replaced/answered before delivery, without emailing obsolete options.
 update temporu_team_private.appointment_mail_outbox m set state='sent',last_error='superseded' where m.appointment_id=aid and m.kind='proposal' and m.state in ('pending','failed')
   and not exists(select 1 from temporu_team_private.absence_offers o where o.id::text=m.event_key and o.withdrawn_at is null and o.answered_at is null and o.expires_at>now());
 select * into outbox from temporu_team_private.appointment_mail_outbox m where m.appointment_id=aid and m.state in ('pending','failed')
 and m.attempts<5 order by m.created_at,m.id limit 1 for update skip locked;
 if not found then return null;end if;
 update temporu_team_private.appointment_mail_outbox set state='sending',claimed_at=now(),attempts=attempts+1 where id=outbox.id returning * into outbox;
 return to_jsonb(outbox);
end $$;
create function public.appointment_mail_finish(p_id uuid,p_state text,p_error text default null) returns void language plpgsql security definer set search_path='' as $$
begin
 if p_state not in ('sent','failed','unknown') then raise exception 'Estado no válido';end if;
 update temporu_team_private.appointment_mail_outbox set state=p_state, sent_at=case when p_state='sent' then now() else null end,last_error=left(p_error,120)
  where id=p_id and state='sending';
end $$;
revoke all on function public.appointment_mail_claim(text,text,uuid),public.appointment_mail_finish(uuid,text,text) from public,anon,authenticated;
grant execute on function public.appointment_mail_claim(text,text,uuid),public.appointment_mail_finish(uuid,text,text) to service_role;


-- Source supabase/migrations/20261228132930_absence_delivery_and_scope_v1.sql
-- Follow-up to the QA candidate. Common target discovery tolerates projects
-- which have no Pro schema; only an active Pro brand can transfer branches.
create function temporu_team_private.absence_related_locations(p_bid uuid)
returns setof uuid language plpgsql stable security definer set search_path='' as $$
begin
 return next p_bid;
 if to_regclass('temporu_pro.locations') is not null and to_regprocedure('temporu_pro.active_brand(uuid)') is not null then
  return query execute 'select m.business_id from temporu_pro.locations l join temporu_pro.locations m on m.brand_id=l.brand_id where l.business_id=$1 and m.business_id<>$1 and temporu_pro.active_brand(l.brand_id)' using p_bid;
 end if;
end $$;
revoke all on function temporu_team_private.absence_related_locations(uuid) from public,anon,authenticated;
create or replace function temporu_team_private.absence_targets(p_bid uuid,p_item uuid)
returns table(bid uuid,sid uuid,svc uuid,dur integer,price integer,bname text,sname text,vname text)
language sql stable security definer set search_path='' as $$
 select b.id,st.id,s.id,case when b.id=a.business_id then a.duration_min else s.duration_min end,
 case when b.id=a.business_id then a.price_mxn else s.price_mxn end,b.name,st.name,s.name
 from temporu_team_private.absence_items i join temporu_team_private.absence_cases c on c.id=i.case_id
 join public.appointments a on a.id=i.appointment_id
 join lateral temporu_team_private.absence_related_locations(a.business_id) l(id) on true
 join public.businesses b on b.id=l.id and (b.id=a.business_id or b.plan='pro')
 join public.services s on s.business_id=b.id and s.active and
  ((b.id=a.business_id and s.id=a.service_id) or (b.id<>a.business_id and lower(trim(s.name))=lower(trim(a.service_name))))
 join public.staff st on st.business_id=b.id and st.active
 where c.business_id=p_bid and i.id=p_item and i.finished_at is null and a.status='confirmada'
 and b.plan_status='activo' and not public.booking_closed(b,public.city_today())
 and (b.plan<>'solo' or st.id=a.staff_id)
$$;
revoke all on function temporu_team_private.absence_targets(uuid,uuid) from public,anon,authenticated;

-- A dispatcher may only claim the exact opaque outbox UUID. It is not a
-- booking ID, and is never returned to a public caller.
create function public.appointment_mail_claim_dispatch(p_dispatch uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare r temporu_team_private.appointment_mail_outbox%rowtype;
begin
 select * into r from temporu_team_private.appointment_mail_outbox where id=p_dispatch and state in ('pending','failed') and attempts<5 for update skip locked;
 if not found then return null;end if;
 if r.kind='proposal' and not exists(select 1 from temporu_team_private.absence_offers o where o.id::text=r.event_key and o.withdrawn_at is null and o.answered_at is null and o.expires_at>now()) then
  update temporu_team_private.appointment_mail_outbox set state='sent',last_error='superseded' where id=r.id;return null;
 end if;
 update temporu_team_private.appointment_mail_outbox set state='sending',claimed_at=now(),attempts=attempts+1 where id=r.id returning * into r;
 return to_jsonb(r);
end $$;
revoke all on function public.appointment_mail_claim_dispatch(uuid) from public,anon,authenticated;
grant execute on function public.appointment_mail_claim_dispatch(uuid) to service_role;

-- Preserve the original case's scope but allow its old opaque link to resolve
-- to the newer proposal for the same reservation. No client fields exposed.
create function public.absence_latest_token(p_token text) returns text
language plpgsql stable security definer set search_path='' as $$
declare original temporu_team_private.absence_offers%rowtype;current_token text;
begin
 if p_token is null or p_token!~'^[a-f0-9]{64}$' then return null;end if;
 select * into original from temporu_team_private.absence_offers where token=p_token;
 if not found then return null;end if;
 select f.token into current_token from temporu_team_private.absence_offers f
 join temporu_team_private.absence_items i on i.id=f.item_id join public.appointments a on a.id=i.appointment_id
 where f.item_id=original.item_id and f.withdrawn_at is null and f.answered_at is null and f.expires_at>now()
 and a.status='confirmada' and (temporu_team_private.absence_snapshot(a)-'version')=f.expected
 order by f.created_at desc limit 1;
 return coalesce(current_token,p_token);
end $$;
revoke all on function public.absence_latest_token(text) from public,anon,authenticated;
grant execute on function public.absence_latest_token(text) to anon,authenticated;

create or replace function temporu_team_private.absence_request_other(p_token text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare o temporu_team_private.absence_offers%rowtype;i temporu_team_private.absence_items%rowtype;a public.appointments%rowtype;
begin
 if p_token is null or p_token!~'^[a-f0-9]{64}$' then raise exception 'Propuesta no disponible.';end if;
 select * into o from temporu_team_private.absence_offers where token=p_token;
 if not found then raise exception 'Propuesta no disponible.';end if;
 select ap.* into a from temporu_team_private.absence_items x join public.appointments ap on ap.id=x.appointment_id where x.id=o.item_id for update of ap;
 select * into o from temporu_team_private.absence_offers where id=o.id for update;
 if o.answered_at is not null and o.selected_id is null then return jsonb_build_object('status','response');end if;
 if o.withdrawn_at is not null or o.expires_at<=now() or o.answered_at is not null or a.status<>'confirmada' or (temporu_team_private.absence_snapshot(a)-'version') is distinct from o.expected then raise exception 'Propuesta no disponible.';end if;
 update temporu_team_private.absence_offers set answered_at=now() where id=o.id;
 update temporu_team_private.absence_items set outcome='response',contact_method='online',contacted_at=now() where id=o.item_id returning * into i;
 insert into temporu_team_private.absence_history(case_id,item_id,event) values(i.case_id,i.id,'request_other');
 return jsonb_build_object('status','response');
end $$;
revoke all on function temporu_team_private.absence_request_other(text) from public,anon,authenticated;


-- Source supabase/migrations/20261228133312_absence_local_response_notices_v1.sql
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
 insert into temporu_team_private.agenda_notifications(business_id,appointment_id,kind,appointment_date,start_min,end_min,event_origin,appointment_source)
 values(c.business_id,a.id,case when new.event='accepted' then 'absence_accepted' else 'absence_response' end,a.date,a.start_min,a.end_min,'public',a.source);
 return new;
end $$;
revoke all on function temporu_team_private.capture_absence_response_notice() from public,anon,authenticated;
create trigger absence_response_notices after insert on temporu_team_private.absence_history for each row execute function temporu_team_private.capture_absence_response_notice();


-- Source supabase/migrations/20261228135727_absence_channel_status_v1.sql
-- Return proposal snapshots for the manual WhatsApp companion message and status for the relevant mail event only.
create or replace function temporu_team_private.absence_list(p_bid uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare v jsonb;
begin
 if not temporu_team_private.absence_can(p_bid,false) then raise exception 'Sin acceso' using errcode='42501';end if;
 select coalesce(jsonb_agg(to_jsonb(c) || jsonb_build_object('items',coalesce((select jsonb_agg(
  jsonb_build_object('id',i.id,'outcome',i.outcome,'original',i.original,'current',temporu_team_private.absence_snapshot(a),
    'client_name',a.client_name,'whatsapp',a.whatsapp,'has_email',nullif(btrim(a.client_email),'') is not null,'mail_reason',case when a.example then 'example' when nullif(btrim(a.client_email),'') is null then 'no_email' else null end,'contacted_at',i.contacted_at,
    'contact_method',i.contact_method,'accepted',i.accepted,'finished_at',i.finished_at,
    'offer',(select jsonb_build_object('token',o.token,'expires_at',o.expires_at,'answered_at',o.answered_at,'options',coalesce((select jsonb_agg(jsonb_build_object('day',x.day,'start_min',x.start_min,'staff_name',x.staff_name,'business_name',x.business_name,'price',x.price) order by x.day,x.start_min) from temporu_team_private.absence_options x where x.offer_id=o.id),'[]'::jsonb)) from temporu_team_private.absence_offers o where o.item_id=i.id and o.withdrawn_at is null order by o.created_at desc limit 1),
    'mail',(select m.state from temporu_team_private.appointment_mail_outbox m where m.appointment_id=a.id and ((i.outcome='proposal' and m.kind='proposal' and m.event_key=(select o.id::text from temporu_team_private.absence_offers o where o.item_id=i.id and o.withdrawn_at is null order by o.created_at desc limit 1)) or (i.outcome in ('reassigned','rescheduled','transferred','cancelled','external') and m.kind in ('change','cancelled') and m.created_at>=c.created_at)) order by m.created_at desc limit 1))
  order by i.original->>'date', (i.original->>'start_min')::int)
  from temporu_team_private.absence_items i join public.appointments a on a.id=i.appointment_id where i.case_id=c.id),'[]'::jsonb))
  order by c.closed_at is null desc,c.created_at desc),'[]'::jsonb) into v
 from (select id,business_id,staff_id,staff_name,start_date,end_date,start_min,end_min,reason,created_at,released_at,closed_at
 from temporu_team_private.absence_cases where business_id=p_bid and (closed_at is null or created_at>now()-interval '90 days') order by created_at desc limit 100) c;
 return v;
end $$;



-- Source supabase/migrations/20261229184823_absence_ux_reconciliation_v1.sql
CREATE OR REPLACE FUNCTION temporu_team_private.absence_register(p_bid uuid, p_staff uuid, p_from date, p_start integer, p_to date, p_end integer, p_reason text, p_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare d date; lo integer; hi integer; bl uuid; st text; a public.appointments%rowtype; v_now timestamp:=clock_timestamp() at time zone 'America/Mexico_City';
begin
 perform temporu_team_private.absence_require(p_bid,true);
 if p_id is null or p_staff is null or p_from is null or p_to is null or p_from<public.city_today() or p_to<p_from or p_to>p_from+31
   or p_start is null or p_end is null or p_reason is null or p_start not between 0 and 1439 or p_end not between 1 and 1440 or (p_from=p_to and p_end<=p_start)
   or p_reason not in ('imprevisto','salud','otro') then raise exception 'Revisa el periodo de ausencia.';end if;
 -- A single per-professional transaction lock serializes conflicting registrations.
 perform pg_advisory_xact_lock(hashtext(p_bid::text||':absence'),hashtext(p_staff::text));
 if exists(select 1 from temporu_team_private.absence_cases c where c.id=p_id and c.business_id=p_bid) then return temporu_team_private.absence_list(p_bid);end if;
 select s.name into st from public.staff s where s.id=p_staff and s.business_id=p_bid and s.active;
 if st is null then raise exception 'Profesional no disponible';end if;
 if exists(select 1 from temporu_team_private.absence_cases c where c.business_id=p_bid and c.staff_id=p_staff and c.released_at is null
 and (c.start_date::timestamp+make_interval(mins=>c.start_min)) < p_to::timestamp+make_interval(mins=>p_end)
 and (c.end_date::timestamp+make_interval(mins=>c.end_min)) > p_from::timestamp+make_interval(mins=>p_start)) then raise exception 'Ya existe una ausencia en ese periodo.';end if;
 insert into temporu_team_private.absence_cases(id,business_id,staff_id,staff_name,start_date,end_date,start_min,end_min,reason,created_by)
 values(p_id,p_bid,p_staff,st,p_from,p_to,p_start,p_end,p_reason,auth.uid());
 for d in select gs::date from generate_series(p_from,p_to,interval '1 day') gs loop
  perform pg_advisory_xact_lock(hashtext(p_bid::text),hashtext(d::text));
  lo:=case when d=p_from then p_start else 0 end;hi:=case when d=p_to then p_end else 1440 end;bl:=gen_random_uuid();
  insert into public.blocks(id,business_id,staff_id,kind,block_date,start_min,end_min)
  values(bl,p_bid,p_staff,case when lo=0 and hi=1440 then 'dia' else 'horas' end,d,lo,hi);
  insert into temporu_team_private.absence_blocks(case_id,block_id) values(p_id,bl);
  for a in select * from public.appointments x where x.business_id=p_bid and x.staff_id=p_staff and x.date=d and x.status='confirmada'
    and x.start_min<hi and x.end_min>lo and x.date::timestamp+make_interval(mins=>x.end_min)>v_now loop
   insert into temporu_team_private.absence_items(case_id,appointment_id,original) values(p_id,a.id,temporu_team_private.absence_snapshot(a)) on conflict do nothing;
  end loop;
 end loop;
 insert into temporu_team_private.absence_history(case_id,event,actor) values(p_id,'registered',auth.uid());
 update temporu_team_private.absence_cases set closed_at=now() where id=p_id and not exists(select 1 from temporu_team_private.absence_items where case_id=p_id);
 return temporu_team_private.absence_list(p_bid);
end $function$

;
CREATE OR REPLACE FUNCTION temporu_team_private.absence_manual(p_bid uuid, p_item uuid, p_action text, p_option uuid DEFAULT NULL::uuid, p_method text DEFAULT NULL::text, p_accepted boolean DEFAULT false)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare i temporu_team_private.absence_items%rowtype;a public.appointments%rowtype; o uuid; before_data jsonb;
begin
 perform temporu_team_private.absence_require(p_bid,true);
 select x.* into i from temporu_team_private.absence_items x join temporu_team_private.absence_cases c on c.id=x.case_id where x.id=p_item and c.business_id=p_bid for update of x;
 if not found then raise exception 'Sin acceso' using errcode='42501';end if;
 if i.finished_at is not null then return temporu_team_private.absence_list(p_bid);end if;
 select * into a from public.appointments where id=i.appointment_id for update;
 if p_action='choose' then
  if p_accepted is not true or p_method not in ('email','whatsapp','phone','in_person','other') then raise exception 'Confirma que el cliente aceptó la propuesta.';end if;
  select f.id into o from temporu_team_private.absence_offers f join temporu_team_private.absence_options x on x.offer_id=f.id where f.item_id=i.id and x.id=p_option and f.withdrawn_at is null and f.answered_at is null;
  if o is null then raise exception 'Propuesta no disponible.';end if;
  perform temporu_team_private.absence_apply_option(o,p_option,false);
  update temporu_team_private.absence_items set contacted_at=now(),contacted_by=auth.uid(),contact_method=p_method,accepted=true where id=i.id;
 elsif p_action='keep_original' then
  if i.outcome not in ('pending','proposal','response') or a.status<>'confirmada'
   or a.business_id::text is distinct from i.original->>'business_id'
   or a.staff_id::text is distinct from i.original->>'staff_id'
   or a.service_id::text is distinct from i.original->>'service_id'
   or a.date::text is distinct from i.original->>'date'
   or a.start_min is distinct from (i.original->>'start_min')::integer
   or a.end_min is distinct from (i.original->>'end_min')::integer
   or a.price_mxn is distinct from (i.original->>'price')::integer
   or a.date::timestamp+make_interval(mins=>a.start_min)<=(clock_timestamp() at time zone 'America/Mexico_City')
   then raise exception 'La cita original ya no se puede conservar.';end if;
  perform pg_advisory_xact_lock(hashtext(a.business_id::text),hashtext(a.date::text));
  if not exists(select 1 from temporu_team_private.absence_cases c where c.id=i.case_id and (c.released_at is not null or c.end_date::timestamp+make_interval(mins=>c.end_min)<=(clock_timestamp() at time zone 'America/Mexico_City')))
   or not exists(select 1 from public.staff s where s.business_id=a.business_id and s.id=a.staff_id and s.active)
   or exists(select 1 from public.blocks b where b.business_id=a.business_id and (b.staff_id is null or b.staff_id=a.staff_id) and b.block_date=a.date and (b.kind='dia' or b.start_min<a.end_min and b.end_min>a.start_min))
   then raise exception 'El profesional todavía no está disponible en ese horario.';end if;
  if exists(select 1 from temporu_team_private.absence_offers f where f.item_id=i.id) and (p_accepted is not true or p_method is null or p_method not in ('email','whatsapp','phone','in_person','other')) then
   raise exception 'Confirma que avisaste al cliente que conserva su cita original.';end if;
  update temporu_team_private.absence_offers set withdrawn_at=now() where item_id=i.id and withdrawn_at is null and answered_at is null;
  update temporu_team_private.absence_items set outcome='external',accepted=p_accepted,contact_method=p_method,contacted_at=case when p_method is not null then now() else contacted_at end,contacted_by=case when p_method is not null then auth.uid() else contacted_by end,finished_at=now() where id=i.id;
 elsif p_action='cancel' then
  if a.business_id<>p_bid then raise exception 'La cita ya pertenece a otra sucursal.';end if;
  if a.status='confirmada' then
   before_data:=temporu_team_private.absence_snapshot(a);
   update public.appointments set status='cancelada' where id=a.id returning * into a;
   insert into temporu_team_private.absence_history(case_id,item_id,event,actor,payload) values(i.case_id,i.id,'business_absence_cancel',auth.uid(),jsonb_build_object('before',before_data));
   update temporu_team_private.absence_items set outcome='cancelled',accepted=false where id=i.id;
  else update temporu_team_private.absence_items set outcome='external' where id=i.id;end if;
  update temporu_team_private.absence_offers set withdrawn_at=now() where item_id=i.id and withdrawn_at is null and answered_at is null;
 elsif p_action='contact' then
  if p_method not in ('email','whatsapp','phone','in_person','other') then raise exception 'Selecciona el medio de contacto.';end if;
  update temporu_team_private.absence_items set contacted_at=now(),contacted_by=auth.uid(),contact_method=p_method where id=i.id;
 elsif p_action='review_external' then
  if a.status='confirmada' and a.business_id::text=i.original->>'business_id' and a.staff_id::text=i.original->>'staff_id' and a.date::text=i.original->>'date' and a.start_min=(i.original->>'start_min')::integer then raise exception 'La cita todavía necesita una solución.';end if;
  if a.status='confirmada' and p_accepted is not true then raise exception 'Confirma que el cliente aceptó el cambio.';end if;
  update temporu_team_private.absence_items set outcome='external',accepted=p_accepted where id=i.id;
  update temporu_team_private.absence_offers set withdrawn_at=now() where item_id=i.id and withdrawn_at is null and answered_at is null;
 elsif p_action='finish' then
  if i.contacted_at is null or i.outcome not in ('reassigned','rescheduled','transferred','cancelled','external') or (a.status='confirmada' and not i.accepted) then raise exception 'Falta resolver la cita y confirmar el contacto.';end if;
  update temporu_team_private.absence_items set finished_at=now() where id=i.id;
 else raise exception 'Acción no válida';end if;
 insert into temporu_team_private.absence_history(case_id,item_id,event,actor,payload) values(i.case_id,i.id,p_action,auth.uid(),jsonb_build_object('method',p_method));
 update temporu_team_private.absence_cases set closed_at=coalesce(closed_at,now()) where id=i.case_id and not exists(select 1 from temporu_team_private.absence_items x where x.case_id=i.case_id and x.finished_at is null);
 return temporu_team_private.absence_list(p_bid);
end $function$

;


-- Source supabase/migrations/20261229191600_absence_return_auto_resolution.sql
-- QA: release availability and close untouched future appointments, without
-- changing reservations, sending mail, or claiming that contact took place.
create function temporu_team_private.absence_reconcile_return(p_bid uuid,p_staff uuid)
returns integer language plpgsql security definer set search_path='' as $$
declare r record; n integer:=0;
begin
 -- Only trusted callers (release RPC or controlled migration) hold business lock.
 for r in
  select i.id,i.case_id from temporu_team_private.absence_items i
  join temporu_team_private.absence_cases c on c.id=i.case_id
  join public.appointments a on a.id=i.appointment_id
  where c.business_id=p_bid and c.staff_id=p_staff and c.released_at is not null
   and i.finished_at is null and i.outcome='pending' and i.contacted_at is null
   and a.status='confirmada' and a.business_id=p_bid and a.staff_id=p_staff
   and a.date::timestamp+make_interval(mins=>a.start_min)>(clock_timestamp() at time zone 'America/Mexico_City')
   and (temporu_team_private.absence_snapshot(a)-'version')=(i.original-'version')
   and exists(select 1 from public.staff s where s.id=a.staff_id and s.business_id=a.business_id and s.active)
   and not exists(select 1 from public.blocks b where b.business_id=a.business_id and (b.staff_id is null or b.staff_id=a.staff_id)
     and (b.kind='dia' and b.block_date=a.date or (b.kind='comida' or b.kind='horas' and b.block_date=a.date) and b.start_min<a.end_min and b.end_min>a.start_min))
   and not exists(select 1 from public.appointments x where x.id<>a.id and x.business_id=a.business_id and x.staff_id=a.staff_id and x.date=a.date and x.status<>'cancelada' and x.start_min<a.end_min and x.end_min>a.start_min)
   -- A proposal/contact on any unfinished duplicate incident may have reached
   -- the client. Never silently close these, even if the original stayed put.
   and not exists(select 1 from temporu_team_private.absence_items sibling where sibling.appointment_id=a.id
     and sibling.finished_at is null and (sibling.contacted_at is not null or sibling.outcome<>'pending'
       or exists(select 1 from temporu_team_private.absence_offers o where o.item_id=sibling.id)))
   and not exists(select 1 from temporu_team_private.absence_offers o where o.item_id=i.id)
  order by i.id for update of i,a skip locked
 loop
  update temporu_team_private.absence_items set outcome='external',finished_at=now() where id=r.id;
  insert into temporu_team_private.absence_history(case_id,item_id,event,actor,payload)
  values(r.case_id,r.id,'return_auto_preserved',auth.uid(),jsonb_build_object('reason','unchanged_future_appointment'));
  n:=n+1;
 end loop;
 update temporu_team_private.absence_cases c set closed_at=coalesce(c.closed_at,now())
 where c.business_id=p_bid and c.staff_id=p_staff and c.released_at is not null and c.closed_at is null
 and not exists(select 1 from temporu_team_private.absence_items i where i.case_id=c.id and i.finished_at is null);
 return n;
end $$;
revoke all on function temporu_team_private.absence_reconcile_return(uuid,uuid) from public,anon,authenticated;

create or replace function temporu_team_private.absence_release(p_bid uuid,p_case uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare r record; sid uuid; was_released timestamptz;
begin
 perform temporu_team_private.absence_require(p_bid,true);
 select c.staff_id,c.released_at into sid,was_released from temporu_team_private.absence_cases c where c.id=p_case and c.business_id=p_bid;
 if not found then raise exception 'Ausencia no disponible.' using errcode='42501';end if;
 perform pg_advisory_xact_lock(hashtext(p_bid::text||':absence'),hashtext(sid::text));
 update temporu_team_private.absence_cases set released_at=coalesce(released_at,now()) where id=p_case and business_id=p_bid;
 for r in select b.id,b.block_date from temporu_team_private.absence_blocks ab join public.blocks b on b.id=ab.block_id where ab.case_id=p_case order by b.block_date loop
  perform pg_advisory_xact_lock(hashtext(p_bid::text),hashtext(r.block_date::text));
  delete from temporu_team_private.absence_blocks where block_id=r.id;
  delete from public.blocks where id=r.id and business_id=p_bid;
 end loop;
 if was_released is null then
  insert into temporu_team_private.absence_history(case_id,event,actor) values(p_case,'released',auth.uid());
 end if;
 perform temporu_team_private.absence_reconcile_return(p_bid,sid);
 return temporu_team_private.absence_list(p_bid);
end $$;

-- Repair eligible historical return incidents in QA only; no appointment edits.
do $$ declare r record; begin
 for r in select distinct c.business_id,c.staff_id from temporu_team_private.absence_cases c
  where c.released_at is not null and c.closed_at is null and c.staff_id is not null
  order by c.business_id,c.staff_id loop
  perform 1 from public.businesses b where b.id=r.business_id for update;
  perform pg_advisory_xact_lock(hashtext(r.business_id::text||':absence'),hashtext(r.staff_id::text));
  perform temporu_team_private.absence_reconcile_return(r.business_id,r.staff_id);
 end loop;
end $$;


-- Source supabase/migrations/20261229210017_absence_elapsed_archive_v1.sql
-- QA: temporal lifecycle, never rewrite historical reservation status.
create or replace function temporu_team_private.absence_elapsed(p_original jsonb,p_date date,p_end integer,p_status text,p_outcome text)
returns boolean language sql stable set search_path='' as $$
 select coalesce((p_original->>'date')::date::timestamp+make_interval(mins=>(p_original->>'end_min')::integer) <= (now() at time zone 'America/Mexico_City'),false)
 and not coalesce(p_status='confirmada' and p_outcome in ('reassigned','rescheduled','transferred','external')
 and p_date::timestamp+make_interval(mins=>p_end)>(now() at time zone 'America/Mexico_City'),false)
$$;
revoke all on function temporu_team_private.absence_elapsed(jsonb,date,integer,text,text) from public,anon,authenticated;

create or replace function temporu_team_private.absence_archive_elapsed(p_bid uuid)
returns integer language plpgsql security definer set search_path='' as $$
declare r record; n integer:=0;
begin
 for r in select i.id,i.case_id from temporu_team_private.absence_items i
 join temporu_team_private.absence_cases c on c.id=i.case_id
 join public.appointments a on a.id=i.appointment_id
 where c.business_id=p_bid and i.finished_at is null
 and temporu_team_private.absence_elapsed(i.original,a.date,a.end_min,a.status,i.outcome)
 order by i.id for update of a,i skip locked loop
  update temporu_team_private.absence_offers set withdrawn_at=now()
   where item_id=r.id and withdrawn_at is null and answered_at is null;
  update temporu_team_private.absence_items set finished_at=now() where id=r.id;
  insert into temporu_team_private.absence_history(case_id,item_id,event,payload)
   values(r.case_id,r.id,'elapsed_archived',jsonb_build_object('reason','appointment_time_elapsed','appointment_unchanged',true));
  n:=n+1;
 end loop;
 update temporu_team_private.absence_cases c set closed_at=coalesce(c.closed_at,now())
 where c.business_id=p_bid and c.closed_at is null
 and not exists(select 1 from temporu_team_private.absence_items i where i.case_id=c.id and i.finished_at is null);
 return n;
end $$;
revoke all on function temporu_team_private.absence_archive_elapsed(uuid) from public,anon,authenticated;

CREATE OR REPLACE FUNCTION temporu_team_private.absence_list(p_bid uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 VOLATILE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v jsonb;
begin
 if not temporu_team_private.absence_can(p_bid,false) then raise exception 'Sin acceso' using errcode='42501';end if;
 perform temporu_team_private.absence_archive_elapsed(p_bid);
 select coalesce(jsonb_agg(to_jsonb(c) || jsonb_build_object('items',coalesce((select jsonb_agg(
  jsonb_build_object('id',i.id,'outcome',i.outcome,'original',i.original,'current',temporu_team_private.absence_snapshot(a),
    'client_name',a.client_name,'whatsapp',a.whatsapp,'has_email',nullif(btrim(a.client_email),'') is not null,'mail_reason',case when a.example then 'example' when nullif(btrim(a.client_email),'') is null then 'no_email' else null end,'contacted_at',i.contacted_at,
    'contact_method',i.contact_method,'accepted',i.accepted,'finished_at',i.finished_at,'archived_elapsed',exists(select 1 from temporu_team_private.absence_history h where h.item_id=i.id and h.event='elapsed_archived'),
    'offer',(select jsonb_build_object('token',o.token,'expires_at',o.expires_at,'answered_at',o.answered_at,'options',coalesce((select jsonb_agg(jsonb_build_object('day',x.day,'start_min',x.start_min,'staff_name',x.staff_name,'business_name',x.business_name,'price',x.price) order by x.day,x.start_min) from temporu_team_private.absence_options x where x.offer_id=o.id),'[]'::jsonb)) from temporu_team_private.absence_offers o where o.item_id=i.id and o.withdrawn_at is null order by o.created_at desc limit 1),
    'mail',(select m.state from temporu_team_private.appointment_mail_outbox m where m.appointment_id=a.id and ((i.outcome='proposal' and m.kind='proposal' and m.event_key=(select o.id::text from temporu_team_private.absence_offers o where o.item_id=i.id and o.withdrawn_at is null order by o.created_at desc limit 1)) or (i.outcome in ('reassigned','rescheduled','transferred','cancelled','external') and m.kind in ('change','cancelled') and m.created_at>=c.created_at)) order by m.created_at desc limit 1))
  order by i.original->>'date', (i.original->>'start_min')::int)
  from temporu_team_private.absence_items i join public.appointments a on a.id=i.appointment_id where i.case_id=c.id),'[]'::jsonb))
  order by c.closed_at is null desc,c.created_at desc),'[]'::jsonb) into v
 from (select id,business_id,staff_id,staff_name,start_date,end_date,start_min,end_min,reason,created_at,released_at,closed_at
 from temporu_team_private.absence_cases where business_id=p_bid and (closed_at is null or created_at>now()-interval '90 days') order by created_at desc limit 100) c;
 return v;
end $function$;

CREATE OR REPLACE FUNCTION public.absence_list(p_bid uuid)
 RETURNS jsonb
 LANGUAGE sql
 VOLATILE
 SET search_path TO ''
AS $function$ select temporu_team_private.absence_list(p_bid) $function$;

CREATE OR REPLACE FUNCTION temporu_team_private.absence_public_offer(p_token text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare o temporu_team_private.absence_offers%rowtype;a public.appointments%rowtype; b uuid; opts jsonb;
begin
 if p_token is null or p_token!~'^[a-f0-9]{64}$' then return null;end if;
 select * into o from temporu_team_private.absence_offers where token=p_token;
 if not found then return null;end if;
 select ap.* into a from temporu_team_private.absence_items i join public.appointments ap on ap.id=i.appointment_id where i.id=o.item_id;
 if not found then return null;end if;
 select c.business_id into b from temporu_team_private.absence_items i join temporu_team_private.absence_cases c on c.id=i.case_id where i.id=o.item_id;
 if o.answered_at is not null then return jsonb_build_object('status',case when o.selected_id is null then 'response' else 'confirmed' end,'appointment',temporu_team_private.absence_snapshot(a));end if;
 if exists(select 1 from temporu_team_private.absence_items i where i.id=o.item_id and (i.finished_at is not null or temporu_team_private.absence_elapsed(i.original,a.date,a.end_min,a.status,i.outcome))) or o.withdrawn_at is not null or o.expires_at<=now() or a.status<>'confirmada' or (temporu_team_private.absence_snapshot(a)-'version') is distinct from o.expected then
  return jsonb_build_object('status','expired');end if;
 select coalesce(jsonb_agg(jsonb_build_object('id',x.id,'business_name',x.business_name,'staff_name',x.staff_name,'service_name',x.service_name,
 'day',x.day,'start_min',x.start_min,'duration',x.duration,'price',x.price,
 'available',exists(select 1 from temporu_team_private.absence_targets(b,o.item_id) t where t.bid=x.business_id and t.sid=x.staff_id and t.svc=x.service_id and t.price=x.price and t.dur=x.duration)
  and public.slot_free(x.business_id,x.staff_id,x.day,x.start_min,x.duration,a.id)) order by x.day,x.start_min),'[]'::jsonb) into opts
 from temporu_team_private.absence_options x where x.offer_id=o.id;
 return jsonb_build_object('status','open','appointment',temporu_team_private.absence_snapshot(a)-'version'-'id'-'business_id'-'staff_id'-'service_id','options',opts);
end $function$;

CREATE OR REPLACE FUNCTION temporu_team_private.absence_apply_option(p_offer uuid, p_option uuid, p_online boolean)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare o temporu_team_private.absence_offers%rowtype;x temporu_team_private.absence_options%rowtype;a public.appointments%rowtype;
 i temporu_team_private.absence_items%rowtype;c temporu_team_private.absence_cases%rowtype;t record; before_data jsonb; lk record;
begin
 select * into o from temporu_team_private.absence_offers where id=p_offer;
 if not found then raise exception 'Propuesta no disponible.';end if;
 select * into i from temporu_team_private.absence_items where id=o.item_id;
 select * into c from temporu_team_private.absence_cases where id=i.case_id;
 select * into x from temporu_team_private.absence_options where id=p_option and offer_id=p_offer;
 if not found then raise exception 'Alternativa no disponible.';end if;
 -- Existing booking locks business then appointment; take both business locks in UUID order.
 select * into a from public.appointments where id=i.appointment_id;
 perform 1 from public.businesses b where b.id in (a.business_id,x.business_id) order by b.id for update;
 select * into a from public.appointments where id=i.appointment_id for update;
 select * into o from temporu_team_private.absence_offers where id=p_offer for update;
 if o.answered_at is not null and o.selected_id=p_option then return jsonb_build_object('status','confirmed','appointment',temporu_team_private.absence_snapshot(a));end if;
 if not p_online then perform temporu_team_private.absence_require(c.business_id,true);end if;
 if exists(select 1 from temporu_team_private.absence_items z where z.id=o.item_id and (z.finished_at is not null or temporu_team_private.absence_elapsed(z.original,a.date,a.end_min,a.status,z.outcome))) or o.withdrawn_at is not null or o.answered_at is not null or o.expires_at<=now() or (temporu_team_private.absence_snapshot(a)-'version') is distinct from o.expected or a.status<>'confirmada' then raise exception 'Esta propuesta ya no está vigente.';end if;
 for lk in select distinct q.b,q.d from (values(a.business_id,a.date),(x.business_id,x.day)) q(b,d) order by q.b,q.d loop
  perform pg_advisory_xact_lock(hashtext(lk.b::text),hashtext(lk.d::text));
 end loop;
 select * into t from temporu_team_private.absence_targets(c.business_id,i.id) z where z.bid=x.business_id and z.sid=x.staff_id and z.svc=x.service_id and z.price=x.price and z.dur=x.duration;
 if not found or not public.slot_free(x.business_id,x.staff_id,x.day,x.start_min,x.duration,a.id) then raise exception 'El horario ya no está disponible. Elige otra alternativa.';end if;
 before_data:=temporu_team_private.absence_snapshot(a);
 update public.appointments set business_id=x.business_id,staff_id=x.staff_id,staff_name=t.sname,service_id=x.service_id,service_name=t.vname,
  client_id=case when business_id=x.business_id then client_id else null end,date=x.day,start_min=x.start_min,end_min=x.start_min+x.duration,duration_min=x.duration,price_mxn=x.price
 where id=a.id returning * into a;
 update temporu_team_private.absence_offers set answered_at=now(),selected_id=x.id where id=o.id;
 update temporu_team_private.absence_items set outcome=case when before_data->>'business_id'<>a.business_id::text then 'transferred'
  when before_data->>'date'=a.date::text and (before_data->>'start_min')::int=a.start_min then 'reassigned' else 'rescheduled' end,
  accepted=true,contacted_at=case when p_online then now() else contacted_at end,contact_method=case when p_online then 'online' else contact_method end
 where id=i.id;
 insert into temporu_team_private.absence_history(case_id,item_id,event,actor,payload) values(c.id,i.id,'accepted',case when p_online then null else auth.uid() end,
 jsonb_build_object('before',before_data,'after',temporu_team_private.absence_snapshot(a),'online',p_online));
 return jsonb_build_object('status','confirmed','appointment',temporu_team_private.absence_snapshot(a));
exception when exclusion_violation or unique_violation then raise exception 'El horario o la reservación ya no está disponible. Vuelve a consultar.';
end $function$;

CREATE OR REPLACE FUNCTION temporu_team_private.absence_request_other(p_token text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare o temporu_team_private.absence_offers%rowtype;i temporu_team_private.absence_items%rowtype;a public.appointments%rowtype;
begin
 if p_token is null or p_token!~'^[a-f0-9]{64}$' then raise exception 'Propuesta no disponible.';end if;
 select * into o from temporu_team_private.absence_offers where token=p_token;
 if not found then raise exception 'Propuesta no disponible.';end if;
 select ap.* into a from temporu_team_private.absence_items x join public.appointments ap on ap.id=x.appointment_id where x.id=o.item_id for update of ap;
 select * into o from temporu_team_private.absence_offers where id=o.id for update;
 if o.answered_at is not null and o.selected_id is null then return jsonb_build_object('status','response');end if;
 if exists(select 1 from temporu_team_private.absence_items x where x.id=o.item_id and (x.finished_at is not null or temporu_team_private.absence_elapsed(x.original,a.date,a.end_min,a.status,x.outcome))) or o.withdrawn_at is not null or o.expires_at<=now() or o.answered_at is not null or a.status<>'confirmada' or (temporu_team_private.absence_snapshot(a)-'version') is distinct from o.expected then raise exception 'Propuesta no disponible.';end if;
 update temporu_team_private.absence_offers set answered_at=now() where id=o.id;
 update temporu_team_private.absence_items set outcome='response',contact_method='online',contacted_at=now() where id=o.item_id returning * into i;
 insert into temporu_team_private.absence_history(case_id,item_id,event) values(i.case_id,i.id,'request_other');
 return jsonb_build_object('status','response');
end $function$;

CREATE OR REPLACE FUNCTION temporu_team_private.absence_manual(p_bid uuid, p_item uuid, p_action text, p_option uuid DEFAULT NULL::uuid, p_method text DEFAULT NULL::text, p_accepted boolean DEFAULT false)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare i temporu_team_private.absence_items%rowtype;a public.appointments%rowtype; o uuid; before_data jsonb;
begin
 perform temporu_team_private.absence_require(p_bid,true);
 select x.* into i from temporu_team_private.absence_items x join temporu_team_private.absence_cases c on c.id=x.case_id where x.id=p_item and c.business_id=p_bid for update of x;
 if not found then raise exception 'Sin acceso' using errcode='42501';end if;
 if i.finished_at is not null then return temporu_team_private.absence_list(p_bid);end if;
 select * into a from public.appointments where id=i.appointment_id for update;
 if temporu_team_private.absence_elapsed(i.original,a.date,a.end_min,a.status,i.outcome) then return temporu_team_private.absence_list(p_bid);end if;
 if p_action='choose' then
  if p_accepted is not true or p_method not in ('email','whatsapp','phone','in_person','other') then raise exception 'Confirma que el cliente aceptó la propuesta.';end if;
  select f.id into o from temporu_team_private.absence_offers f join temporu_team_private.absence_options x on x.offer_id=f.id where f.item_id=i.id and x.id=p_option and f.withdrawn_at is null and f.answered_at is null;
  if o is null then raise exception 'Propuesta no disponible.';end if;
  perform temporu_team_private.absence_apply_option(o,p_option,false);
  update temporu_team_private.absence_items set contacted_at=now(),contacted_by=auth.uid(),contact_method=p_method,accepted=true where id=i.id;
 elsif p_action='keep_original' then
  if i.outcome not in ('pending','proposal','response') or a.status<>'confirmada'
   or a.business_id::text is distinct from i.original->>'business_id'
   or a.staff_id::text is distinct from i.original->>'staff_id'
   or a.service_id::text is distinct from i.original->>'service_id'
   or a.date::text is distinct from i.original->>'date'
   or a.start_min is distinct from (i.original->>'start_min')::integer
   or a.end_min is distinct from (i.original->>'end_min')::integer
   or a.price_mxn is distinct from (i.original->>'price')::integer
   or a.date::timestamp+make_interval(mins=>a.start_min)<=(clock_timestamp() at time zone 'America/Mexico_City')
   then raise exception 'La cita original ya no se puede conservar.';end if;
  perform pg_advisory_xact_lock(hashtext(a.business_id::text),hashtext(a.date::text));
  if not exists(select 1 from temporu_team_private.absence_cases c where c.id=i.case_id and (c.released_at is not null or c.end_date::timestamp+make_interval(mins=>c.end_min)<=(clock_timestamp() at time zone 'America/Mexico_City')))
   or not exists(select 1 from public.staff s where s.business_id=a.business_id and s.id=a.staff_id and s.active)
   or exists(select 1 from public.blocks b where b.business_id=a.business_id and (b.staff_id is null or b.staff_id=a.staff_id) and b.block_date=a.date and (b.kind='dia' or b.start_min<a.end_min and b.end_min>a.start_min))
   then raise exception 'El profesional todavía no está disponible en ese horario.';end if;
  if exists(select 1 from temporu_team_private.absence_offers f where f.item_id=i.id) and (p_accepted is not true or p_method is null or p_method not in ('email','whatsapp','phone','in_person','other')) then
   raise exception 'Confirma que avisaste al cliente que conserva su cita original.';end if;
  update temporu_team_private.absence_offers set withdrawn_at=now() where item_id=i.id and withdrawn_at is null and answered_at is null;
  update temporu_team_private.absence_items set outcome='external',accepted=p_accepted,contact_method=p_method,contacted_at=case when p_method is not null then now() else contacted_at end,contacted_by=case when p_method is not null then auth.uid() else contacted_by end,finished_at=now() where id=i.id;
 elsif p_action='cancel' then
  if a.business_id<>p_bid then raise exception 'La cita ya pertenece a otra sucursal.';end if;
  if a.status='confirmada' then
   before_data:=temporu_team_private.absence_snapshot(a);
   update public.appointments set status='cancelada' where id=a.id returning * into a;
   insert into temporu_team_private.absence_history(case_id,item_id,event,actor,payload) values(i.case_id,i.id,'business_absence_cancel',auth.uid(),jsonb_build_object('before',before_data));
   update temporu_team_private.absence_items set outcome='cancelled',accepted=false where id=i.id;
  else update temporu_team_private.absence_items set outcome='external' where id=i.id;end if;
  update temporu_team_private.absence_offers set withdrawn_at=now() where item_id=i.id and withdrawn_at is null and answered_at is null;
 elsif p_action='contact' then
  if p_method not in ('email','whatsapp','phone','in_person','other') then raise exception 'Selecciona el medio de contacto.';end if;
  update temporu_team_private.absence_items set contacted_at=now(),contacted_by=auth.uid(),contact_method=p_method where id=i.id;
 elsif p_action='review_external' then
  if a.status='confirmada' and a.business_id::text=i.original->>'business_id' and a.staff_id::text=i.original->>'staff_id' and a.date::text=i.original->>'date' and a.start_min=(i.original->>'start_min')::integer then raise exception 'La cita todavía necesita una solución.';end if;
  if a.status='confirmada' and p_accepted is not true then raise exception 'Confirma que el cliente aceptó el cambio.';end if;
  update temporu_team_private.absence_items set outcome='external',accepted=p_accepted where id=i.id;
  update temporu_team_private.absence_offers set withdrawn_at=now() where item_id=i.id and withdrawn_at is null and answered_at is null;
 elsif p_action='finish' then
  if i.contacted_at is null or i.outcome not in ('reassigned','rescheduled','transferred','cancelled','external') or (a.status='confirmada' and not i.accepted) then raise exception 'Falta resolver la cita y confirmar el contacto.';end if;
  update temporu_team_private.absence_items set finished_at=now() where id=i.id;
 else raise exception 'Acción no válida';end if;
 insert into temporu_team_private.absence_history(case_id,item_id,event,actor,payload) values(i.case_id,i.id,p_action,auth.uid(),jsonb_build_object('method',p_method));
 update temporu_team_private.absence_cases set closed_at=coalesce(closed_at,now()) where id=i.case_id and not exists(select 1 from temporu_team_private.absence_items x where x.case_id=i.case_id and x.finished_at is null);
 return temporu_team_private.absence_list(p_bid);
end $function$;

CREATE OR REPLACE FUNCTION temporu_team_private.absence_offer_create(p_bid uuid, p_item uuid, p_options jsonb, p_request uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare a public.appointments%rowtype; o temporu_team_private.absence_offers%rowtype; opt jsonb;t record; d date; m integer; c_id uuid;
begin
 perform temporu_team_private.absence_require(p_bid,true);
 if p_request is null or jsonb_typeof(p_options) is distinct from 'array' or jsonb_array_length(p_options) not between 1 and 12 then raise exception 'Selecciona entre 1 y 12 alternativas.';end if;
 select ap.* into a from temporu_team_private.absence_items i join temporu_team_private.absence_cases c on c.id=i.case_id join public.appointments ap on ap.id=i.appointment_id where c.business_id=p_bid and i.id=p_item and i.finished_at is null for update of ap;
 if not found or a.status<>'confirmada' then raise exception 'La cita ya no está disponible.';end if;
 if exists(select 1 from temporu_team_private.absence_items i where i.id=p_item and temporu_team_private.absence_elapsed(i.original,a.date,a.end_min,a.status,i.outcome)) then raise exception 'El horario original ya pasó. Actualiza la gestión.';end if;
 select case_id into c_id from temporu_team_private.absence_items where id=p_item;
 if exists(select 1 from temporu_team_private.absence_offers where id=p_request and item_id=p_item) then return temporu_team_private.absence_list(p_bid);end if;
 update temporu_team_private.absence_offers set withdrawn_at=now() where item_id=p_item and withdrawn_at is null and answered_at is null;
 insert into temporu_team_private.absence_offers(id,item_id,expected,expires_at,created_by) values(p_request,p_item,temporu_team_private.absence_snapshot(a)-'version',now()+interval '7 days',auth.uid()) returning * into o;
 for opt in select value from jsonb_array_elements(p_options) loop
  d:=(opt->>'day')::date;m:=(opt->>'start_min')::integer;
  select * into t from temporu_team_private.absence_targets(p_bid,p_item) x where x.bid=(opt->>'business_id')::uuid and x.sid=(opt->>'staff_id')::uuid and x.svc=(opt->>'service_id')::uuid;
  if not found or d<public.city_today() or d>public.city_today()+30 or not public.slot_free(t.bid,t.sid,d,m,t.dur,a.id) then raise exception 'Una alternativa ya no está disponible. Actualiza los horarios.';end if;
  insert into temporu_team_private.absence_options(offer_id,business_id,staff_id,service_id,day,start_min,duration,price,business_name,staff_name,service_name)
  values(o.id,t.bid,t.sid,t.svc,d,m,t.dur,t.price,t.bname,t.sname,t.vname);
 end loop;
 update temporu_team_private.absence_items set outcome='proposal',accepted=false,contacted_at=null,contacted_by=null,contact_method=null where id=p_item;
 insert into temporu_team_private.absence_history(case_id,item_id,event,actor,payload) values(c_id,p_item,'proposal',auth.uid(),jsonb_build_object('offer',o.id));
 if a.client_email is not null and not a.example then
  insert into temporu_team_private.appointment_mail_outbox(appointment_id,kind,event_key,recipient,payload)
  values(a.id,'proposal',o.id::text,a.client_email,temporu_team_private.absence_mail_payload(a)||jsonb_build_object('token',o.token,
   'options',(select jsonb_agg(to_jsonb(x)-'id'-'offer_id'-'business_id'-'staff_id'-'service_id') from temporu_team_private.absence_options x where x.offer_id=o.id)));
 end if;
 return temporu_team_private.absence_list(p_bid);
end $function$;

CREATE OR REPLACE FUNCTION temporu_team_private.absence_candidates(p_bid uuid, p_item uuid, p_day date)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v jsonb; a public.appointments%rowtype;
begin
 if not temporu_team_private.absence_can(p_bid,false) then raise exception 'Sin acceso' using errcode='42501';end if;
 select ap.* into a from temporu_team_private.absence_items i join temporu_team_private.absence_cases c on c.id=i.case_id join public.appointments ap on ap.id=i.appointment_id where c.business_id=p_bid and i.id=p_item and i.finished_at is null and not temporu_team_private.absence_elapsed(i.original,ap.date,ap.end_min,ap.status,i.outcome);
 if not found or p_day is null or p_day<public.city_today() or p_day>public.city_today()+30 then raise exception 'Revisa la fecha.';end if;
 select coalesce(jsonb_agg(to_jsonb(x) order by x.rank,x.load,x.start_min,x.staff_name),'[]'::jsonb) into v from (
  select t.bid business_id,t.sid staff_id,t.svc service_id,t.dur duration,t.price,
    t.bname business_name,t.sname staff_name,t.vname service_name,p_day as day,g start_min,
    case when t.bid=a.business_id and g=a.start_min and p_day=a.date then 0 when t.bid=a.business_id then 1 else 2 end rank,
    (select count(*) from public.appointments ap where ap.business_id=t.bid and ap.staff_id=t.sid and ap.date=p_day and ap.status='confirmada') load
  from temporu_team_private.absence_targets(p_bid,p_item) t cross join lateral (select h from public.businesses b cross join lateral jsonb_array_elements(b.hours) h where b.id=t.bid and (h->>'dow')::int=extract(dow from p_day)::int and not coalesce((h->>'closed')::boolean,false) limit 1) hours cross join lateral generate_series(public.hhmm_min(hours.h->>'open'),1439,15) g
  where public.slot_free(t.bid,t.sid,p_day,g,t.dur,a.id)
  order by rank,load,g,t.sname limit 250
 ) x;
 return v;
end $function$;

CREATE OR REPLACE FUNCTION public.appointment_mail_claim(p_code text DEFAULT NULL::text, p_token text DEFAULT NULL::text, p_appt uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare aid uuid; outbox temporu_team_private.appointment_mail_outbox%rowtype; 
begin
 if p_appt is not null then aid:=p_appt;
 elsif p_token~'^[a-f0-9]{64}$' then select i.appointment_id into aid from temporu_team_private.absence_offers o join temporu_team_private.absence_items i on i.id=o.item_id where o.token=p_token;
 elsif p_code~'^([ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{12}|[0-9A-F]{32})$' then select id into aid from public.appointments where code=p_code;
 end if;
 if aid is null then return null;end if;
 -- Discard stale proposal mail if replaced/answered before delivery, without emailing obsolete options.
 update temporu_team_private.appointment_mail_outbox m set state='sent',last_error='superseded' where m.appointment_id=aid and m.kind='proposal' and m.state in ('pending','failed')
   and not exists(select 1 from temporu_team_private.absence_offers o where o.id::text=m.event_key and o.withdrawn_at is null and o.answered_at is null and o.expires_at>now() and not exists(select 1 from temporu_team_private.absence_items i join public.appointments a on a.id=i.appointment_id where i.id=o.item_id and (i.finished_at is not null or temporu_team_private.absence_elapsed(i.original,a.date,a.end_min,a.status,i.outcome))));
 select * into outbox from temporu_team_private.appointment_mail_outbox m where m.appointment_id=aid and m.state in ('pending','failed')
 and m.attempts<5 order by m.created_at,m.id limit 1 for update skip locked;
 if not found then return null;end if;
 update temporu_team_private.appointment_mail_outbox set state='sending',claimed_at=now(),attempts=attempts+1 where id=outbox.id returning * into outbox;
 return to_jsonb(outbox);
end $function$;

CREATE OR REPLACE FUNCTION public.appointment_mail_claim_dispatch(p_dispatch uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare r temporu_team_private.appointment_mail_outbox%rowtype;
begin
 select * into r from temporu_team_private.appointment_mail_outbox where id=p_dispatch and state in ('pending','failed') and attempts<5 for update skip locked;
 if not found then return null;end if;
 if r.kind='proposal' and not exists(select 1 from temporu_team_private.absence_offers o where o.id::text=r.event_key and o.withdrawn_at is null and o.answered_at is null and o.expires_at>now() and not exists(select 1 from temporu_team_private.absence_items i join public.appointments a on a.id=i.appointment_id where i.id=o.item_id and (i.finished_at is not null or temporu_team_private.absence_elapsed(i.original,a.date,a.end_min,a.status,i.outcome)))) then
  update temporu_team_private.appointment_mail_outbox set state='sent',last_error='superseded' where id=r.id;return null;
 end if;
 update temporu_team_private.appointment_mail_outbox set state='sending',claimed_at=now(),attempts=attempts+1 where id=r.id returning * into r;
 return to_jsonb(r);
end $function$;

-- Reconcile existing QA records, without sending mail or changing appointments.
do $$ declare r record; begin for r in select distinct business_id from temporu_team_private.absence_cases loop perform temporu_team_private.absence_archive_elapsed(r.business_id);end loop;end $$;


-- Source supabase/migrations/20261229223621_absence_compact_flow_v2_qa.sql
-- Pro QA: cap proposals, exclude elapsed options, and finalize accepted cases.
CREATE OR REPLACE FUNCTION temporu_team_private.absence_offer_create(p_bid uuid, p_item uuid, p_options jsonb, p_request uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare a public.appointments%rowtype; o temporu_team_private.absence_offers%rowtype; opt jsonb;t record; d date; m integer; c_id uuid;
begin
 perform temporu_team_private.absence_require(p_bid,true);
 if p_request is null or jsonb_typeof(p_options) is distinct from 'array' or jsonb_array_length(p_options) not between 1 and 3 then raise exception 'Selecciona entre 1 y 3 alternativas.';end if;
 select ap.* into a from temporu_team_private.absence_items i join temporu_team_private.absence_cases c on c.id=i.case_id join public.appointments ap on ap.id=i.appointment_id where c.business_id=p_bid and i.id=p_item and i.finished_at is null for update of ap;
 if not found or a.status<>'confirmada' then raise exception 'La cita ya no está disponible.';end if;
 if exists(select 1 from temporu_team_private.absence_items i where i.id=p_item and (i.outcome<>'proposal' and temporu_team_private.absence_elapsed(i.original,a.date,a.end_min,a.status,i.outcome))) then raise exception 'El horario original ya pasó. Actualiza la gestión.';end if;
 select case_id into c_id from temporu_team_private.absence_items where id=p_item;
 if exists(select 1 from temporu_team_private.absence_offers where id=p_request and item_id=p_item) then return temporu_team_private.absence_list(p_bid);end if;
 update temporu_team_private.absence_offers set withdrawn_at=now() where item_id=p_item and withdrawn_at is null and answered_at is null;
 insert into temporu_team_private.absence_offers(id,item_id,expected,expires_at,created_by) values(p_request,p_item,temporu_team_private.absence_snapshot(a)-'version',now()+interval '7 days',auth.uid()) returning * into o;
 for opt in select value from jsonb_array_elements(p_options) loop
  d:=(opt->>'day')::date;m:=(opt->>'start_min')::integer;
  select * into t from temporu_team_private.absence_targets(p_bid,p_item) x where x.bid=(opt->>'business_id')::uuid and x.sid=(opt->>'staff_id')::uuid and x.svc=(opt->>'service_id')::uuid;
  if not found or d<public.city_today() or d>public.city_today()+30 or d::timestamp+make_interval(mins=>m)<=(clock_timestamp() at time zone 'America/Mexico_City') or not public.slot_free(t.bid,t.sid,d,m,t.dur,a.id) then raise exception 'Una alternativa ya no está disponible. Actualiza los horarios.';end if;
  insert into temporu_team_private.absence_options(offer_id,business_id,staff_id,service_id,day,start_min,duration,price,business_name,staff_name,service_name)
  values(o.id,t.bid,t.sid,t.svc,d,m,t.dur,t.price,t.bname,t.sname,t.vname);
 end loop;
 update temporu_team_private.absence_items set outcome='proposal',accepted=false,contacted_at=null,contacted_by=null,contact_method=null where id=p_item;
 insert into temporu_team_private.absence_history(case_id,item_id,event,actor,payload) values(c_id,p_item,'proposal',auth.uid(),jsonb_build_object('offer',o.id));
 if a.client_email is not null and not a.example then
  insert into temporu_team_private.appointment_mail_outbox(appointment_id,kind,event_key,recipient,payload)
  values(a.id,'proposal',o.id::text,a.client_email,temporu_team_private.absence_mail_payload(a)||jsonb_build_object('token',o.token,
   'options',(select jsonb_agg(to_jsonb(x)-'id'-'offer_id'-'business_id'-'staff_id'-'service_id') from temporu_team_private.absence_options x where x.offer_id=o.id)));
 end if;
 return temporu_team_private.absence_list(p_bid);
end $function$;

CREATE OR REPLACE FUNCTION temporu_team_private.absence_candidates(p_bid uuid, p_item uuid, p_day date)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v jsonb; a public.appointments%rowtype;
begin
 if not temporu_team_private.absence_can(p_bid,false) then raise exception 'Sin acceso' using errcode='42501';end if;
 select ap.* into a from temporu_team_private.absence_items i join temporu_team_private.absence_cases c on c.id=i.case_id join public.appointments ap on ap.id=i.appointment_id where c.business_id=p_bid and i.id=p_item and i.finished_at is null and not (i.outcome<>'proposal' and temporu_team_private.absence_elapsed(i.original,ap.date,ap.end_min,ap.status,i.outcome));
 if not found or p_day is null or p_day<public.city_today() or p_day>public.city_today()+30 then raise exception 'Revisa la fecha.';end if;
 select coalesce(jsonb_agg(to_jsonb(x) order by x.rank,x.load,x.start_min,x.staff_name),'[]'::jsonb) into v from (
  select t.bid business_id,t.sid staff_id,t.svc service_id,t.dur duration,t.price,
    t.bname business_name,t.sname staff_name,t.vname service_name,p_day as day,g start_min,
    case when src.lat between -90 and 90 and dst.lat between -90 and 90 and src.lng between -180 and 180 and dst.lng between -180 and 180 then 6371*acos(greatest(-1.0,least(1.0,sin(radians(src.lat))*sin(radians(dst.lat))+cos(radians(src.lat))*cos(radians(dst.lat))*cos(radians(dst.lng-src.lng))))) end distance_km,
    case when t.bid=a.business_id and g=a.start_min and p_day=a.date then 0 when t.bid=a.business_id then 1 else 2 end rank,
    (select count(*) from public.appointments ap where ap.business_id=t.bid and ap.staff_id=t.sid and ap.date=p_day and ap.status='confirmada') load
  from temporu_team_private.absence_targets(p_bid,p_item) t join public.businesses dst on dst.id=t.bid join public.businesses src on src.id=p_bid cross join lateral (select h from public.businesses b cross join lateral jsonb_array_elements(b.hours) h where b.id=t.bid and (h->>'dow')::int=extract(dow from p_day)::int and not coalesce((h->>'closed')::boolean,false) limit 1) hours cross join lateral generate_series(public.hhmm_min(hours.h->>'open'),1439,15) g
  where p_day::timestamp+make_interval(mins=>g)>(now() at time zone 'America/Mexico_City') and public.slot_free(t.bid,t.sid,p_day,g,t.dur,a.id)
  order by rank,load,g,t.sname limit 250
 ) x;
 return v;
end $function$;

CREATE OR REPLACE FUNCTION temporu_team_private.absence_public_offer(p_token text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare o temporu_team_private.absence_offers%rowtype;a public.appointments%rowtype; b uuid; opts jsonb;
begin
 if p_token is null or p_token!~'^[a-f0-9]{64}$' then return null;end if;
 select * into o from temporu_team_private.absence_offers where token=p_token;
 if not found then return null;end if;
 select ap.* into a from temporu_team_private.absence_items i join public.appointments ap on ap.id=i.appointment_id where i.id=o.item_id;
 if not found then return null;end if;
 select c.business_id into b from temporu_team_private.absence_items i join temporu_team_private.absence_cases c on c.id=i.case_id where i.id=o.item_id;
 if o.answered_at is not null then return jsonb_build_object('status',case when o.selected_id is null then 'response' else 'confirmed' end,'appointment',temporu_team_private.absence_snapshot(a));end if;
 if exists(select 1 from temporu_team_private.absence_items i where i.id=o.item_id and (i.finished_at is not null or (i.outcome<>'proposal' and temporu_team_private.absence_elapsed(i.original,a.date,a.end_min,a.status,i.outcome)))) or o.withdrawn_at is not null or o.expires_at<=now() or a.status<>'confirmada' or (temporu_team_private.absence_snapshot(a)-'version') is distinct from o.expected then
  return jsonb_build_object('status','expired');end if;
 select coalesce(jsonb_agg(jsonb_build_object('id',x.id,'business_name',x.business_name,'staff_name',x.staff_name,'service_name',x.service_name,
 'day',x.day,'start_min',x.start_min,'duration',x.duration,'price',x.price,
 'available',exists(select 1 from temporu_team_private.absence_targets(b,o.item_id) t where t.bid=x.business_id and t.sid=x.staff_id and t.svc=x.service_id and t.price=x.price and t.dur=x.duration)
  and x.day::timestamp+make_interval(mins=>x.start_min)>(now() at time zone 'America/Mexico_City') and public.slot_free(x.business_id,x.staff_id,x.day,x.start_min,x.duration,a.id)) order by x.day,x.start_min),'[]'::jsonb) into opts
 from temporu_team_private.absence_options x where x.offer_id=o.id;
 return jsonb_build_object('status','open','appointment',temporu_team_private.absence_snapshot(a)-'version'-'id'-'business_id'-'staff_id'-'service_id','options',opts);
end $function$;

CREATE OR REPLACE FUNCTION temporu_team_private.absence_apply_option(p_offer uuid, p_option uuid, p_online boolean)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare o temporu_team_private.absence_offers%rowtype;x temporu_team_private.absence_options%rowtype;a public.appointments%rowtype;
 i temporu_team_private.absence_items%rowtype;c temporu_team_private.absence_cases%rowtype;t record; before_data jsonb; lk record;
begin
 select * into o from temporu_team_private.absence_offers where id=p_offer;
 if not found then raise exception 'Propuesta no disponible.';end if;
 select * into i from temporu_team_private.absence_items where id=o.item_id;
 select * into c from temporu_team_private.absence_cases where id=i.case_id;
 select * into x from temporu_team_private.absence_options where id=p_option and offer_id=p_offer;
 if not found then raise exception 'Alternativa no disponible.';end if;
 -- Existing booking locks business then appointment; take both business locks in UUID order.
 select * into a from public.appointments where id=i.appointment_id;
 perform 1 from public.businesses b where b.id in (a.business_id,x.business_id) order by b.id for update;
 select * into a from public.appointments where id=i.appointment_id for update;
 select * into o from temporu_team_private.absence_offers where id=p_offer for update;
 if o.answered_at is not null and o.selected_id=p_option then return jsonb_build_object('status','confirmed','appointment',temporu_team_private.absence_snapshot(a));end if;
 if not p_online then perform temporu_team_private.absence_require(c.business_id,true);end if;
 if exists(select 1 from temporu_team_private.absence_items z where z.id=o.item_id and (z.finished_at is not null or (z.outcome<>'proposal' and temporu_team_private.absence_elapsed(z.original,a.date,a.end_min,a.status,z.outcome)))) or o.withdrawn_at is not null or o.answered_at is not null or o.expires_at<=now() or (temporu_team_private.absence_snapshot(a)-'version') is distinct from o.expected or a.status<>'confirmada' then raise exception 'Esta propuesta ya no está vigente.';end if;
 for lk in select distinct q.b,q.d from (values(a.business_id,a.date),(x.business_id,x.day)) q(b,d) order by q.b,q.d loop
  perform pg_advisory_xact_lock(hashtext(lk.b::text),hashtext(lk.d::text));
 end loop;
 select * into t from temporu_team_private.absence_targets(c.business_id,i.id) z where z.bid=x.business_id and z.sid=x.staff_id and z.svc=x.service_id and z.price=x.price and z.dur=x.duration;
 if not found or x.day::timestamp+make_interval(mins=>x.start_min)<=(clock_timestamp() at time zone 'America/Mexico_City') or not public.slot_free(x.business_id,x.staff_id,x.day,x.start_min,x.duration,a.id) then raise exception 'El horario ya no está disponible. Elige otra alternativa.';end if;
 before_data:=temporu_team_private.absence_snapshot(a);
 update public.appointments set business_id=x.business_id,staff_id=x.staff_id,staff_name=t.sname,service_id=x.service_id,service_name=t.vname,
  client_id=case when business_id=x.business_id then client_id else null end,date=x.day,start_min=x.start_min,end_min=x.start_min+x.duration,duration_min=x.duration,price_mxn=x.price
 where id=a.id returning * into a;
 update temporu_team_private.absence_offers set answered_at=now(),selected_id=x.id where id=o.id;
 update temporu_team_private.absence_items set outcome=case when before_data->>'business_id'<>a.business_id::text then 'transferred'
  when before_data->>'date'=a.date::text and (before_data->>'start_min')::int=a.start_min then 'reassigned' else 'rescheduled' end,
  accepted=true,finished_at=now(),contacted_at=case when p_online then now() else contacted_at end,contact_method=case when p_online then 'online' else contact_method end
 where id=i.id;
 insert into temporu_team_private.absence_history(case_id,item_id,event,actor,payload) values(c.id,i.id,'accepted',case when p_online then null else auth.uid() end,
 jsonb_build_object('before',before_data,'after',temporu_team_private.absence_snapshot(a),'online',p_online));
 return jsonb_build_object('status','confirmed','appointment',temporu_team_private.absence_snapshot(a));
exception when exclusion_violation or unique_violation then raise exception 'El horario o la reservación ya no está disponible. Vuelve a consultar.';
end $function$;

create or replace function temporu_team_private.absence_archive_elapsed(p_bid uuid)
returns integer language plpgsql security definer set search_path='' as $$
declare r record; n integer:=0;
begin
 for r in select i.id,i.case_id from temporu_team_private.absence_items i
 join temporu_team_private.absence_cases c on c.id=i.case_id
 join public.appointments a on a.id=i.appointment_id
 where c.business_id=p_bid and i.finished_at is null
 and temporu_team_private.absence_elapsed(i.original,a.date,a.end_min,a.status,i.outcome)
 and not exists(select 1 from temporu_team_private.absence_offers o where o.item_id=i.id and o.withdrawn_at is null and o.answered_at is null and o.expires_at>now())
 order by i.id for update of a,i skip locked loop
  update temporu_team_private.absence_offers set withdrawn_at=now()
   where item_id=r.id and withdrawn_at is null and answered_at is null;
  update temporu_team_private.absence_items set finished_at=now() where id=r.id;
  insert into temporu_team_private.absence_history(case_id,item_id,event,payload)
   values(r.case_id,r.id,'elapsed_archived',jsonb_build_object('reason','appointment_time_elapsed','appointment_unchanged',true));
  n:=n+1;
 end loop;
 update temporu_team_private.absence_cases c set closed_at=coalesce(c.closed_at,now())
 where c.business_id=p_bid and c.closed_at is null
 and not exists(select 1 from temporu_team_private.absence_items i where i.case_id=c.id and i.finished_at is null);
 return n;
end $$;
revoke all on function temporu_team_private.absence_archive_elapsed(uuid) from public,anon,authenticated;


CREATE OR REPLACE FUNCTION temporu_team_private.absence_list(p_bid uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 VOLATILE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v jsonb;
begin
 if not temporu_team_private.absence_can(p_bid,false) then raise exception 'Sin acceso' using errcode='42501';end if;
 perform temporu_team_private.absence_archive_elapsed(p_bid);
 select coalesce(jsonb_agg(to_jsonb(c) || jsonb_build_object('items',coalesce((select jsonb_agg(
  jsonb_build_object('id',i.id,'outcome',i.outcome,'original',i.original,'current',temporu_team_private.absence_snapshot(a),
    'client_name',a.client_name,'whatsapp',a.whatsapp,'has_email',nullif(btrim(a.client_email),'') is not null,'mail_reason',case when a.example then 'example' when nullif(btrim(a.client_email),'') is null then 'no_email' else null end,'contacted_at',i.contacted_at,
    'contact_method',i.contact_method,'accepted',i.accepted,'finished_at',i.finished_at,'archived_elapsed',exists(select 1 from temporu_team_private.absence_history h where h.item_id=i.id and h.event='elapsed_archived'),
    'offer',(select jsonb_build_object('token',o.token,'expires_at',o.expires_at,'answered_at',o.answered_at,'options',coalesce((select jsonb_agg(jsonb_build_object('day',x.day,'start_min',x.start_min,'staff_name',x.staff_name,'business_name',x.business_name,'price',x.price,'duration',x.duration) order by x.day,x.start_min) from temporu_team_private.absence_options x where x.offer_id=o.id),'[]'::jsonb)) from temporu_team_private.absence_offers o where o.item_id=i.id and o.withdrawn_at is null order by o.created_at desc limit 1),
    'mail',(select m.state from temporu_team_private.appointment_mail_outbox m where m.appointment_id=a.id and ((i.outcome='proposal' and m.kind='proposal' and m.event_key=(select o.id::text from temporu_team_private.absence_offers o where o.item_id=i.id and o.withdrawn_at is null order by o.created_at desc limit 1)) or (i.outcome in ('reassigned','rescheduled','transferred','cancelled','external') and m.kind in ('change','cancelled') and m.created_at>=c.created_at)) order by m.created_at desc limit 1))
  order by i.original->>'date', (i.original->>'start_min')::int)
  from temporu_team_private.absence_items i join public.appointments a on a.id=i.appointment_id where i.case_id=c.id),'[]'::jsonb))
  order by c.closed_at is null desc,c.created_at desc),'[]'::jsonb) into v
 from (select id,business_id,staff_id,staff_name,start_date,end_date,start_min,end_min,reason,created_at,released_at,closed_at
 from temporu_team_private.absence_cases where business_id=p_bid and (closed_at is null or created_at>now()-interval '90 days') order by created_at desc limit 100) c;
 return v;
end $function$;

-- Token-scoped customer search; only permitted branches/services, never other bookings.
CREATE OR REPLACE FUNCTION temporu_team_private.absence_other_candidates(p_token text,p_day date)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
declare o temporu_team_private.absence_offers%rowtype; a public.appointments%rowtype; bid uuid; v jsonb;
begin
 if coalesce(temporu_team_private.absence_public_offer(p_token)->>'status','')<>'open' then raise exception 'La propuesta ya no está vigente.';end if;
 if p_day is null or p_day<public.city_today() or p_day>public.city_today()+30 then raise exception 'Revisa la fecha.';end if;
 select * into o from temporu_team_private.absence_offers where token=p_token;
 select c.business_id into bid from temporu_team_private.absence_items i join temporu_team_private.absence_cases c on c.id=i.case_id where i.id=o.item_id;
 select ap.* into a from temporu_team_private.absence_items i join public.appointments ap on ap.id=i.appointment_id where i.id=o.item_id;
 select coalesce(jsonb_agg(to_jsonb(x) order by x.business_name,x.staff_name,x.start_min),'[]'::jsonb) into v from (
  select t.bid business_id,t.sid staff_id,t.svc service_id,t.dur duration,t.price,t.bname business_name,t.sname staff_name,t.vname service_name,p_day as day,g start_min
  from temporu_team_private.absence_targets(bid,o.item_id) t cross join lateral (select h from public.businesses b cross join lateral jsonb_array_elements(b.hours) h where b.id=t.bid and (h->>'dow')::int=extract(dow from p_day)::int and not coalesce((h->>'closed')::boolean,false) limit 1) hours cross join lateral generate_series(public.hhmm_min(hours.h->>'open'),1439,15) g
  where p_day::timestamp+make_interval(mins=>g)>(now() at time zone 'America/Mexico_City') and t.dur=a.duration_min and public.slot_free(t.bid,t.sid,p_day,g,t.dur,a.id)
  order by t.bname,t.sname,g limit 400
 ) x;
 return v;
end $$;
REVOKE ALL ON FUNCTION temporu_team_private.absence_other_candidates(text,date) FROM public,anon,authenticated;
CREATE OR REPLACE FUNCTION public.absence_other_candidates(p_token text,p_day date) RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$ select temporu_team_private.absence_other_candidates(p_token,p_day) $$;
REVOKE ALL ON FUNCTION public.absence_other_candidates(text,date) FROM public,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.absence_other_candidates(text,date) TO anon,authenticated;

CREATE OR REPLACE FUNCTION temporu_team_private.absence_accept_other(p_token text,p_business uuid,p_staff uuid,p_service uuid,p_day date,p_start integer,p_price integer)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
declare o temporu_team_private.absence_offers%rowtype; a public.appointments%rowtype; bid uuid;t record; chosen uuid; aid uuid;
begin
 if p_token is null or p_token!~'^[a-f0-9]{64}$' or p_day is null or p_day<public.city_today() or p_day>public.city_today()+30 or p_start is null or p_start not between 0 and 1439 then raise exception 'La alternativa no está disponible.';end if;
 select * into o from temporu_team_private.absence_offers where token=p_token;
 if not found then raise exception 'La propuesta no está vigente.';end if;
 select c.business_id,i.appointment_id into bid,aid from temporu_team_private.absence_items i join temporu_team_private.absence_cases c on c.id=i.case_id where i.id=o.item_id;
 select * into a from public.appointments where id=aid;
 -- Follow the same lock order as ordinary acceptance.
 perform 1 from public.businesses b where b.id in (a.business_id,p_business) order by b.id for update;
 select * into a from public.appointments where id=aid for update;
 select * into o from temporu_team_private.absence_offers where token=p_token for update;
 if o.answered_at is not null and o.selected_id is not null and exists(select 1 from temporu_team_private.absence_options x where x.id=o.selected_id and x.business_id=p_business and x.staff_id=p_staff and x.service_id=p_service and x.day=p_day and x.start_min=p_start and x.price=p_price) then return temporu_team_private.absence_public_offer(p_token);end if;
 if coalesce(temporu_team_private.absence_public_offer(p_token)->>'status','')<>'open' then raise exception 'La propuesta ya no está vigente.';end if;
 select * into t from temporu_team_private.absence_targets(bid,o.item_id) z where z.bid=p_business and z.sid=p_staff and z.svc=p_service and z.price=p_price and z.dur=a.duration_min;
 if not found or p_day::timestamp+make_interval(mins=>p_start)<=(clock_timestamp() at time zone 'America/Mexico_City') or not public.slot_free(t.bid,t.sid,p_day,p_start,t.dur,a.id) then raise exception 'Este horario ya no está disponible.';end if;
 if not exists(select 1 from jsonb_array_elements(temporu_team_private.absence_other_candidates(p_token,p_day)) x where (x->>'business_id')::uuid=p_business and (x->>'staff_id')::uuid=p_staff and (x->>'service_id')::uuid=p_service and (x->>'start_min')::integer=p_start and (x->>'price')::integer=p_price) then raise exception 'Selecciona un horario disponible.';end if;
 insert into temporu_team_private.absence_options(offer_id,business_id,staff_id,service_id,day,start_min,duration,price,business_name,staff_name,service_name)
 values(o.id,t.bid,t.sid,t.svc,p_day,p_start,t.dur,t.price,t.bname,t.sname,t.vname) on conflict(offer_id,business_id,staff_id,day,start_min) do nothing returning id into chosen;
 if chosen is null then select id into chosen from temporu_team_private.absence_options where offer_id=o.id and business_id=p_business and staff_id=p_staff and day=p_day and start_min=p_start and service_id=p_service and price=p_price;end if;
 return temporu_team_private.absence_apply_option(o.id,chosen,true);
end $$;
REVOKE ALL ON FUNCTION temporu_team_private.absence_accept_other(text,uuid,uuid,uuid,date,integer,integer) FROM public,anon,authenticated;
CREATE OR REPLACE FUNCTION public.absence_accept_other(p_token text,p_business uuid,p_staff uuid,p_service uuid,p_day date,p_start integer,p_price integer) RETURNS jsonb LANGUAGE sql SECURITY DEFINER SET search_path='' AS $$ select temporu_team_private.absence_accept_other(p_token,p_business,p_staff,p_service,p_day,p_start,p_price) $$;
REVOKE ALL ON FUNCTION public.absence_accept_other(text,uuid,uuid,uuid,date,integer,integer) FROM public,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.absence_accept_other(text,uuid,uuid,uuid,date,integer,integer) TO anon,authenticated;

CREATE OR REPLACE FUNCTION temporu_team_private.absence_manual(p_bid uuid, p_item uuid, p_action text, p_option uuid DEFAULT NULL::uuid, p_method text DEFAULT NULL::text, p_accepted boolean DEFAULT false)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare i temporu_team_private.absence_items%rowtype;a public.appointments%rowtype; o uuid; before_data jsonb;
begin
 perform temporu_team_private.absence_require(p_bid,true);
 select x.* into i from temporu_team_private.absence_items x join temporu_team_private.absence_cases c on c.id=x.case_id where x.id=p_item and c.business_id=p_bid for update of x;
 if not found then raise exception 'Sin acceso' using errcode='42501';end if;
 if i.finished_at is not null then return temporu_team_private.absence_list(p_bid);end if;
 select * into a from public.appointments where id=i.appointment_id for update;
 if i.outcome<>'proposal' and temporu_team_private.absence_elapsed(i.original,a.date,a.end_min,a.status,i.outcome) then return temporu_team_private.absence_list(p_bid);end if;
 if p_action='choose' then
  if p_accepted is not true or p_method not in ('email','whatsapp','phone','in_person','other') then raise exception 'Confirma que el cliente aceptó la propuesta.';end if;
  select f.id into o from temporu_team_private.absence_offers f join temporu_team_private.absence_options x on x.offer_id=f.id where f.item_id=i.id and x.id=p_option and f.withdrawn_at is null and f.answered_at is null;
  if o is null then raise exception 'Propuesta no disponible.';end if;
  perform temporu_team_private.absence_apply_option(o,p_option,false);
  update temporu_team_private.absence_items set contacted_at=now(),contacted_by=auth.uid(),contact_method=p_method,accepted=true where id=i.id;
 elsif p_action='keep_original' then
  if i.outcome not in ('pending','proposal','response') or a.status<>'confirmada'
   or a.business_id::text is distinct from i.original->>'business_id'
   or a.staff_id::text is distinct from i.original->>'staff_id'
   or a.service_id::text is distinct from i.original->>'service_id'
   or a.date::text is distinct from i.original->>'date'
   or a.start_min is distinct from (i.original->>'start_min')::integer
   or a.end_min is distinct from (i.original->>'end_min')::integer
   or a.price_mxn is distinct from (i.original->>'price')::integer
   or a.date::timestamp+make_interval(mins=>a.start_min)<=(clock_timestamp() at time zone 'America/Mexico_City')
   then raise exception 'La cita original ya no se puede conservar.';end if;
  perform pg_advisory_xact_lock(hashtext(a.business_id::text),hashtext(a.date::text));
  if not exists(select 1 from temporu_team_private.absence_cases c where c.id=i.case_id and (c.released_at is not null or c.end_date::timestamp+make_interval(mins=>c.end_min)<=(clock_timestamp() at time zone 'America/Mexico_City')))
   or not exists(select 1 from public.staff s where s.business_id=a.business_id and s.id=a.staff_id and s.active)
   or exists(select 1 from public.blocks b where b.business_id=a.business_id and (b.staff_id is null or b.staff_id=a.staff_id) and b.block_date=a.date and (b.kind='dia' or b.start_min<a.end_min and b.end_min>a.start_min))
   then raise exception 'El profesional todavía no está disponible en ese horario.';end if;
  if exists(select 1 from temporu_team_private.absence_offers f where f.item_id=i.id) and (p_accepted is not true or p_method is null or p_method not in ('email','whatsapp','phone','in_person','other')) then
   raise exception 'Confirma que avisaste al cliente que conserva su cita original.';end if;
  update temporu_team_private.absence_offers set withdrawn_at=now() where item_id=i.id and withdrawn_at is null and answered_at is null;
  update temporu_team_private.absence_items set outcome='external',accepted=p_accepted,contact_method=p_method,contacted_at=case when p_method is not null then now() else contacted_at end,contacted_by=case when p_method is not null then auth.uid() else contacted_by end,finished_at=now() where id=i.id;
 elsif p_action='cancel' then
  if a.business_id<>p_bid then raise exception 'La cita ya pertenece a otra sucursal.';end if;
  if a.status='confirmada' then
   before_data:=temporu_team_private.absence_snapshot(a);
   update public.appointments set status='cancelada' where id=a.id returning * into a;
   insert into temporu_team_private.absence_history(case_id,item_id,event,actor,payload) values(i.case_id,i.id,'business_absence_cancel',auth.uid(),jsonb_build_object('before',before_data));
   update temporu_team_private.absence_items set outcome='cancelled',accepted=false where id=i.id;
  else update temporu_team_private.absence_items set outcome='external' where id=i.id;end if;
  update temporu_team_private.absence_offers set withdrawn_at=now() where item_id=i.id and withdrawn_at is null and answered_at is null;
 elsif p_action='contact' then
  if p_method not in ('email','whatsapp','phone','in_person','other') then raise exception 'Selecciona el medio de contacto.';end if;
  update temporu_team_private.absence_items set contacted_at=now(),contacted_by=auth.uid(),contact_method=p_method where id=i.id;
 elsif p_action='review_external' then
  if a.status='confirmada' and a.business_id::text=i.original->>'business_id' and a.staff_id::text=i.original->>'staff_id' and a.date::text=i.original->>'date' and a.start_min=(i.original->>'start_min')::integer then raise exception 'La cita todavía necesita una solución.';end if;
  if a.status='confirmada' and p_accepted is not true then raise exception 'Confirma que el cliente aceptó el cambio.';end if;
  update temporu_team_private.absence_items set outcome='external',accepted=p_accepted where id=i.id;
  update temporu_team_private.absence_offers set withdrawn_at=now() where item_id=i.id and withdrawn_at is null and answered_at is null;
 elsif p_action='finish' then
  if i.contacted_at is null or i.outcome not in ('reassigned','rescheduled','transferred','cancelled','external') or (a.status='confirmada' and not i.accepted) then raise exception 'Falta resolver la cita y confirmar el contacto.';end if;
  update temporu_team_private.absence_items set finished_at=now() where id=i.id;
 else raise exception 'Acción no válida';end if;
 insert into temporu_team_private.absence_history(case_id,item_id,event,actor,payload) values(i.case_id,i.id,p_action,auth.uid(),jsonb_build_object('method',p_method));
 update temporu_team_private.absence_cases set closed_at=coalesce(closed_at,now()) where id=i.case_id and not exists(select 1 from temporu_team_private.absence_items x where x.case_id=i.case_id and x.finished_at is null);
 return temporu_team_private.absence_list(p_bid);
end $function$;

create or replace function temporu_team_private.capture_absence_response_notice() returns trigger
language plpgsql security definer set search_path='' as $$
declare c temporu_team_private.absence_cases%rowtype;a public.appointments%rowtype;
begin
 if new.event not in ('accepted','request_other') then return new;end if;
 select * into c from temporu_team_private.absence_cases where id=new.case_id;
 select ap.* into a from temporu_team_private.absence_items i join public.appointments ap on ap.id=i.appointment_id where i.id=new.item_id;
 if not found or a.example then return new;end if;
 if new.event='accepted' and a.business_id<>c.business_id then
   update temporu_team_private.agenda_notifications set kind='new',event_origin=null,actor_user_id=null,actor_role=null,actor_name=null
   where id=(select n.id from temporu_team_private.agenda_notifications n where n.appointment_id=a.id and n.business_id=a.business_id and n.kind='rescheduled' and n.event_at>=transaction_timestamp() order by n.event_at desc limit 1);
   if not found then insert into temporu_team_private.agenda_notifications(business_id,appointment_id,kind,appointment_date,start_min,end_min) values(a.business_id,a.id,'new',a.date,a.start_min,a.end_min);end if;
 elsif new.event='accepted' and not coalesce((new.payload->>'online')::boolean,false) then return new;
 end if;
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


-- Source supabase/migrations/20261230015914_absence_direct_rebooking_qa.sql
-- Direct rebooking: keep the original appointment ID and transactional outbox.
ALTER TABLE temporu_team_private.absence_offers ADD COLUMN IF NOT EXISTS direct_rebook boolean NOT NULL DEFAULT false;
CREATE OR REPLACE FUNCTION temporu_team_private.absence_open_direct(p_bid uuid,p_case uuid)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
declare r record; a public.appointments%rowtype; o temporu_team_private.absence_offers%rowtype; n integer:=0;
begin
 perform temporu_team_private.absence_require(p_bid,true);
 for r in select i.id,i.original,i.appointment_id from temporu_team_private.absence_items i
 join temporu_team_private.absence_cases c on c.id=i.case_id where c.id=p_case and c.business_id=p_bid
 and i.finished_at is null and i.outcome in ('pending','response') order by i.id for update of i loop
 select * into a from public.appointments where id=r.appointment_id for update;
 if not found or a.status<>'confirmada' or (temporu_team_private.absence_snapshot(a)-'version') is distinct from (r.original-'version')
 or a.date::timestamp+make_interval(mins=>a.start_min)<=(clock_timestamp() at time zone 'America/Mexico_City')
 or exists(select 1 from temporu_team_private.absence_items i join temporu_team_private.absence_offers f on f.item_id=i.id where i.appointment_id=a.id and i.finished_at is null and f.withdrawn_at is null and f.answered_at is null and f.expires_at>now()) then continue;end if;
 insert into temporu_team_private.absence_offers(item_id,expected,expires_at,created_by,direct_rebook)
 values(r.id,temporu_team_private.absence_snapshot(a)-'version',greatest(now()+interval '7 days',(a.date+7)::timestamp at time zone 'America/Mexico_City'),auth.uid(),true) returning * into o;
 update temporu_team_private.absence_items set outcome='proposal',accepted=false,contacted_at=null,contacted_by=null,contact_method=null where id=r.id;
 insert into temporu_team_private.absence_history(case_id,item_id,event,actor,payload) values(p_case,r.id,'proposal',auth.uid(),jsonb_build_object('offer',o.id,'direct_rebook',true));
 if nullif(btrim(a.client_email),'') is not null and not a.example then
 insert into temporu_team_private.appointment_mail_outbox(appointment_id,kind,event_key,recipient,payload)
 values(a.id,'proposal',o.id::text,a.client_email,temporu_team_private.absence_mail_payload(a)||jsonb_build_object('token',o.token,'options','[]'::jsonb,'direct_rebook',true));
 end if;
 n:=n+1;
 end loop;
 return n;
end $$;
REVOKE ALL ON FUNCTION temporu_team_private.absence_open_direct(uuid,uuid) FROM public,anon,authenticated;
CREATE OR REPLACE FUNCTION public.absence_start_rebooking(p_bid uuid,p_case uuid) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
begin
 perform temporu_team_private.absence_open_direct(p_bid,p_case);
 return temporu_team_private.absence_list(p_bid);
end $$;
REVOKE ALL ON FUNCTION public.absence_start_rebooking(uuid,uuid) FROM public,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.absence_start_rebooking(uuid,uuid) TO authenticated;
CREATE OR REPLACE FUNCTION temporu_team_private.absence_register(p_bid uuid, p_staff uuid, p_from date, p_start integer, p_to date, p_end integer, p_reason text, p_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare d date; lo integer; hi integer; bl uuid; st text; a public.appointments%rowtype; v_now timestamp:=clock_timestamp() at time zone 'America/Mexico_City';
begin
 perform temporu_team_private.absence_require(p_bid,true);
 if p_id is null or p_staff is null or p_from is null or p_to is null or p_from<public.city_today() or p_to<p_from or p_to>p_from+31
   or p_start is null or p_end is null or p_reason is null or p_start not between 0 and 1439 or p_end not between 1 and 1440 or (p_from=p_to and p_end<=p_start)
   or p_reason not in ('imprevisto','salud','otro') then raise exception 'Revisa el periodo de ausencia.';end if;
 -- A single per-professional transaction lock serializes conflicting registrations.
 perform pg_advisory_xact_lock(hashtext(p_bid::text||':absence'),hashtext(p_staff::text));
 if exists(select 1 from temporu_team_private.absence_cases c where c.id=p_id and c.business_id=p_bid) then return temporu_team_private.absence_list(p_bid);end if;
 select s.name into st from public.staff s where s.id=p_staff and s.business_id=p_bid and s.active;
 if st is null then raise exception 'Profesional no disponible';end if;
 if exists(select 1 from temporu_team_private.absence_cases c where c.business_id=p_bid and c.staff_id=p_staff and c.released_at is null
 and (c.start_date::timestamp+make_interval(mins=>c.start_min)) < p_to::timestamp+make_interval(mins=>p_end)
 and (c.end_date::timestamp+make_interval(mins=>c.end_min)) > p_from::timestamp+make_interval(mins=>p_start)) then raise exception 'Ya existe una ausencia en ese periodo.';end if;
 insert into temporu_team_private.absence_cases(id,business_id,staff_id,staff_name,start_date,end_date,start_min,end_min,reason,created_by)
 values(p_id,p_bid,p_staff,st,p_from,p_to,p_start,p_end,p_reason,auth.uid());
 for d in select gs::date from generate_series(p_from,p_to,interval '1 day') gs loop
  perform pg_advisory_xact_lock(hashtext(p_bid::text),hashtext(d::text));
  lo:=case when d=p_from then p_start else 0 end;hi:=case when d=p_to then p_end else 1440 end;bl:=gen_random_uuid();
  insert into public.blocks(id,business_id,staff_id,kind,block_date,start_min,end_min)
  values(bl,p_bid,p_staff,case when lo=0 and hi=1440 then 'dia' else 'horas' end,d,lo,hi);
  insert into temporu_team_private.absence_blocks(case_id,block_id) values(p_id,bl);
  for a in select * from public.appointments x where x.business_id=p_bid and x.staff_id=p_staff and x.date=d and x.status='confirmada'
    and x.start_min<hi and x.end_min>lo and x.date::timestamp+make_interval(mins=>x.end_min)>v_now loop
   insert into temporu_team_private.absence_items(case_id,appointment_id,original) values(p_id,a.id,temporu_team_private.absence_snapshot(a)) on conflict do nothing;
  end loop;
 end loop;
 insert into temporu_team_private.absence_history(case_id,event,actor) values(p_id,'registered',auth.uid());
 update temporu_team_private.absence_cases set closed_at=now() where id=p_id and not exists(select 1 from temporu_team_private.absence_items where case_id=p_id);
 perform temporu_team_private.absence_open_direct(p_bid,p_id);
 return temporu_team_private.absence_list(p_bid);
end $function$
;
CREATE OR REPLACE FUNCTION temporu_team_private.absence_public_offer(p_token text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare o temporu_team_private.absence_offers%rowtype;a public.appointments%rowtype; b uuid; opts jsonb;
begin
 if p_token is null or p_token!~'^[a-f0-9]{64}$' then return null;end if;
 select * into o from temporu_team_private.absence_offers where token=p_token;
 if not found then return null;end if;
 select ap.* into a from temporu_team_private.absence_items i join public.appointments ap on ap.id=i.appointment_id where i.id=o.item_id;
 if not found then return null;end if;
 select c.business_id into b from temporu_team_private.absence_items i join temporu_team_private.absence_cases c on c.id=i.case_id where i.id=o.item_id;
 if o.direct_rebook and o.withdrawn_at is not null and exists(select 1 from temporu_team_private.absence_history h where h.item_id=o.item_id and h.event='return_auto_preserved') and (temporu_team_private.absence_snapshot(a)-'version')=o.expected and a.status='confirmada' then return jsonb_build_object('status','confirmed','appointment',temporu_team_private.absence_snapshot(a)-'version'-'id'-'business_id'-'staff_id'-'service_id','restored',true);end if;
 if o.answered_at is not null then return jsonb_build_object('status',case when o.selected_id is null then 'response' else 'confirmed' end,'appointment',temporu_team_private.absence_snapshot(a));end if;
 if exists(select 1 from temporu_team_private.absence_items i where i.id=o.item_id and (i.finished_at is not null or (i.outcome<>'proposal' and temporu_team_private.absence_elapsed(i.original,a.date,a.end_min,a.status,i.outcome)))) or o.withdrawn_at is not null or o.expires_at<=now() or a.status<>'confirmada' or (temporu_team_private.absence_snapshot(a)-'version') is distinct from o.expected then
  return jsonb_build_object('status','expired');end if;
 select coalesce(jsonb_agg(jsonb_build_object('id',x.id,'business_name',x.business_name,'staff_name',x.staff_name,'service_name',x.service_name,
 'day',x.day,'start_min',x.start_min,'duration',x.duration,'price',x.price,
 'available',exists(select 1 from temporu_team_private.absence_targets(b,o.item_id) t where t.bid=x.business_id and t.sid=x.staff_id and t.svc=x.service_id and t.price=x.price and t.dur=x.duration)
  and x.day::timestamp+make_interval(mins=>x.start_min)>(now() at time zone 'America/Mexico_City') and public.slot_free(x.business_id,x.staff_id,x.day,x.start_min,x.duration,a.id)) order by x.day,x.start_min),'[]'::jsonb) into opts
 from temporu_team_private.absence_options x where x.offer_id=o.id;
 return jsonb_build_object('status','open','direct_rebook',o.direct_rebook,'appointment',temporu_team_private.absence_snapshot(a)-'version'-'id'-'business_id'-'staff_id'-'service_id','options',opts);
end $function$
;
CREATE OR REPLACE FUNCTION temporu_team_private.absence_list(p_bid uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 VOLATILE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v jsonb;
begin
 if not temporu_team_private.absence_can(p_bid,false) then raise exception 'Sin acceso' using errcode='42501';end if;
 perform temporu_team_private.absence_archive_elapsed(p_bid);
 select coalesce(jsonb_agg(to_jsonb(c) || jsonb_build_object('items',coalesce((select jsonb_agg(
  jsonb_build_object('id',i.id,'outcome',i.outcome,'original',i.original,'current',temporu_team_private.absence_snapshot(a),
    'client_name',a.client_name,'whatsapp',a.whatsapp,'has_email',nullif(btrim(a.client_email),'') is not null,'mail_reason',case when a.example then 'example' when nullif(btrim(a.client_email),'') is null then 'no_email' else null end,'contacted_at',i.contacted_at,
    'contact_method',i.contact_method,'accepted',i.accepted,'finished_at',i.finished_at,'archived_elapsed',exists(select 1 from temporu_team_private.absence_history h where h.item_id=i.id and h.event='elapsed_archived'),
    'offer',(select jsonb_build_object('token',o.token,'direct_rebook',o.direct_rebook,'expires_at',o.expires_at,'answered_at',o.answered_at,'options',coalesce((select jsonb_agg(jsonb_build_object('day',x.day,'start_min',x.start_min,'staff_name',x.staff_name,'business_name',x.business_name,'price',x.price,'duration',x.duration) order by x.day,x.start_min) from temporu_team_private.absence_options x where x.offer_id=o.id),'[]'::jsonb)) from temporu_team_private.absence_offers o where o.item_id=i.id and o.withdrawn_at is null order by o.created_at desc limit 1),
    'mail',(select m.state from temporu_team_private.appointment_mail_outbox m where m.appointment_id=a.id and ((i.outcome='proposal' and m.kind='proposal' and m.event_key=(select o.id::text from temporu_team_private.absence_offers o where o.item_id=i.id and o.withdrawn_at is null order by o.created_at desc limit 1)) or (i.outcome in ('reassigned','rescheduled','transferred','cancelled','external') and m.kind in ('change','cancelled') and m.created_at>=c.created_at)) order by m.created_at desc limit 1))
  order by i.original->>'date', (i.original->>'start_min')::int)
  from temporu_team_private.absence_items i join public.appointments a on a.id=i.appointment_id where i.case_id=c.id),'[]'::jsonb))
  order by c.closed_at is null desc,c.created_at desc),'[]'::jsonb) into v
 from (select id,business_id,staff_id,staff_name,start_date,end_date,start_min,end_min,reason,created_at,released_at,closed_at
 from temporu_team_private.absence_cases where business_id=p_bid and (closed_at is null or created_at>now()-interval '90 days') order by created_at desc limit 100) c;
 return v;
end $function$;
CREATE OR REPLACE FUNCTION temporu_team_private.absence_reconcile_return(p_bid uuid, p_staff uuid)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare r record; n integer:=0;
begin
 -- Only trusted callers (release RPC or controlled migration) hold business lock.
 for r in
  select i.id,i.case_id,a.id as aid from temporu_team_private.absence_items i
  join temporu_team_private.absence_cases c on c.id=i.case_id
  join public.appointments a on a.id=i.appointment_id
  where c.business_id=p_bid and c.staff_id=p_staff and c.released_at is not null
   and i.finished_at is null and i.outcome in ('pending','proposal') and i.contacted_at is null
   and a.status='confirmada' and a.business_id=p_bid and a.staff_id=p_staff
   and a.date::timestamp+make_interval(mins=>a.start_min)>(clock_timestamp() at time zone 'America/Mexico_City')
   and (temporu_team_private.absence_snapshot(a)-'version')=(i.original-'version')
   and exists(select 1 from public.staff s where s.id=a.staff_id and s.business_id=a.business_id and s.active)
   and not exists(select 1 from public.blocks b where b.business_id=a.business_id and (b.staff_id is null or b.staff_id=a.staff_id)
     and (b.kind='dia' and b.block_date=a.date or (b.kind='comida' or b.kind='horas' and b.block_date=a.date) and b.start_min<a.end_min and b.end_min>a.start_min))
   and not exists(select 1 from public.appointments x where x.id<>a.id and x.business_id=a.business_id and x.staff_id=a.staff_id and x.date=a.date and x.status<>'cancelada' and x.start_min<a.end_min and x.end_min>a.start_min)
   -- A proposal/contact on any unfinished duplicate incident may have reached
   -- the client. Never silently close these, even if the original stayed put.
   and not exists(select 1 from temporu_team_private.absence_items sibling where sibling.appointment_id=a.id
     and sibling.finished_at is null and sibling.id<>i.id and (sibling.contacted_at is not null or sibling.outcome<>'pending'))
   and not exists(select 1 from temporu_team_private.absence_offers o where o.item_id=i.id and not o.direct_rebook)
   and not exists(select 1 from temporu_team_private.absence_offers o where o.item_id=i.id and o.answered_at is not null)
  order by i.id for update of i,a skip locked
 loop
  update temporu_team_private.absence_offers set withdrawn_at=now() where item_id=r.id and withdrawn_at is null and answered_at is null;
  insert into temporu_team_private.appointment_mail_outbox(appointment_id,kind,event_key,recipient,payload)
  select a.id,'change','return:'||r.id::text,a.client_email,temporu_team_private.absence_mail_payload(a)||jsonb_build_object('restored',true)
  from public.appointments a where a.id=r.aid and nullif(btrim(a.client_email),'') is not null and not a.example
  and exists(select 1 from temporu_team_private.absence_offers o join temporu_team_private.appointment_mail_outbox m on m.event_key=o.id::text and m.kind='proposal' where o.item_id=r.id and m.state in ('sent','sending','unknown') and coalesce(m.last_error,'')<>'superseded')
  on conflict do nothing;
  update temporu_team_private.absence_items set outcome='external',finished_at=now() where id=r.id;
  insert into temporu_team_private.absence_history(case_id,item_id,event,actor,payload)
  values(r.case_id,r.id,'return_auto_preserved',auth.uid(),jsonb_build_object('reason','unchanged_future_appointment'));
  n:=n+1;
 end loop;
 update temporu_team_private.absence_cases c set closed_at=coalesce(c.closed_at,now())
 where c.business_id=p_bid and c.staff_id=p_staff and c.released_at is not null and c.closed_at is null
 and not exists(select 1 from temporu_team_private.absence_items i where i.case_id=c.id and i.finished_at is null);
 return n;
end $function$
;
CREATE OR REPLACE FUNCTION temporu_team_private.absence_accept_other_impl(p_token text,p_business uuid,p_staff uuid,p_service uuid,p_day date,p_start integer,p_price integer,p_online boolean)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
declare o temporu_team_private.absence_offers%rowtype; a public.appointments%rowtype; bid uuid;t record; chosen uuid; aid uuid;
begin
 if p_token is null or p_token!~'^[a-f0-9]{64}$' or p_day is null or p_day<public.city_today() or p_day>public.city_today()+30 or p_start is null or p_start not between 0 and 1439 then raise exception 'La alternativa no está disponible.';end if;
 select * into o from temporu_team_private.absence_offers where token=p_token;
 if not found then raise exception 'La propuesta no está vigente.';end if;
 select c.business_id,i.appointment_id into bid,aid from temporu_team_private.absence_items i join temporu_team_private.absence_cases c on c.id=i.case_id where i.id=o.item_id;
 select * into a from public.appointments where id=aid;
 -- Follow the same lock order as ordinary acceptance.
 perform 1 from public.businesses b where b.id in (a.business_id,p_business) order by b.id for update;
 select * into a from public.appointments where id=aid for update;
 select * into o from temporu_team_private.absence_offers where token=p_token for update;
 if o.answered_at is not null and o.selected_id is not null and exists(select 1 from temporu_team_private.absence_options x where x.id=o.selected_id and x.business_id=p_business and x.staff_id=p_staff and x.service_id=p_service and x.day=p_day and x.start_min=p_start and x.price=p_price) then return temporu_team_private.absence_public_offer(p_token);end if;
 if coalesce(temporu_team_private.absence_public_offer(p_token)->>'status','')<>'open' then raise exception 'La propuesta ya no está vigente.';end if;
 select * into t from temporu_team_private.absence_targets(bid,o.item_id) z where z.bid=p_business and z.sid=p_staff and z.svc=p_service and z.price=p_price and z.dur=a.duration_min;
 if not found or p_day::timestamp+make_interval(mins=>p_start)<=(clock_timestamp() at time zone 'America/Mexico_City') or not public.slot_free(t.bid,t.sid,p_day,p_start,t.dur,a.id) then raise exception 'Este horario ya no está disponible.';end if;
 if not exists(select 1 from jsonb_array_elements(temporu_team_private.absence_other_candidates(p_token,p_day)) x where (x->>'business_id')::uuid=p_business and (x->>'staff_id')::uuid=p_staff and (x->>'service_id')::uuid=p_service and (x->>'start_min')::integer=p_start and (x->>'price')::integer=p_price) then raise exception 'Selecciona un horario disponible.';end if;
 insert into temporu_team_private.absence_options(offer_id,business_id,staff_id,service_id,day,start_min,duration,price,business_name,staff_name,service_name)
 values(o.id,t.bid,t.sid,t.svc,p_day,p_start,t.dur,t.price,t.bname,t.sname,t.vname) on conflict(offer_id,business_id,staff_id,day,start_min) do nothing returning id into chosen;
 if chosen is null then select id into chosen from temporu_team_private.absence_options where offer_id=o.id and business_id=p_business and staff_id=p_staff and day=p_day and start_min=p_start and service_id=p_service and price=p_price;end if;
 return temporu_team_private.absence_apply_option(o.id,chosen,p_online);
end $$;
REVOKE ALL ON FUNCTION temporu_team_private.absence_accept_other_impl(text,uuid,uuid,uuid,date,integer,integer,boolean) FROM public,anon,authenticated;
CREATE OR REPLACE FUNCTION temporu_team_private.absence_accept_other(p_token text,p_business uuid,p_staff uuid,p_service uuid,p_day date,p_start integer,p_price integer)
RETURNS jsonb LANGUAGE sql SECURITY DEFINER SET search_path='' AS $$ select temporu_team_private.absence_accept_other_impl(p_token,p_business,p_staff,p_service,p_day,p_start,p_price,true) $$;
CREATE OR REPLACE FUNCTION public.absence_manual_rebook(p_bid uuid,p_item uuid,p_business uuid,p_staff uuid,p_service uuid,p_day date,p_start integer,p_price integer,p_method text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
declare tok text; res jsonb;
begin
 if not temporu_team_private.absence_can(p_bid,true) then raise exception 'Sin acceso' using errcode='42501';end if;
 if p_method is null or p_method not in ('phone','whatsapp','email','in_person','other') then raise exception 'Confirma el medio de aceptación.';end if;
 select o.token into tok from temporu_team_private.absence_offers o join temporu_team_private.absence_items i on i.id=o.item_id join temporu_team_private.absence_cases c on c.id=i.case_id where c.business_id=p_bid and i.id=p_item and i.finished_at is null and o.withdrawn_at is null and o.answered_at is null order by o.created_at desc limit 1;
 if tok is null then raise exception 'No hay un enlace vigente.';end if;
 res:=temporu_team_private.absence_accept_other_impl(tok,p_business,p_staff,p_service,p_day,p_start,p_price,false);
 update temporu_team_private.absence_items set contacted_at=now(),contacted_by=auth.uid(),contact_method=p_method where id=p_item;
 return temporu_team_private.absence_list(p_bid);
end $$;
REVOKE ALL ON FUNCTION public.absence_manual_rebook(uuid,uuid,uuid,uuid,uuid,date,integer,integer,text) FROM public,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.absence_manual_rebook(uuid,uuid,uuid,uuid,uuid,date,integer,integer,text) TO authenticated;

CREATE OR REPLACE FUNCTION public.appointment_mail_claim(p_code text DEFAULT NULL::text, p_token text DEFAULT NULL::text, p_appt uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare aid uuid; outbox temporu_team_private.appointment_mail_outbox%rowtype; 
begin
 if p_appt is not null then aid:=p_appt;
 elsif p_token~'^[a-f0-9]{64}$' then select i.appointment_id into aid from temporu_team_private.absence_offers o join temporu_team_private.absence_items i on i.id=o.item_id where o.token=p_token;
 elsif p_code~'^([ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{12}|[0-9A-F]{32})$' then select id into aid from public.appointments where code=p_code;
 end if;
 if aid is null then return null;end if;
 -- Discard stale proposal mail if replaced/answered before delivery, without emailing obsolete options.
 update temporu_team_private.appointment_mail_outbox m set state='sent',last_error='superseded' where m.appointment_id=aid and m.kind='proposal' and m.state in ('pending','failed')
   and not exists(select 1 from temporu_team_private.absence_offers o where o.id::text=m.event_key and o.withdrawn_at is null and o.answered_at is null and o.expires_at>now() and not exists(select 1 from temporu_team_private.absence_items i join public.appointments a on a.id=i.appointment_id where i.id=o.item_id and (i.finished_at is not null or (not o.direct_rebook and temporu_team_private.absence_elapsed(i.original,a.date,a.end_min,a.status,i.outcome)))));
 select * into outbox from temporu_team_private.appointment_mail_outbox m where m.appointment_id=aid and m.state in ('pending','failed')
 and m.attempts<5 order by m.created_at,m.id limit 1 for update skip locked;
 if not found then return null;end if;
 update temporu_team_private.appointment_mail_outbox set state='sending',claimed_at=now(),attempts=attempts+1 where id=outbox.id returning * into outbox;
 return to_jsonb(outbox);
end $function$
;

CREATE OR REPLACE FUNCTION public.appointment_mail_claim_dispatch(p_dispatch uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare r temporu_team_private.appointment_mail_outbox%rowtype;
begin
 select * into r from temporu_team_private.appointment_mail_outbox where id=p_dispatch and state in ('pending','failed') and attempts<5 for update skip locked;
 if not found then return null;end if;
 if r.kind='proposal' and not exists(select 1 from temporu_team_private.absence_offers o where o.id::text=r.event_key and o.withdrawn_at is null and o.answered_at is null and o.expires_at>now() and not exists(select 1 from temporu_team_private.absence_items i join public.appointments a on a.id=i.appointment_id where i.id=o.item_id and (i.finished_at is not null or (not o.direct_rebook and temporu_team_private.absence_elapsed(i.original,a.date,a.end_min,a.status,i.outcome))))) then
  update temporu_team_private.appointment_mail_outbox set state='sent',last_error='superseded' where id=r.id;return null;
 end if;
 update temporu_team_private.appointment_mail_outbox set state='sending',claimed_at=now(),attempts=attempts+1 where id=r.id returning * into r;
 return to_jsonb(r);
end $function$
;


-- Source supabase/migrations/20261230021107_absence_admin_archive_elapsed_qa.sql
-- Administrative closure is independent from the customer's still-valid self-service link.
-- No appointment or customer invitation is changed by this migration.
CREATE OR REPLACE FUNCTION temporu_team_private.absence_list(p_bid uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v jsonb;
begin
 if not temporu_team_private.absence_can(p_bid,false) then raise exception 'Sin acceso' using errcode='42501';end if;
 perform temporu_team_private.absence_archive_elapsed(p_bid);
 select coalesce(jsonb_agg(to_jsonb(c) || jsonb_build_object('items',coalesce((select jsonb_agg(
  jsonb_build_object('id',i.id,'outcome',i.outcome,'original',i.original,'current',temporu_team_private.absence_snapshot(a),
    'client_name',a.client_name,'whatsapp',a.whatsapp,'has_email',nullif(btrim(a.client_email),'') is not null,'mail_reason',case when a.example then 'example' when nullif(btrim(a.client_email),'') is null then 'no_email' else null end,'contacted_at',i.contacted_at,
    'contact_method',i.contact_method,'accepted',i.accepted,'finished_at',i.finished_at,'archived_elapsed',exists(select 1 from temporu_team_private.absence_history h where h.item_id=i.id and h.event='elapsed_archived') or (i.finished_at is null and temporu_team_private.absence_elapsed(i.original,a.date,a.end_min,a.status,i.outcome)),
    'self_service_only',i.finished_at is null and temporu_team_private.absence_elapsed(i.original,a.date,a.end_min,a.status,i.outcome) and exists(select 1 from temporu_team_private.absence_offers f where f.item_id=i.id and f.withdrawn_at is null and f.answered_at is null and f.expires_at>now()),
    'offer',(select jsonb_build_object('token',o.token,'direct_rebook',o.direct_rebook,'expires_at',o.expires_at,'answered_at',o.answered_at,'options',coalesce((select jsonb_agg(jsonb_build_object('day',x.day,'start_min',x.start_min,'staff_name',x.staff_name,'business_name',x.business_name,'price',x.price,'duration',x.duration) order by x.day,x.start_min) from temporu_team_private.absence_options x where x.offer_id=o.id),'[]'::jsonb)) from temporu_team_private.absence_offers o where o.item_id=i.id and o.withdrawn_at is null order by o.created_at desc limit 1),
    'mail',(select m.state from temporu_team_private.appointment_mail_outbox m where m.appointment_id=a.id and ((i.outcome='proposal' and m.kind='proposal' and m.event_key=(select o.id::text from temporu_team_private.absence_offers o where o.item_id=i.id and o.withdrawn_at is null order by o.created_at desc limit 1)) or (i.outcome in ('reassigned','rescheduled','transferred','cancelled','external') and m.kind in ('change','cancelled') and m.created_at>=c.created_at)) order by m.created_at desc limit 1))
  order by i.original->>'date', (i.original->>'start_min')::int)
  from temporu_team_private.absence_items i join public.appointments a on a.id=i.appointment_id where i.case_id=c.id),'[]'::jsonb))
  order by c.closed_at is null desc,c.created_at desc),'[]'::jsonb) into v
 from (select id,business_id,staff_id,staff_name,start_date,end_date,start_min,end_min,reason,created_at,released_at,closed_at
 from temporu_team_private.absence_cases where business_id=p_bid and (closed_at is null or created_at>now()-interval '90 days') order by created_at desc limit 100) c;
 return v;
end $function$;

CREATE OR REPLACE FUNCTION temporu_team_private.absence_candidates(p_bid uuid, p_item uuid, p_day date)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v jsonb; a public.appointments%rowtype;
begin
 if not temporu_team_private.absence_can(p_bid,false) then raise exception 'Sin acceso' using errcode='42501';end if;
 select ap.* into a from temporu_team_private.absence_items i join temporu_team_private.absence_cases c on c.id=i.case_id join public.appointments ap on ap.id=i.appointment_id where c.business_id=p_bid and i.id=p_item and i.finished_at is null and not temporu_team_private.absence_elapsed(i.original,ap.date,ap.end_min,ap.status,i.outcome);
 if not found then raise exception 'La cita ya no requiere gestión manual. Consulta el historial.';end if;
 if p_day is null or p_day<public.city_today() or p_day>public.city_today()+30 then raise exception 'Revisa la fecha.';end if;
 select coalesce(jsonb_agg(to_jsonb(x) order by x.rank,x.load,x.start_min,x.staff_name),'[]'::jsonb) into v from (
  select t.bid business_id,t.sid staff_id,t.svc service_id,t.dur duration,t.price,
    t.bname business_name,t.sname staff_name,t.vname service_name,p_day as day,g start_min,
    case when src.lat between -90 and 90 and dst.lat between -90 and 90 and src.lng between -180 and 180 and dst.lng between -180 and 180 then 6371*acos(greatest(-1.0,least(1.0,sin(radians(src.lat))*sin(radians(dst.lat))+cos(radians(src.lat))*cos(radians(dst.lat))*cos(radians(dst.lng-src.lng))))) end distance_km,
    case when t.bid=a.business_id and g=a.start_min and p_day=a.date then 0 when t.bid=a.business_id then 1 else 2 end rank,
    (select count(*) from public.appointments ap where ap.business_id=t.bid and ap.staff_id=t.sid and ap.date=p_day and ap.status='confirmada') load
  from temporu_team_private.absence_targets(p_bid,p_item) t join public.businesses dst on dst.id=t.bid join public.businesses src on src.id=p_bid cross join lateral (select h from public.businesses b cross join lateral jsonb_array_elements(b.hours) h where b.id=t.bid and (h->>'dow')::int=extract(dow from p_day)::int and not coalesce((h->>'closed')::boolean,false) limit 1) hours cross join lateral generate_series(public.hhmm_min(hours.h->>'open'),1439,15) g
  where p_day::timestamp+make_interval(mins=>g)>(now() at time zone 'America/Mexico_City') and public.slot_free(t.bid,t.sid,p_day,g,t.dur,a.id)
  order by rank,load,g,t.sname limit 250
 ) x;
 return v;
end $function$;

CREATE OR REPLACE FUNCTION temporu_team_private.absence_manual(p_bid uuid, p_item uuid, p_action text, p_option uuid DEFAULT NULL::uuid, p_method text DEFAULT NULL::text, p_accepted boolean DEFAULT false)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare i temporu_team_private.absence_items%rowtype;a public.appointments%rowtype; o uuid; before_data jsonb;
begin
 perform temporu_team_private.absence_require(p_bid,true);
 select x.* into i from temporu_team_private.absence_items x join temporu_team_private.absence_cases c on c.id=x.case_id where x.id=p_item and c.business_id=p_bid for update of x;
 if not found then raise exception 'Sin acceso' using errcode='42501';end if;
 if i.finished_at is not null then return temporu_team_private.absence_list(p_bid);end if;
 select * into a from public.appointments where id=i.appointment_id for update;
 if temporu_team_private.absence_elapsed(i.original,a.date,a.end_min,a.status,i.outcome) then raise exception 'El horario original ya terminó. Consulta el historial.';end if;
 if p_action='choose' then
  if p_accepted is not true or p_method not in ('email','whatsapp','phone','in_person','other') then raise exception 'Confirma que el cliente aceptó la propuesta.';end if;
  select f.id into o from temporu_team_private.absence_offers f join temporu_team_private.absence_options x on x.offer_id=f.id where f.item_id=i.id and x.id=p_option and f.withdrawn_at is null and f.answered_at is null;
  if o is null then raise exception 'Propuesta no disponible.';end if;
  perform temporu_team_private.absence_apply_option(o,p_option,false);
  update temporu_team_private.absence_items set contacted_at=now(),contacted_by=auth.uid(),contact_method=p_method,accepted=true where id=i.id;
 elsif p_action='keep_original' then
  if i.outcome not in ('pending','proposal','response') or a.status<>'confirmada'
   or a.business_id::text is distinct from i.original->>'business_id'
   or a.staff_id::text is distinct from i.original->>'staff_id'
   or a.service_id::text is distinct from i.original->>'service_id'
   or a.date::text is distinct from i.original->>'date'
   or a.start_min is distinct from (i.original->>'start_min')::integer
   or a.end_min is distinct from (i.original->>'end_min')::integer
   or a.price_mxn is distinct from (i.original->>'price')::integer
   or a.date::timestamp+make_interval(mins=>a.start_min)<=(clock_timestamp() at time zone 'America/Mexico_City')
   then raise exception 'La cita original ya no se puede conservar.';end if;
  perform pg_advisory_xact_lock(hashtext(a.business_id::text),hashtext(a.date::text));
  if not exists(select 1 from temporu_team_private.absence_cases c where c.id=i.case_id and (c.released_at is not null or c.end_date::timestamp+make_interval(mins=>c.end_min)<=(clock_timestamp() at time zone 'America/Mexico_City')))
   or not exists(select 1 from public.staff s where s.business_id=a.business_id and s.id=a.staff_id and s.active)
   or exists(select 1 from public.blocks b where b.business_id=a.business_id and (b.staff_id is null or b.staff_id=a.staff_id) and b.block_date=a.date and (b.kind='dia' or b.start_min<a.end_min and b.end_min>a.start_min))
   then raise exception 'El profesional todavía no está disponible en ese horario.';end if;
  if exists(select 1 from temporu_team_private.absence_offers f where f.item_id=i.id) and (p_accepted is not true or p_method is null or p_method not in ('email','whatsapp','phone','in_person','other')) then
   raise exception 'Confirma que avisaste al cliente que conserva su cita original.';end if;
  update temporu_team_private.absence_offers set withdrawn_at=now() where item_id=i.id and withdrawn_at is null and answered_at is null;
  update temporu_team_private.absence_items set outcome='external',accepted=p_accepted,contact_method=p_method,contacted_at=case when p_method is not null then now() else contacted_at end,contacted_by=case when p_method is not null then auth.uid() else contacted_by end,finished_at=now() where id=i.id;
 elsif p_action='cancel' then
  if a.business_id<>p_bid then raise exception 'La cita ya pertenece a otra sucursal.';end if;
  if a.status='confirmada' then
   before_data:=temporu_team_private.absence_snapshot(a);
   update public.appointments set status='cancelada' where id=a.id returning * into a;
   insert into temporu_team_private.absence_history(case_id,item_id,event,actor,payload) values(i.case_id,i.id,'business_absence_cancel',auth.uid(),jsonb_build_object('before',before_data));
   update temporu_team_private.absence_items set outcome='cancelled',accepted=false where id=i.id;
  else update temporu_team_private.absence_items set outcome='external' where id=i.id;end if;
  update temporu_team_private.absence_offers set withdrawn_at=now() where item_id=i.id and withdrawn_at is null and answered_at is null;
 elsif p_action='contact' then
  if p_method not in ('email','whatsapp','phone','in_person','other') then raise exception 'Selecciona el medio de contacto.';end if;
  update temporu_team_private.absence_items set contacted_at=now(),contacted_by=auth.uid(),contact_method=p_method where id=i.id;
 elsif p_action='review_external' then
  if a.status='confirmada' and a.business_id::text=i.original->>'business_id' and a.staff_id::text=i.original->>'staff_id' and a.date::text=i.original->>'date' and a.start_min=(i.original->>'start_min')::integer then raise exception 'La cita todavía necesita una solución.';end if;
  if a.status='confirmada' and p_accepted is not true then raise exception 'Confirma que el cliente aceptó el cambio.';end if;
  update temporu_team_private.absence_items set outcome='external',accepted=p_accepted where id=i.id;
  update temporu_team_private.absence_offers set withdrawn_at=now() where item_id=i.id and withdrawn_at is null and answered_at is null;
 elsif p_action='finish' then
  if i.contacted_at is null or i.outcome not in ('reassigned','rescheduled','transferred','cancelled','external') or (a.status='confirmada' and not i.accepted) then raise exception 'Falta resolver la cita y confirmar el contacto.';end if;
  update temporu_team_private.absence_items set finished_at=now() where id=i.id;
 else raise exception 'Acción no válida';end if;
 insert into temporu_team_private.absence_history(case_id,item_id,event,actor,payload) values(i.case_id,i.id,p_action,auth.uid(),jsonb_build_object('method',p_method));
 update temporu_team_private.absence_cases set closed_at=coalesce(closed_at,now()) where id=i.case_id and not exists(select 1 from temporu_team_private.absence_items x where x.case_id=i.case_id and x.finished_at is null);
 return temporu_team_private.absence_list(p_bid);
end $function$;

CREATE OR REPLACE FUNCTION temporu_team_private.absence_apply_option(p_offer uuid, p_option uuid, p_online boolean)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare o temporu_team_private.absence_offers%rowtype;x temporu_team_private.absence_options%rowtype;a public.appointments%rowtype;
 i temporu_team_private.absence_items%rowtype;c temporu_team_private.absence_cases%rowtype;t record; before_data jsonb; lk record;
begin
 select * into o from temporu_team_private.absence_offers where id=p_offer;
 if not found then raise exception 'Propuesta no disponible.';end if;
 select * into i from temporu_team_private.absence_items where id=o.item_id;
 select * into c from temporu_team_private.absence_cases where id=i.case_id;
 select * into x from temporu_team_private.absence_options where id=p_option and offer_id=p_offer;
 if not found then raise exception 'Alternativa no disponible.';end if;
 -- Existing booking locks business then appointment; take both business locks in UUID order.
 select * into a from public.appointments where id=i.appointment_id;
 perform 1 from public.businesses b where b.id in (a.business_id,x.business_id) order by b.id for update;
 select * into a from public.appointments where id=i.appointment_id for update;
 select * into o from temporu_team_private.absence_offers where id=p_offer for update;
 if o.answered_at is not null and o.selected_id=p_option then return jsonb_build_object('status','confirmed','appointment',temporu_team_private.absence_snapshot(a));end if;
 if not p_online then
  perform temporu_team_private.absence_require(c.business_id,true);
  if exists(select 1 from temporu_team_private.absence_items z where z.id=o.item_id and temporu_team_private.absence_elapsed(z.original,a.date,a.end_min,a.status,z.outcome)) then raise exception 'El horario original ya terminó. Consulta el historial.';end if;
 end if;
 if exists(select 1 from temporu_team_private.absence_items z where z.id=o.item_id and (z.finished_at is not null or (z.outcome<>'proposal' and temporu_team_private.absence_elapsed(z.original,a.date,a.end_min,a.status,z.outcome)))) or o.withdrawn_at is not null or o.answered_at is not null or o.expires_at<=now() or (temporu_team_private.absence_snapshot(a)-'version') is distinct from o.expected or a.status<>'confirmada' then raise exception 'Esta propuesta ya no está vigente.';end if;
 for lk in select distinct q.b,q.d from (values(a.business_id,a.date),(x.business_id,x.day)) q(b,d) order by q.b,q.d loop
  perform pg_advisory_xact_lock(hashtext(lk.b::text),hashtext(lk.d::text));
 end loop;
 select * into t from temporu_team_private.absence_targets(c.business_id,i.id) z where z.bid=x.business_id and z.sid=x.staff_id and z.svc=x.service_id and z.price=x.price and z.dur=x.duration;
 if not found or x.day::timestamp+make_interval(mins=>x.start_min)<=(clock_timestamp() at time zone 'America/Mexico_City') or not public.slot_free(x.business_id,x.staff_id,x.day,x.start_min,x.duration,a.id) then raise exception 'El horario ya no está disponible. Elige otra alternativa.';end if;
 before_data:=temporu_team_private.absence_snapshot(a);
 update public.appointments set business_id=x.business_id,staff_id=x.staff_id,staff_name=t.sname,service_id=x.service_id,service_name=t.vname,
  client_id=case when business_id=x.business_id then client_id else null end,date=x.day,start_min=x.start_min,end_min=x.start_min+x.duration,duration_min=x.duration,price_mxn=x.price
 where id=a.id returning * into a;
 update temporu_team_private.absence_offers set answered_at=now(),selected_id=x.id where id=o.id;
 update temporu_team_private.absence_items set outcome=case when before_data->>'business_id'<>a.business_id::text then 'transferred'
  when before_data->>'date'=a.date::text and (before_data->>'start_min')::int=a.start_min then 'reassigned' else 'rescheduled' end,
  accepted=true,finished_at=now(),contacted_at=case when p_online then now() else contacted_at end,contact_method=case when p_online then 'online' else contact_method end
 where id=i.id;
 insert into temporu_team_private.absence_history(case_id,item_id,event,actor,payload) values(c.id,i.id,'accepted',case when p_online then null else auth.uid() end,
 jsonb_build_object('before',before_data,'after',temporu_team_private.absence_snapshot(a),'online',p_online));
 return jsonb_build_object('status','confirmed','appointment',temporu_team_private.absence_snapshot(a));
exception when exclusion_violation or unique_violation then raise exception 'El horario o la reservación ya no está disponible. Vuelve a consultar.';
end $function$;

CREATE OR REPLACE FUNCTION public.absence_manual_rebook(p_bid uuid, p_item uuid, p_business uuid, p_staff uuid, p_service uuid, p_day date, p_start integer, p_price integer, p_method text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare tok text; res jsonb;
begin
 if not temporu_team_private.absence_can(p_bid,true) then raise exception 'Sin acceso' using errcode='42501';end if;
 if exists(select 1 from temporu_team_private.absence_items i join temporu_team_private.absence_cases c on c.id=i.case_id join public.appointments a on a.id=i.appointment_id where c.business_id=p_bid and i.id=p_item and temporu_team_private.absence_elapsed(i.original,a.date,a.end_min,a.status,i.outcome)) then raise exception 'El horario original ya terminó. Consulta el historial.';end if;
 if p_method is null or p_method not in ('phone','whatsapp','email','in_person','other') then raise exception 'Confirma el medio de aceptación.';end if;
 select o.token into tok from temporu_team_private.absence_offers o join temporu_team_private.absence_items i on i.id=o.item_id join temporu_team_private.absence_cases c on c.id=i.case_id where c.business_id=p_bid and i.id=p_item and i.finished_at is null and o.withdrawn_at is null and o.answered_at is null order by o.created_at desc limit 1;
 if tok is null then raise exception 'No hay un enlace vigente.';end if;
 res:=temporu_team_private.absence_accept_other_impl(tok,p_business,p_staff,p_service,p_day,p_start,p_price,false);
 update temporu_team_private.absence_items set contacted_at=now(),contacted_by=auth.uid(),contact_method=p_method where id=p_item;
 return temporu_team_private.absence_list(p_bid);
end $function$;


-- Existing absence cases remain valid. Full-day vacations can last up to one year.
alter table temporu_team_private.absence_cases drop constraint absence_cases_reason_check;
alter table temporu_team_private.absence_cases add constraint absence_cases_reason_check check(reason in ('imprevisto','salud','otro','vacaciones','horario'));
alter table temporu_team_private.absence_cases drop constraint absence_cases_check;
alter table temporu_team_private.absence_cases add constraint absence_cases_check check(end_date>=start_date and end_date<=start_date+(case when reason='vacaciones' then 365 else 31 end) and (end_date>start_date or end_min>start_min));















CREATE OR REPLACE FUNCTION temporu_team_private.absence_register(p_bid uuid, p_staff uuid, p_from date, p_start integer, p_to date, p_end integer, p_reason text, p_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare d date; lo integer; hi integer; bl uuid; st text; a public.appointments%rowtype; v_now timestamp:=clock_timestamp() at time zone 'America/Mexico_City';
begin
 perform temporu_team_private.absence_require(p_bid,true);
 if p_id is null or p_staff is null or p_from is null or p_to is null or p_from<public.city_today() or p_to<p_from or p_to>p_from+(case when p_reason='vacaciones' then 365 else 31 end)
   or p_start is null or p_end is null or p_reason is null or p_start not between 0 and 1439 or p_end not between 1 and 1440 or (p_from=p_to and p_end<=p_start)
   or p_reason not in ('imprevisto','salud','otro','vacaciones') then raise exception 'Revisa el periodo de ausencia.';end if;
 -- A single per-professional transaction lock serializes conflicting registrations.
 perform pg_advisory_xact_lock(hashtext(p_bid::text||':absence'),hashtext(p_staff::text));
 if exists(select 1 from temporu_team_private.absence_cases c where c.id=p_id and c.business_id=p_bid) then return temporu_team_private.absence_list(p_bid);end if;
 select s.name into st from public.staff s where s.id=p_staff and s.business_id=p_bid and s.active;
 if st is null then raise exception 'Profesional no disponible';end if;
 if exists(select 1 from temporu_team_private.absence_cases c where c.business_id=p_bid and c.staff_id=p_staff and c.reason<>'horario' and c.released_at is null
 and (c.start_date::timestamp+make_interval(mins=>c.start_min)) < p_to::timestamp+make_interval(mins=>p_end)
 and (c.end_date::timestamp+make_interval(mins=>c.end_min)) > p_from::timestamp+make_interval(mins=>p_start)) then raise exception 'Ya existe una ausencia en ese periodo.';end if;
 insert into temporu_team_private.absence_cases(id,business_id,staff_id,staff_name,start_date,end_date,start_min,end_min,reason,created_by)
 values(p_id,p_bid,p_staff,st,p_from,p_to,p_start,p_end,p_reason,auth.uid());
 for d in select gs::date from generate_series(p_from,p_to,interval '1 day') gs loop
  perform pg_advisory_xact_lock(hashtext(p_bid::text),hashtext(d::text));
  lo:=case when d=p_from then p_start else 0 end;hi:=case when d=p_to then p_end else 1440 end;bl:=gen_random_uuid();
  insert into public.blocks(id,business_id,staff_id,kind,block_date,start_min,end_min)
  values(bl,p_bid,p_staff,case when lo=0 and hi=1440 then 'dia' else 'horas' end,d,lo,hi);
  insert into temporu_team_private.absence_blocks(case_id,block_id) values(p_id,bl);
  for a in select * from public.appointments x where x.business_id=p_bid and x.staff_id=p_staff and x.date=d and x.status='confirmada'
    and x.start_min<hi and x.end_min>lo and x.date::timestamp+make_interval(mins=>x.end_min)>v_now
    and not exists(select 1 from temporu_team_private.absence_items i where i.appointment_id=x.id and i.finished_at is null) loop
   insert into temporu_team_private.absence_items(case_id,appointment_id,original) values(p_id,a.id,temporu_team_private.absence_snapshot(a)) on conflict do nothing;
  end loop;
 end loop;
 insert into temporu_team_private.absence_history(case_id,event,actor) values(p_id,'registered',auth.uid());
 update temporu_team_private.absence_cases set closed_at=now() where id=p_id and not exists(select 1 from temporu_team_private.absence_items where case_id=p_id);
 perform temporu_team_private.absence_open_direct(p_bid,p_id);
 return temporu_team_private.absence_list(p_bid);
end $function$;

CREATE OR REPLACE FUNCTION public.absence_other_candidates(p_token text, p_day date)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$ select case when p_day between public.city_today() and public.city_today()+13 then temporu_team_private.absence_other_candidates(p_token,p_day) else '[]'::jsonb end $function$;

CREATE OR REPLACE FUNCTION temporu_team_private.absence_accept_other_impl(p_token text, p_business uuid, p_staff uuid, p_service uuid, p_day date, p_start integer, p_price integer, p_online boolean)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare o temporu_team_private.absence_offers%rowtype; a public.appointments%rowtype; bid uuid;t record; chosen uuid; aid uuid;
begin
 if p_token is null or p_token!~'^[a-f0-9]{64}$' or p_day is null or p_day<public.city_today() or p_day>public.city_today()+(case when p_online then 13 else 30 end) or p_start is null or p_start not between 0 and 1439 then raise exception 'La alternativa no está disponible.';end if;
 select * into o from temporu_team_private.absence_offers where token=p_token;
 if not found then raise exception 'La propuesta no está vigente.';end if;
 select c.business_id,i.appointment_id into bid,aid from temporu_team_private.absence_items i join temporu_team_private.absence_cases c on c.id=i.case_id where i.id=o.item_id;
 select * into a from public.appointments where id=aid;
 -- Follow the same lock order as ordinary acceptance.
 perform 1 from public.businesses b where b.id in (a.business_id,p_business) order by b.id for update;
 select * into a from public.appointments where id=aid for update;
 select * into o from temporu_team_private.absence_offers where token=p_token for update;
 if o.answered_at is not null and o.selected_id is not null and exists(select 1 from temporu_team_private.absence_options x where x.id=o.selected_id and x.business_id=p_business and x.staff_id=p_staff and x.service_id=p_service and x.day=p_day and x.start_min=p_start and x.price=p_price) then return temporu_team_private.absence_public_offer(p_token);end if;
 if coalesce(temporu_team_private.absence_public_offer(p_token)->>'status','')<>'open' then raise exception 'La propuesta ya no está vigente.';end if;
 select * into t from temporu_team_private.absence_targets(bid,o.item_id) z where z.bid=p_business and z.sid=p_staff and z.svc=p_service and z.price=p_price and z.dur=a.duration_min;
 if not found or p_day::timestamp+make_interval(mins=>p_start)<=(clock_timestamp() at time zone 'America/Mexico_City') or not public.slot_free(t.bid,t.sid,p_day,p_start,t.dur,a.id) then raise exception 'Este horario ya no está disponible.';end if;
 if not exists(select 1 from jsonb_array_elements(temporu_team_private.absence_other_candidates(p_token,p_day)) x where (x->>'business_id')::uuid=p_business and (x->>'staff_id')::uuid=p_staff and (x->>'service_id')::uuid=p_service and (x->>'start_min')::integer=p_start and (x->>'price')::integer=p_price) then raise exception 'Selecciona un horario disponible.';end if;
 insert into temporu_team_private.absence_options(offer_id,business_id,staff_id,service_id,day,start_min,duration,price,business_name,staff_name,service_name)
 values(o.id,t.bid,t.sid,t.svc,p_day,p_start,t.dur,t.price,t.bname,t.sname,t.vname) on conflict(offer_id,business_id,staff_id,day,start_min) do nothing returning id into chosen;
 if chosen is null then select id into chosen from temporu_team_private.absence_options where offer_id=o.id and business_id=p_business and staff_id=p_staff and day=p_day and start_min=p_start and service_id=p_service and price=p_price;end if;
 return temporu_team_private.absence_apply_option(o.id,chosen,p_online);
end $function$;

CREATE OR REPLACE FUNCTION temporu_team_private.absence_reconcile_return(p_bid uuid, p_staff uuid)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare r record; n integer:=0;
begin
 -- Only trusted callers (release RPC or controlled migration) hold business lock.
 for r in
  select i.id,i.case_id,a.id as aid from temporu_team_private.absence_items i
  join temporu_team_private.absence_cases c on c.id=i.case_id
  join public.appointments a on a.id=i.appointment_id
  where c.business_id=p_bid and c.staff_id=p_staff and c.released_at is not null
   and i.finished_at is null and i.outcome in ('pending','proposal') and i.contacted_at is null
   and a.status='confirmada' and a.business_id=p_bid and a.staff_id=p_staff
   and a.date::timestamp+make_interval(mins=>a.start_min)>(clock_timestamp() at time zone 'America/Mexico_City')
   and (temporu_team_private.absence_snapshot(a)-'version')=(i.original-'version')
   and exists(select 1 from public.staff s where s.id=a.staff_id and s.business_id=a.business_id and s.active and temporu_team_private.weekly_hours_allow(s.weekly_hours,a.date,a.start_min,a.end_min))
   and not exists(select 1 from public.blocks b where b.business_id=a.business_id and (b.staff_id is null or b.staff_id=a.staff_id)
     and (b.kind='dia' and b.block_date=a.date or (b.kind='comida' or b.kind='horas' and b.block_date=a.date) and b.start_min<a.end_min and b.end_min>a.start_min))
   and not exists(select 1 from public.appointments x where x.id<>a.id and x.business_id=a.business_id and x.staff_id=a.staff_id and x.date=a.date and x.status<>'cancelada' and x.start_min<a.end_min and x.end_min>a.start_min)
   -- A proposal/contact on any unfinished duplicate incident may have reached
   -- the client. Never silently close these, even if the original stayed put.
   and not exists(select 1 from temporu_team_private.absence_items sibling where sibling.appointment_id=a.id
     and sibling.finished_at is null and sibling.id<>i.id and (sibling.contacted_at is not null or sibling.outcome<>'pending'))
   and not exists(select 1 from temporu_team_private.absence_offers o where o.item_id=i.id and not o.direct_rebook)
   and not exists(select 1 from temporu_team_private.absence_offers o where o.item_id=i.id and o.answered_at is not null)
  order by i.id for update of i,a skip locked
 loop
  update temporu_team_private.absence_offers set withdrawn_at=now() where item_id=r.id and withdrawn_at is null and answered_at is null;
  insert into temporu_team_private.appointment_mail_outbox(appointment_id,kind,event_key,recipient,payload)
  select a.id,'change','return:'||r.id::text,a.client_email,temporu_team_private.absence_mail_payload(a)||jsonb_build_object('restored',true)
  from public.appointments a where a.id=r.aid and nullif(btrim(a.client_email),'') is not null and not a.example
  and exists(select 1 from temporu_team_private.absence_offers o join temporu_team_private.appointment_mail_outbox m on m.event_key=o.id::text and m.kind='proposal' where o.item_id=r.id and m.state in ('sent','sending','unknown') and coalesce(m.last_error,'')<>'superseded')
  on conflict do nothing;
  update temporu_team_private.absence_items set outcome='external',finished_at=now() where id=r.id;
  insert into temporu_team_private.absence_history(case_id,item_id,event,actor,payload)
  values(r.case_id,r.id,'return_auto_preserved',auth.uid(),jsonb_build_object('reason','unchanged_future_appointment'));
  n:=n+1;
 end loop;
 update temporu_team_private.absence_cases c set closed_at=coalesce(c.closed_at,now())
 where c.business_id=p_bid and c.staff_id=p_staff and c.released_at is not null and c.closed_at is null
 and not exists(select 1 from temporu_team_private.absence_items i where i.case_id=c.id and i.finished_at is null);
 return n;
end $function$;

CREATE OR REPLACE FUNCTION temporu_team_private.absence_release(p_bid uuid, p_case uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare r record; sid uuid; was_released timestamptz;
begin
 perform temporu_team_private.absence_require(p_bid,true);
 select c.staff_id,c.released_at into sid,was_released from temporu_team_private.absence_cases c where c.id=p_case and c.business_id=p_bid and c.reason<>'horario';
 if not found then raise exception 'Ausencia no disponible.' using errcode='42501';end if;
 perform pg_advisory_xact_lock(hashtext(p_bid::text||':absence'),hashtext(sid::text));
 update temporu_team_private.absence_cases set released_at=coalesce(released_at,now()) where id=p_case and business_id=p_bid;
 for r in select b.id,b.block_date from temporu_team_private.absence_blocks ab join public.blocks b on b.id=ab.block_id where ab.case_id=p_case order by b.block_date loop
  perform pg_advisory_xact_lock(hashtext(p_bid::text),hashtext(r.block_date::text));
  delete from temporu_team_private.absence_blocks where block_id=r.id;
  delete from public.blocks where id=r.id and business_id=p_bid;
 end loop;
 if was_released is null then
  insert into temporu_team_private.absence_history(case_id,event,actor) values(p_case,'released',auth.uid());
 end if;
 perform temporu_team_private.absence_reconcile_return(p_bid,sid);
 return temporu_team_private.absence_list(p_bid);
end $function$;

CREATE OR REPLACE FUNCTION temporu_team_private.absence_manual(p_bid uuid, p_item uuid, p_action text, p_option uuid DEFAULT NULL::uuid, p_method text DEFAULT NULL::text, p_accepted boolean DEFAULT false)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare i temporu_team_private.absence_items%rowtype;a public.appointments%rowtype; o uuid; before_data jsonb;
begin
 perform temporu_team_private.absence_require(p_bid,true);
 select x.* into i from temporu_team_private.absence_items x join temporu_team_private.absence_cases c on c.id=x.case_id where x.id=p_item and c.business_id=p_bid for update of x;
 if not found then raise exception 'Sin acceso' using errcode='42501';end if;
 if i.finished_at is not null then return temporu_team_private.absence_list(p_bid);end if;
 select * into a from public.appointments where id=i.appointment_id for update;
 if temporu_team_private.absence_elapsed(i.original,a.date,a.end_min,a.status,i.outcome) then raise exception 'El horario original ya terminó. Consulta el historial.';end if;
 if p_action='choose' then
  if p_accepted is not true or p_method not in ('email','whatsapp','phone','in_person','other') then raise exception 'Confirma que el cliente aceptó la propuesta.';end if;
  select f.id into o from temporu_team_private.absence_offers f join temporu_team_private.absence_options x on x.offer_id=f.id where f.item_id=i.id and x.id=p_option and f.withdrawn_at is null and f.answered_at is null;
  if o is null then raise exception 'Propuesta no disponible.';end if;
  perform temporu_team_private.absence_apply_option(o,p_option,false);
  update temporu_team_private.absence_items set contacted_at=now(),contacted_by=auth.uid(),contact_method=p_method,accepted=true where id=i.id;
 elsif p_action='keep_original' then
  if exists(select 1 from temporu_team_private.absence_cases c where c.id=i.case_id and c.reason='horario') then raise exception 'La cita está fuera del nuevo horario.'; end if;
  if i.outcome not in ('pending','proposal','response') or a.status<>'confirmada'
   or a.business_id::text is distinct from i.original->>'business_id'
   or a.staff_id::text is distinct from i.original->>'staff_id'
   or a.service_id::text is distinct from i.original->>'service_id'
   or a.date::text is distinct from i.original->>'date'
   or a.start_min is distinct from (i.original->>'start_min')::integer
   or a.end_min is distinct from (i.original->>'end_min')::integer
   or a.price_mxn is distinct from (i.original->>'price')::integer
   or a.date::timestamp+make_interval(mins=>a.start_min)<=(clock_timestamp() at time zone 'America/Mexico_City')
   then raise exception 'La cita original ya no se puede conservar.';end if;
  perform pg_advisory_xact_lock(hashtext(a.business_id::text),hashtext(a.date::text));
  if not exists(select 1 from temporu_team_private.absence_cases c where c.id=i.case_id and (c.released_at is not null or c.end_date::timestamp+make_interval(mins=>c.end_min)<=(clock_timestamp() at time zone 'America/Mexico_City')))
   or not exists(select 1 from public.staff s where s.business_id=a.business_id and s.id=a.staff_id and s.active and temporu_team_private.weekly_hours_allow(s.weekly_hours,a.date,a.start_min,a.end_min))
   or exists(select 1 from public.blocks b where b.business_id=a.business_id and (b.staff_id is null or b.staff_id=a.staff_id) and b.block_date=a.date and (b.kind='dia' or b.start_min<a.end_min and b.end_min>a.start_min))
   then raise exception 'El profesional todavía no está disponible en ese horario.';end if;
  if exists(select 1 from temporu_team_private.absence_offers f where f.item_id=i.id) and (p_accepted is not true or p_method is null or p_method not in ('email','whatsapp','phone','in_person','other')) then
   raise exception 'Confirma que avisaste al cliente que conserva su cita original.';end if;
  update temporu_team_private.absence_offers set withdrawn_at=now() where item_id=i.id and withdrawn_at is null and answered_at is null;
  update temporu_team_private.absence_items set outcome='external',accepted=p_accepted,contact_method=p_method,contacted_at=case when p_method is not null then now() else contacted_at end,contacted_by=case when p_method is not null then auth.uid() else contacted_by end,finished_at=now() where id=i.id;
 elsif p_action='cancel' then
  if a.business_id<>p_bid then raise exception 'La cita ya pertenece a otra sucursal.';end if;
  if a.status='confirmada' then
   before_data:=temporu_team_private.absence_snapshot(a);
   update public.appointments set status='cancelada' where id=a.id returning * into a;
   insert into temporu_team_private.absence_history(case_id,item_id,event,actor,payload) values(i.case_id,i.id,'business_absence_cancel',auth.uid(),jsonb_build_object('before',before_data));
   update temporu_team_private.absence_items set outcome='cancelled',accepted=false where id=i.id;
  else update temporu_team_private.absence_items set outcome='external' where id=i.id;end if;
  update temporu_team_private.absence_offers set withdrawn_at=now() where item_id=i.id and withdrawn_at is null and answered_at is null;
 elsif p_action='contact' then
  if p_method not in ('email','whatsapp','phone','in_person','other') then raise exception 'Selecciona el medio de contacto.';end if;
  update temporu_team_private.absence_items set contacted_at=now(),contacted_by=auth.uid(),contact_method=p_method where id=i.id;
 elsif p_action='review_external' then
  if a.status='confirmada' and a.business_id::text=i.original->>'business_id' and a.staff_id::text=i.original->>'staff_id' and a.date::text=i.original->>'date' and a.start_min=(i.original->>'start_min')::integer then raise exception 'La cita todavía necesita una solución.';end if;
  if a.status='confirmada' and p_accepted is not true then raise exception 'Confirma que el cliente aceptó el cambio.';end if;
  update temporu_team_private.absence_items set outcome='external',accepted=p_accepted where id=i.id;
  update temporu_team_private.absence_offers set withdrawn_at=now() where item_id=i.id and withdrawn_at is null and answered_at is null;
 elsif p_action='finish' then
  if i.contacted_at is null or i.outcome not in ('reassigned','rescheduled','transferred','cancelled','external') or (a.status='confirmada' and not i.accepted) then raise exception 'Falta resolver la cita y confirmar el contacto.';end if;
  update temporu_team_private.absence_items set finished_at=now() where id=i.id;
 else raise exception 'Acción no válida';end if;
 insert into temporu_team_private.absence_history(case_id,item_id,event,actor,payload) values(i.case_id,i.id,p_action,auth.uid(),jsonb_build_object('method',p_method));
 update temporu_team_private.absence_cases set closed_at=coalesce(closed_at,now()) where id=i.case_id and not exists(select 1 from temporu_team_private.absence_items x where x.case_id=i.case_id and x.finished_at is null);
 return temporu_team_private.absence_list(p_bid);
end $function$;

-- Serialize with booking and absence operations on the business. Preview does not write.
create or replace function temporu_team_private.staff_weekly_hours_save(p_bid uuid,p_staff uuid,p_expected uuid,p_hours jsonb,p_confirm boolean)
returns jsonb language plpgsql security definer set search_path='' as $$
declare st public.staff%rowtype; base jsonb; affected uuid[]; case_ids uuid[]:=array[]::uuid[]; c uuid; d record; a public.appointments%rowtype; n integer;
begin
 perform temporu_team_private.absence_require(p_bid,true);
 if not (exists(select 1 from public.business_members m where m.business_id=p_bid and m.user_id=auth.uid() and m.role='owner' and m.suspended_at is null)
 or temporu_team_private.has_permission(p_bid,'professionals.manage')) then raise exception 'No tienes permiso para gestionar profesionales.' using errcode='42501'; end if;
 if not temporu_team_private.weekly_hours_valid(p_hours) then raise exception 'Revisa el horario de cada día.'; end if;
 select * into st from public.staff where id=p_staff and business_id=p_bid and team_version=p_expected for update;
 if not found then raise exception 'El profesional cambió. Actualiza antes de guardar.' using errcode='40001'; end if;
 select hours into base from public.businesses where id=p_bid;
 if st.weekly_hours is not distinct from p_hours then return jsonb_build_object('saved',true,'affected',0,'cases','[]'::jsonb);end if;
 select coalesce(array_agg(ap.id),array[]::uuid[]) into affected from public.appointments ap
 where ap.business_id=p_bid and ap.staff_id=p_staff and ap.status='confirmada'
 and ap.date::timestamp+make_interval(mins=>ap.start_min)>(clock_timestamp() at time zone 'America/Mexico_City')
 and not temporu_team_private.weekly_hours_allow(coalesce(p_hours,base),ap.date,ap.start_min,ap.end_min)
 and not exists(select 1 from temporu_team_private.absence_items i where i.appointment_id=ap.id and i.finished_at is null);
 n:=cardinality(affected);
 if n>0 and not coalesce(p_confirm,false) then return jsonb_build_object('saved',false,'affected',n,'cases','[]'::jsonb);end if;
 update public.staff set weekly_hours=p_hours where id=p_staff and business_id=p_bid;
 perform temporu_team_private.audit_action(p_bid,p_staff,'professional.hours_updated');
 for d in select ap.date,min(ap.start_min) as lo,max(ap.end_min) as hi from public.appointments ap where ap.id=any(affected) group by ap.date order by ap.date loop
  c:=gen_random_uuid();
  insert into temporu_team_private.absence_cases(id,business_id,staff_id,staff_name,start_date,end_date,start_min,end_min,reason,created_by)
  values(c,p_bid,p_staff,st.name,d.date,d.date,d.lo,d.hi,'horario',auth.uid());
  -- These incidents do not add dated blocks: the recurring timetable already blocks the slots.
  for a in select * from public.appointments ap where ap.id=any(affected) and ap.date=d.date loop
   insert into temporu_team_private.absence_items(case_id,appointment_id,original) values(c,a.id,temporu_team_private.absence_snapshot(a));
  end loop;
  insert into temporu_team_private.absence_history(case_id,event,actor) values(c,'registered',auth.uid());
  perform temporu_team_private.absence_open_direct(p_bid,c);
  case_ids:=array_append(case_ids,c);
 end loop;
 return jsonb_build_object('saved',true,'affected',n,'cases',to_jsonb(case_ids));
end $$;
revoke all on function temporu_team_private.staff_weekly_hours_save(uuid,uuid,uuid,jsonb,boolean) from public,anon;
grant execute on function temporu_team_private.staff_weekly_hours_save(uuid,uuid,uuid,jsonb,boolean) to authenticated;
create or replace function public.staff_weekly_hours_save(p_bid uuid,p_staff uuid,p_expected uuid,p_hours jsonb,p_confirm boolean)
returns jsonb language sql set search_path='' as $$ select temporu_team_private.staff_weekly_hours_save(p_bid,p_staff,p_expected,p_hours,p_confirm) $$;
revoke all on function public.staff_weekly_hours_save(uuid,uuid,uuid,jsonb,boolean) from public,anon;
grant execute on function public.staff_weekly_hours_save(uuid,uuid,uuid,jsonb,boolean) to authenticated;
-- The owner editor also persists appointments through the existing generic save.
-- Reject changes to appointment placement outside an explicit personal timetable.
create or replace function temporu_team_private.check_professional_timetable()
returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.status<>'confirmada' or new.staff_id is null or new.date<public.city_today() then return new; end if;
 if tg_op='UPDATE' then
  if (new.business_id,new.staff_id,new.date,new.start_min,new.end_min) is not distinct from (old.business_id,old.staff_id,old.date,old.start_min,old.end_min) then return new; end if;
 end if;
 if not exists(select 1 from public.staff s where s.business_id=new.business_id and s.id=new.staff_id and s.active and temporu_team_private.weekly_hours_allow(s.weekly_hours,new.date,new.start_min,new.end_min)) then
  raise exception 'El horario no está disponible para este profesional.';
 end if;
 return new;
end $$;
revoke all on function temporu_team_private.check_professional_timetable() from public,anon,authenticated;
create trigger staff_timetable_appointment_guard before insert or update of business_id,staff_id,date,start_min,end_min on public.appointments for each row execute function temporu_team_private.check_professional_timetable();

CREATE OR REPLACE FUNCTION public.slot_free(p_business uuid, p_staff uuid, p_date date, p_start integer, p_dur integer, p_ignore uuid)
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE
 SET search_path TO 'public'
AS $function$
declare
  b businesses%rowtype;
  v_open int;
  v_close int;
  v_closed boolean;
  v_end int;
  v_dow int;
begin
  if p_dur is null or p_dur <= 0 or p_start is null or p_start < 0 or p_staff is null then
    return false;
  end if;
  v_end := p_start + p_dur;
  if v_end > 1440 or v_end <= p_start then
    return false;
  end if;
  if not exists(select 1 from public.staff st where st.id=p_staff and st.business_id=p_business and st.active and temporu_team_private.weekly_hours_allow(st.weekly_hours,p_date,p_start,v_end)) then return false; end if;
  select * into b from businesses where id = p_business;
  if not found then
    return false;
  end if;
  v_dow := extract(dow from p_date)::int;
  select
    coalesce((h->>'closed')::boolean, false),
    public.hhmm_min(h->>'open'),
    public.hhmm_min(h->>'close')
  into v_closed, v_open, v_close
  from jsonb_array_elements(b.hours) h
  where (h->>'dow')::int = v_dow
  limit 1;
  if v_closed is null or v_closed or v_open is null or v_close is null or v_close <= v_open then
    return false;
  end if;
  if p_start < v_open or v_end > v_close or (p_start - v_open) % 15 <> 0 then
    return false;
  end if;
  if public.slot_is_past(p_date, p_start) then
    return false;
  end if;
  if exists (
    select 1 from blocks bl
    where bl.business_id = p_business
      and (bl.staff_id is null or bl.staff_id = p_staff)
      and (
        (bl.kind = 'comida' and bl.start_min is not null and bl.end_min > bl.start_min
          and int4range(bl.start_min, bl.end_min, '[)') && int4range(p_start, v_end, '[)'))
        or (bl.kind = 'dia' and bl.block_date = p_date)
        or (bl.kind = 'horas' and bl.block_date = p_date and bl.start_min is not null
          and bl.end_min > bl.start_min
          and int4range(bl.start_min, bl.end_min, '[)') && int4range(p_start, v_end, '[)'))
      )
  ) then
    return false;
  end if;
  if exists (
    select 1 from appointments a
    where a.business_id = p_business
      and a.staff_id = p_staff
      and a.date = p_date
      and a.status <> 'cancelada'
      and (p_ignore is null or a.id <> p_ignore)
      and int4range(a.start_min, a.end_min, '[)') && int4range(p_start, v_end, '[)')
  ) then
    return false;
  end if;
  return true;
end;
$function$;
CREATE OR REPLACE FUNCTION temporu_team_private.admin_agenda(p_bid uuid, p_from date, p_to date)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare j jsonb;
begin
  if not temporu_team_private.has_permission(p_bid,'agenda.view') then
    raise exception 'No tienes permiso para consultar esta agenda.' using errcode='42501';
  end if;
  if p_from is null or p_to is null or p_to < p_from or p_to-p_from>30 then
    raise exception 'Revisa el rango de fechas.';
  end if;
  select jsonb_build_object(
    'business',jsonb_build_object('id',b.id,'name',b.name,'slug',b.slug,'giro_id',b.giro_id,'hours',b.hours,
       'read_only',b.plan_status<>'activo' or (b.plan_expires_at is not null and b.plan_expires_at<(now() at time zone 'America/Mexico_City')::date)),
    'appointments',coalesce((select jsonb_agg(jsonb_build_object(
        'id',a.id,'client_name',a.client_name,'staff_id',a.staff_id,'staff_name',a.staff_name,
        'service_id',a.service_id,'service_name',a.service_name,'date',a.date,'start_min',a.start_min,'end_min',a.end_min,
        'duration_min',a.duration_min,'status',a.status,'source',a.source,'example',a.example,'updated_at',a.updated_at
      ) || case when temporu_team_private.has_permission(p_bid,'clients.manage') then jsonb_build_object('whatsapp',a.whatsapp,'client_id',a.client_id) else '{}'::jsonb end || case when temporu_team_private.has_permission(p_bid,'finance.income') then jsonb_build_object('price_mxn',a.price_mxn) else '{}'::jsonb end order by a.date,a.start_min,a.id) from public.appointments a where a.business_id=b.id and a.date between p_from and p_to),'[]'::jsonb),
    'staff',coalesce((select jsonb_agg(jsonb_build_object('id',s.id,'name',s.name,'role',s.role,'color',s.color,'active',s.active,'weekly_hours',s.weekly_hours) order by s.name)
      from public.staff s where s.business_id=b.id),'[]'::jsonb),
    'services',coalesce((select jsonb_agg(jsonb_build_object('id',s.id,'name',s.name,'category',s.category,'duration_min',s.duration_min,'active',s.active) order by s.name)
      from public.services s where s.business_id=b.id),'[]'::jsonb),
    'blocks',coalesce((select jsonb_agg(jsonb_build_object('id',v.id,'staff_id',v.staff_id,'kind',v.kind,'date',v.block_date,'start_min',v.start_min,'end_min',v.end_min))
      from public.blocks v where v.business_id=b.id and (v.block_date is null or v.block_date between p_from and p_to)),'[]'::jsonb)
  ) || case when temporu_team_private.has_permission(p_bid,'finance.reports') then jsonb_build_object('confirmed_booking_value_mxn',coalesce((select sum(a.price_mxn) from public.appointments a where a.business_id=b.id and a.date between p_from and p_to and a.status='confirmada' and not a.example),0)) else '{}'::jsonb end into j from public.businesses b where b.id=p_bid;
  return j;
end $function$;
CREATE OR REPLACE FUNCTION temporu_team_private.admin_staff(p_bid uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
 if not (temporu_team_private.has_permission(p_bid,'professionals.manage') or temporu_team_private.has_permission(p_bid,'professionals.disable')) then raise exception 'No tienes permiso para gestionar profesionales.' using errcode='42501'; end if;
 return coalesce((select jsonb_agg(jsonb_build_object('id',id,'name',name,'role',role,'color',color,'active',active,'team_version',team_version,'weekly_hours',weekly_hours,'business_hours',(select b.hours from public.businesses b where b.id=p_bid)) order by name,id) from public.staff where business_id=p_bid),'[]'::jsonb);
end $function$;
CREATE OR REPLACE FUNCTION public.public_snapshot(p_business uuid, p_code text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  b businesses%rowtype;
  v_today date := public.city_today();
  v_appt jsonb;
  v_state jsonb;
begin
  select * into b from businesses where id = p_business;
  if not found then
    return null;
  end if;
  if p_code is not null and p_code ~ '^([ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{12}|[0-9A-F]{32})$' then
    select public.appt_public(a) into v_appt
    from appointments a
    where a.business_id = b.id and a.code = p_code;
  end if;
  select jsonb_build_object(
    'v', 1,
    'business', jsonb_build_object(
      'id', b.id,
      'name', b.name,
      'slug', b.slug,
      'giroId', b.giro_id,
      'address', b.address,
      'lat', b.lat,
      'lng', b.lng,
      'whatsapp', coalesce(b.whatsapp, ''),
      'hours', b.hours,
      'cancelHours', b.cancel_hours,
      'plan', b.plan,
      'planStatus', b.plan_status,
      'planExpiresAt', b.plan_expires_at,
      'brandColor', b.brand_color,
      'logoPath', b.logo_path
    ),
    'services', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', s.id,
        'name', s.name,
        'category', s.category,
        'durationMin', s.duration_min,
        'price', s.price_mxn,
        'icon', s.icon,
        'note', s.note,
        'active', s.active
      ) order by s.name)
      from services s where s.business_id = b.id
    ), '[]'::jsonb),
    'staff', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', st.id,
        'name', st.name,
        'role', st.role,
        'color', st.color,
        'active', st.active,
        'weeklyHours', st.weekly_hours
      ) order by st.created_at)
      from staff st where st.business_id = b.id
    ), '[]'::jsonb),
    'clients', '[]'::jsonb,
    'appointments', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', ap.id,
        'staffId', ap.staff_id,
        'date', ap.date,
        'start', public.min_hhmm(ap.start_min),
        'end', public.min_hhmm(ap.end_min),
        'durationMin', ap.duration_min,
        'status', ap.status
      ))
      from appointments ap
      where ap.business_id = b.id
        and ap.status = 'confirmada'
        and ap.date between v_today - 1 and v_today + 21
    ), '[]'::jsonb),
    'blocks', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', bl.id,
        'staffId', case when bl.staff_id is null then 'all' else bl.staff_id::text end,
        'kind', bl.kind,
        'date', bl.block_date,
        'from', case when bl.start_min is null then null else public.min_hhmm(bl.start_min) end,
        'to', case when bl.end_min is null then null else public.min_hhmm(bl.end_min) end,
        'example', bl.example
      ))
      from blocks bl where bl.business_id = b.id
    ), '[]'::jsonb),
    'exampleLoaded', false
  ) into v_state;
  if v_appt is not null and not exists (
    select 1 from jsonb_array_elements(v_state->'appointments') el
    where el->>'id' = v_appt->>'id'
  ) then
    v_state := jsonb_set(
      v_state,
      '{appointments}',
      (v_state->'appointments') || jsonb_build_array(v_appt)
    );
  end if;
  return jsonb_build_object('state', v_state, 'appt', v_appt);
end;
$function$;
alter table temporu_team_private.appointment_mail_outbox add column if not exists provider_message_id text;
CREATE OR REPLACE FUNCTION public.appointment_mail_finish_v2(p_id uuid, p_state text, p_error text DEFAULT NULL::text, p_provider_message_id text DEFAULT NULL::text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
 if p_state not in ('sent','failed','unknown') then raise exception 'Estado no válido';end if;
 update temporu_team_private.appointment_mail_outbox set state=p_state,sent_at=case when p_state='sent' then now() else null end,last_error=left(p_error,120),provider_message_id=left(p_provider_message_id,240)
 where id=p_id and state='sending';
end $function$;
revoke all on function public.appointment_mail_finish_v2(uuid,text,text,text) from public,anon,authenticated;
grant execute on function public.appointment_mail_finish_v2(uuid,text,text,text) to service_role;
