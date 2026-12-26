-- Pro V1: each location reuses an existing businesses tenant and its booking data.
create schema temporu_pro;
revoke all on schema temporu_pro from public, anon, authenticated;
create table temporu_pro.brands (
  id uuid primary key references public.businesses(id),
  purchased_locations smallint not null default 2 check (purchased_locations between 2 and 5)
);
create table temporu_pro.locations (
  business_id uuid primary key references public.businesses(id),
  brand_id uuid not null references temporu_pro.brands(id),
  slot smallint not null check (slot between 1 and 5),
  unique (brand_id, slot), unique (brand_id,business_id),
  check ((slot=1) = (business_id=brand_id))
);
create table temporu_pro.assignments (
  brand_id uuid not null references temporu_pro.brands(id),
  user_id uuid not null references auth.users(id) on delete cascade,
  local_id uuid,
  seat smallint not null,
  permissions text[] not null default '{}',
  primary key (brand_id,user_id),
  foreign key (brand_id,local_id) references temporu_pro.locations(brand_id,business_id),
  check ((local_id is null and seat=1) or (local_id is not null and seat between 1 and 2)),
  check (array_position(permissions,null) is null and permissions <@ array['appointments','staff','catalog','statistics','finance','export']::text[])
);
create unique index pro_general_seat on temporu_pro.assignments(brand_id) where local_id is null;
create unique index pro_local_seat on temporu_pro.assignments(local_id,seat) where local_id is not null;
alter table temporu_pro.brands enable row level security;
alter table temporu_pro.locations enable row level security;
alter table temporu_pro.assignments enable row level security;
revoke all on all tables in schema temporu_pro from public, anon, authenticated;

-- Trusted installer links locations only after commercial activation and ownership checks.
create function temporu_pro.link_location(p_brand uuid,p_local uuid,p_slot smallint)
returns void language plpgsql set search_path='' as $$
declare cap smallint;
begin
  select purchased_locations into strict cap from temporu_pro.brands where id=p_brand for update;
  if p_slot>cap or not exists (
    select 1 from public.business_members a join public.business_members b on b.user_id=a.user_id
    where a.business_id=p_brand and b.business_id=p_local and a.role='owner' and b.role='owner'
    and a.suspended_at is null and b.suspended_at is null
  ) then raise exception 'Sucursal fuera del alcance contratado o sin dueño común'; end if;
  insert into temporu_pro.locations values(p_local,p_brand,p_slot);
end $$;
create function temporu_pro.is_owner(p_brand uuid) returns boolean
language sql stable security definer set search_path='' as $$
  select exists(select 1 from public.business_members
    where business_id=p_brand and user_id=auth.uid() and role='owner' and suspended_at is null)
$$;
-- local_id NULL means general manager. NULL permissions revoke the grant.
create function public.pro_set_access(p_brand uuid,p_user uuid,p_local uuid,p_seat smallint,p_permissions text[])
returns void language plpgsql security definer set search_path='' as $$
begin
  if not temporu_pro.is_owner(p_brand) then raise exception 'Solo el dueño puede asignar permisos'; end if;
  perform 1 from temporu_pro.brands where id=p_brand for update;
  if not found then raise exception 'Marca Pro inactiva'; end if;
  if p_permissions is null then
    delete from temporu_pro.assignments where brand_id=p_brand and user_id=p_user;
    return;
  end if;
  if 'finance'=any(p_permissions) and coalesce(auth.jwt()->>'aal','') <> 'aal2' then
    raise exception 'Verificación adicional requerida'; end if;
  if exists(select 1 from public.business_members m join temporu_pro.locations l on l.business_id=m.business_id
    where l.brand_id=p_brand and m.user_id=p_user) then
    raise exception 'Revisa el acceso existente antes de delegar Pro'; end if;
  insert into temporu_pro.assignments(brand_id,user_id,local_id,seat,permissions)
  values(p_brand,p_user,p_local,p_seat,p_permissions)
  on conflict (brand_id,user_id) do update set local_id=excluded.local_id,seat=excluded.seat,permissions=excluded.permissions;
end $$;

-- Returns only allowed locations for the signed-in account. Future RPCs must
-- enforce the matching permission on the server before reading or writing data.
create function public.pro_scope() returns table(brand_id uuid,local_id uuid,role_name text,permissions text[])
language sql stable security definer set search_path='' as $$
  select l.brand_id,l.business_id,'owner'::text,array['appointments','staff','catalog','statistics','finance','export']::text[]
  from temporu_pro.locations l where temporu_pro.is_owner(l.brand_id)
  union all
  select l.brand_id,l.business_id,case when a.local_id is null then 'general_manager' else 'local_admin' end,a.permissions
  from temporu_pro.assignments a join temporu_pro.locations l on l.brand_id=a.brand_id
    and (a.local_id is null or a.local_id=l.business_id)
  where a.user_id=auth.uid() and not temporu_pro.is_owner(l.brand_id)
$$;
revoke all on all functions in schema temporu_pro from public,anon,authenticated;
revoke all on function public.pro_scope(), public.pro_set_access(uuid,uuid,uuid,smallint,text[]) from public,anon,authenticated;
grant execute on function public.pro_scope(), public.pro_set_access(uuid,uuid,uuid,smallint,text[]) to authenticated;
