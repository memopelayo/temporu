-- Pro block 8, QA candidate. Manual commercial lifecycle, no payment processor.
create table temporu_pro.commercial_events (
 id uuid primary key default gen_random_uuid(),
 brand_id uuid not null, -- audit survives tenant deletion
 actor_id uuid not null,
 action text not null check(action in ('approval','withdraw','activate','renew','capacity','suspend','resume')),
 details jsonb not null default '{}',
 created_at timestamptz not null default clock_timestamp()
);
create index pro_commercial_brand_time on temporu_pro.commercial_events(brand_id,created_at desc);
alter table temporu_pro.commercial_events enable row level security;
revoke all on temporu_pro.commercial_events from public,anon,authenticated;
create function temporu_pro.upgrade_snapshot(p_brand uuid) returns jsonb
language sql stable security definer set search_path='' as $$
 select jsonb_build_object(
 'admins',coalesce((select jsonb_agg(jsonb_build_object('id',m.user_id,'suspended',m.suspended_at) order by m.user_id)
 from public.business_members m where m.business_id=p_brand and m.role='admin'),'[]'::jsonb),
 'invites',coalesce((select jsonb_agg(i.id order by i.id) from temporu_team_private.invitations i where i.business_id=p_brand and i.status='pending'),'[]'::jsonb),
 'drafts',coalesce((select jsonb_agg(d.email order by d.email) from temporu_team_private.onboarding_admin_drafts d where d.business_id=p_brand),'[]'::jsonb))
