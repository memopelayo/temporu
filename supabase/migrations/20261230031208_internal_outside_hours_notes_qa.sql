CREATE OR REPLACE FUNCTION temporu_team_private.admin_book_exception(p_bid uuid, p_request uuid, p_client uuid, p_name text, p_phone text, p_service uuid, p_staff uuid, p_date date, p_start integer, p_source text, p_email text, p_reason text, p_notes text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare c public.clients%rowtype; s public.services%rowtype; st public.staff%rowtype; a public.appointments%rowtype; n text; ph text; em text; attempt integer; role_label text; brand uuid; supervisor uuid; b public.businesses%rowtype; actor uuid:=auth.uid();
begin
 if actor is null then raise exception 'Sin acceso' using errcode='42501';end if;
 select bx.* into b from public.businesses bx where bx.id=p_bid and bx.plan_status='activo' and not public.booking_closed(bx,public.city_today()) for update;
 if not found then raise exception 'El negocio está en modo consulta.' using errcode='42501';end if;
 select sc.role_name,sc.brand_id into role_label,brand from public.pro_scope() sc where sc.local_id=p_bid and (sc.role_name='owner' or 'appointments'=any(sc.permissions)) limit 1;
 if b.plan='pro' or exists(select 1 from temporu_pro.locations l where l.business_id=p_bid and l.slot>1) then
  if role_label is null then raise exception 'Sin acceso' using errcode='42501';end if;
  if role_label<>'owner' then perform temporu_team_private.require_write(p_bid,array['agenda.view','agenda.manage','clients.manage']);end if;
  if role_label='general_manager' then
   select m.user_id into supervisor from public.business_members m where m.business_id=brand and m.role='owner' and m.suspended_at is null and m.user_id<>actor limit 1;
  elsif role_label='local_admin' then
   select ga.user_id into supervisor from temporu_pro.assignments ga
    where ga.brand_id=brand and ga.local_id is null and ga.user_id<>actor
      and exists(select 1 from public.business_members m where m.business_id=brand and m.user_id=ga.granted_by and m.role='owner' and m.suspended_at is null)
      and exists(select 1 from public.business_members m where m.business_id=p_bid and m.user_id=ga.granted_by and m.role='owner' and m.suspended_at is null)
      and not exists(select 1 from public.business_members m join temporu_pro.locations l on l.business_id=m.business_id where l.brand_id=brand and m.user_id=ga.user_id)
    order by ga.seat limit 1;
  end if;
 elsif exists(select 1 from public.business_members m where m.business_id=p_bid and m.user_id=actor and m.role='owner' and m.suspended_at is null) then
  role_label:='owner';
 else
  perform temporu_team_private.require_write(p_bid,array['agenda.view','agenda.manage','clients.manage']);
  role_label:='admin';
  select m.user_id into supervisor from public.business_members m where m.business_id=p_bid and m.role='owner' and m.suspended_at is null and m.user_id<>actor limit 1;
 end if;
 if p_reason is null or length(btrim(p_reason)) not between 1 and 160 or length(coalesce(p_notes,''))>500 then raise exception 'Confirma el motivo del horario excepcional.';end if;
 if p_request is null or p_source is null or p_source not in ('local','sincita') or p_date is null or p_date<public.city_today() or p_start is null or p_start not between 0 and 1439 or (p_source='sincita' and p_date<>public.city_today()) then raise exception 'Revisa los datos de la cita.'; end if;
 em:=nullif(lower(btrim(coalesce(p_email,''))),'');
 if em is not null and (length(em)>320 or em !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$') then raise exception 'Revisa el correo electrónico.';end if;
 perform pg_advisory_xact_lock(hashtext(p_bid::text),hashtext(p_date::text));
 select * into a from public.appointments where id=p_request;
 if found then
  if a.business_id=p_bid and a.date=p_date and a.start_min=p_start and a.service_id=p_service and (p_staff is null or a.staff_id=p_staff) and a.source=p_source and a.status='confirmada'
    and exists(select 1 from temporu_team_private.audit_events e where e.business_id=p_bid and e.target_id=p_request and e.actor_id=actor and e.event='appointment.outside_hours') then return temporu_team_private.appointment_result(a);end if;
  raise exception 'Solicitud ya registrada o no disponible. Recarga la agenda.' using errcode='40001';
 end if;
 select * into s from public.services where id=p_service and business_id=p_bid and active;
 if not found then raise exception 'El servicio no está disponible.'; end if;
 if p_staff is null then
  select * into st from public.staff where business_id=p_bid and active and temporu_team_private.exception_slot_free(p_bid,id,p_date,p_start,s.duration_min,p_source) order by created_at,id limit 1;
 else
  select * into st from public.staff where id=p_staff and business_id=p_bid and active and temporu_team_private.exception_slot_free(p_bid,id,p_date,p_start,s.duration_min,p_source);
 end if;
 if not found then raise exception 'Ese horario ya no está libre.'; end if;
 if p_client is not null then
  select * into c from public.clients where id=p_client and business_id=p_bid;
  if not found then raise exception 'El cliente no está disponible.' using errcode='42501'; end if;
 else
  n:=temporu_team_private.clean_name(case when p_source='sincita' and nullif(btrim(coalesce(p_name,'')),'') is null then 'Cliente sin cita' else p_name end); ph:=temporu_team_private.clean_phone(p_phone);
  if ph<>'' then select * into c from public.clients where business_id=p_bid and whatsapp=ph; end if;
  if c.id is null and not (p_source='sincita' and nullif(btrim(coalesce(p_name,'')),'') is null and ph='' and em is null) then
   insert into public.clients(business_id,name,whatsapp) values(p_bid,n,ph) returning * into c;
   perform temporu_team_private.audit_action(p_bid,c.id,'client.created');
  end if;
 end if;
 ph:=c.whatsapp;
 if nullif(ph,'') is null and nullif(btrim(coalesce(p_phone,'')),'') is not null then ph:=temporu_team_private.clean_phone(p_phone);end if;
 if p_source='local' and coalesce(ph,'')!~'^[0-9]{10}$' then raise exception 'El WhatsApp es obligatorio para reservar.';end if;
 for attempt in 1..8 loop
  begin
   insert into public.appointments(id,business_id,code,client_id,client_name,whatsapp,client_email,staff_id,staff_name,service_id,service_name,date,start_min,end_min,duration_min,price_mxn,source,notes)
   values(p_request,p_bid,public.make_code(),c.id,coalesce(c.name,n,'Cliente sin cita'),coalesce(ph,''),em,st.id,st.name,s.id,s.name,p_date,p_start,p_start+s.duration_min,s.duration_min,s.price_mxn,p_source,btrim(coalesce(p_notes,'')))
   returning * into a;
   exit;
  exception when exclusion_violation then raise exception 'Ese horario ya no está libre.';
   when unique_violation then if attempt=8 then raise exception 'Solicitud ya registrada o no disponible. Recarga la agenda.' using errcode='40001'; end if;
  end;
 end loop;
 perform temporu_team_private.audit_action(p_bid,a.id,'appointment.outside_hours',jsonb_build_object('reason',btrim(p_reason),'start_min',p_start,'date',p_date,'role',role_label));
 -- Reuse the notification created by the existing trigger, before commit.
 -- Null recipient deliberately hides events with no direct superior.
 update temporu_team_private.agenda_notifications set outside_hours=true,recipient_user_id=supervisor
 where business_id=p_bid and appointment_id=a.id and kind='new';
 if not found and supervisor is not null then
  insert into temporu_team_private.agenda_notifications(business_id,appointment_id,kind,appointment_date,start_min,end_min,actor_user_id,actor_role,event_origin,appointment_source,outside_hours,recipient_user_id)
  values(p_bid,a.id,'new',a.date,a.start_min,a.end_min,actor,role_label,'internal',p_source,true,supervisor);
 end if;
 return temporu_team_private.appointment_result(a);
end $function$;