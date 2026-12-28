-- Pro-only additive API. No changes to booking, auth, Solo or Team.
-- Existing pro_dashboard is the permission gate and authoritative location scope.
create or replace function public.pro_analytics(p_brand uuid,p_from date,p_to date,p_local uuid default null)
returns jsonb language plpgsql stable security definer set search_path to '' as $$
declare r jsonb; f boolean; result jsonb;
begin
  if auth.uid() is null then raise exception 'Acceso no autorizado' using errcode='42501'; end if;
  r:=public.pro_dashboard(p_brand,p_from,p_to,p_local,false);
  f:=coalesce((r->>'finance')::boolean,false);
  with allowed as materialized (
    select (x->>'id')::uuid id from jsonb_array_elements(r->'locations') x
  ), booked as materialized (
    select a.business_id,a.date,a.status,a.start_min,a.staff_id,a.staff_name,a.service_id,a.service_name,
           case when f then a.price_mxn else null end val
    from public.appointments a join allowed l on l.id=a.business_id
    where not a.example and a.date between p_from-(p_to-p_from+1) and p_to
      and a.status in ('confirmada','cancelada')
  ), daily as (
    select business_id,date,
      count(*) filter(where status='confirmada') confirmed,count(*) filter(where status='cancelada') cancelled,
      coalesce(sum(val) filter(where status='confirmada'),0) value,coalesce(sum(val) filter(where status='cancelada'),0) cancelled_value
    from booked where date between p_from and p_to group by business_id,date
  ), hourly as (
    select business_id,(start_min/60)::int hour_of_day,
      count(*) filter(where status='confirmada') confirmed,count(*) filter(where status='cancelada') cancelled,
      coalesce(sum(val) filter(where status='confirmada'),0) value
    from booked where date between p_from and p_to group by business_id,start_min/60
  ), pairs as (
    select business_id,coalesce(staff_id::text,'unknown') staff_id,max(coalesce(staff_name,'Sin profesional')) staff_label,
      coalesce(service_id::text,'unknown') service_id,max(coalesce(service_name,'Sin servicio')) service_label,
      count(*) filter(where status='confirmada' and date between p_from and p_to) confirmed,
      count(*) filter(where status='cancelada' and date between p_from and p_to) cancelled,
      count(*) filter(where status='confirmada' and date<p_from) previous_count,
      count(*) filter(where status='cancelada' and date<p_from) previous_cancelled,
      coalesce(sum(val) filter(where status='confirmada' and date between p_from and p_to),0) value,
      coalesce(sum(val) filter(where status='cancelada' and date between p_from and p_to),0) cancelled_value,
      coalesce(sum(val) filter(where status='confirmada' and date<p_from),0) previous_value
    from booked group by business_id,staff_id,service_id
  )
  select jsonb_build_object(
    'daily',coalesce((select jsonb_agg(case when f then to_jsonb(d) else to_jsonb(d)-'value'-'cancelled_value' end order by d.date,d.business_id) from daily d),'[]'::jsonb),
    'hourly',coalesce((select jsonb_agg(case when f then to_jsonb(h) else to_jsonb(h)-'value' end order by h.hour_of_day,h.business_id) from hourly h),'[]'::jsonb),
    'pairs',coalesce((select jsonb_agg(case when f then to_jsonb(p) else to_jsonb(p)-'value'-'cancelled_value'-'previous_value' end order by p.business_id,p.staff_id,p.service_id) from pairs p),'[]'::jsonb)
  ) into result;
  return r||jsonb_build_object('analysis',result);
end $$;
revoke all on function public.pro_analytics(uuid,date,date,uuid) from public,anon,authenticated;
grant execute on function public.pro_analytics(uuid,date,date,uuid) to authenticated;

-- Private state. Clients can only access it via the authorized RPCs below.
create table if not exists temporu_pro.alerts (
  id uuid primary key default gen_random_uuid(),
  brand_id uuid not null references public.businesses(id) on delete cascade,
  local_id uuid not null references public.businesses(id) on delete cascade,
  rule text not null check(rule in ('value_drop','demand_drop','cancel_rate','capacity')),
  period_key date not null,
  finance boolean not null default false,
  priority text not null check(priority in ('high','normal')),
  title text not null,
  detail text not null,
  status text not null default 'pending' check(status in ('pending','resolved','dismissed')),
  assigned_to uuid references auth.users(id) on delete set null,
  snoozed_until timestamptz,
  first_seen timestamptz not null default now(),
  last_seen timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(brand_id,local_id,rule,period_key)
);
alter table temporu_pro.alerts enable row level security;
revoke all on table temporu_pro.alerts from public,anon,authenticated;
create index if not exists pro_alerts_brand_seen_idx on temporu_pro.alerts(brand_id,last_seen desc);
create table if not exists temporu_pro.alert_events (
  id bigint generated always as identity primary key,
  alert_id uuid not null references temporu_pro.alerts(id) on delete cascade,
  actor uuid references auth.users(id) on delete set null,
  actor_role text not null,
  action text not null check(action in ('resolve','dismiss','reopen','snooze','assign','unassign')),
  happened_at timestamptz not null default now()
);
alter table temporu_pro.alert_events enable row level security;
revoke all on table temporu_pro.alert_events from public,anon,authenticated;
revoke all on sequence temporu_pro.alert_events_id_seq from public,anon,authenticated;
create index if not exists pro_alert_events_alert_idx on temporu_pro.alert_events(alert_id,happened_at desc);

