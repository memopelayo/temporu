-- REVIEW ONLY; standalone production hotfix, not the Pro schema. Do not run in QA or with db push.
do $guard$ begin
 if to_regnamespace('temporu_pro') is not null or exists(select 1 from public.businesses where plan='pro') then
  raise exception 'Pro ya tiene datos o esquema; revisar la transición antes de aplicar.';
 end if;
end $guard$;
-- Production pre-launch gate: keep Pro inaccessible until approved commercial migration.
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
  if v_plan='pro' then raise exception 'Usa la gestión comercial Pro'; end if;
  if v_plan not in ('solo', 'barberia') then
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


CREATE OR REPLACE FUNCTION public.create_business(p jsonb)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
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
  if v_plan='pro' then raise exception 'Usa la gestión comercial Pro'; end if;
  if v_plan not in ('solo', 'barberia') then
    raise exception 'Ese plan no existe.';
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

  insert into businesses (
    slug, name, giro_id, address, lat, lng, whatsapp, hours, cancel_hours,
    plan, plan_status, brand_color, example_loaded, created_by
  ) values (
    v_slug, v_name, v_giro, left(coalesce(p->>'address', ''), 200), v_lat, v_lng, v_wa, v_hours, v_cancel,
    v_plan, 'activo', nullif(left(coalesce(p->>'brandColor', ''), 20), ''),
    coalesce((p->>'exampleLoaded')::boolean, false),
    v_user
  ) returning id into bid;

  insert into business_members (business_id, user_id, role) values (bid, v_owner, 'owner');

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
    insert into services (business_id, name, category, duration_min, price_mxn, icon, note, active)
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
    if char_length(trim(coalesce(el.value->>'name', ''))) < 1 then
      continue;
    end if;
    insert into staff (business_id, name, role, color, active)
    values (
      bid,
      left(trim(el.value->>'name'), 80),
      left(coalesce(el.value->>'role', ''), 40),
      nullif(left(coalesce(el.value->>'color', ''), 20), ''),
      coalesce((el.value->>'active')::boolean, true)
    );
    n_staff := n_staff + 1;
  end loop;
  if n_staff < 1 then
    raise exception 'Anota al menos a una persona.';
  end if;

  return bid;
end;
$function$;

CREATE OR REPLACE FUNCTION public.installer_set_plan(p_id uuid, p_plan text, p_status text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_platform_master() THEN
    RAISE EXCEPTION 'Solo la cuenta master puede cambiar el plan.' USING ERRCODE='42501';
  END IF;
  IF p_plan='pro' THEN RAISE EXCEPTION 'Usa la gestión comercial Pro'; END IF;
  IF p_plan IS NULL OR p_plan NOT IN ('solo','barberia') THEN RAISE EXCEPTION 'Ese plan no existe.'; END IF;
  IF p_status IS NULL OR p_status NOT IN ('activo','consulta') THEN RAISE EXCEPTION 'Revisa el estado del plan.'; END IF;
  UPDATE public.businesses SET plan=p_plan,plan_status=p_status WHERE id=p_id AND created_by=auth.uid();
  IF NOT FOUND THEN RAISE EXCEPTION 'No se pudo guardar este negocio.' USING ERRCODE='42501'; END IF;
END $function$;

alter table public.businesses add constraint businesses_no_pro_until_launch check(plan <> 'pro') not valid;
alter table public.businesses validate constraint businesses_no_pro_until_launch;
