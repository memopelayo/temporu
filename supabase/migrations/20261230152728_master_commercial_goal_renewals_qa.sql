-- QA only: operator's monthly target and annual renewal follow-up.
create table temporu_team_private.master_commercial_goals (
 actor_id uuid primary key references auth.users(id) on delete cascade,
 monthly_goal integer not null check(monthly_goal between 1 and 10000)
);
create table temporu_team_private.master_renewal_dates (
 business_id uuid primary key references public.businesses(id) on delete cascade,
 renew_on date not null, updated_by uuid not null
);
alter table temporu_team_private.master_commercial_goals enable row level security;
alter table temporu_team_private.master_renewal_dates enable row level security;
revoke all on temporu_team_private.master_commercial_goals,temporu_team_private.master_renewal_dates from public,anon,authenticated;

create or replace function temporu_team_private.master_panel_action(p_action text,p_payload jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare v_goal integer; v_renew date; commercial jsonb; target uuid[]; v_audience text; rid uuid; b public.businesses%rowtype; v_amount numeric; date_paid date; 
begin
 if auth.uid() is null or not public.is_platform_master() then raise exception 'Sin acceso' using errcode='42501'; end if;
 if p_action='send' then
  rid:=(p_payload->>'id')::uuid;
  v_audience:=p_payload->>'audience';
  if coalesce(char_length(btrim(p_payload->>'title')),0) not between 1 and 100 or coalesce(char_length(btrim(p_payload->>'body')),0) not between 1 and 1000 or coalesce(p_payload->>'priority','') not in ('normal','high') then raise exception 'Revisa el mensaje'; end if;
  if v_audience='all' then select array_agg(id) into target from public.businesses;
  elsif v_audience in ('solo','barberia','pro') then select array_agg(id) into target from public.businesses where plan=v_audience;
  elsif v_audience='business' then select array_agg(id) into target from public.businesses where id=(p_payload->>'business')::uuid;
  else raise exception 'Destinatarios no válidos'; end if;
  if coalesce(cardinality(target),0)=0 then raise exception 'No hay negocios destinatarios'; end if;
  insert into temporu_team_private.master_messages(id,actor,audience,recipients,title,body,priority)
  values(rid,auth.uid(),v_audience,target,btrim(p_payload->>'title'),btrim(p_payload->>'body'),p_payload->>'priority') on conflict(id) do nothing;
 elsif p_action='payment' then
  rid:=(p_payload->>'id')::uuid;
  select * into b from public.businesses where id=(p_payload->>'business')::uuid;
  if not found then raise exception 'Negocio no encontrado'; end if;
  v_amount:=(p_payload->>'amount')::numeric; date_paid:=(p_payload->>'date')::date;
  if v_amount is null or v_amount<=0 or v_amount>999999999.99 or date_paid is null or date_paid>(now() at time zone 'America/Mexico_City')::date or coalesce(char_length(p_payload->>'reference'),0)>150 then raise exception 'Revisa el importe, fecha y referencia'; end if;
  insert into temporu_team_private.master_manual_payments(id,actor,business_id,business_name,amount,paid_on,reference)
  values(rid,auth.uid(),b.id,b.name,v_amount,date_paid,coalesce(btrim(p_payload->>'reference'),'')) on conflict(id) do nothing;
 elsif p_action='goal' then
  v_goal:=(p_payload->>'goal')::integer;
  if v_goal is null or v_goal not between 1 and 10000 then raise exception 'La meta debe ser un número entre 1 y 10000';end if;
  insert into temporu_team_private.master_commercial_goals(actor_id,monthly_goal) values(auth.uid(),v_goal) on conflict(actor_id) do update set monthly_goal=excluded.monthly_goal;
 elsif p_action='renewal' then
  select * into b from public.businesses where id=(p_payload->>'business')::uuid and created_by=auth.uid();
  if not found or exists(select 1 from temporu_pro.locations where business_id=b.id and slot>1) then raise exception 'Selecciona el negocio principal';end if;
  if b.plan_expires_at is not null then raise exception 'La vigencia está definida en la gestión comercial del plan';end if;
  v_renew:=(p_payload->>'renew_on')::date;
  if v_renew is null or v_renew<(b.created_at at time zone 'America/Mexico_City')::date then raise exception 'Fecha de renovación no válida';end if;
  insert into temporu_team_private.master_renewal_dates(business_id,renew_on,updated_by) values(b.id,v_renew,auth.uid())
  on conflict(business_id) do update set renew_on=excluded.renew_on,updated_by=excluded.updated_by;
 elsif p_action is distinct from 'list' then raise exception 'Acción inválida'; end if;
 with scoped as (
 select biz.id,biz.name,(biz.created_at at time zone 'America/Mexico_City')::date created_on,
 coalesce(root.plan_expires_at,rd.renew_on,((root.created_at at time zone 'America/Mexico_City')::date+interval '1 year')::date) renew_on,
 root.plan_expires_at is not null official_expiry,
 coalesce(l.slot>1,false) is_branch,
 exists(select 1 from temporu_operator_private.test_businesses t where t.business_id in (biz.id,root.id)) is_test
 from public.businesses biz left join temporu_pro.locations l on l.business_id=biz.id
 join public.businesses root on root.id=coalesce(l.brand_id,biz.id)
 left join temporu_team_private.master_renewal_dates rd on rd.business_id=root.id
 where biz.created_by=auth.uid()
 ), expanded as (
 select s.*,s.renew_on-public.city_today() days_left from scoped s
 )
 select jsonb_build_object('goal',coalesce((select monthly_goal from temporu_team_private.master_commercial_goals where actor_id=auth.uid()),10),
 'month',to_char(public.city_today(),'YYYY-MM'),
 'actual',(select count(*) from expanded where not is_branch and not is_test and created_on>=date_trunc('month',public.city_today())::date and created_on<=public.city_today()),
 'businesses',coalesce((select jsonb_agg(to_jsonb(e) order by e.renew_on,e.name) from expanded e),'[]')) into commercial;
 return jsonb_build_object('commercial',commercial,
 'messages',(select coalesce(jsonb_agg(to_jsonb(m)),'[]') from (select m.id,m.title,m.body,m.priority,m.audience,cardinality(m.recipients) recipient_count,m.created_at,
 (select count(*) from temporu_team_private.master_message_reads r where r.message_id=m.id) reader_count,
 case when m.audience='business' then (select string_agg(b2.name,', ' order by b2.name) from public.businesses b2 where b2.id=any(m.recipients)) else null end recipient_name
 from temporu_team_private.master_messages m order by m.created_at desc limit 100)m),
 'payments',(select coalesce(jsonb_agg(to_jsonb(p)),'[]') from (select id,business_name,amount,paid_on,reference from temporu_team_private.master_manual_payments order by paid_on desc,created_at desc limit 100)p),
 'year_total',(select coalesce(sum(amount),0) from temporu_team_private.master_manual_payments where extract(year from paid_on)=extract(year from now() at time zone 'America/Mexico_City')));
end $$;
