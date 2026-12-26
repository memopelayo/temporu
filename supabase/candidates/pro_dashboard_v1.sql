-- Pro reporting: read-only scoped aggregates. No customer identifiers or prices
-- are returned unless the corresponding permission is present.
create function public.pro_dashboard(p_brand uuid,p_from date,p_to date,p_local uuid default null,p_export boolean default false)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare
  v_today date := (statement_timestamp() at time zone 'America/Mexico_City')::date;
  v_now int := extract(hour from statement_timestamp() at time zone 'America/Mexico_City')::int*60+extract(minute from statement_timestamp() at time zone 'America/Mexico_City')::int;
  v_role text; v_permissions text[]; v_finance boolean; v_export boolean; result jsonb;
begin
  if auth.uid() is null or not temporu_pro.active_brand(p_brand) then raise exception 'Marca Pro no disponible' using errcode='42501'; end if;
  if p_from is null or p_to is null or not isfinite(p_from) or not isfinite(p_to) or p_to<p_from or p_to-p_from>365 or p_from<date '1901-01-01' or p_to>date '9998-12-31' then
    raise exception 'Elige un periodo de hasta 366 días' using errcode='22023';
  end if;
  select s.role_name,s.permissions into v_role,v_permissions from public.pro_scope() s
  where s.brand_id=p_brand and (p_local is null or s.local_id=p_local) limit 1;
  if v_role is null or not ('statistics'=any(v_permissions)) then raise exception 'No tienes permiso para consultar estadísticas' using errcode='42501'; end if;
  if v_role='local_admin' and p_local is null then raise exception 'Selecciona tu sucursal' using errcode='42501'; end if;
  v_finance := 'finance'=any(v_permissions);
  v_export := 'export'=any(v_permissions);
  if p_export and not v_export then raise exception 'No tienes permiso para exportar' using errcode='42501'; end if;

  with allowed as materialized (
    select l.business_id id,b.name,l.slot
    from temporu_pro.locations l join public.businesses b on b.id=l.business_id
    join public.pro_scope() s on s.brand_id=l.brand_id and s.local_id=l.business_id
    where l.brand_id=p_brand and (p_local is null or l.business_id=p_local)
      and 'statistics'=any(s.permissions)
      and exists(select 1 from public.business_members a join public.business_members z on z.user_id=a.user_id
        where a.business_id=p_brand and z.business_id=l.business_id and a.role='owner' and z.role='owner'
          and a.suspended_at is null and z.suspended_at is null)
  ), booked as materialized (
    select a.business_id,a.date,a.status,a.start_min,a.end_min,
      case when v_finance then a.price_mxn else null end as val,
      a.staff_id,a.staff_name,a.service_id,a.service_name
    from public.appointments a join allowed l on l.id=a.business_id
    where not a.example and ((a.date between p_from-(p_to-p_from+1) and p_to) or a.date=v_today)
  ), totals as (
    select l.id,l.name,l.slot,
      count(b.date) filter(where b.status='confirmada' and b.date between p_from and p_to) confirmed,
      count(b.date) filter(where b.status='cancelada' and b.date between p_from and p_to) cancelled,
      coalesce(sum(b.val) filter(where b.status='confirmada' and b.date between p_from and p_to),0) value,
      count(b.date) filter(where b.status='confirmada' and b.date between p_from-(p_to-p_from+1) and p_from-1) previous_count,
      coalesce(sum(b.val) filter(where b.status='confirmada' and b.date between p_from-(p_to-p_from+1) and p_from-1),0) previous_value,
      count(b.date) filter(where b.status='confirmada' and b.date=v_today) today_confirmed,
      count(b.date) filter(where b.status='confirmada' and b.date=v_today and b.end_min<=v_now) today_elapsed,
      count(b.date) filter(where b.status='confirmada' and b.date=v_today and b.end_min>v_now) today_upcoming,
      count(b.date) filter(where b.status='cancelada' and b.date=v_today) today_cancelled,
      (select count(*) from public.staff s where s.business_id=l.id and s.active) professionals,
      temporu_team_private.planned_occupancy(l.id,v_today-1,null)->'byDay'->0 as today_occupancy
    from allowed l left join booked b on b.business_id=l.id group by l.id,l.name,l.slot
  ), trend as (
    select business_id,date_trunc('month',date::timestamp)::date as period_month,count(*) confirmed,coalesce(sum(val),0) value
    from booked where status='confirmada' and date between p_from and p_to group by business_id,period_month
  ), dimensions as (
    select business_id,'staff' kind,coalesce(staff_id::text,'unknown') id,max(coalesce(staff_name,'Sin profesional')) label,count(*) confirmed,coalesce(sum(val),0) value
    from booked where status='confirmada' and date between p_from and p_to group by business_id,staff_id
    union all
    select business_id,'service',coalesce(service_id::text,'unknown'),max(coalesce(service_name,'Sin servicio')),count(*),coalesce(sum(val),0)
    from booked where status='confirmada' and date between p_from and p_to group by business_id,service_id
  )
  select jsonb_build_object('role',v_role,'finance',v_finance,'export',v_export,'from',p_from,'to',p_to,'today',v_today,
   'locations',coalesce((select jsonb_agg(to_jsonb(t)-'value'-'previous_value'||
      case when v_finance then jsonb_build_object('value',t.value,'previous_value',t.previous_value) else '{}'::jsonb end order by t.slot) from totals t),'[]'::jsonb),
   'trend',coalesce((select jsonb_agg(to_jsonb(t)-'value'||case when v_finance then jsonb_build_object('value',t.value) else '{}'::jsonb end order by t.period_month,t.business_id) from trend t),'[]'::jsonb),
   'breakdown',coalesce((select jsonb_agg(to_jsonb(d)-'value'||case when v_finance then jsonb_build_object('value',d.value) else '{}'::jsonb end order by d.business_id,d.kind,d.confirmed desc,d.id) from dimensions d),'[]'::jsonb))
   into result;
  return result;
end $$;
revoke all on function public.pro_dashboard(uuid,date,date,uuid,boolean) from public,anon,authenticated;
grant execute on function public.pro_dashboard(uuid,date,date,uuid,boolean) to authenticated;
