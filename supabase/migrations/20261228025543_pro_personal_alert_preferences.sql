-- Personal Pro alert preferences. No changes to bookings, accounts or existing alert history.
alter table temporu_pro.alerts add column audience_user uuid references auth.users(id) on delete cascade;
alter table temporu_pro.alerts add column current_match boolean not null default false;
alter table temporu_pro.alerts drop constraint alerts_rule_check;
alter table temporu_pro.alerts add constraint alerts_rule_check check(rule in ('value_drop','demand_drop','cancel_rate','capacity','low_capacity','demand_growth','value_growth'));
alter table temporu_pro.alerts drop constraint alerts_brand_id_local_id_rule_period_key_key;
alter table temporu_pro.alerts add constraint pro_alert_audience_key unique nulls not distinct(brand_id,local_id,rule,period_key,audience_user);
create index pro_alert_person_idx on temporu_pro.alerts(brand_id,audience_user,last_seen desc);
create index pro_alert_assignee_idx on temporu_pro.alerts(brand_id,assigned_to) where assigned_to is not null;
create table temporu_pro.alert_preferences(
  brand_id uuid not null references public.businesses(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  local_id uuid references public.businesses(id) on delete cascade,
  rule text not null,
  enabled boolean not null,
  threshold integer not null check(threshold between 1 and 300),
  priority text not null check(priority in ('auto','normal','high')),
  updated_at timestamptz not null default now(),
  unique nulls not distinct(brand_id,user_id,local_id,rule)
);
alter table temporu_pro.alert_preferences enable row level security;
revoke all on table temporu_pro.alert_preferences from public,anon,authenticated;

-- One catalog drives both settings UI and evaluation. Daily and monthly buckets are intentional,
-- because these are event detections on entering Pro, not scheduled external notifications.
create function temporu_pro.alert_rules()
returns table(rule text,category text,title text,finance boolean,default_enabled boolean,default_threshold integer,min_threshold integer,max_threshold integer,comparison text,period text,description text,example text,metric text)
language sql immutable set search_path to '' as $$
 values
 ('value_drop','problem','Caída del valor reservado',true,true,15,1,100,'al bajar al menos','Mes a la fecha','Compara el valor de citas confirmadas con el mismo tramo del periodo anterior. Requiere al menos 10 citas anteriores y valor anterior positivo. No mide ingresos cobrados.','Si antes había $10,000 reservados y ahora $8,000, una regla del 15% se activa.','value'),
 ('demand_drop','problem','Menor demanda de citas',false,true,20,1,100,'al bajar al menos','Mes a la fecha','Compara citas confirmadas con el periodo anterior equivalente. Requiere al menos 10 citas anteriores.','De 100 a 75 citas activa una regla del 20%.','confirmed'),
 ('cancel_rate','problem','Cancelaciones frecuentes',false,true,10,1,100,'al alcanzar','Mes a la fecha','Canceladas / (confirmadas + canceladas). Requiere al menos 10 citas totales y 3 canceladas.','12 canceladas de 100 citas activan una regla del 10%.','cancelled'),
 ('capacity','problem','Capacidad próxima al límite',false,true,90,70,100,'al alcanzar','Hoy','Minutos reservados / minutos disponibles de hoy, según horarios y bloqueos. Revisa si es necesario liberar capacidad.','540 minutos de 600 disponibles activan una regla del 90%.','occupancy'),
 ('low_capacity','opportunity','Espacios disponibles hoy',false,true,40,1,60,'al quedar por debajo de','Hoy','Ocupación prevista de hoy, no ocupación histórica ni asistencia real. Requiere al menos 120 minutos disponibles. Revisa horarios libres antes de ofrecer una promoción.','120 minutos reservados de 600 disponibles equivalen al 20%.','occupancy'),
 ('demand_growth','achievement','Crecimiento de citas',false,true,20,1,300,'al crecer al menos','Mes a la fecha','Citas confirmadas frente al periodo anterior equivalente. Requiere al menos 10 citas anteriores.','De 100 a 125 citas activa una regla del 20%.','confirmed'),
 ('value_growth','achievement','Crecimiento del valor reservado',true,false,20,1,300,'al crecer al menos','Mes a la fecha','Valor de citas confirmadas frente al periodo anterior equivalente. Requiere 10 citas anteriores y valor anterior positivo; no equivale a dinero cobrado.','De $10,000 a $12,500 reservados activa una regla del 20%.','value')
$$;
revoke all on function temporu_pro.alert_rules() from public,anon,authenticated;

create function public.pro_alert_preferences(p_brand uuid,p_local uuid default null)
returns jsonb language plpgsql stable security definer set search_path to '' as $$
declare result jsonb; f boolean;
begin
 if auth.uid() is null or not exists(select 1 from public.pro_scope() s where s.brand_id=p_brand and (p_local is null or s.local_id=p_local) and s.role_name in ('owner','general_manager') and 'statistics'=any(s.permissions)) then
  raise exception 'Sin acceso a configuración de alertas' using errcode='42501';
 end if;
 select coalesce(bool_or('finance'=any(s.permissions)),false) into f from public.pro_scope() s where s.brand_id=p_brand and (p_local is null or s.local_id=p_local) and s.role_name in ('owner','general_manager') and 'statistics'=any(s.permissions);
 select coalesce(jsonb_agg(to_jsonb(r)||jsonb_build_object('enabled',coalesce(l.enabled,g.enabled,r.default_enabled),'threshold',coalesce(l.threshold,g.threshold,r.default_threshold),'priority',coalesce(l.priority,g.priority,'auto'),'inherited',p_local is not null and l.rule is null) order by case r.category when 'problem' then 1 when 'opportunity' then 2 else 3 end,r.rule),'[]'::jsonb)
 into result from temporu_pro.alert_rules() r
 left join temporu_pro.alert_preferences g on g.brand_id=p_brand and g.user_id=auth.uid() and g.local_id is null and g.rule=r.rule
 left join temporu_pro.alert_preferences l on p_local is not null and l.brand_id=p_brand and l.user_id=auth.uid() and l.local_id=p_local and l.rule=r.rule
 where not r.finance or f;
 return result;
end $$;
revoke all on function public.pro_alert_preferences(uuid,uuid) from public,anon,authenticated;
grant execute on function public.pro_alert_preferences(uuid,uuid) to authenticated;

create function public.pro_save_alert_preferences(p_brand uuid,p_local uuid,p_rules jsonb)
returns jsonb language plpgsql security definer set search_path to '' as $$
declare available jsonb; entry jsonb; spec jsonb; k text; t integer; en boolean; pri text; inherited boolean;
begin
 available:=public.pro_alert_preferences(p_brand,p_local);
 if jsonb_typeof(p_rules) is distinct from 'array' or jsonb_array_length(p_rules)>7 then raise exception 'Configuración inválida' using errcode='22023'; end if;
 if (select count(distinct x->>'rule') from jsonb_array_elements(p_rules) x)<>jsonb_array_length(p_rules) then raise exception 'Reglas repetidas o inválidas' using errcode='22023'; end if;
 for entry in select * from jsonb_array_elements(p_rules) loop
  k:=entry->>'rule'; select x into spec from jsonb_array_elements(available) x where x->>'rule'=k;
  if spec is null then raise exception 'Regla no autorizada' using errcode='42501'; end if;
  if jsonb_typeof(entry->'inherited') is distinct from 'boolean' then raise exception 'Herencia inválida' using errcode='22023'; end if;
  inherited:=(entry->>'inherited')::boolean;
  if inherited then
   if p_local is null then raise exception 'La configuración general no puede heredar' using errcode='22023'; end if;
   delete from temporu_pro.alert_preferences where brand_id=p_brand and user_id=auth.uid() and local_id=p_local and rule=k;
  else
   if jsonb_typeof(entry->'enabled') is distinct from 'boolean' or jsonb_typeof(entry->'threshold') is distinct from 'number' or (entry->>'threshold') !~ '^[0-9]{1,3}$' then raise exception 'Umbral o estado inválido' using errcode='22023'; end if;
   t:=(entry->>'threshold')::integer;en:=(entry->>'enabled')::boolean;pri:=entry->>'priority';
   if t<(spec->>'min_threshold')::integer or t>(spec->>'max_threshold')::integer or pri is null or pri not in ('auto','normal','high') then raise exception 'Umbral o prioridad fuera de rango' using errcode='22023'; end if;
   insert into temporu_pro.alert_preferences(brand_id,user_id,local_id,rule,enabled,threshold,priority) values(p_brand,auth.uid(),p_local,k,en,t,pri)
   on conflict(brand_id,user_id,local_id,rule) do update set enabled=excluded.enabled,threshold=excluded.threshold,priority=excluded.priority,updated_at=statement_timestamp();
  end if;
 end loop;
 return public.pro_alert_preferences(p_brand,p_local);
end $$;
revoke all on function public.pro_save_alert_preferences(uuid,uuid,jsonb) from public,anon,authenticated;
grant execute on function public.pro_save_alert_preferences(uuid,uuid,jsonb) to authenticated;

create or replace function public.pro_alert_list(p_brand uuid)
returns jsonb language plpgsql security definer set search_path to '' as $$
declare r jsonb; f boolean; d date:=(statement_timestamp() at time zone 'America/Mexico_City')::date;
 m date:=date_trunc('month',d::timestamp)::date; result jsonb; uid uuid:=auth.uid(); stamp timestamptz:=statement_timestamp();
begin
 if uid is null or not exists(select 1 from public.pro_scope() s where s.brand_id=p_brand and s.role_name in ('owner','general_manager') and 'statistics'=any(s.permissions)) then
  raise exception 'Sin acceso a alertas Pro' using errcode='42501';
 end if;
 -- Serialize concurrent opens for this user's brand; do not lock other users' alerts.
 perform pg_advisory_xact_lock(hashtextextended(p_brand::text||':'||uid::text,0));
 r:=public.pro_dashboard(p_brand,m,d,null,false);f:=coalesce((r->>'finance')::boolean,false);
 with rows as (
   select (x->>'id')::uuid id,coalesce((x->>'confirmed')::numeric,0) c,
    coalesce((x->>'cancelled')::numeric,0) z,coalesce((x->>'previous_count')::numeric,0) pc,
    coalesce((x->>'value')::numeric,0) v,coalesce((x->>'previous_value')::numeric,0) pv,
    coalesce((x->'today_occupancy'->>'availableMinutes')::numeric,0) av,
    coalesce((x->'today_occupancy'->>'reservedMinutes')::numeric,0) rv from jsonb_array_elements(r->'locations') x
 ), rules as (
  select a.*,k.rule,k.finance,k.title,coalesce(l.threshold,g.threshold,k.default_threshold) threshold,
    coalesce(l.priority,g.priority,'auto') pref_priority,
    case when k.period='Hoy' then d else m end period_key
  from rows a cross join temporu_pro.alert_rules() k
  left join temporu_pro.alert_preferences g on g.brand_id=p_brand and g.user_id=uid and g.local_id is null and g.rule=k.rule
  left join temporu_pro.alert_preferences l on l.brand_id=p_brand and l.user_id=uid and l.local_id=a.id and l.rule=k.rule
  where coalesce(l.enabled,g.enabled,k.default_enabled) and (not k.finance or f)
 ), candidates as (
  select id,rule,period_key,finance,title,
   case when pref_priority<>'auto' then pref_priority when rule='value_drop' or (rule='cancel_rate' and z/nullif(c+z,0)>=0.20) or (rule='capacity' and rv>=av) then 'high' else 'normal' end priority,
   case rule
    when 'value_drop' then 'Valor de citas confirmadas: '||round(100*(v-pv)/nullif(pv,0),1)||'% vs. periodo anterior equivalente.'
    when 'value_growth' then 'Valor de citas confirmadas: +'||round(100*(v-pv)/nullif(pv,0),1)||'% vs. periodo anterior equivalente.'
    when 'demand_drop' then 'Citas confirmadas: '||round(100*(c-pc)/nullif(pc,0),1)||'% vs. periodo anterior equivalente.'
    when 'demand_growth' then 'Citas confirmadas: +'||round(100*(c-pc)/nullif(pc,0),1)||'% vs. periodo anterior equivalente.'
    when 'cancel_rate' then z||' canceladas de '||(c+z)||' citas ('||round(100*z/nullif(c+z,0),1)||'%) este mes.'
    when 'capacity' then 'Ocupación prevista de hoy: '||round(100*rv/nullif(av,0),1)||'%. Revisa disponibilidad.'
    when 'low_capacity' then 'Ocupación prevista de hoy: '||round(100*rv/nullif(av,0),1)||'%. Revisa los espacios libres para aprovecharlos.'
   end detail
  from rules where case rule
   when 'value_drop' then pc>=10 and pv>0 and 100*(pv-v)/nullif(pv,0)>=threshold
   when 'value_growth' then pc>=10 and pv>0 and 100*(v-pv)/nullif(pv,0)>=threshold
   when 'demand_drop' then pc>=10 and 100*(pc-c)/nullif(pc,0)>=threshold
   when 'demand_growth' then pc>=10 and 100*(c-pc)/nullif(pc,0)>=threshold
   when 'cancel_rate' then c+z>=10 and z>=3 and 100*z/nullif(c+z,0)>=threshold
   when 'capacity' then av>0 and 100*rv/nullif(av,0)>=threshold
   when 'low_capacity' then av>=120 and 100*rv/nullif(av,0)<threshold
   else false end
 ), upserted as (
  insert into temporu_pro.alerts(brand_id,local_id,rule,period_key,audience_user,finance,priority,title,detail,current_match,last_seen)
   select p_brand,id,rule,period_key,uid,finance,priority,title,detail,true,stamp from candidates
   on conflict(brand_id,local_id,rule,period_key,audience_user) do update set priority=excluded.priority,title=excluded.title,detail=excluded.detail,current_match=true,last_seen=excluded.last_seen
   returning id
 )
 update temporu_pro.alerts a set current_match=false
 where a.brand_id=p_brand and a.audience_user=uid and a.current_match
 and not exists(select 1 from candidates c where c.id=a.local_id and c.rule=a.rule and c.period_key=a.period_key);

 select coalesce(jsonb_agg(to_jsonb(x) order by x.priority='high' desc,x.last_seen desc),'[]'::jsonb)
 into result from (
  select a.id,a.local_id,b.name local_name,a.rule,a.period_key,a.finance,a.priority,a.title,a.detail,a.status,
    a.assigned_to is not null assigned,a.assigned_to=uid assigned_to_me,a.snoozed_until,a.first_seen,a.last_seen,
    (a.current_match and (a.last_seen at time zone 'America/Mexico_City')::date=d) is_current,
    coalesce((select jsonb_agg(jsonb_build_object('action',h.action,'actor_role',h.actor_role,'at',h.happened_at) order by h.happened_at desc)
      from (select e.action,e.actor_role,e.happened_at from temporu_pro.alert_events e where e.alert_id=a.id order by e.happened_at desc limit 15) h),'[]'::jsonb) history
  from temporu_pro.alerts a join public.businesses b on b.id=a.local_id
  where a.brand_id=p_brand and a.last_seen>=stamp-interval '90 days'
    and (a.audience_user=uid or a.assigned_to=uid or a.audience_user is null)
    and exists(select 1 from public.pro_scope() s where s.brand_id=a.brand_id and s.local_id=a.local_id
       and s.role_name in ('owner','general_manager') and 'statistics'=any(s.permissions) and (not a.finance or 'finance'=any(s.permissions)))
    and not (a.audience_user=uid and a.assigned_to is null and a.status='pending' and exists(select 1 from temporu_pro.alerts b where b.brand_id=a.brand_id and b.local_id=a.local_id and b.rule=a.rule and b.period_key=a.period_key and b.assigned_to=uid and b.audience_user is distinct from uid))
  order by a.last_seen desc limit 200
 ) x;
 return result;
end $$;
revoke all on function public.pro_alert_list(uuid) from public,anon,authenticated;
grant execute on function public.pro_alert_list(uuid) to authenticated;

create or replace function public.pro_alert_count(p_brand uuid)
returns integer language sql stable security definer set search_path to '' as $$
 select count(*)::integer from temporu_pro.alerts a
 where a.brand_id=p_brand and a.status='pending' and (a.snoozed_until is null or a.snoozed_until<=statement_timestamp())
 and a.last_seen>=statement_timestamp()-interval '90 days'
 and ((a.current_match and (a.last_seen at time zone 'America/Mexico_City')::date=(statement_timestamp() at time zone 'America/Mexico_City')::date) or a.assigned_to is not null)
 and auth.uid() is not null and (a.audience_user=auth.uid() or a.assigned_to=auth.uid() or a.audience_user is null)
 and exists(select 1 from public.pro_scope() s where s.brand_id=a.brand_id and s.local_id=a.local_id
 and s.role_name in ('owner','general_manager') and 'statistics'=any(s.permissions) and (not a.finance or 'finance'=any(s.permissions)))
 and not (a.audience_user=auth.uid() and a.assigned_to is null and exists(select 1 from temporu_pro.alerts b where b.brand_id=a.brand_id and b.local_id=a.local_id and b.rule=a.rule and b.period_key=a.period_key and b.assigned_to=auth.uid() and b.audience_user is distinct from auth.uid()))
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
  if a.audience_user is not null and a.audience_user<>auth.uid() and a.assigned_to is distinct from auth.uid() then raise exception 'Alerta no disponible' using errcode='42501'; end if;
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
