-- Bloque consolidado: códigos de 6, origen Messenger, un administrador en Team,
-- permisos iniciales de invitación y alta master. No se aplica sola.

-- Códigos nuevos de 6. Los de 12 siguen siendo válidos.
CREATE OR REPLACE FUNCTION public.make_code()
 RETURNS text
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
declare
  alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  hex text := replace(gen_random_uuid()::text, '-', '');
  out text := '';
  i int;
  n int;
begin
  for i in 0..5 loop
    n := ('x' || substr(hex, i * 2 + 1, 2))::bit(8)::int;
    out := out || substr(alphabet, 1 + (n % 32), 1);
  end loop;
  return out;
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
  if coalesce(p_code, '') !~ '^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{6}([ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{6})?$' then
    return null;
  end if;
  select * into v_row from appointments where code = p_code;
  if not found then
    return null;
  end if;
  return public.public_snapshot(v_row.business_id, p_code);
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
  if coalesce(p_code, '') !~ '^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{6}([ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{6})?$' then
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
  if coalesce(p_code, '') !~ '^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{6}([ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{6})?$' then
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

ALTER TABLE public.appointments DROP CONSTRAINT IF EXISTS appointments_booking_origin_check;
ALTER TABLE public.appointments
  ADD CONSTRAINT appointments_booking_origin_check
  CHECK (booking_origin = ANY (ARRAY['whatsapp'::text, 'instagram'::text, 'facebook'::text, 'messenger'::text, 'google'::text, 'unknown'::text]));