-- Evaluate a small, deterministic set of rules when the alert center opens.
-- Rule thresholds and minimum sample sizes are explicit; one row per rule/location/period.
create or replace function public.pro_alert_list(p_brand uuid)
returns jsonb language plpgsql security definer set search_path to '' as $$
declare r jsonb; f boolean; d date:=(statement_timestamp() at time zone 'America/Mexico_City')::date;
  m date:=date_trunc('month',d::timestamp)::date; result jsonb;
begin
  if auth.uid() is null or not exists(select 1 from public.pro_scope() s where s.brand_id=p_brand and s.role_name in ('owner','general_manager') and 'statistics'=any(s.permissions)) then
    raise exception 'Sin acceso a alertas Pro' using errcode='42501';
  end if;
  r:=public.pro_dashboard(p_brand,m,d,null,false);
  f:=coalesce((r->>'finance')::boolean,false);
  with rows as (
    select (x->>'id')::uuid id,coalesce((x->>'confirmed')::numeric,0) c,
    coalesce((x->>'cancelled')::numeric,0) z,coalesce((x->>'previous_count')::numeric,0) pc,
    coalesce((x->>'value')::numeric,0) v,coalesce((x->>'previous_value')::numeric,0) pv,
    coalesce((x->'today_occupancy'->>'availableMinutes')::numeric,0) av,
    coalesce((x->'today_occupancy'->>'reservedMinutes')::numeric,0) rv
    from jsonb_array_elements(r->'locations') x
  ), candidates as (
    select id,'value_drop' rule,m period_key,true finance,'high' priority,'Caída del valor reservado' title,
      'Valor de citas confirmadas: '||round(100*(v-pv)/nullif(pv,0),1)||'% vs. periodo anterior equivalente.' detail
      from rows where f and pc>=10 and pv>0 and v<=pv*0.85
    union all
    select id,'demand_drop',m,false,'normal','Menor demanda de citas',
      'Citas confirmadas: '||round(100*(c-pc)/nullif(pc,0),1)||'% vs. periodo anterior equivalente.'
      from rows where pc>=10 and c<=pc*0.80
    union all
    select id,'cancel_rate',m,false,case when z/(nullif(c+z,0))>=0.20 then 'high' else 'normal' end,'Cancelaciones frecuentes',
      z||' canceladas de '||(c+z)||' citas ('||round(100*z/nullif(c+z,0),1)||'%) este mes.'
      from rows where c+z>=10 and z>=3 and z/nullif(c+z,0)>=0.10
    union all
    select id,'capacity',d,false,case when rv>=av then 'high' else 'normal' end,'Capacidad próxima al límite',
      'Ocupación prevista de hoy: '||round(100*rv/nullif(av,0),1)||'%. Revisa disponibilidad.'
      from rows where av>0 and rv/nullif(av,0)>=0.90
  )
  insert into temporu_pro.alerts(brand_id,local_id,rule,period_key,finance,priority,title,detail)
  select p_brand,id,rule,period_key,finance,priority,title,detail from candidates
  on conflict(brand_id,local_id,rule,period_key) do update set
    priority=excluded.priority,title=excluded.title,detail=excluded.detail,last_seen=statement_timestamp()
    where temporu_pro.alerts.detail is distinct from excluded.detail
       or (temporu_pro.alerts.last_seen at time zone 'America/Mexico_City')::date<>d;

  select coalesce(jsonb_agg(to_jsonb(x) order by x.priority='high' desc,x.last_seen desc),'[]'::jsonb)
  into result from (
    select a.id,a.local_id,b.name local_name,a.rule,a.period_key,a.finance,a.priority,a.title,a.detail,a.status,
      a.assigned_to is not null assigned,a.assigned_to=auth.uid() assigned_to_me,a.snoozed_until,a.first_seen,a.last_seen,
      (a.last_seen at time zone 'America/Mexico_City')::date=d is_current,
      coalesce((select jsonb_agg(jsonb_build_object('action',h.action,'actor_role',h.actor_role,'at',h.happened_at) order by h.happened_at desc)
        from (select e.action,e.actor_role,e.happened_at from temporu_pro.alert_events e where e.alert_id=a.id order by e.happened_at desc limit 15) h),'[]'::jsonb) history
    from temporu_pro.alerts a join public.businesses b on b.id=a.local_id
    where a.brand_id=p_brand and a.last_seen>=statement_timestamp()-interval '90 days'
      and exists(select 1 from public.pro_scope() s where s.brand_id=a.brand_id and s.local_id=a.local_id
        and s.role_name in ('owner','general_manager') and 'statistics'=any(s.permissions) and (not a.finance or 'finance'=any(s.permissions)))
    order by a.last_seen desc limit 200
  ) x;
  return result;