$$;
create function temporu_pro.commercial_master(p_brand uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select auth.uid() is not null and public.is_platform_master()
 and exists(select 1 from public.businesses b where b.id=p_brand and b.created_by=auth.uid())
$$;
create function public.pro_commercial_preview(p_brand uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare b public.businesses%rowtype; snap jsonb; a temporu_pro.commercial_events%rowtype; own boolean;
begin
 own:=temporu_pro.is_owner(p_brand);
 if not own and not temporu_pro.commercial_master(p_brand) then raise exception 'Sin acceso' using errcode='42501'; end if;
 select * into strict b from public.businesses where id=p_brand;
 if exists(select 1 from temporu_pro.locations where business_id=p_brand and slot>1) then raise exception 'Gestiona el plan desde la marca principal'; end if;
 snap:=temporu_pro.upgrade_snapshot(p_brand);
 select * into a from temporu_pro.commercial_events where brand_id=p_brand and action in ('approval','withdraw','activate') order by created_at desc,id desc limit 1;
 return jsonb_build_object('plan',b.plan,'status',b.plan_status,'expires',b.plan_expires_at,
 'capacity',(select purchased_locations from temporu_pro.brands where id=p_brand),
 'locations',(select count(*) from temporu_pro.locations where brand_id=p_brand),
 'admin_count',jsonb_array_length(snap->'admins'),'invite_count',jsonb_array_length(snap->'invites'),'draft_count',jsonb_array_length(snap->'drafts'),
 'fingerprint',md5(snap::text),'approved',coalesce(a.action='approval' and a.created_at>clock_timestamp()-interval '7 days'
 and a.details->>'fingerprint'=md5(snap::text)
 and exists(select 1 from public.business_members where business_id=p_brand and user_id=a.actor_id and role='owner' and suspended_at is null),false),
 'admins',case when own then coalesce((select jsonb_agg(jsonb_build_object('email',u.email,'suspended',m.suspended_at is not null) order by u.email)
 from public.business_members m join auth.users u on u.id=m.user_id where m.business_id=p_brand and m.role='admin'),'[]'::jsonb) else '[]'::jsonb end);
end $$;
create function public.pro_commercial_approve(p_brand uuid,p_fingerprint text,p_accept boolean) returns void
language plpgsql security definer set search_path='' as $$
declare snap jsonb;
begin
 perform 1 from public.businesses where id=p_brand for update;
 if not temporu_pro.is_owner(p_brand) then raise exception 'Solo el dueño puede autorizar' using errcode='42501'; end if;
 if exists(select 1 from temporu_pro.locations where business_id=p_brand) then raise exception 'El negocio ya pertenece a Pro'; end if;
 if p_accept is null then raise exception 'Confirma la decisión'; end if;
 snap:=temporu_pro.upgrade_snapshot(p_brand);
 if p_accept and p_fingerprint is distinct from md5(snap::text) then raise exception 'Los accesos cambiaron. Revisa y vuelve a autorizar'; end if;
 insert into temporu_pro.commercial_events(brand_id,actor_id,action,details)
 values(p_brand,auth.uid(),case when p_accept then 'approval' else 'withdraw' end,jsonb_build_object('fingerprint',md5(snap::text)));
end $$;
create function public.pro_commercial_apply(p_brand uuid,p_action text,p_capacity smallint,p_expires date,p_reference text,p_request uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare b public.businesses%rowtype; v jsonb; prev temporu_pro.commercial_events%rowtype; payload jsonb; cap smallint;
begin
 if not temporu_pro.commercial_master(p_brand) then raise exception 'Solo la cuenta master que instaló el negocio' using errcode='42501'; end if;
 if p_request is null or p_reference is null or length(trim(p_reference)) not between 1 and 120 then raise exception 'Indica referencia administrativa y operación'; end if;
 select * into strict b from public.businesses where id=p_brand for update;
 if exists(select 1 from temporu_pro.locations where business_id=p_brand and slot>1) then raise exception 'Gestiona el plan desde la marca principal'; end if;
 payload:=jsonb_build_object('capacity',p_capacity,'expires',p_expires,'reference',trim(p_reference));
 select * into prev from temporu_pro.commercial_events where id=p_request;
 if found then
  if prev.brand_id=p_brand and prev.actor_id=auth.uid() and prev.action=p_action and prev.details->'request'=payload then return public.pro_commercial_preview(p_brand); end if;
  raise exception 'Identificador de operación ya utilizado';
 end if;
 select purchased_locations into cap from temporu_pro.brands where id=p_brand for update;
 if p_action='activate' then
  if cap is not null or p_capacity is null or p_capacity not between 2 and 5 or p_expires is null or p_expires<public.city_today()
  or (b.plan_expires_at is not null and p_expires<b.plan_expires_at) then raise exception 'Capacidad o vigencia inválida'; end if;
  perform 1 from public.business_members where business_id=p_brand for update;
  perform 1 from temporu_team_private.invitations where business_id=p_brand and status='pending' for update;
  perform 1 from temporu_team_private.onboarding_admin_drafts where business_id=p_brand for update;
  v:=public.pro_commercial_preview(p_brand);
  if not coalesce((v->>'approved')::boolean,false) then raise exception 'El dueño debe autorizar el cambio a Pro'; end if;
  if (select count(*) from public.business_members where business_id=p_brand and role='owner' and suspended_at is null)<>1
  or exists(select 1 from public.business_members where business_id=p_brand and role='staff') then raise exception 'Se requiere un único dueño activo y ningún acceso staff legacy'; end if;
  delete from temporu_team_private.admin_permissions p using public.business_members m where p.business_id=p_brand and m.business_id=p.business_id and m.user_id=p.user_id and m.role='admin';
  delete from public.business_members where business_id=p_brand and role='admin';
  update temporu_team_private.invitations set status='revoked',resolved_at=now() where business_id=p_brand and status='pending';
  delete from temporu_team_private.onboarding_admin_drafts where business_id=p_brand;
  update public.businesses set plan='pro',plan_status='activo',plan_expires_at=p_expires where id=p_brand;
  perform public.pro_activate(p_brand,p_capacity);
 elsif p_action='renew' then
  if cap is null or b.plan<>'pro' or p_capacity is distinct from cap or p_expires is null or p_expires<public.city_today()
  or (b.plan_expires_at is not null and p_expires<=b.plan_expires_at) then raise exception 'La renovación debe ampliar la fecha de vencimiento'; end if;
  update public.businesses set plan_status='activo',plan_expires_at=p_expires where id=p_brand;
 elsif p_action='capacity' then
  if cap is null or b.plan<>'pro' or p_capacity is null or p_capacity<=cap or p_expires is distinct from b.plan_expires_at or not temporu_pro.active_brand(p_brand) then raise exception 'Solo se amplía capacidad durante una vigencia activa'; end if;
  perform public.pro_set_capacity(p_brand,p_capacity);
 elsif p_action='suspend' then
  if cap is null or b.plan<>'pro' or p_capacity is distinct from cap or p_expires is distinct from b.plan_expires_at then raise exception 'Revisa el plan'; end if;
  update public.businesses set plan_status='consulta' where id=p_brand;
 elsif p_action='resume' then
  if cap is null or b.plan<>'pro' or b.plan_status<>'consulta' or p_capacity is distinct from cap or p_expires is distinct from b.plan_expires_at or b.plan_expires_at is null or b.plan_expires_at<public.city_today() then raise exception 'La vigencia debe seguir activa para reanudar'; end if;
  update public.businesses set plan_status='activo' where id=p_brand;
 else raise exception 'Operación no válida'; end if;
 insert into temporu_pro.commercial_events(id,brand_id,actor_id,action,details)
 values(p_request,p_brand,auth.uid(),p_action,jsonb_build_object('request',payload,'before',jsonb_build_object('plan',b.plan,'status',b.plan_status,'expires',b.plan_expires_at,'capacity',cap),'revoked_admin_count',v->'admin_count','revoked_invite_count',v->'invite_count'));
 return public.pro_commercial_preview(p_brand);
end $$;
create or replace function public.installer_set_plan(p_id uuid,p_plan text,p_status text) returns void
language plpgsql security definer set search_path='' as $$
declare current_plan text;
begin
 if auth.uid() is null or not public.is_platform_master() then raise exception 'Solo la cuenta master puede cambiar el plan.' using errcode='42501'; end if;
 select plan into current_plan from public.businesses where id=p_id and created_by=auth.uid() for update;
 if not found then raise exception 'No se pudo guardar este negocio.' using errcode='42501'; end if;
 if p_plan='pro' or current_plan='pro' or exists(select 1 from temporu_pro.locations where business_id=p_id) then raise exception 'Usa la gestión comercial Pro'; end if;
 if p_plan is null or p_plan not in ('solo','barberia') then raise exception 'Ese plan no existe.'; end if;
 if p_status is null or p_status not in ('activo','consulta') then raise exception 'Revisa el estado del plan.'; end if;
 update public.businesses set plan=p_plan,plan_status=p_status where id=p_id;
end $$;
revoke all on function temporu_pro.upgrade_snapshot(uuid),temporu_pro.commercial_master(uuid),public.pro_commercial_preview(uuid),public.pro_commercial_approve(uuid,text,boolean),public.pro_commercial_apply(uuid,text,smallint,date,text,uuid) from public,anon,authenticated;
grant execute on function public.pro_commercial_preview(uuid),public.pro_commercial_approve(uuid,text,boolean),public.pro_commercial_apply(uuid,text,smallint,date,text,uuid) to authenticated;

-- Lock root for legacy invite and draft additions; refuse new legacy pending access in Pro.
create function temporu_pro.guard_legacy_pending() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if tg_table_name='invitations' then
  if new.status<>'pending' then return new; end if;
 end if;
 perform 1 from public.businesses where id=new.business_id for update;
 if exists(select 1 from temporu_pro.locations where business_id=new.business_id) then
  raise exception 'Usa las invitaciones Pro' using errcode='42501';
 end if;
 return new;
end $$;
create trigger pro_team_invite_guard before insert or update of business_id,status on temporu_team_private.invitations for each row execute function temporu_pro.guard_legacy_pending();
create trigger pro_team_draft_guard before insert or update on temporu_team_private.onboarding_admin_drafts for each row execute function temporu_pro.guard_legacy_pending();
revoke all on function temporu_pro.guard_legacy_pending() from public,anon,authenticated;
-- Legacy create keeps all previous logic; Pro starts as Solo/Team and is activated commercially.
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
  if draft_email is not null then insert into temporu_team_private.onboarding_admin_drafts(business_id,email,display_name) values(bid,draft_email,draft_name); end if;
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
