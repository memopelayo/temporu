-- QA: scheduled in-app announcements, operator business details and scoped renewal reminders.
alter table temporu_team_private.master_messages add column deliver_at timestamptz not null default now(),
 add column cancelled_at timestamptz,
 add column renewal_business uuid,
 add column renewal_cycle date,
 add column renewal_days integer;
update temporu_team_private.master_messages set deliver_at=created_at;
create unique index master_renewal_notice_unique on temporu_team_private.master_messages(renewal_business,renewal_cycle,renewal_days) where renewal_business is not null;
create table temporu_team_private.master_business_notes (
 business_id uuid primary key references public.businesses(id) on delete cascade,
 note text not null check(char_length(note)<=2000), updated_at timestamptz not null default now()
);
alter table temporu_team_private.master_business_notes enable row level security;
revoke all on temporu_team_private.master_business_notes from public,anon,authenticated;

-- A single canonical administrative renewal date; branches inherit their main brand's date.
create function temporu_team_private.master_next_renewal(p_id uuid) returns date
language sql stable security definer set search_path='' as $$
 select coalesce(b.plan_expires_at,rd.renew_on,((b.created_at at time zone 'America/Mexico_City')::date+interval '1 year')::date)
 from public.businesses b left join temporu_team_private.master_renewal_dates rd on rd.business_id=b.id where b.id=p_id
$$;
revoke all on function temporu_team_private.master_next_renewal(uuid) from public,anon,authenticated;
create function temporu_team_private.master_renewal_notices() returns void
language sql security definer set search_path='' as $$
 insert into temporu_team_private.master_messages(id,actor,audience,recipients,title,body,priority,deliver_at,renewal_business,renewal_cycle,renewal_days)
 select gen_random_uuid(),b.created_by,'business',array[b.id],
 'Renovación de Temporu',case when d.days_left=0 then 'Tu anualidad vence hoy. Contacta a Temporu para registrar tu renovación.' else 'Tu anualidad vence el '||to_char(d.renew_on,'DD/MM/YYYY')||'. Falta'||case when d.days_left=1 then ' 1 día' else 'n '||d.days_left||' días' end||'. Contacta a Temporu para renovar.' end,
 case when d.days_left<=7 then 'high' else 'normal' end,now(),b.id,d.renew_on,d.days_left
 from public.businesses b
 cross join lateral (select temporu_team_private.master_next_renewal(b.id) renew_on,temporu_team_private.master_next_renewal(b.id)-public.city_today() days_left) d
 where b.created_by is not null and b.plan_status='activo' and d.days_left in (30,15,7,1,0)
 and not exists(select 1 from temporu_pro.locations l where l.business_id=b.id and l.slot>1)
 and not exists(select 1 from temporu_operator_private.test_businesses t where t.business_id=b.id)
 and exists(select 1 from public.platform_masters m join auth.users u on lower(u.email)=m.email where u.id=b.created_by)
 on conflict(renewal_business,renewal_cycle,renewal_days) where renewal_business is not null do nothing
$$;
revoke all on function temporu_team_private.master_renewal_notices() from public,anon,authenticated;
-- Feed-time gating also hides an obsolete, unread notice if the cycle was renewed.
create function temporu_team_private.master_message_visible(m temporu_team_private.master_messages,p_scope uuid[]) returns boolean
language sql stable security definer set search_path='' as $$
 select m.recipients&&p_scope and m.cancelled_at is null and m.deliver_at<=now() and
 (m.renewal_business is null or (
  m.renewal_cycle=temporu_team_private.master_next_renewal(m.renewal_business)
  and exists(select 1 from public.business_members bm where bm.business_id=m.renewal_business and bm.user_id=auth.uid() and bm.role='owner' and bm.suspended_at is null)
  and exists(select 1 from public.businesses b where b.id=m.renewal_business and b.plan_status='activo')
 ))
$$;
revoke all on function temporu_team_private.master_message_visible(temporu_team_private.master_messages,uuid[]) from public,anon,authenticated;