end $$;
revoke all on function public.pro_alert_list(uuid) from public,anon,authenticated;
grant execute on function public.pro_alert_list(uuid) to authenticated;

-- Count only persisted, visible pending alerts; computation happens at alert-center entry.
create or replace function public.pro_alert_count(p_brand uuid)
returns integer language sql stable security definer set search_path to '' as $$
 select count(*)::integer from temporu_pro.alerts a
 where a.brand_id=p_brand and a.status='pending' and (a.snoozed_until is null or a.snoozed_until<=statement_timestamp())
   and a.last_seen>=statement_timestamp()-interval '90 days'
   and ((a.last_seen at time zone 'America/Mexico_City')::date=(statement_timestamp() at time zone 'America/Mexico_City')::date or a.assigned_to is not null)
   and auth.uid() is not null and exists(select 1 from public.pro_scope() s where s.brand_id=a.brand_id and s.local_id=a.local_id
     and s.role_name in ('owner','general_manager') and 'statistics'=any(s.permissions) and (not a.finance or 'finance'=any(s.permissions)))
$$;
revoke all on function public.pro_alert_count(uuid) from public,anon,authenticated;
grant execute on function public.pro_alert_count(uuid) to authenticated;

create or replace function public.pro_alert_action(p_brand uuid,p_id uuid,p_action text,p_assignee uuid default null,p_days integer default 1)
returns jsonb language plpgsql security definer set search_path to '' as $$
declare a temporu_pro.alerts%rowtype; role_name text;
begin
  if auth.uid() is null then raise exception 'Sin acceso' using errcode='42501'; end if;
  select * into a from temporu_pro.alerts x where x.id=p_id and x.brand_id=p_brand for update;
  if not found then raise exception 'Alerta no disponible' using errcode='42501'; end if;
  select s.role_name into role_name from public.pro_scope() s where s.brand_id=a.brand_id and s.local_id=a.local_id
    and s.role_name in ('owner','general_manager') and 'statistics'=any(s.permissions) and (not a.finance or 'finance'=any(s.permissions)) limit 1;
  if role_name is null then raise exception 'Alerta no disponible' using errcode='42501'; end if;
  if p_action in ('assign','unassign') and role_name<>'owner' then raise exception 'Solo el dueño puede asignar alertas' using errcode='42501'; end if;
  if p_action='assign' and not exists(select 1 from temporu_pro.assignments g
    where g.brand_id=a.brand_id and g.user_id=p_assignee and g.local_id is null and 'statistics'=any(g.permissions)
       and (not a.finance or 'finance'=any(g.permissions))
       and exists(select 1 from public.business_members m where m.business_id=a.brand_id and m.user_id=g.granted_by and m.role='owner' and m.suspended_at is null)
       and exists(select 1 from public.business_members m where m.business_id=a.local_id and m.user_id=g.granted_by and m.role='owner' and m.suspended_at is null)
       and not exists(select 1 from public.business_members m join temporu_pro.locations l on l.business_id=m.business_id where l.brand_id=a.brand_id and m.user_id=g.user_id)
  ) then raise exception 'Gerente no autorizado para esta alerta' using errcode='42501'; end if;
  if p_action='snooze' and (p_days is null or p_days not in (1,3,7)) then raise exception 'Elige 1, 3 o 7 días' using errcode='22023'; end if;
  if p_action is null or p_action not in ('resolve','dismiss','reopen','snooze','assign','unassign') then raise exception 'Acción inválida' using errcode='22023'; end if;
  update temporu_pro.alerts x set
    status=case p_action when 'resolve' then 'resolved' when 'dismiss' then 'dismissed' when 'reopen' then 'pending' else x.status end,
    assigned_to=case p_action when 'assign' then p_assignee when 'unassign' then null else x.assigned_to end,
    snoozed_until=case when p_action='snooze' then statement_timestamp()+make_interval(days=>p_days)
      when p_action in ('resolve','dismiss','reopen') then null else x.snoozed_until end,
    updated_at=statement_timestamp()
  where x.id=a.id;
  insert into temporu_pro.alert_events(alert_id,actor,actor_role,action) values(a.id,auth.uid(),role_name,p_action);
  return jsonb_build_object('ok',true);
end $$;
revoke all on function public.pro_alert_action(uuid,uuid,text,uuid,integer) from public,anon,authenticated;
grant execute on function public.pro_alert_action(uuid,uuid,text,uuid,integer) to authenticated;
