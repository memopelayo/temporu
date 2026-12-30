-- Administrative closure is independent from the customer's still-valid self-service link.
-- No appointment or customer invitation is changed by this migration.
CREATE OR REPLACE FUNCTION temporu_team_private.absence_list(p_bid uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v jsonb;
begin
 if not temporu_team_private.absence_can(p_bid,false) then raise exception 'Sin acceso' using errcode='42501';end if;
 perform temporu_team_private.absence_archive_elapsed(p_bid);
 select coalesce(jsonb_agg(to_jsonb(c) || jsonb_build_object('items',coalesce((select jsonb_agg(
  jsonb_build_object('id',i.id,'outcome',i.outcome,'original',i.original,'current',temporu_team_private.absence_snapshot(a),
    'client_name',a.client_name,'whatsapp',a.whatsapp,'has_email',nullif(btrim(a.client_email),'') is not null,'mail_reason',case when a.example then 'example' when nullif(btrim(a.client_email),'') is null then 'no_email' else null end,'contacted_at',i.contacted_at,
    'contact_method',i.contact_method,'accepted',i.accepted,'finished_at',i.finished_at,'archived_elapsed',exists(select 1 from temporu_team_private.absence_history h where h.item_id=i.id and h.event='elapsed_archived') or (i.finished_at is null and temporu_team_private.absence_elapsed(i.original,a.date,a.end_min,a.status,i.outcome)),
    'self_service_only',i.finished_at is null and temporu_team_private.absence_elapsed(i.original,a.date,a.end_min,a.status,i.outcome) and exists(select 1 from temporu_team_private.absence_offers f where f.item_id=i.id and f.withdrawn_at is null and f.answered_at is null and f.expires_at>now()),
    'offer',(select jsonb_build_object('token',o.token,'direct_rebook',o.direct_rebook,'expires_at',o.expires_at,'answered_at',o.answered_at,'options',coalesce((select jsonb_agg(jsonb_build_object('day',x.day,'start_min',x.start_min,'staff_name',x.staff_name,'business_name',x.business_name,'price',x.price,'duration',x.duration) order by x.day,x.start_min) from temporu_team_private.absence_options x where x.offer_id=o.id),'[]'::jsonb)) from temporu_team_private.absence_offers o where o.item_id=i.id and o.withdrawn_at is null order by o.created_at desc limit 1),
    'mail',(select m.state from temporu_team_private.appointment_mail_outbox m where m.appointment_id=a.id and ((i.outcome='proposal' and m.kind='proposal' and m.event_key=(select o.id::text from temporu_team_private.absence_offers o where o.item_id=i.id and o.withdrawn_at is null order by o.created_at desc limit 1)) or (i.outcome in ('reassigned','rescheduled','transferred','cancelled','external') and m.kind in ('change','cancelled') and m.created_at>=c.created_at)) order by m.created_at desc limit 1))
  order by i.original->>'date', (i.original->>'start_min')::int)
  from temporu_team_private.absence_items i join public.appointments a on a.id=i.appointment_id where i.case_id=c.id),'[]'::jsonb))
  order by c.closed_at is null desc,c.created_at desc),'[]'::jsonb) into v
 from (select id,business_id,staff_id,staff_name,start_date,end_date,start_min,end_min,reason,created_at,released_at,closed_at
 from temporu_team_private.absence_cases where business_id=p_bid and (closed_at is null or created_at>now()-interval '90 days') order by created_at desc limit 100) c;
 return v;
end $function$;

CREATE OR REPLACE FUNCTION temporu_team_private.absence_candidates(p_bid uuid, p_item uuid, p_day date)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v jsonb; a public.appointments%rowtype;
begin
 if not temporu_team_private.absence_can(p_bid,false) then raise exception 'Sin acceso' using errcode='42501';end if;
 select ap.* into a from temporu_team_private.absence_items i join temporu_team_private.absence_cases c on c.id=i.case_id join public.appointments ap on ap.id=i.appointment_id where c.business_id=p_bid and i.id=p_item and i.finished_at is null and not temporu_team_private.absence_elapsed(i.original,ap.date,ap.end_min,ap.status,i.outcome);
 if not found then raise exception 'La cita ya no requiere gestión manual. Consulta el historial.';end if;
 if p_day is null or p_day<public.city_today() or p_day>public.city_today()+30 then raise exception 'Revisa la fecha.';end if;
 select coalesce(jsonb_agg(to_jsonb(x) order by x.rank,x.load,x.start_min,x.staff_name),'[]'::jsonb) into v from (
  select t.bid business_id,t.sid staff_id,t.svc service_id,t.dur duration,t.price,
    t.bname business_name,t.sname staff_name,t.vname service_name,p_day as day,g start_min,
    case when src.lat between -90 and 90 and dst.lat between -90 and 90 and src.lng between -180 and 180 and dst.lng between -180 and 180 then 6371*acos(greatest(-1.0,least(1.0,sin(radians(src.lat))*sin(radians(dst.lat))+cos(radians(src.lat))*cos(radians(dst.lat))*cos(radians(dst.lng-src.lng))))) end distance_km,
    case when t.bid=a.business_id and g=a.start_min and p_day=a.date then 0 when t.bid=a.business_id then 1 else 2 end rank,
    (select count(*) from public.appointments ap where ap.business_id=t.bid and ap.staff_id=t.sid and ap.date=p_day and ap.status='confirmada') load
  from temporu_team_private.absence_targets(p_bid,p_item) t join public.businesses dst on dst.id=t.bid join public.businesses src on src.id=p_bid cross join lateral (select h from public.businesses b cross join lateral jsonb_array_elements(b.hours) h where b.id=t.bid and (h->>'dow')::int=extract(dow from p_day)::int and not coalesce((h->>'closed')::boolean,false) limit 1) hours cross join lateral generate_series(public.hhmm_min(hours.h->>'open'),1439,15) g
  where p_day::timestamp+make_interval(mins=>g)>(now() at time zone 'America/Mexico_City') and public.slot_free(t.bid,t.sid,p_day,g,t.dur,a.id)
  order by rank,load,g,t.sname limit 250
 ) x;
 return v;
end $function$;

CREATE OR REPLACE FUNCTION temporu_team_private.absence_manual(p_bid uuid, p_item uuid, p_action text, p_option uuid DEFAULT NULL::uuid, p_method text DEFAULT NULL::text, p_accepted boolean DEFAULT false)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare i temporu_team_private.absence_items%rowtype;a public.appointments%rowtype; o uuid; before_data jsonb;
begin
 perform temporu_team_private.absence_require(p_bid,true);
 select x.* into i from temporu_team_private.absence_items x join temporu_team_private.absence_cases c on c.id=x.case_id where x.id=p_item and c.business_id=p_bid for update of x;
 if not found then raise exception 'Sin acceso' using errcode='42501';end if;
 if i.finished_at is not null then return temporu_team_private.absence_list(p_bid);end if;
 select * into a from public.appointments where id=i.appointment_id for update;
 if temporu_team_private.absence_elapsed(i.original,a.date,a.end_min,a.status,i.outcome) then raise exception 'El horario original ya terminó. Consulta el historial.';end if;
 if p_action='choose' then
  if p_accepted is not true or p_method not in ('email','whatsapp','phone','in_person','other') then raise exception 'Confirma que el cliente aceptó la propuesta.';end if;
  select f.id into o from temporu_team_private.absence_offers f join temporu_team_private.absence_options x on x.offer_id=f.id where f.item_id=i.id and x.id=p_option and f.withdrawn_at is null and f.answered_at is null;
  if o is null then raise exception 'Propuesta no disponible.';end if;
  perform temporu_team_private.absence_apply_option(o,p_option,false);
  update temporu_team_private.absence_items set contacted_at=now(),contacted_by=auth.uid(),contact_method=p_method,accepted=true where id=i.id;
 elsif p_action='keep_original' then
  if i.outcome not in ('pending','proposal','response') or a.status<>'confirmada'
   or a.business_id::text is distinct from i.original->>'business_id'
   or a.staff_id::text is distinct from i.original->>'staff_id'
   or a.service_id::text is distinct from i.original->>'service_id'
   or a.date::text is distinct from i.original->>'date'
   or a.start_min is distinct from (i.original->>'start_min')::integer
   or a.end_min is distinct from (i.original->>'end_min')::integer
   or a.price_mxn is distinct from (i.original->>'price')::integer
   or a.date::timestamp+make_interval(mins=>a.start_min)<=(clock_timestamp() at time zone 'America/Mexico_City')
   then raise exception 'La cita original ya no se puede conservar.';end if;
  perform pg_advisory_xact_lock(hashtext(a.business_id::text),hashtext(a.date::text));
  if not exists(select 1 from temporu_team_private.absence_cases c where c.id=i.case_id and (c.released_at is not null or c.end_date::timestamp+make_interval(mins=>c.end_min)<=(clock_timestamp() at time zone 'America/Mexico_City')))
   or not exists(select 1 from public.staff s where s.business_id=a.business_id and s.id=a.staff_id and s.active)
   or exists(select 1 from public.blocks b where b.business_id=a.business_id and (b.staff_id is null or b.staff_id=a.staff_id) and b.block_date=a.date and (b.kind='dia' or b.start_min<a.end_min and b.end_min>a.start_min))
   then raise exception 'El profesional todavía no está disponible en ese horario.';end if;
  if exists(select 1 from temporu_team_private.absence_offers f where f.item_id=i.id) and (p_accepted is not true or p_method is null or p_method not in ('email','whatsapp','phone','in_person','other')) then
   raise exception 'Confirma que avisaste al cliente que conserva su cita original.';end if;
  update temporu_team_private.absence_offers set withdrawn_at=now() where item_id=i.id and withdrawn_at is null and answered_at is null;
  update temporu_team_private.absence_items set outcome='external',accepted=p_accepted,contact_method=p_method,contacted_at=case when p_method is not null then now() else contacted_at end,contacted_by=case when p_method is not null then auth.uid() else contacted_by end,finished_at=now() where id=i.id;
 elsif p_action='cancel' then
  if a.business_id<>p_bid then raise exception 'La cita ya pertenece a otra sucursal.';end if;
  if a.status='confirmada' then
   before_data:=temporu_team_private.absence_snapshot(a);
   update public.appointments set status='cancelada' where id=a.id returning * into a;
   insert into temporu_team_private.absence_history(case_id,item_id,event,actor,payload) values(i.case_id,i.id,'business_absence_cancel',auth.uid(),jsonb_build_object('before',before_data));
   update temporu_team_private.absence_items set outcome='cancelled',accepted=false where id=i.id;
  else update temporu_team_private.absence_items set outcome='external' where id=i.id;end if;
  update temporu_team_private.absence_offers set withdrawn_at=now() where item_id=i.id and withdrawn_at is null and answered_at is null;
 elsif p_action='contact' then
  if p_method not in ('email','whatsapp','phone','in_person','other') then raise exception 'Selecciona el medio de contacto.';end if;
  update temporu_team_private.absence_items set contacted_at=now(),contacted_by=auth.uid(),contact_method=p_method where id=i.id;
 elsif p_action='review_external' then
  if a.status='confirmada' and a.business_id::text=i.original->>'business_id' and a.staff_id::text=i.original->>'staff_id' and a.date::text=i.original->>'date' and a.start_min=(i.original->>'start_min')::integer then raise exception 'La cita todavía necesita una solución.';end if;
  if a.status='confirmada' and p_accepted is not true then raise exception 'Confirma que el cliente aceptó el cambio.';end if;
  update temporu_team_private.absence_items set outcome='external',accepted=p_accepted where id=i.id;
  update temporu_team_private.absence_offers set withdrawn_at=now() where item_id=i.id and withdrawn_at is null and answered_at is null;
 elsif p_action='finish' then
  if i.contacted_at is null or i.outcome not in ('reassigned','rescheduled','transferred','cancelled','external') or (a.status='confirmada' and not i.accepted) then raise exception 'Falta resolver la cita y confirmar el contacto.';end if;
  update temporu_team_private.absence_items set finished_at=now() where id=i.id;
 else raise exception 'Acción no válida';end if;
 insert into temporu_team_private.absence_history(case_id,item_id,event,actor,payload) values(i.case_id,i.id,p_action,auth.uid(),jsonb_build_object('method',p_method));
 update temporu_team_private.absence_cases set closed_at=coalesce(closed_at,now()) where id=i.case_id and not exists(select 1 from temporu_team_private.absence_items x where x.case_id=i.case_id and x.finished_at is null);
 return temporu_team_private.absence_list(p_bid);
end $function$;

CREATE OR REPLACE FUNCTION temporu_team_private.absence_apply_option(p_offer uuid, p_option uuid, p_online boolean)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare o temporu_team_private.absence_offers%rowtype;x temporu_team_private.absence_options%rowtype;a public.appointments%rowtype;
 i temporu_team_private.absence_items%rowtype;c temporu_team_private.absence_cases%rowtype;t record; before_data jsonb; lk record;
begin
 select * into o from temporu_team_private.absence_offers where id=p_offer;
 if not found then raise exception 'Propuesta no disponible.';end if;
 select * into i from temporu_team_private.absence_items where id=o.item_id;
 select * into c from temporu_team_private.absence_cases where id=i.case_id;
 select * into x from temporu_team_private.absence_options where id=p_option and offer_id=p_offer;
 if not found then raise exception 'Alternativa no disponible.';end if;
 -- Existing booking locks business then appointment; take both business locks in UUID order.
 select * into a from public.appointments where id=i.appointment_id;
 perform 1 from public.businesses b where b.id in (a.business_id,x.business_id) order by b.id for update;
 select * into a from public.appointments where id=i.appointment_id for update;
 select * into o from temporu_team_private.absence_offers where id=p_offer for update;
 if o.answered_at is not null and o.selected_id=p_option then return jsonb_build_object('status','confirmed','appointment',temporu_team_private.absence_snapshot(a));end if;
 if not p_online then
  perform temporu_team_private.absence_require(c.business_id,true);
  if exists(select 1 from temporu_team_private.absence_items z where z.id=o.item_id and temporu_team_private.absence_elapsed(z.original,a.date,a.end_min,a.status,z.outcome)) then raise exception 'El horario original ya terminó. Consulta el historial.';end if;
 end if;
 if exists(select 1 from temporu_team_private.absence_items z where z.id=o.item_id and (z.finished_at is not null or (z.outcome<>'proposal' and temporu_team_private.absence_elapsed(z.original,a.date,a.end_min,a.status,z.outcome)))) or o.withdrawn_at is not null or o.answered_at is not null or o.expires_at<=now() or (temporu_team_private.absence_snapshot(a)-'version') is distinct from o.expected or a.status<>'confirmada' then raise exception 'Esta propuesta ya no está vigente.';end if;
 for lk in select distinct q.b,q.d from (values(a.business_id,a.date),(x.business_id,x.day)) q(b,d) order by q.b,q.d loop
  perform pg_advisory_xact_lock(hashtext(lk.b::text),hashtext(lk.d::text));
 end loop;
 select * into t from temporu_team_private.absence_targets(c.business_id,i.id) z where z.bid=x.business_id and z.sid=x.staff_id and z.svc=x.service_id and z.price=x.price and z.dur=x.duration;
 if not found or x.day::timestamp+make_interval(mins=>x.start_min)<=(clock_timestamp() at time zone 'America/Mexico_City') or not public.slot_free(x.business_id,x.staff_id,x.day,x.start_min,x.duration,a.id) then raise exception 'El horario ya no está disponible. Elige otra alternativa.';end if;
 before_data:=temporu_team_private.absence_snapshot(a);
 update public.appointments set business_id=x.business_id,staff_id=x.staff_id,staff_name=t.sname,service_id=x.service_id,service_name=t.vname,
  client_id=case when business_id=x.business_id then client_id else null end,date=x.day,start_min=x.start_min,end_min=x.start_min+x.duration,duration_min=x.duration,price_mxn=x.price
 where id=a.id returning * into a;
 update temporu_team_private.absence_offers set answered_at=now(),selected_id=x.id where id=o.id;
 update temporu_team_private.absence_items set outcome=case when before_data->>'business_id'<>a.business_id::text then 'transferred'
  when before_data->>'date'=a.date::text and (before_data->>'start_min')::int=a.start_min then 'reassigned' else 'rescheduled' end,
  accepted=true,finished_at=now(),contacted_at=case when p_online then now() else contacted_at end,contact_method=case when p_online then 'online' else contact_method end
 where id=i.id;
 insert into temporu_team_private.absence_history(case_id,item_id,event,actor,payload) values(c.id,i.id,'accepted',case when p_online then null else auth.uid() end,
 jsonb_build_object('before',before_data,'after',temporu_team_private.absence_snapshot(a),'online',p_online));
 return jsonb_build_object('status','confirmed','appointment',temporu_team_private.absence_snapshot(a));
exception when exclusion_violation or unique_violation then raise exception 'El horario o la reservación ya no está disponible. Vuelve a consultar.';
end $function$;

CREATE OR REPLACE FUNCTION public.absence_manual_rebook(p_bid uuid, p_item uuid, p_business uuid, p_staff uuid, p_service uuid, p_day date, p_start integer, p_price integer, p_method text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare tok text; res jsonb;
begin
 if not temporu_team_private.absence_can(p_bid,true) then raise exception 'Sin acceso' using errcode='42501';end if;
 if exists(select 1 from temporu_team_private.absence_items i join temporu_team_private.absence_cases c on c.id=i.case_id join public.appointments a on a.id=i.appointment_id where c.business_id=p_bid and i.id=p_item and temporu_team_private.absence_elapsed(i.original,a.date,a.end_min,a.status,i.outcome)) then raise exception 'El horario original ya terminó. Consulta el historial.';end if;
 if p_method is null or p_method not in ('phone','whatsapp','email','in_person','other') then raise exception 'Confirma el medio de aceptación.';end if;
 select o.token into tok from temporu_team_private.absence_offers o join temporu_team_private.absence_items i on i.id=o.item_id join temporu_team_private.absence_cases c on c.id=i.case_id where c.business_id=p_bid and i.id=p_item and i.finished_at is null and o.withdrawn_at is null and o.answered_at is null order by o.created_at desc limit 1;
 if tok is null then raise exception 'No hay un enlace vigente.';end if;
 res:=temporu_team_private.absence_accept_other_impl(tok,p_business,p_staff,p_service,p_day,p_start,p_price,false);
 update temporu_team_private.absence_items set contacted_at=now(),contacted_by=auth.uid(),contact_method=p_method where id=p_item;
 return temporu_team_private.absence_list(p_bid);
end $function$;

CREATE OR REPLACE FUNCTION temporu_team_private.pro_visible_absences(p_brand uuid)
 RETURNS TABLE(id uuid, local_id uuid, local_name text, staff_name text, total bigint, done bigint, urgent bigint, active boolean, closed boolean, event_at timestamp with time zone, is_read boolean, priority text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
 with counts as (
  select c.id,c.business_id,b.name,c.staff_name,c.created_at,c.closed_at,
   (c.released_at is null and c.end_date::timestamp+make_interval(mins=>c.end_min)>now() at time zone 'America/Mexico_City') active,
   count(i.id) total,count(i.id) filter(where i.finished_at is not null or temporu_team_private.absence_elapsed(i.original,a.date,a.end_min,a.status,i.outcome)) done,
   count(i.id) filter(where i.finished_at is null and not temporu_team_private.absence_elapsed(i.original,a.date,a.end_min,a.status,i.outcome) and (i.original->>'date')::date::timestamp+make_interval(mins=>(i.original->>'start_min')::integer)
     <=(now() at time zone 'America/Mexico_City')+interval '30 minutes') urgent
  from temporu_team_private.absence_cases c join public.businesses b on b.id=c.business_id
  join temporu_pro.locations l on l.business_id=c.business_id and l.brand_id=p_brand
  left join temporu_team_private.absence_items i on i.case_id=c.id
  left join public.appointments a on a.id=i.appointment_id
  where c.created_at>=now()-interval '90 days'
  group by c.id,b.name
 )
 select c.id,c.business_id,c.name,c.staff_name,c.total,c.done,c.urgent,c.active,(not c.active and c.done=c.total),c.created_at,
  r.case_id is not null,case when c.urgent>0 then 'high' else 'normal' end
 from counts c left join temporu_pro.absence_notice_reads r on r.case_id=c.id and r.user_id=auth.uid()
 where exists(select 1 from public.pro_scope() s where s.brand_id=p_brand and s.local_id=c.business_id
   and (s.role_name='general_manager' or (s.role_name='owner' and ((c.total-c.done>=3 and c.urgent>0) or r.case_id is not null))))
   and (c.active or c.done<c.total or r.case_id is not null)
$function$;
