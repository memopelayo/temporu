-- REVIEW ONLY: apply after Grok's 20261227053000 migration and Pro foundations, in an isolated QA transaction first.
-- Keep appointments.code as the private management credential. New credentials are independent 128-bit random hex.
-- Existing 12-char links stay valid. A short reference is never authorization.
-- Fail closed before any changes if the database already has old short codes; agree reissue/recovery before applying.
do $guard$
begin
 if exists(select 1 from public.appointments where char_length(code)=6) then
  raise exception 'Hay citas con enlaces cortos existentes; resolver transición de ligas antes de migrar.';
 end if;
end $guard$;

create or replace function public.make_code() returns text
language sql volatile set search_path='' as $$
 select upper(encode(extensions.gen_random_bytes(16),'hex'))
$$;
revoke all on function public.make_code() from public,anon,authenticated;

create function temporu_team_private.make_appointment_reference() returns text
language sql volatile set search_path='' as $$
 select string_agg(substr('ABCDEFGHJKLMNPQRSTUVWXYZ23456789',1+get_byte(b,i)%32,1),'' order by i)
 from (select extensions.gen_random_bytes(6) b) r cross join generate_series(0,5) i
$$;
revoke all on function temporu_team_private.make_appointment_reference() from public,anon,authenticated;
-- Generated internally by the migration and the private trigger.

-- A volatile column default backfills in the table rewrite, without firing row UPDATE triggers or changing updated_at.
-- Any extremely unlikely per-business reference collision aborts the transaction; retry reviewed migration, never overwrite a reference.
alter table public.appointments add column reference_code text not null default temporu_team_private.make_appointment_reference();
alter table public.appointments add constraint appointments_reference_format check(reference_code ~ '^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{6}$');
create unique index appointments_reference_business_key on public.appointments(business_id,reference_code);
alter table public.appointments add constraint appointments_code_not_short check(char_length(code)<>6);

-- New reservations allocate a reference only when omitted; never silently replace explicit historical data.
-- The business row is already locked by public_book/save_agenda_atomic. Direct inserts acquire the same lock.
-- The unique index remains the final protection (including stricter transaction isolation).
create function temporu_team_private.assign_appointment_reference() returns trigger
language plpgsql security definer set search_path='' as $ref$
declare attempt integer; candidate text;
begin
 if new.reference_code is not null then return new; end if;
 perform 1 from public.businesses where id=new.business_id for update;
 for attempt in 1..16 loop
  candidate:=temporu_team_private.make_appointment_reference();
  if not exists(select 1 from public.appointments a where a.business_id=new.business_id and a.reference_code=candidate) then
   new.reference_code:=candidate;
   return new;
  end if;
 end loop;
 raise exception 'No se pudo generar la referencia de la cita; intenta nuevamente.' using errcode='40001';
end $ref$;
revoke all on function temporu_team_private.assign_appointment_reference() from public,anon,authenticated;
alter table public.appointments alter column reference_code drop default;
create trigger appointments_assign_reference before insert on public.appointments for each row execute function temporu_team_private.assign_appointment_reference();

create function temporu_team_private.keep_appointment_reference() returns trigger
language plpgsql set search_path='' as $ref$
begin
 if new.reference_code is distinct from old.reference_code then
  raise exception 'La referencia de la cita no se puede modificar.' using errcode='23514';
 end if;
 return new;
end $ref$;
revoke all on function temporu_team_private.keep_appointment_reference() from public,anon,authenticated;
create trigger appointments_keep_reference before update of reference_code on public.appointments for each row execute function temporu_team_private.keep_appointment_reference();


CREATE OR REPLACE FUNCTION public.appt_public(a appointments)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
  select jsonb_build_object(
    'id', a.id,
    'code', a.code,
    'referenceCode', a.reference_code,
    'clientName', a.client_name,
    'staffId', a.staff_id,
    'staffName', a.staff_name,
    'serviceId', a.service_id,
    'serviceName', a.service_name,
    'date', a.date,
    'start', public.min_hhmm(a.start_min),
    'end', public.min_hhmm(a.end_min),
    'durationMin', a.duration_min,
    'price', a.price_mxn,
    'status', a.status
  );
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
CREATE OR REPLACE FUNCTION public.public_appointment(p_code text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_row appointments%rowtype;
begin
  if coalesce(p_code, '') !~ '^([ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{12}|[0-9A-F]{32})$' then
    return null;
  end if;
  select * into v_row from appointments where code = p_code;
  if not found then
    return null;
  end if;
  return public.public_snapshot(v_row.business_id, p_code);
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
  if v_start is null or p_date is null or p_date < v_today or p_date > v_today + 6 then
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

CREATE OR REPLACE FUNCTION public.public_cancel(p_code text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_row appointments%rowtype;
  b businesses%rowtype;
  v_bid uuid;
  v_today date := public.city_today();
begin
  if coalesce(p_code, '') !~ '^([ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{12}|[0-9A-F]{32})$' then
    raise exception 'No hay una cita con ese código.';
  end if;
  select business_id into v_bid from appointments where code=p_code;
  if not found then raise exception 'No hay una cita con ese código.'; end if;
  select * into b from businesses where id=v_bid for update;
  select * into v_row from appointments where code=p_code and business_id=v_bid for update;
  if not found then raise exception 'No hay una cita con ese código.'; end if;
  if v_row.status = 'cancelada' then
    return public.appt_public(v_row);
  end if;
  if public.booking_closed(b, v_today) then
    raise exception 'Este negocio no está tomando citas en este momento.';
  end if;
  if not public.within_change_window(v_row.date, v_row.start_min, b.cancel_hours) then
    raise exception 'Ya no se puede cambiar en línea.';
  end if;
  update appointments
  set status = 'cancelada'
  where id = v_row.id and code = p_code
  returning * into v_row;
  return public.appt_public(v_row);
end;
$function$;

revoke all on function public.appt_public(public.appointments),public.public_snapshot(uuid,text) from public,anon,authenticated;
