-- Null inherits the branch timetable; non-null is the complete recurring week.
alter table public.staff add column if not exists weekly_hours jsonb;
create or replace function temporu_team_private.weekly_hours_valid(p_hours jsonb)
returns boolean language plpgsql immutable set search_path='' as $$
declare h jsonb; seen integer[]:=array[]::integer[]; d integer;
begin
 if p_hours is null then return true; end if;
 if jsonb_typeof(p_hours) is distinct from 'array' then return false; end if;
 if jsonb_array_length(p_hours)<>7 then return false; end if;
 for h in select value from jsonb_array_elements(p_hours) loop
  if jsonb_typeof(h) is distinct from 'object' or coalesce(h->>'dow','')!~'^[0-6]$' or jsonb_typeof(h->'closed') is distinct from 'boolean' then return false; end if;
  d:=(h->>'dow')::integer;
  if d=any(seen) then return false; end if; seen:=array_append(seen,d);
  if not (h->>'closed')::boolean and (coalesce(h->>'open','')!~'^([01][0-9]|2[0-3]):[0-5][0-9]$' or coalesce(h->>'close','')!~'^(([01][0-9]|2[0-3]):[0-5][0-9]|24:00)$' or h->>'open'>=h->>'close') then return false; end if;
 end loop;
 return true;
end $$;
alter table public.staff add constraint staff_weekly_hours_valid check (temporu_team_private.weekly_hours_valid(weekly_hours));
create or replace function temporu_team_private.weekly_hours_allow(p_hours jsonb,p_day date,p_start integer,p_end integer)
returns boolean language sql immutable set search_path='' as $$
 select p_hours is null or exists(select 1 from jsonb_array_elements(p_hours) h
 where (h->>'dow')::integer=extract(dow from p_day)::integer and not coalesce((h->>'closed')::boolean,false)
 and public.hhmm_min(h->>'open')<=p_start and p_end<=public.hhmm_min(h->>'close'))
$$;
-- Existing absence cases remain valid. Full-day vacations can last up to one year.
alter table temporu_team_private.absence_cases drop constraint absence_cases_reason_check;
alter table temporu_team_private.absence_cases add constraint absence_cases_reason_check check(reason in ('imprevisto','salud','otro','vacaciones','horario'));
alter table temporu_team_private.absence_cases drop constraint absence_cases_check;
alter table temporu_team_private.absence_cases add constraint absence_cases_check check(end_date>=start_date and end_date<=start_date+(case when reason='vacaciones' then 365 else 31 end) and (end_date>start_date or end_min>start_min));

