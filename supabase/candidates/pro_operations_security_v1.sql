-- Pro block 5: scoped Team operations, grants and commercial lifecycle. Apply after blocks 1/3/4.
alter table temporu_pro.assignments add column granted_by uuid references auth.users(id) on delete cascade;
-- Previous un-attributed grants fail closed and require owner re-authorization.
create or replace function temporu_pro.active_brand(p_brand uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select exists(select 1 from temporu_pro.brands p join public.businesses b on b.id=p.id
 where p.id=p_brand and b.plan='pro' and b.plan_status='activo'
 and (b.plan_expires_at is null or b.plan_expires_at>=public.city_today()))
$$;
create or replace function public.pro_scope() returns table(brand_id uuid,local_id uuid,role_name text,permissions text[])
language sql stable security definer set search_path='' as $$
 select l.brand_id,l.business_id,'owner'::text,array['appointments','staff','catalog','statistics','finance','export']::text[]
 from temporu_pro.locations l where temporu_pro.active_brand(l.brand_id) and temporu_pro.is_owner(l.brand_id)
 and exists(select 1 from public.business_members m where m.business_id=l.business_id and m.user_id=auth.uid() and m.role='owner' and m.suspended_at is null)
 union all
 select l.brand_id,l.business_id,case when a.local_id is null then 'general_manager' else 'local_admin' end,a.permissions
 from temporu_pro.assignments a join temporu_pro.locations l on l.brand_id=a.brand_id
 and (a.local_id is null or a.local_id=l.business_id)
 where a.user_id=auth.uid() and temporu_pro.active_brand(l.brand_id) and not temporu_pro.is_owner(l.brand_id)
 and exists(select 1 from public.business_members m where m.business_id=l.brand_id and m.user_id=a.granted_by and m.role='owner' and m.suspended_at is null)
 and exists(select 1 from public.business_members m where m.business_id=l.business_id and m.user_id=a.granted_by and m.role='owner' and m.suspended_at is null)
 and not exists(select 1 from public.business_members m join temporu_pro.locations x on x.business_id=m.business_id where x.brand_id=a.brand_id and m.user_id=a.user_id)
$$;
create or replace function public.pro_set_access(p_brand uuid,p_user uuid,p_local uuid,p_seat smallint,p_permissions text[])
returns void language plpgsql security definer set search_path='' as $$
begin
 if not temporu_pro.is_owner(p_brand) then raise exception 'Solo el dueño puede asignar permisos' using errcode='42501'; end if;
 perform 1 from temporu_pro.brands where id=p_brand for update;
 if not found then raise exception 'Marca Pro inexistente'; end if;
 if p_permissions is null then
   delete from temporu_pro.assignments where brand_id=p_brand and user_id=p_user;
   return;
 end if;
 if not temporu_pro.active_brand(p_brand) then raise exception 'Marca Pro inactiva' using errcode='42501'; end if;
 if 'finance'=any(p_permissions) and coalesce(auth.jwt()->>'aal','') <> 'aal2' then
   raise exception 'Verificación adicional requerida' using errcode='42501'; end if;
 if p_user=auth.uid() or exists(select 1 from public.business_members m join temporu_pro.locations l on l.business_id=m.business_id
   where l.brand_id=p_brand and m.user_id=p_user) then raise exception 'Revisa el acceso existente antes de delegar Pro'; end if;
 insert into temporu_pro.assignments(brand_id,user_id,local_id,seat,permissions,granted_by)
 values(p_brand,p_user,p_local,p_seat,p_permissions,auth.uid())
 on conflict (brand_id,user_id) do update set local_id=excluded.local_id,seat=excluded.seat,permissions=excluded.permissions,granted_by=excluded.granted_by;
end $$;
create function public.pro_access_by_email(p_brand uuid,p_email text,p_local uuid,p_seat smallint,p_permissions text[])
returns void language plpgsql security definer set search_path='' as $$
declare u uuid;
begin
 if not temporu_pro.is_owner(p_brand) then raise exception 'Sin acceso' using errcode='42501'; end if;
 if p_permissions is null then raise exception 'Revoca por identificador de asignación'; end if;
 select id into u from auth.users where lower(email)=lower(trim(p_email)) and email_confirmed_at is not null and deleted_at is null;
 if u is null then raise exception 'Se requiere una cuenta existente con correo confirmado'; end if;
 perform public.pro_set_access(p_brand,u,p_local,p_seat,p_permissions);
end $$;
create function public.pro_list_access(p_brand uuid) returns table(user_id uuid,email text,local_id uuid,seat smallint,permissions text[])
language sql stable security definer set search_path='' as $$
 select a.user_id,u.email::text,a.local_id,a.seat,a.permissions from temporu_pro.assignments a join auth.users u on u.id=a.user_id
 where a.brand_id=p_brand and temporu_pro.is_owner(p_brand) order by a.local_id nulls first,a.seat
$$;
create function public.pro_my_locations() returns table(brand_id uuid,local_id uuid,brand_name text,local_name text,slug text,role_name text,permissions text[])
language sql stable security definer set search_path='' as $$
 select s.brand_id,s.local_id,r.name,b.name,b.slug,s.role_name,s.permissions
 from public.pro_scope() s join public.businesses r on r.id=s.brand_id join public.businesses b on b.id=s.local_id order by r.name,b.name
$$;
-- Map only explicit operational capabilities. Finance reports stay in Pro dashboard;
-- price editing is deliberately not implied by catalog permission.
create function temporu_pro.operation_keys(p_bid uuid) returns text[]
language sql stable security definer set search_path='' as $$
 select coalesce(array_agg(k.key order by k.key),'{}'::text[])
 from public.pro_scope() s cross join (values
 ('appointments','agenda.view'),('appointments','agenda.manage'),('appointments','clients.manage'),
 ('staff','professionals.manage'),('staff','professionals.disable'),('staff','availability.manage'),
 ('catalog','services.manage')) k(cap,key)
 where s.local_id=p_bid and s.role_name<>'owner' and k.cap=any(s.permissions)
$$;
create or replace function temporu_team_private.has_permission(p_bid uuid,p_permission text)
returns boolean language sql stable security definer set search_path='' as $$
 select (
   temporu_team_private.is_admin(p_bid) and (p_permission not in ('finance.income','finance.reports') or exists(select 1 from public.businesses b where b.id=p_bid and b.plan in ('barberia','pro'))) and exists(
   select 1 from temporu_team_private.admin_permissions p where p.business_id=p_bid and p.user_id=auth.uid()
   and p.permission=p_permission and (p.expires_at is null or p.expires_at>statement_timestamp()))
 ) or p_permission=any(temporu_pro.operation_keys(p_bid))
$$;
create function public.pro_operation_permissions(p_local uuid) returns jsonb
language sql stable security definer set search_path='' as $$
 select jsonb_build_object('suspended',false,'permissions',coalesce(jsonb_agg(jsonb_build_object('key',k,'enabled',true,'effective',true,'expires_at',null)),'[]'::jsonb))
 from unnest(temporu_pro.operation_keys(p_local)) k
$$;
-- Lock ownership transfers for linked businesses until a controlled transfer exists.
create function temporu_pro.guard_owner_transfer() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if tg_op<>'INSERT' then
  if old.role='owner' and exists(select 1 from temporu_pro.locations where business_id=old.business_id) then
   if tg_op='DELETE' then raise exception 'Transferencia Pro requiere procedimiento controlado'; end if;
   if new.role is distinct from old.role or new.user_id is distinct from old.user_id or new.business_id is distinct from old.business_id or new.suspended_at is distinct from old.suspended_at then
    raise exception 'Transferencia Pro requiere procedimiento controlado';
   end if;
  end if;
 end if;
 if tg_op<>'DELETE' then
  if new.role='owner' and exists(select 1 from temporu_pro.locations where business_id=new.business_id) then
   if tg_op='INSERT' then raise exception 'Transferencia Pro requiere procedimiento controlado'; end if;
   if old.role<>'owner' or old.business_id<>new.business_id then raise exception 'Transferencia Pro requiere procedimiento controlado'; end if;
  end if;
  return new;
 end if;
 return old;
end $$;
create trigger pro_owner_transfer_guard before insert or update or delete on public.business_members for each row execute function temporu_pro.guard_owner_transfer();
-- A child cannot independently extend its plan. Inactive brand means read-only child.
create function temporu_pro.inherit_plan() returns trigger
language plpgsql security definer set search_path='' as $$
declare parent public.businesses%rowtype;
begin
 select b.* into parent from temporu_pro.locations l join public.businesses b on b.id=l.brand_id where l.business_id=new.id and l.slot>1;
 if found then
  new.plan:='pro';
  new.plan_expires_at:=parent.plan_expires_at;
  new.plan_status:=case when parent.plan='pro' then parent.plan_status else 'consulta' end;
 end if;
 return new;
end $$;
create trigger pro_child_inherit_plan before update of plan,plan_status,plan_expires_at on public.businesses for each row execute function temporu_pro.inherit_plan();
create function temporu_pro.sync_plan() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if exists(select 1 from temporu_pro.brands where id=new.id)
 and (new.plan,new.plan_status,new.plan_expires_at) is distinct from (old.plan,old.plan_status,old.plan_expires_at) then
  update public.businesses b set plan='pro',plan_status=case when new.plan='pro' then new.plan_status else 'consulta' end,plan_expires_at=new.plan_expires_at
   from temporu_pro.locations l where l.brand_id=new.id and l.slot>1 and l.business_id=b.id;
 end if;
 return new;
end $$;
create trigger pro_root_sync_plan after update of plan,plan_status,plan_expires_at on public.businesses for each row execute function temporu_pro.sync_plan();
-- Capacity change is commercial-only, serialized, cannot orphan an existing location.
create function public.pro_set_capacity(p_brand uuid,p_capacity smallint) returns void
language plpgsql security definer set search_path='' as $$
begin
 perform 1 from temporu_pro.brands where id=p_brand for update;
 if not found or p_capacity is null or p_capacity not between 2 and 5 or exists(select 1 from temporu_pro.locations where brand_id=p_brand and slot>p_capacity) then raise exception 'Capacidad inválida'; end if;
 update temporu_pro.brands set purchased_locations=p_capacity where id=p_brand;
end $$;
revoke all on function temporu_pro.operation_keys(uuid),temporu_pro.guard_owner_transfer(),temporu_pro.inherit_plan(),temporu_pro.sync_plan() from public,anon,authenticated;
revoke all on function public.pro_access_by_email(uuid,text,uuid,smallint,text[]),public.pro_list_access(uuid),public.pro_my_locations(),public.pro_operation_permissions(uuid),public.pro_set_capacity(uuid,smallint) from public,anon,authenticated;
grant execute on function public.pro_access_by_email(uuid,text,uuid,smallint,text[]),public.pro_list_access(uuid),public.pro_my_locations(),public.pro_operation_permissions(uuid) to authenticated;
grant execute on function public.pro_set_capacity(uuid,smallint) to service_role;