create or replace function temporu_team_private.master_message_merge(p_id uuid,p_pro boolean,p_base jsonb,p_ids uuid[] default null) returns jsonb
language plpgsql security definer set search_path='' as $$
declare scope_ids uuid[]; merged jsonb; unread bigint;
begin
 scope_ids:=temporu_team_private.master_message_scope(p_id,p_pro);
 if p_ids is not null then
  if cardinality(p_ids)>60 then raise exception 'Demasiados elementos';end if;
  insert into temporu_team_private.master_message_reads(message_id,user_id)
  select id,auth.uid() from temporu_team_private.master_messages m where temporu_team_private.master_message_visible(m,scope_ids) and id=any(p_ids) on conflict do nothing;
 end if;
 select count(*) into unread from temporu_team_private.master_messages m where temporu_team_private.master_message_visible(m,scope_ids) and not exists(select 1 from temporu_team_private.master_message_reads r where r.message_id=m.id and r.user_id=auth.uid());
 select coalesce(jsonb_agg(item order by (item->>'is_read')::boolean,(item->>'event_at')::timestamptz desc),'[]') into merged from (
 select item from (select value item from jsonb_array_elements(p_base->'items')
 union all select jsonb_build_object('id',m.id,'kind','announcement','title',m.title,'body',m.body,'priority',m.priority,'event_at',m.deliver_at,'is_read',r.message_id is not null)
 from temporu_team_private.master_messages m left join temporu_team_private.master_message_reads r on r.message_id=m.id and r.user_id=auth.uid() where temporu_team_private.master_message_visible(m,scope_ids)) q
 order by (item->>'is_read')::boolean,(item->>'event_at')::timestamptz desc limit 60) l;
 return jsonb_build_object('unread',coalesce((p_base->>'unread')::bigint,0)+unread,'items',merged);
