-- Public catalog prices are distinct from financial results. Only explicit catalog grants include price changes.
create or replace function temporu_pro.operation_keys(p_bid uuid) returns text[]
language sql stable security definer set search_path='' as $$
 select coalesce(array_agg(k.key order by k.key),'{}'::text[])
 from public.pro_scope() s cross join (values
 ('appointments','agenda.view'),('appointments','agenda.manage'),('appointments','clients.manage'),
 ('staff','professionals.manage'),('staff','professionals.disable'),('staff','availability.manage'),
 ('catalog','services.manage'),('catalog','prices.manage')) k(cap,key)
 where s.local_id=p_bid and s.role_name<>'owner' and k.cap=any(s.permissions)
$$;
-- Keep conventional Team permission semantics except for linked Pro branches whose brand is inactive.
create or replace function temporu_team_private.has_permission(p_bid uuid,p_permission text)
returns boolean language sql stable security definer set search_path='' as $$
 select (
   not exists(select 1 from temporu_pro.locations l join public.businesses b on b.id=l.brand_id
      where l.business_id=p_bid and (l.slot>1 or b.plan='pro') and not temporu_pro.active_brand(l.brand_id))
   and temporu_team_private.is_admin(p_bid) and (p_permission not in ('finance.income','finance.reports') or exists(select 1 from public.businesses b where b.id=p_bid and b.plan in ('barberia','pro'))) and exists(
   select 1 from temporu_team_private.admin_permissions p where p.business_id=p_bid and p.user_id=auth.uid()
   and p.permission=p_permission and (p.expires_at is null or p.expires_at>statement_timestamp()))
 ) or p_permission=any(temporu_pro.operation_keys(p_bid))
$$;
