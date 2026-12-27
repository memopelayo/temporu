-- Review-only companion to Grok migration 20261227053000. Standalone QA candidate.
-- Restores explicit Pro commercial gate while preserving Grok's Team permissions and draft changes.
-- DO NOT apply independently to production. Review with all candidates and run QA rollbacks.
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

-- Explicitly remove default PUBLIC EXECUTE left by new Grok helper signatures.
-- The public Team wrapper needs authenticated execution for create_invite, and its inner helpers run as owner.
revoke all on function temporu_team_private.create_invite(uuid,text,text,jsonb) from public,anon;
grant execute on function temporu_team_private.create_invite(uuid,text,text,jsonb) to authenticated;
revoke all on function temporu_team_private.clean_invite_permissions(jsonb),temporu_team_private.team_admin_slot_taken(uuid) from public,anon,authenticated;

-- Close acceptance races for old pending invitations and require an active inviting owner.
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
 if i.status<>'pending' or i.expires_at<=statement_timestamp() or not exists(select 1 from public.business_members where business_id=bid and user_id=i.invited_by and role='owner' and suspended_at is null) then
  raise exception 'Invitación no disponible.' using errcode='42501';
 end if;
 if exists(select 1 from public.business_members where business_id=bid and role='admin') then
  raise exception 'Team admite un administrador.' using errcode='42501';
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