end $$;
create or replace function temporu_team_private.master_panel_action(p_action text,p_payload jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare v_goal integer; v_send timestamptz; v_detail jsonb; v_id uuid; v_user uuid; v_kind text; v_base date; v_cap smallint; v_renew date; commercial jsonb; target uuid[]; v_audience text; rid uuid; b public.businesses%rowtype; v_amount numeric; date_paid date; 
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
  v_send:=case when nullif(p_payload->>'schedule_at','') is null then now() else (p_payload->>'schedule_at')::timestamp at time zone 'America/Mexico_City' end;
  if v_send<now()-interval '2 seconds' then raise exception 'Elige una fecha futura';end if;
  insert into temporu_team_private.master_messages(id,actor,audience,recipients,title,body,priority,deliver_at)
  values(rid,auth.uid(),v_audience,target,btrim(p_payload->>'title'),btrim(p_payload->>'body'),p_payload->>'priority',v_send) on conflict(id) do nothing;
 elsif p_action='cancel_message' then
  update temporu_team_private.master_messages set cancelled_at=now() where id=(p_payload->>'message')::uuid and actor=auth.uid() and deliver_at>now() and cancelled_at is null and renewal_business is null;
  if not found then raise exception 'El comunicado ya está disponible o no se puede cancelar';end if;
 elsif p_action in ('payment','renew_paid') then
  rid:=(p_payload->>'id')::uuid;
  select * into b from public.businesses where id=(p_payload->>'business')::uuid and created_by=auth.uid() for update;
  if not found then raise exception 'Negocio no encontrado'; end if;
  v_amount:=(p_payload->>'amount')::numeric; date_paid:=(p_payload->>'date')::date;
  if v_amount is null or v_amount<=0 or v_amount>999999999.99 or date_paid is null or date_paid>(now() at time zone 'America/Mexico_City')::date or coalesce(char_length(p_payload->>'reference'),0)>150 then raise exception 'Revisa el importe, fecha y referencia'; end if;
  if p_action='renew_paid' then
   if exists(select 1 from temporu_pro.locations where business_id=b.id and slot>1) then raise exception 'Renueva la marca principal';end if;
   v_base:=temporu_team_private.master_next_renewal(b.id);
   if (p_payload->>'expected_date')::date is distinct from v_base and not exists(select 1 from temporu_team_private.master_manual_payments where id=rid and business_id=b.id and actor=auth.uid()) then raise exception 'La vigencia cambió; actualiza la ficha';end if;
   if not exists(select 1 from temporu_team_private.master_manual_payments where id=rid) then
    v_renew:=(v_base+interval '1 year')::date;
    if v_renew<public.city_today() then raise exception 'La vigencia está demasiado atrasada; revisa primero la fecha';end if;
    if b.plan_expires_at is not null then
     if b.plan='pro' then
      select purchased_locations into v_cap from temporu_pro.brands where id=b.id;
      perform public.pro_commercial_apply(b.id,'renew',v_cap,v_renew,coalesce(nullif(btrim(p_payload->>'reference'),''),'Renovación manual'),rid);
     else update public.businesses set plan_expires_at=v_renew where id=b.id;end if;
    else
     insert into temporu_team_private.master_renewal_dates(business_id,renew_on,updated_by) values(b.id,v_renew,auth.uid()) on conflict(business_id) do update set renew_on=excluded.renew_on,updated_by=excluded.updated_by;
    end if;
    update temporu_team_private.master_messages set cancelled_at=now() where renewal_business=b.id and renewal_cycle<>v_renew and cancelled_at is null;
    insert into temporu_operator_private.events(operator_id,actor_id,business_id,business_name,action,detail) values(auth.uid(),auth.uid(),b.id,b.name,'renewal_recorded','Nueva renovación: '||v_renew);
   end if;
  end if;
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
 elsif p_action in ('note','access','detail') then
  select * into b from public.businesses where id=(p_payload->>'business')::uuid and created_by=auth.uid() for update;
  if not found then raise exception 'No tienes permiso para gestionar este negocio' using errcode='42501';end if;
  if p_action='note' then
   if coalesce(char_length(p_payload->>'note'),0)>2000 then raise exception 'La nota es demasiado larga';end if;
   insert into temporu_team_private.master_business_notes(business_id,note) values(b.id,coalesce(p_payload->>'note','')) on conflict(business_id) do update set note=excluded.note,updated_at=now();
  elsif p_action='access' then
   v_user:=(p_payload->>'user')::uuid;v_kind:=p_payload->>'kind';
   if v_kind in ('suspend','reactivate') then
    update public.business_members set suspended_at=case when v_kind='suspend' then now() else null end where business_id=b.id and user_id=v_user and role='admin' and ((v_kind='suspend' and suspended_at is null) or (v_kind='reactivate' and suspended_at is not null));
    if not found then raise exception 'No se encontró el acceso administrativo';end if;
   elsif v_kind='revoke_pro' then
    delete from temporu_pro.assignments where brand_id=b.id and user_id=v_user;
    if not found then raise exception 'No se encontró la asignación Pro';end if;
   else raise exception 'Acción inválida';end if;
  end if;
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
 if nullif(p_payload->>'business','') is not null then
  v_id:=(p_payload->>'business')::uuid;
  if exists(select 1 from public.businesses where id=v_id and created_by=auth.uid()) then
   select jsonb_build_object(
    'id',v_id,
    'note',coalesce((select note from temporu_team_private.master_business_notes where business_id=v_id),''),
    'users',coalesce((select jsonb_agg(to_jsonb(x) order by x.role,x.email) from (
       select bm.user_id,u.email::text,bm.role,bm.suspended_at is not null suspended,false delegated,null::text location
       from public.business_members bm join auth.users u on u.id=bm.user_id where bm.business_id=v_id and bm.role in ('owner','admin')
       union all select a.user_id,u.email::text,case when a.local_id is null then 'general_manager' else 'local_admin' end,false,true,l.name from temporu_pro.assignments a join auth.users u on u.id=a.user_id left join public.businesses l on l.id=a.local_id where a.brand_id=v_id
    )x),'[]'),
    'events',coalesce((select jsonb_agg(to_jsonb(e) order by e.id desc) from (select id,action,detail,created_at from temporu_operator_private.events where operator_id=auth.uid() and business_id=v_id order by id desc limit 30)e),'[]')
   ) into v_detail;
  end if;
 end if;
 return jsonb_build_object('commercial',commercial,'detail',v_detail,
 'messages',(select coalesce(jsonb_agg(to_jsonb(m)),'[]') from (select m.id,m.title,m.body,m.priority,m.audience,cardinality(m.recipients) recipient_count,m.created_at,m.deliver_at,m.cancelled_at,m.renewal_cycle,m.recipients,
 (select count(*) from temporu_team_private.master_message_reads r where r.message_id=m.id) reader_count,
 case when m.audience='business' then (select string_agg(b2.name,', ' order by b2.name) from public.businesses b2 where b2.id=any(m.recipients)) else null end recipient_name
 from temporu_team_private.master_messages m where m.actor=auth.uid() order by m.created_at desc limit 100)m),
 'payments',(select coalesce(jsonb_agg(to_jsonb(p)),'[]') from (select id,business_id,business_name,amount,paid_on,reference from temporu_team_private.master_manual_payments where actor=auth.uid() order by paid_on desc,created_at desc limit 100)p),
 'year_total',(select coalesce(sum(amount),0) from temporu_team_private.master_manual_payments where actor=auth.uid() and extract(year from paid_on)=extract(year from now() at time zone 'America/Mexico_City')));
end $$;

-- Once per day, at 09:00 Mexico City (15:00 UTC).
select cron.schedule('temporu-master-renewal-notices-qa','0 15 * * *','select temporu_team_private.master_renewal_notices()');