CREATE OR REPLACE FUNCTION public.public_book_attributed(p_slug text, p_service_id uuid, p_staff_id text, p_date date, p_start text, p_name text, p_whatsapp text, p_email text, p_origin text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare j jsonb; v_origin text;
begin
 v_origin:=case when p_origin in ('whatsapp','instagram','facebook','messenger','google') then p_origin else 'unknown' end;
 j:=public.public_book(p_slug,p_service_id,p_staff_id,p_date,p_start,p_name,p_whatsapp,p_email);
 if v_origin<>'unknown' then
   update public.appointments set booking_origin=v_origin
    where id=(j->>'id')::uuid and code=j->>'code' and source='linea' and booking_origin='unknown';
   if not found then raise exception 'No se pudo confirmar la reserva.'; end if;
 end if;
 return j;
end $function$;

ALTER TABLE temporu_team_private.invitations
  ADD COLUMN IF NOT EXISTS permissions jsonb NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE temporu_team_private.onboarding_admin_drafts
  ADD COLUMN IF NOT EXISTS permissions jsonb NOT NULL DEFAULT '[]'::jsonb;

CREATE OR REPLACE FUNCTION temporu_team_private.clean_invite_permissions(p jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 IMMUTABLE
 SET search_path TO ''
AS $function$
declare
  allowed text[] := array[
    'agenda.view','agenda.manage','availability.manage','clients.manage',
    'professionals.manage','professionals.disable','services.manage','prices.manage',
    'finance.income','finance.reports','business.profile','business.brand'
  ];
  item text;
  out jsonb := '[]'::jsonb;
begin
  if p is null or jsonb_typeof(p) <> 'array' then
    return '["agenda.view","agenda.manage","clients.manage"]'::jsonb;
  end if;
  for item in select jsonb_array_elements_text(p)
  loop
    if item = any(allowed) and not out @> to_jsonb(item) then
      out := out || to_jsonb(item);
    end if;
  end loop;
  if jsonb_array_length(out) = 0 then
    return '["agenda.view","agenda.manage","clients.manage"]'::jsonb;
  end if;
  return out;
end;
$function$;

CREATE OR REPLACE FUNCTION temporu_team_private.team_admin_slot_taken(p_bid uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  select exists(select 1 from public.business_members where business_id=p_bid and role='admin')
      or exists(select 1 from temporu_team_private.invitations where business_id=p_bid and status='pending' and expires_at>statement_timestamp());
$function$;

CREATE OR REPLACE FUNCTION temporu_team_private.create_invite(p_bid uuid, p_email text, p_name text, p_permissions jsonb DEFAULT '[]'::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare e text:=lower(btrim(p_email)); n text:=btrim(p_name); i temporu_team_private.invitations%rowtype; perms jsonb;
begin
 if not temporu_team_private.is_owner(p_bid) then raise exception 'Solo el dueño puede invitar.' using errcode='42501'; end if;
 perform 1 from public.businesses where id=p_bid for update;
 if not temporu_team_private.team_active(p_bid) then raise exception 'El plan no permite nuevas invitaciones.' using errcode='42501'; end if;
 if e is null or length(e)>254 or e !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' or n is null or length(n) not between 1 and 120 then raise exception 'Revisa nombre y correo.'; end if;
 if exists(select 1 from public.business_members m join auth.users u on u.id=m.user_id where m.business_id=p_bid and lower(btrim(u.email))=e) then
  raise exception 'Esa persona ya pertenece al negocio.' using errcode='42501';
 end if;
 update temporu_team_private.invitations set status='expired',resolved_at=clock_timestamp()
 where business_id=p_bid and email=e and status='pending' and expires_at<=statement_timestamp();
 select * into i from temporu_team_private.invitations where business_id=p_bid and email=e and status='pending';
 if found then
  return jsonb_build_object('id',i.id,'email',i.email,'name',i.display_name,'expires_at',i.expires_at,'status',i.status,'permissions',i.permissions);
 end if;
 if temporu_team_private.team_admin_slot_taken(p_bid) then
  raise exception 'Team admite un administrador. Revoca la invitación pendiente o quita al administrador actual.';
 end if;
 perms := temporu_team_private.clean_invite_permissions(p_permissions);
 insert into temporu_team_private.invitations(business_id,email,display_name,invited_by,permissions)
 values(p_bid,e,n,auth.uid(),perms) returning * into i;
 insert into temporu_team_private.audit_events(business_id,actor_id,target_id,event,details)
  values(p_bid,auth.uid(),i.id,'invitation.created',jsonb_build_object('expires_at',i.expires_at,'permissions',perms));
 return jsonb_build_object('id',i.id,'email',i.email,'name',i.display_name,'expires_at',i.expires_at,'status',i.status,'permissions',i.permissions);
end $function$;

DROP FUNCTION IF EXISTS public.team_create_invite(uuid, text, text);
DROP FUNCTION IF EXISTS temporu_team_private.create_invite(uuid, text, text);
CREATE OR REPLACE FUNCTION public.team_create_invite(p_bid uuid, p_email text, p_name text, p_permissions jsonb DEFAULT '[]'::jsonb)
 RETURNS jsonb
 LANGUAGE sql
 SET search_path TO ''
AS $function$ select temporu_team_private.create_invite(p_bid,p_email,p_name,p_permissions); $function$;
REVOKE ALL ON FUNCTION public.team_create_invite(uuid, text, text, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.team_create_invite(uuid, text, text, jsonb) TO authenticated;
GRANT EXECUTE ON FUNCTION temporu_team_private.create_invite(uuid, text, text, jsonb) TO authenticated;

CREATE OR REPLACE FUNCTION temporu_team_private.list_invites(p_bid uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
 if not temporu_team_private.is_owner(p_bid) then raise exception 'Solo el dueño puede ver invitaciones.' using errcode='42501'; end if;
 return coalesce((select jsonb_agg(jsonb_build_object('id',i.id,'email',i.email,'name',i.display_name,'created_at',i.created_at,
 'expires_at',i.expires_at,'status',case when i.status='pending' and i.expires_at<=statement_timestamp() then 'expired' else i.status end,'accepted_by',i.accepted_by,'resolved_at',i.resolved_at,'permissions',i.permissions) order by i.created_at desc)
 from temporu_team_private.invitations i where i.business_id=p_bid),'[]'::jsonb);
end $function$;

CREATE OR REPLACE FUNCTION temporu_team_private.accept_invite(p_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare i temporu_team_private.invitations%rowtype; bid uuid; e text:=temporu_team_private.verified_email(); perm text; sensitive boolean;
begin
 if e is null then raise exception 'Confirma tu correo antes de aceptar.' using errcode='42501'; end if;
 select business_id into bid from temporu_team_private.invitations where id=p_id and email=e;
 if not found then raise exception 'Invitación no disponible.' using errcode='42501'; end if;
 perform 1 from public.businesses where id=bid for update;
 select * into i from temporu_team_private.invitations where id=p_id and email=e for update;
 if not found or not temporu_team_private.team_active(bid) then raise exception 'Invitación no disponible.' using errcode='42501'; end if;
 if i.status='accepted' and i.accepted_by=auth.uid() and exists(select 1 from public.business_members where business_id=bid and user_id=auth.uid() and role='admin' and suspended_at is null) then
  return jsonb_build_object('business_id',bid,'role','admin');
 end if;
 if i.status<>'pending' or i.expires_at<=statement_timestamp() or not exists(select 1 from public.business_members where business_id=bid and user_id=i.invited_by and role='owner') then
  raise exception 'Invitación no disponible.' using errcode='42501';
 end if;
 insert into public.business_members(business_id,user_id,role) values(bid,auth.uid(),'admin') on conflict do nothing;
 if not found then raise exception 'Ya perteneces al negocio; consulta al dueño.' using errcode='42501'; end if;
 update temporu_team_private.invitations set status='accepted',accepted_by=auth.uid(),resolved_at=clock_timestamp() where id=p_id;
 for perm in select jsonb_array_elements_text(coalesce(i.permissions,'[]'::jsonb))
 loop
  select c.sensitive into sensitive from temporu_team_private.permission_catalog c where c.permission=perm;
  if found and sensitive is not true then
   insert into temporu_team_private.admin_permissions(business_id,user_id,permission,expires_at,granted_by)
   values(bid,auth.uid(),perm,null,i.invited_by)
   on conflict(business_id,user_id,permission) do nothing;
  end if;
 end loop;
 insert into temporu_team_private.audit_events(business_id,actor_id,target_id,event) values(bid,auth.uid(),p_id,'invitation.accepted');
 return jsonb_build_object('business_id',bid,'role','admin');
end $function$;

CREATE OR REPLACE FUNCTION temporu_team_private.create_business_onboarding(p jsonb)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_user uuid := auth.uid();
  v_owner uuid;
  bid uuid;
  v_name text;
  v_slug text;
  v_plan text;
  v_giro text;
  v_wa text;
  v_cancel int;
  v_lat double precision;
  v_lng double precision;
  v_hours jsonb;
  el record;
  n_staff int := 0;
  n_services int := 0;
  v_dur int;
  v_price int;
  v_staff_id uuid;
  n_owner int := 0;
  draft jsonb := p->'adminDraft';
  draft_email text;
  draft_name text;
  draft_perms jsonb;
begin
  if v_user is null then
    raise exception 'Entra con tu cuenta para crear el negocio.';
  end if;
  if not public.is_platform_master() then
    raise exception 'Solo la cuenta master puede dar de alta un negocio.';
  end if;
  begin
    v_owner := nullif(p->>'ownerId', '')::uuid;
  exception
    when invalid_text_representation then
      raise exception 'La cuenta del cliente no es válida.';
  end;
  if v_owner is null then
    raise exception 'Falta la cuenta del cliente.';
  end if;
  if v_owner = v_user then
    raise exception 'El negocio no puede quedar a nombre de la cuenta master.';
  end if;
  if not exists (
    select 1
    from public.alta_clientes c
    join auth.users u on u.id = c.user_id
    where c.user_id = v_owner
      and c.master_id = v_user
      and c.confirmed_at is not null
      and u.email_confirmed_at is not null
  ) then
    raise exception 'Confirma el correo del cliente antes de crear el negocio.';
  end if;

  v_name := trim(coalesce(p->>'name', ''));
  if char_length(v_name) < 1 or char_length(v_name) > 80 then
    raise exception 'Escribe el nombre del negocio.';
  end if;
  v_slug := lower(trim(coalesce(p->>'slug', '')));
  if v_slug !~ '^[a-z0-9]+(-[a-z0-9]+)*$' or char_length(v_slug) > 40 then
    raise exception 'La liga solo puede llevar letras, números y guiones.';
  end if;
  if public.slug_taken(v_slug, null) then
    raise exception 'Esa liga ya la usa otro negocio.';
  end if;
  v_giro := lower(trim(coalesce(p->>'giroId', '')));
  if v_giro !~ '^[a-z0-9_-]{1,40}$' then
    raise exception 'El giro no es válido.';
  end if;
  v_plan := coalesce(p->>'plan', 'solo');
  if v_plan not in ('solo', 'barberia', 'pro') then
    raise exception 'Ese plan no existe.';
  end if;
  if draft is not null and draft <> 'null'::jsonb then
    if jsonb_typeof(draft) <> 'object' or v_plan = 'solo' then raise exception 'El administrador adicional requiere Equipo o Pro.'; end if;
    draft_email := lower(btrim(draft->>'email'));
    draft_name := btrim(draft->>'name');
    draft_perms := temporu_team_private.clean_invite_permissions(draft->'permissions');
    if draft_email is null or length(draft_email)>254 or draft_email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' or draft_name is null or length(draft_name) not between 1 and 120 then raise exception 'Revisa nombre y correo.'; end if;
    if exists(select 1 from auth.users u where u.id=v_owner and lower(btrim(u.email))=draft_email) then raise exception 'El dueño ya tiene acceso.'; end if;
  end if;
  v_hours := p->'hours';
  if jsonb_typeof(v_hours) <> 'array' or jsonb_array_length(v_hours) <> 7 then
    raise exception 'Revisa el horario.';
  end if;
  if jsonb_typeof(p->'services') <> 'array' or jsonb_array_length(p->'services') < 1
    or jsonb_array_length(p->'services') > 40 then
    raise exception 'Deja al menos un servicio.';
  end if;
  if jsonb_typeof(p->'staff') <> 'array' or jsonb_array_length(p->'staff') < 1
    or jsonb_array_length(p->'staff') > 30 then
    raise exception 'Anota al menos a una persona.';
  end if;
  v_wa := regexp_replace(coalesce(p->>'whatsapp', ''), '[^0-9]', '', 'g');
  if v_wa <> '' and v_wa !~ '^[0-9]{10}$' then
    raise exception 'El WhatsApp del negocio lleva 10 dígitos.';
  end if;
  begin
    v_cancel := coalesce((p->>'cancelHours')::int, 2);
  exception when others then
    raise exception 'Revisa las horas para cambiar una cita.';
  end;
  if v_cancel < 0 or v_cancel > 72 then
    raise exception 'Revisa las horas para cambiar una cita.';
  end if;
  begin
    v_lat := case when p->>'lat' is null or p->>'lat' = '' then null else (p->>'lat')::double precision end;
    v_lng := case when p->>'lng' is null or p->>'lng' = '' then null else (p->>'lng')::double precision end;
  exception when others then
    raise exception 'Revisa el punto del mapa.';
  end;
  if (v_lat is null) <> (v_lng is null)
    or (v_lat is not null and (v_lat < -90 or v_lat > 90 or v_lng < -180 or v_lng > 180)) then
    raise exception 'Revisa el punto del mapa.';
  end if;

  insert into public.businesses (
    slug, name, giro_id, address, lat, lng, whatsapp, hours, cancel_hours,
    plan, plan_status, brand_color, example_loaded, created_by
  ) values (
    v_slug, v_name, v_giro, left(coalesce(p->>'address', ''), 200), v_lat, v_lng, v_wa, v_hours, v_cancel,
    v_plan, 'activo', nullif(left(coalesce(p->>'brandColor', ''), 20), ''),
    coalesce((p->>'exampleLoaded')::boolean, false),
    v_user
  ) returning id into bid;

  insert into public.business_members (business_id, user_id, role) values (bid, v_owner, 'owner');

  for el in select value from jsonb_array_elements(p->'services')
  loop
    if coalesce(el.value->>'durationMin', '') !~ '^[0-9]+$'
      or coalesce(el.value->>'price', '0') !~ '^[0-9]+$' then
      raise exception 'Revisa los precios.';
    end if;
    v_dur := (el.value->>'durationMin')::int;
    v_price := (el.value->>'price')::int;
    if v_dur <= 0 or v_dur > 480 or v_price < 0 then
      raise exception 'Revisa los precios.';
    end if;
    if char_length(trim(coalesce(el.value->>'name', ''))) < 1 then
      continue;
    end if;
    insert into public.services (business_id, name, category, duration_min, price_mxn, icon, note, active)
    values (
      bid,
      left(trim(el.value->>'name'), 80),
      left(coalesce(el.value->>'category', ''), 40),
      v_dur,
      v_price,
      nullif(left(coalesce(el.value->>'icon', ''), 40), ''),
      left(coalesce(el.value->>'note', ''), 400),
      coalesce((el.value->>'active')::boolean, true)
    );
    n_services := n_services + 1;
  end loop;
  if n_services < 1 then
    raise exception 'Deja al menos un servicio.';
  end if;

  for el in select value from jsonb_array_elements(p->'staff')
  loop
    if el.value ? 'ownerProfile' and jsonb_typeof(el.value->'ownerProfile') <> 'boolean' then raise exception 'Perfil de dueño inválido.'; end if;
    if el.value->'ownerProfile' = 'true'::jsonb and (char_length(trim(coalesce(el.value->>'name','')))<1 or coalesce((el.value->>'active')::boolean,true)=false) then raise exception 'El perfil del dueño debe tener nombre y estar activo.'; end if;
    if char_length(trim(coalesce(el.value->>'name', ''))) < 1 then
      continue;
    end if;
    insert into public.staff (business_id, name, role, color, active)
    values (
      bid,
      left(trim(el.value->>'name'), 80),
      left(coalesce(el.value->>'role', ''), 40),
      nullif(left(coalesce(el.value->>'color', ''), 20), ''),
      coalesce((el.value->>'active')::boolean, true)
    ) returning id into v_staff_id;
    if el.value->'ownerProfile' = 'true'::jsonb then
      n_owner := n_owner+1;
      if n_owner>1 then raise exception 'Solo un perfil profesional del dueño.'; end if;
      insert into temporu_team_private.owner_professional_links(business_id,staff_id,user_id) values(bid,v_staff_id,v_owner);
    end if;
    n_staff := n_staff + 1;
  end loop;
  if n_staff < 1 then
    raise exception 'Anota al menos a una persona.';
  end if;

  if (v_plan='solo' and n_staff>1) or (v_plan='barberia' and n_staff>4) then raise exception 'El plan no alcanza para el equipo.'; end if;
  if draft_email is not null then
    insert into temporu_team_private.onboarding_admin_drafts(business_id,email,display_name,permissions)
    values(bid,draft_email,draft_name,draft_perms);
  end if;
  return bid;
end;
$function$;

CREATE OR REPLACE FUNCTION temporu_team_private.onboarding_draft(p_bid uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
 if not temporu_team_private.is_owner(p_bid) then raise exception 'Solo el dueño puede ver esta propuesta.' using errcode='42501'; end if;
 return (select jsonb_build_object('name',display_name,'email',email,'permissions',permissions) from temporu_team_private.onboarding_admin_drafts where business_id=p_bid);
end $function$;

CREATE OR REPLACE FUNCTION temporu_team_private.resolve_onboarding_draft(p_bid uuid, p_confirm boolean)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare d temporu_team_private.onboarding_admin_drafts%rowtype; result jsonb;
begin
 if not temporu_team_private.is_owner(p_bid) then raise exception 'Solo el dueño puede confirmar esta propuesta.' using errcode='42501'; end if;
 if p_confirm is null then raise exception 'Confirma o descarta la propuesta.'; end if;
 perform 1 from public.businesses where id=p_bid for update;
 if not temporu_team_private.is_owner(p_bid) then raise exception 'Cambió tu acceso.' using errcode='42501'; end if;
 select * into d from temporu_team_private.onboarding_admin_drafts where business_id=p_bid for update;
 if not found then raise exception 'La propuesta ya no está pendiente.'; end if;
 if p_confirm then result:=temporu_team_private.create_invite(p_bid,d.email,d.display_name,d.permissions); end if;
 delete from temporu_team_private.onboarding_admin_drafts where business_id=p_bid;
 return coalesce(result,jsonb_build_object('status','discarded'));
end $function$;

CREATE OR REPLACE FUNCTION temporu_team_private.master_invite_admin(p_bid uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  d temporu_team_private.onboarding_admin_drafts%rowtype;
  owner_id uuid;
  i temporu_team_private.invitations%rowtype;
  perms jsonb;
begin
  if auth.uid() is null or not public.is_platform_master() then
    raise exception 'Solo la cuenta master puede enviar esta invitación.' using errcode='42501';
  end if;
  if not exists(select 1 from public.businesses where id=p_bid and created_by=auth.uid()) then
    raise exception 'Este negocio no lo diste de alta con esta cuenta.' using errcode='42501';
  end if;
  perform 1 from public.businesses where id=p_bid for update;
  select user_id into owner_id from public.business_members where business_id=p_bid and role='owner';
  if owner_id is null then raise exception 'El negocio no quedó a nombre del cliente.'; end if;
  select * into d from temporu_team_private.onboarding_admin_drafts where business_id=p_bid for update;
  if not found then raise exception 'No hay una invitación de administrador pendiente.'; end if;
  if temporu_team_private.team_admin_slot_taken(p_bid) then
    raise exception 'Team admite un administrador.';
  end if;
  perms := temporu_team_private.clean_invite_permissions(d.permissions);
  insert into temporu_team_private.invitations(business_id,email,display_name,invited_by,permissions)
  values(p_bid,d.email,d.display_name,owner_id,perms) returning * into i;
  delete from temporu_team_private.onboarding_admin_drafts where business_id=p_bid;
  insert into temporu_team_private.audit_events(business_id,actor_id,target_id,event,details)
   values(p_bid,auth.uid(),i.id,'invitation.created',jsonb_build_object('expires_at',i.expires_at,'permissions',perms,'from','alta'));
  return jsonb_build_object('id',i.id,'email',i.email,'name',i.display_name,'expires_at',i.expires_at,'status',i.status,'permissions',i.permissions,'business_id',p_bid);
end;
$function$;

REVOKE ALL ON FUNCTION temporu_team_private.master_invite_admin(uuid) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION temporu_team_private.master_invite_admin(uuid) TO authenticated;
CREATE OR REPLACE FUNCTION public.team_master_invite_admin(p_bid uuid)
 RETURNS jsonb
 LANGUAGE sql
 SET search_path TO ''
AS $function$ select temporu_team_private.master_invite_admin(p_bid); $function$;
REVOKE ALL ON FUNCTION public.team_master_invite_admin(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.team_master_invite_admin(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION temporu_team_private.invite_mail_payload(p_bid uuid, p_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare i temporu_team_private.invitations%rowtype; b public.businesses%rowtype; master boolean;
begin
  master := public.is_platform_master();
  if not master and not temporu_team_private.is_owner(p_bid) then
    raise exception 'No puedes enviar esta invitación.' using errcode='42501';
  end if;
  if master and not exists(select 1 from public.businesses where id=p_bid and created_by=auth.uid()) then
    raise exception 'Este negocio no lo diste de alta con esta cuenta.' using errcode='42501';
  end if;
  select * into i from temporu_team_private.invitations where id=p_id and business_id=p_bid;
  if not found or i.status <> 'pending' then raise exception 'Invitación no disponible.'; end if;
  select * into b from public.businesses where id=p_bid;
  return jsonb_build_object('id',i.id,'email',i.email,'name',i.display_name,'business_name',b.name,'slug',b.slug);
end;
$function$;
REVOKE ALL ON FUNCTION temporu_team_private.invite_mail_payload(uuid, uuid) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION temporu_team_private.invite_mail_payload(uuid, uuid) TO authenticated;
CREATE OR REPLACE FUNCTION public.team_invite_mail_payload(p_bid uuid, p_id uuid)
 RETURNS jsonb
 LANGUAGE sql
 SET search_path TO ''
AS $function$ select temporu_team_private.invite_mail_payload(p_bid, p_id); $function$;
REVOKE ALL ON FUNCTION public.team_invite_mail_payload(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.team_invite_mail_payload(uuid, uuid) TO authenticated;
