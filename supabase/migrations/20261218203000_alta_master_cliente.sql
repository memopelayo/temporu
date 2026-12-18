-- Alta solo para cuentas master, con el negocio a nombre del cliente.
-- No inserta ningún correo: la lista de masters queda vacía a propósito.
-- Para activarla, cuando se sepa el correo exacto:
--   insert into public.platform_masters (email) values ('correo-en-minusculas');
-- No aplica sola. Hay que correr esta migración en el proyecto. No se corrió al prepararla.

create table public.platform_masters (
  email text primary key,
  created_at timestamptz not null default now(),
  constraint platform_masters_email_lower check (
    email = lower(email)
    and email ~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'
    and char_length(email) <= 320
  )
);

comment on table public.platform_masters is
  'Correos que pueden dar de alta un negocio. Vacía hasta que se inserte uno a mano. La app no la llena.';

create table public.alta_clientes (
  user_id uuid primary key references auth.users (id) on delete cascade,
  email text not null,
  master_id uuid not null references auth.users (id) on delete cascade,
  confirmed_at timestamptz,
  created_at timestamptz not null default now(),
  constraint alta_clientes_email_lower check (
    email = lower(email)
    and char_length(email) <= 320
  ),
  constraint alta_clientes_email_key unique (email)
);

comment on table public.alta_clientes is
  'Cuentas creadas en el alta. No guarda contraseñas: esas quedan solo en Auth, cifradas.';

create index alta_clientes_master_idx on public.alta_clientes (master_id);

alter table public.platform_masters enable row level security;
alter table public.alta_clientes enable row level security;
alter table public.platform_masters force row level security;
alter table public.alta_clientes force row level security;

revoke all on table public.platform_masters from public, anon, authenticated, service_role;
revoke all on table public.alta_clientes from public, anon, authenticated, service_role;
grant select, insert, update on table public.alta_clientes to service_role;

create or replace function public.is_platform_master()
returns boolean
language sql
stable
security definer
set search_path = public
as $alta$
  select exists (
    select 1
    from public.platform_masters m
    join auth.users u on lower(u.email) = m.email
    where u.id = auth.uid()
      and u.email_confirmed_at is not null
  );
$alta$;

comment on function public.is_platform_master() is
  'Verdadero solo si el correo confirmado de auth.uid() está en platform_masters. No lee user_metadata.';

revoke all on function public.is_platform_master() from public, anon, authenticated, service_role;
grant execute on function public.is_platform_master() to authenticated;

alter table public.businesses
  add column created_by uuid references auth.users (id) on delete set null;

comment on column public.businesses.created_by is
  'Cuenta master que hizo el alta. El dueño es el miembro con role owner, que es el cliente.';

create index businesses_created_by_idx on public.businesses (created_by);

create or replace function public.installer_created(bid uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $alta$
  select public.is_platform_master()
    and exists (
      select 1
      from public.businesses b
      where b.id = bid
        and b.created_by = auth.uid()
    );
$alta$;

revoke all on function public.installer_created(uuid) from public, anon, authenticated, service_role;
grant execute on function public.installer_created(uuid) to authenticated;

create or replace function public.installer_businesses()
returns table (
  id uuid,
  slug text,
  name text,
  giro_id text,
  plan text,
  plan_status text,
  updated_at timestamptz
)
language sql
stable
security definer
set search_path = public
as $alta$
  select b.id, b.slug, b.name, b.giro_id, b.plan, b.plan_status, b.updated_at
  from public.businesses b
  where public.is_member(b.id)
     or (
       public.is_platform_master()
       and b.created_by = auth.uid()
     )
  order by b.name;
$alta$;

revoke all on function public.installer_businesses() from public, anon, authenticated, service_role;
grant execute on function public.installer_businesses() to authenticated;

create or replace function public.create_business(p jsonb)
returns uuid
language plpgsql
security definer
set search_path = public
as $alta$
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
  if v_plan not in ('solo', 'barberia', 'pro') then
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
$alta$;

revoke all on function public.create_business(jsonb) from public, anon;
grant execute on function public.create_business(jsonb) to authenticated;

create or replace function public.set_business_logo(p_id uuid, p_path text)
returns void
language plpgsql
security definer
set search_path = public
as $alta$
begin
  if auth.uid() is null or not public.is_platform_master() then
    raise exception 'Solo la cuenta master puede guardar el logo en el alta.';
  end if;
  if p_path is null or p_path !~ ('^' || p_id::text || '/logo[.](jpg|png|webp)$') then
    raise exception 'El logo no es válido.';
  end if;
  update public.businesses
  set logo_path = p_path
  where id = p_id
    and created_by = auth.uid();
  if not found then
    raise exception 'No se pudo guardar el logo.';
  end if;
end;
$alta$;

revoke all on function public.set_business_logo(uuid, text) from public, anon, authenticated, service_role;
grant execute on function public.set_business_logo(uuid, text) to authenticated;

create or replace function public.installer_set_plan(p_id uuid, p_plan text, p_status text)
returns void
language plpgsql
security definer
set search_path = public
as $alta$
begin
  if auth.uid() is null then
    raise exception 'Entra con tu cuenta para guardar.';
  end if;
  if p_plan not in ('solo', 'barberia', 'pro') then
    raise exception 'Ese plan no existe.';
  end if;
  if p_status not in ('activo', 'consulta') then
    raise exception 'Revisa el estado del plan.';
  end if;
  if not (
    public.is_member(p_id)
    or (
      public.is_platform_master()
      and exists (
        select 1 from public.businesses b
        where b.id = p_id and b.created_by = auth.uid()
      )
    )
  ) then
    raise exception 'No se pudo guardar este negocio.';
  end if;
  update public.businesses
  set plan = p_plan, plan_status = p_status
  where id = p_id;
  if not found then
    raise exception 'No se pudo guardar este negocio.';
  end if;
end;
$alta$;

revoke all on function public.installer_set_plan(uuid, text, text) from public, anon, authenticated, service_role;
grant execute on function public.installer_set_plan(uuid, text, text) to authenticated;

create or replace function public.installer_remove_business(p_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $alta$
begin
  if auth.uid() is null then
    raise exception 'Entra con tu cuenta para guardar.';
  end if;
  if not (
    public.is_member(p_id)
    or (
      public.is_platform_master()
      and exists (
        select 1 from public.businesses b
        where b.id = p_id and b.created_by = auth.uid()
      )
    )
  ) then
    raise exception 'No se pudo quitar este negocio.';
  end if;
  delete from public.businesses where id = p_id;
  if not found then
    raise exception 'No se pudo quitar este negocio.';
  end if;
end;
$alta$;

revoke all on function public.installer_remove_business(uuid) from public, anon, authenticated, service_role;
grant execute on function public.installer_remove_business(uuid) to authenticated;

create policy logos_installer_insert on storage.objects
for insert to authenticated
with check (
  bucket_id = 'logos'
  and public.installer_created(((storage.foldername(name))[1])::uuid)
);

create policy logos_installer_update on storage.objects
for update to authenticated
using (
  bucket_id = 'logos'
  and public.installer_created(((storage.foldername(name))[1])::uuid)
)
with check (
  bucket_id = 'logos'
  and public.installer_created(((storage.foldername(name))[1])::uuid)
);

create policy logos_installer_delete on storage.objects
for delete to authenticated
using (
  bucket_id = 'logos'
  and public.installer_created(((storage.foldername(name))[1])::uuid)
);
