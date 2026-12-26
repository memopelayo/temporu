-- Existing Team administrators must be explicitly transitioned before commercial activation.
create or replace function public.pro_activate(p_brand uuid,p_purchased smallint default 2) returns void
language plpgsql security definer set search_path='' as $$
begin
 if not exists(select 1 from public.businesses where id=p_brand and plan='pro' and plan_status='activo'
 and (plan_expires_at is null or plan_expires_at>=public.city_today())) then raise exception 'Plan Pro no activo'; end if;
 perform 1 from public.businesses where id=p_brand for update;
 if not exists(select 1 from public.business_members where business_id=p_brand and role='owner' and suspended_at is null) then raise exception 'Falta dueño'; end if;
 if exists(select 1 from public.business_members where business_id=p_brand and role='admin') then raise exception 'Migra los administradores Team antes de activar Pro'; end if;
 insert into temporu_pro.brands(id,purchased_locations) values(p_brand,p_purchased) on conflict(id) do nothing;
 insert into temporu_pro.locations(business_id,brand_id,slot) values(p_brand,p_brand,1) on conflict(business_id) do nothing;
 if not exists(select 1 from temporu_pro.locations where business_id=p_brand and brand_id=p_brand and slot=1) then raise exception 'El negocio ya pertenece a otra marca'; end if;
end $$;
create function temporu_pro.guard_legacy_admin() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if new.role='admin' then
  perform 1 from public.businesses where id=new.business_id for update;
  if exists(select 1 from temporu_pro.locations l join public.businesses b on b.id=l.brand_id
    where l.business_id=new.business_id and (l.slot>1 or b.plan='pro')) then
   raise exception 'Usa los permisos Pro para asignar administradores';
  end if;
 end if;
 return new;
end $$;
create trigger pro_legacy_admin_guard before insert or update of role,business_id,user_id on public.business_members for each row execute function temporu_pro.guard_legacy_admin();
revoke all on function temporu_pro.guard_legacy_admin() from public,anon,authenticated;