CREATE OR REPLACE FUNCTION public.public_book(p_slug text, p_service_id uuid, p_staff_id text, p_date date, p_start text, p_name text, p_whatsapp text, p_email text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  b businesses%rowtype;
  v_today date := public.city_today();
  v_start int;
  v_dur int;
  v_price int;
  v_service_name text;
  v_staff uuid;
  v_staff_name text;
  v_name text;
  v_phone text;
  v_email text;
  v_client uuid;
  v_code text;
  v_row appointments%rowtype;
  v_pending int;
  attempt int;
begin
  v_name := regexp_replace(trim(coalesce(p_name, '')), '[[:cntrl:]]', '', 'g');
  if char_length(v_name) < 1 or char_length(v_name) > 80 then
    raise exception 'Escribe tu nombre para apartar la cita.';
  end if;
  v_phone := regexp_replace(coalesce(p_whatsapp, ''), '\D', '', 'g');
  if v_phone !~ '^[0-9]{10}$' then
    raise exception 'Revisa tu WhatsApp: son 10 dígitos.';
  end if;
  v_email := lower(regexp_replace(trim(coalesce(p_email, '')), '[[:cntrl:]]', '', 'g'));
  if v_email = '' then
    v_email := null;
  elsif char_length(v_email) > 320
    or v_email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' then
    raise exception 'Revisa tu correo: tiene que verse como nombre@correo.com.';
  end if;
  v_start := public.hhmm_min(p_start);
  if v_start is null then
    raise exception 'Ese horario acaba de ocuparse. Elige otro.';
  end if;
  if p_date is null or p_date < v_today or p_date > v_today + 13 then
    raise exception 'Ese día no está abierto para reservar en línea.';
  end if;

  select * into b from businesses where id=(select business_id from temporu_team_private.booking_aliases where slug=lower(trim(coalesce(p_slug,'')))) for update;
  if not found then
    raise exception 'No encontramos ese negocio.';
  end if;
  if public.booking_closed(b, v_today) then
    raise exception 'Este negocio no está tomando citas en este momento.';
  end if;

  select s.duration_min, s.price_mxn, s.name
  into v_dur, v_price, v_service_name
  from services s
  where s.id = p_service_id and s.business_id = b.id and s.active;
  if not found then
    raise exception 'Ese servicio ya no está disponible.';
  end if;

  perform pg_advisory_xact_lock(hashtext(b.id::text), hashtext(p_date::text));

  if public.slot_is_past(p_date, v_start) then
    raise exception 'Ese horario ya pasó.';
  end if;

  if p_staff_id is null or btrim(p_staff_id) = '' or p_staff_id = 'any' then
    select st.id into v_staff
    from staff st
    where st.business_id = b.id and st.active
      and public.slot_free(b.id, st.id, p_date, v_start, v_dur, null)
    order by st.created_at, st.id
    limit 1;
  else
    begin
      v_staff := p_staff_id::uuid;
    exception when invalid_text_representation then
      v_staff := null;
    end;
    if v_staff is null
      or not exists (
        select 1 from staff st
        where st.id = v_staff and st.business_id = b.id and st.active
      )
      or not public.slot_free(b.id, v_staff, p_date, v_start, v_dur, null) then
      v_staff := null;
    end if;
  end if;
  if v_staff is null then
    raise exception 'Ese horario acaba de ocuparse. Elige otro.';
  end if;
  select name into v_staff_name from staff where id = v_staff;

  select count(*) into v_pending
  from appointments a
  where a.business_id = b.id
    and a.whatsapp = v_phone
    and a.status = 'confirmada'
    and (a.date > v_today or (a.date = v_today and a.end_min > (
      extract(hour from timezone('America/Mexico_City', now()))::int * 60
      + extract(minute from timezone('America/Mexico_City', now()))::int
    )));
  if v_pending >= 3 then
    raise exception 'Este número ya tiene citas pendientes. Usa tu liga para cambiarlas.';
  end if;

  insert into clients (business_id, name, whatsapp)
  values (b.id, v_name, v_phone)
  on conflict (business_id, whatsapp) where whatsapp <> ''
  do update set name = excluded.name
  returning id into v_client;

  for attempt in 1..8 loop
    v_code := public.make_code();
    begin
      insert into appointments (
        business_id, code, client_id, client_name, whatsapp, client_email,
        staff_id, staff_name, service_id, service_name, date, start_min, end_min,
        duration_min, price_mxn, status, source, notes
      ) values (
        b.id, v_code, v_client, v_name, v_phone, v_email, v_staff, coalesce(v_staff_name, ''),
        p_service_id, v_service_name, p_date, v_start, v_start + v_dur, v_dur, v_price,
        'confirmada', 'linea', ''
      ) returning * into v_row;
      exit;
    exception
      when exclusion_violation then
        raise exception 'Ese horario acaba de ocuparse. Elige otro.';
      when unique_violation then
        if attempt = 8 then
          raise exception 'No se pudo apartar el horario. Intenta de nuevo.';
        end if;
    end;
  end loop;

  return public.appt_public(v_row);
end;
$function$;

CREATE OR REPLACE FUNCTION public.public_reschedule(p_code text, p_date date, p_start text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_row appointments%rowtype;
  b businesses%rowtype;
  v_today date := public.city_today();
  v_start int;
  v_bid uuid;
  v_first date;
  v_second date;
begin
  if coalesce(p_code, '') !~ '^([ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{12}|[0-9A-F]{32})$' then
    raise exception 'No hay una cita con ese código.';
  end if;
  select business_id into v_bid from appointments where code = p_code;
  if not found then raise exception 'No hay una cita con ese código.'; end if;
  select * into b from businesses where id=v_bid for update;
  select * into v_row from appointments where code = p_code and business_id=v_bid for update;
  if not found then raise exception 'No hay una cita con ese código.'; end if;
  if v_row.status = 'cancelada' then
    raise exception 'Esta cita ya está cancelada.';
  end if;
  if public.booking_closed(b, v_today) then
    raise exception 'Este negocio no está tomando citas en este momento.';
  end if;
  if not public.within_change_window(v_row.date, v_row.start_min, b.cancel_hours) then
    raise exception 'Ya no se puede cambiar en línea.';
  end if;
  v_start := public.hhmm_min(p_start);
  if v_start is null or p_date is null or p_date < v_today or p_date > v_today + 13 then
    raise exception 'Ese horario acaba de ocuparse. Elige otro.';
  end if;
  if public.slot_is_past(p_date, v_start) then
    raise exception 'Ese horario ya pasó.';
  end if;
  v_first := least(v_row.date, p_date);
  v_second := greatest(v_row.date, p_date);
  perform pg_advisory_xact_lock(hashtext(b.id::text), hashtext(v_first::text));
  if v_second <> v_first then
    perform pg_advisory_xact_lock(hashtext(b.id::text), hashtext(v_second::text));
  end if;
  if v_row.staff_id is null
    or not public.slot_free(b.id, v_row.staff_id, p_date, v_start, v_row.duration_min, v_row.id) then
    raise exception 'Ese horario acaba de ocuparse. Elige otro.';
  end if;
  update appointments
  set date = p_date,
      start_min = v_start,
      end_min = v_start + duration_min
  where id = v_row.id and code = p_code
  returning * into v_row;
  return public.appt_public(v_row);
exception
  when exclusion_violation then
    raise exception 'Ese horario acaba de ocuparse. Elige otro.';
end;
$function$;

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
        'weeklyHours', st.weekly_hours,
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
$function$;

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
  if not exists(select 1 from public.staff st where st.id=p_staff and st.business_id=p_business and st.active and temporu_team_private.weekly_hours_allow(st.weekly_hours,p_date,p_start,v_end)) then return false; end if;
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
    'services',coalesce((select jsonb_agg(jsonb_build_object('id',s.id,'name',s.name,'category',s.category,'duration_min',s.duration_min,'active',s.active,'weekly_hours',s.weekly_hours) order by s.name)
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

CREATE OR REPLACE FUNCTION temporu_team_private.exception_slot_free(p_business uuid, p_staff uuid, p_date date, p_start integer, p_dur integer, p_source text)
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
declare b public.businesses%rowtype; h jsonb; v_end integer; v_now integer; v_open integer; v_close integer;
begin
 if p_date is null or p_start is null or p_start not between 0 and 1439 or p_dur is null or p_dur not between 1 and 480 or p_staff is null then return false;end if;
 v_end:=p_start+p_dur;if v_end>1440 then return false;end if;
 v_now:=extract(hour from timezone('America/Mexico_City',now()))::int*60+extract(minute from timezone('America/Mexico_City',now()))::int;
 if p_source='sincita' then
  if p_date<>public.city_today() or p_start<>v_now then return false;end if;
 elsif p_source='local' then
  if p_start%15<>0 or public.slot_is_past(p_date,p_start) then return false;end if;
 else return false;end if;
 select * into b from public.businesses where id=p_business;
 if not found then return false;end if;
 select x into h from jsonb_array_elements(b.hours) x where (x->>'dow')::int=extract(dow from p_date)::int limit 1;
 v_open:=public.hhmm_min(h->>'open');v_close:=public.hhmm_min(h->>'close');
 -- Exception must truly be outside the commercial schedule; do not bypass grid rules inside it.
 if h is not null and not coalesce((h->>'closed')::boolean,false) and v_open is not null and v_close is not null and p_start>=v_open and v_end<=v_close then return false;end if;
 if not exists(select 1 from public.staff st where st.id=p_staff and st.business_id=p_business and st.active and temporu_team_private.weekly_hours_allow(st.weekly_hours,p_date,p_start,v_end)) then return false;end if;
 if exists(select 1 from public.blocks bl where bl.business_id=p_business and (bl.staff_id is null or bl.staff_id=p_staff) and
 ((bl.kind='dia' and bl.block_date=p_date) or ((bl.kind='comida' or (bl.kind='horas' and bl.block_date=p_date)) and bl.start_min<v_end and bl.end_min>p_start))) then return false;end if;
 if exists(select 1 from public.appointments a where a.business_id=p_business and a.staff_id=p_staff and a.date=p_date and a.status<>'cancelada' and a.start_min<v_end and a.end_min>p_start) then return false;end if;
 return true;
end $function$;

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
