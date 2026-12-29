-- QA: temporal lifecycle, never rewrite historical reservation status.
create or replace function temporu_team_private.absence_elapsed(p_original jsonb,p_date date,p_end integer,p_status text,p_outcome text)
returns boolean language sql stable set search_path='' as $$
 select coalesce((p_original->>'date')::date::timestamp+make_interval(mins=>(p_original->>'end_min')::integer) <= (now() at time zone 'America/Mexico_City'),false)
 and not coalesce(p_status='confirmada' and p_outcome in ('reassigned','rescheduled','transferred','external')
 and p_date::timestamp+make_interval(mins=>p_end)>(now() at time zone 'America/Mexico_City'),false)
$$;
revoke all on function temporu_team_private.absence_elapsed(jsonb,date,integer,text,text) from public,anon,authenticated;

create or replace function temporu_team_private.absence_archive_elapsed(p_bid uuid)
returns integer language plpgsql security definer set search_path='' as $$
declare r record; n integer:=0;
begin
 for r in select i.id,i.case_id from temporu_team_private.absence_items i
 join temporu_team_private.absence_cases c on c.id=i.case_id
 join public.appointments a on a.id=i.appointment_id
 where c.business_id=p_bid and i.finished_at is null
 and temporu_team_private.absence_elapsed(i.original,a.date,a.end_min,a.status,i.outcome)
 order by i.id for update of a,i skip locked loop
  update temporu_team_private.absence_offers set withdrawn_at=now()
   where item_id=r.id and withdrawn_at is null and answered_at is null;
  update temporu_team_private.absence_items set finished_at=now() where id=r.id;
  insert into temporu_team_private.absence_history(case_id,item_id,event,payload)
   values(r.case_id,r.id,'elapsed_archived',jsonb_build_object('reason','appointment_time_elapsed','appointment_unchanged',true));
  n:=n+1;
 end loop;
 update temporu_team_private.absence_cases c set closed_at=coalesce(c.closed_at,now())
 where c.business_id=p_bid and c.closed_at is null
 and not exists(select 1 from temporu_team_private.absence_items i where i.case_id=c.id and i.finished_at is null);
 return n;
end $$;
revoke all on function temporu_team_private.absence_archive_elapsed(uuid) from public,anon,authenticated;

CREATE OR REPLACE FUNCTION temporu_team_private.absence_list(p_bid uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 VOLATILE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v jsonb;
begin
 if not temporu_team_private.absence_can(p_bid,false) then raise exception 'Sin acceso' using errcode='42501';end if;
 perform temporu_team_private.absence_archive_elapsed(p_bid);
 select coalesce(jsonb_agg(to_jsonb(c) || jsonb_build_object('items',coalesce((select jsonb_agg(
  jsonb_build_object('id',i.id,'outcome',i.outcome,'original',i.original,'current',temporu_team_private.absence_snapshot(a),
    'client_name',a.client_name,'whatsapp',a.whatsapp,'has_email',nullif(btrim(a.client_email),'') is not null,'mail_reason',case when a.example then 'example' when nullif(btrim(a.client_email),'') is null then 'no_email' else null end,'contacted_at',i.contacted_at,
    'contact_method',i.contact_method,'accepted',i.accepted,'finished_at',i.finished_at,'archived_elapsed',exists(select 1 from temporu_team_private.absence_history h where h.item_id=i.id and h.event='elapsed_archived'),
    'offer',(select jsonb_build_object('token',o.token,'expires_at',o.expires_at,'answered_at',o.answered_at,'options',coalesce((select jsonb_agg(jsonb_build_object('day',x.day,'start_min',x.start_min,'staff_name',x.staff_name,'business_name',x.business_name,'price',x.price) order by x.day,x.start_min) from temporu_team_private.absence_options x where x.offer_id=o.id),'[]'::jsonb)) from temporu_team_private.absence_offers o where o.item_id=i.id and o.withdrawn_at is null order by o.created_at desc limit 1),
    'mail',(select m.state from temporu_team_private.appointment_mail_outbox m where m.appointment_id=a.id and ((i.outcome='proposal' and m.kind='proposal' and m.event_key=(select o.id::text from temporu_team_private.absence_offers o where o.item_id=i.id and o.withdrawn_at is null order by o.created_at desc limit 1)) or (i.outcome in ('reassigned','rescheduled','transferred','cancelled','external') and m.kind in ('change','cancelled') and m.created_at>=c.created_at)) order by m.created_at desc limit 1))
  order by i.original->>'date', (i.original->>'start_min')::int)
  from temporu_team_private.absence_items i join public.appointments a on a.id=i.appointment_id where i.case_id=c.id),'[]'::jsonb))
  order by c.closed_at is null desc,c.created_at desc),'[]'::jsonb) into v
 from (select id,business_id,staff_id,staff_name,start_date,end_date,start_min,end_min,reason,created_at,released_at,closed_at
 from temporu_team_private.absence_cases where business_id=p_bid and (closed_at is null or created_at>now()-interval '90 days') order by created_at desc limit 100) c;
 return v;
end $function$;

CREATE OR REPLACE FUNCTION public.absence_list(p_bid uuid)
 RETURNS jsonb
 LANGUAGE sql
 VOLATILE
 SET search_path TO ''
AS $function$ select temporu_team_private.absence_list(p_bid) $function$;

CREATE OR REPLACE FUNCTION temporu_team_private.absence_public_offer(p_token text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare o temporu_team_private.absence_offers%rowtype;a public.appointments%rowtype; b uuid; opts jsonb;
begin
 if p_token is null or p_token!~'^[a-f0-9]{64}$' then return null;end if;
 select * into o from temporu_team_private.absence_offers where token=p_token;
 if not found then return null;end if;
 select ap.* into a from temporu_team_private.absence_items i join public.appointments ap on ap.id=i.appointment_id where i.id=o.item_id;
 if not found then return null;end if;
 select c.business_id into b from temporu_team_private.absence_items i join temporu_team_private.absence_cases c on c.id=i.case_id where i.id=o.item_id;
 if o.answered_at is not null then return jsonb_build_object('status',case when o.selected_id is null then 'response' else 'confirmed' end,'appointment',temporu_team_private.absence_snapshot(a));end if;
 if exists(select 1 from temporu_team_private.absence_items i where i.id=o.item_id and (i.finished_at is not null or temporu_team_private.absence_elapsed(i.original,a.date,a.end_min,a.status,i.outcome))) or o.withdrawn_at is not null or o.expires_at<=now() or a.status<>'confirmada' or (temporu_team_private.absence_snapshot(a)-'version') is distinct from o.expected then
  return jsonb_build_object('status','expired');end if;
 select coalesce(jsonb_agg(jsonb_build_object('id',x.id,'business_name',x.business_name,'staff_name',x.staff_name,'service_name',x.service_name,
 'day',x.day,'start_min',x.start_min,'duration',x.duration,'price',x.price,
 'available',exists(select 1 from temporu_team_private.absence_targets(b,o.item_id) t where t.bid=x.business_id and t.sid=x.staff_id and t.svc=x.service_id and t.price=x.price and t.dur=x.duration)
  and public.slot_free(x.business_id,x.staff_id,x.day,x.start_min,x.duration,a.id)) order by x.day,x.start_min),'[]'::jsonb) into opts
 from temporu_team_private.absence_options x where x.offer_id=o.id;
 return jsonb_build_object('status','open','appointment',temporu_team_private.absence_snapshot(a)-'version'-'id'-'business_id'-'staff_id'-'service_id','options',opts);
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
 if not p_online then perform temporu_team_private.absence_require(c.business_id,true);end if;
 if exists(select 1 from temporu_team_private.absence_items z where z.id=o.item_id and (z.finished_at is not null or temporu_team_private.absence_elapsed(z.original,a.date,a.end_min,a.status,z.outcome))) or o.withdrawn_at is not null or o.answered_at is not null or o.expires_at<=now() or (temporu_team_private.absence_snapshot(a)-'version') is distinct from o.expected or a.status<>'confirmada' then raise exception 'Esta propuesta ya no está vigente.';end if;
 for lk in select distinct q.b,q.d from (values(a.business_id,a.date),(x.business_id,x.day)) q(b,d) order by q.b,q.d loop
  perform pg_advisory_xact_lock(hashtext(lk.b::text),hashtext(lk.d::text));
 end loop;
 select * into t from temporu_team_private.absence_targets(c.business_id,i.id) z where z.bid=x.business_id and z.sid=x.staff_id and z.svc=x.service_id and z.price=x.price and z.dur=x.duration;
 if not found or not public.slot_free(x.business_id,x.staff_id,x.day,x.start_min,x.duration,a.id) then raise exception 'El horario ya no está disponible. Elige otra alternativa.';end if;
 before_data:=temporu_team_private.absence_snapshot(a);
 update public.appointments set business_id=x.business_id,staff_id=x.staff_id,staff_name=t.sname,service_id=x.service_id,service_name=t.vname,
  client_id=case when business_id=x.business_id then client_id else null end,date=x.day,start_min=x.start_min,end_min=x.start_min+x.duration,duration_min=x.duration,price_mxn=x.price
 where id=a.id returning * into a;
 update temporu_team_private.absence_offers set answered_at=now(),selected_id=x.id where id=o.id;
 update temporu_team_private.absence_items set outcome=case when before_data->>'business_id'<>a.business_id::text then 'transferred'
  when before_data->>'date'=a.date::text and (before_data->>'start_min')::int=a.start_min then 'reassigned' else 'rescheduled' end,
  accepted=true,contacted_at=case when p_online then now() else contacted_at end,contact_method=case when p_online then 'online' else contact_method end
 where id=i.id;
 insert into temporu_team_private.absence_history(case_id,item_id,event,actor,payload) values(c.id,i.id,'accepted',case when p_online then null else auth.uid() end,
 jsonb_build_object('before',before_data,'after',temporu_team_private.absence_snapshot(a),'online',p_online));
 return jsonb_build_object('status','confirmed','appointment',temporu_team_private.absence_snapshot(a));
exception when exclusion_violation or unique_violation then raise exception 'El horario o la reservación ya no está disponible. Vuelve a consultar.';
end $function$;

CREATE OR REPLACE FUNCTION temporu_team_private.absence_request_other(p_token text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare o temporu_team_private.absence_offers%rowtype;i temporu_team_private.absence_items%rowtype;a public.appointments%rowtype;
begin
 if p_token is null or p_token!~'^[a-f0-9]{64}$' then raise exception 'Propuesta no disponible.';end if;
 select * into o from temporu_team_private.absence_offers where token=p_token;
 if not found then raise exception 'Propuesta no disponible.';end if;
 select ap.* into a from temporu_team_private.absence_items x join public.appointments ap on ap.id=x.appointment_id where x.id=o.item_id for update of ap;
 select * into o from temporu_team_private.absence_offers where id=o.id for update;
 if o.answered_at is not null and o.selected_id is null then return jsonb_build_object('status','response');end if;
 if exists(select 1 from temporu_team_private.absence_items x where x.id=o.item_id and (x.finished_at is not null or temporu_team_private.absence_elapsed(x.original,a.date,a.end_min,a.status,x.outcome))) or o.withdrawn_at is not null or o.expires_at<=now() or o.answered_at is not null or a.status<>'confirmada' or (temporu_team_private.absence_snapshot(a)-'version') is distinct from o.expected then raise exception 'Propuesta no disponible.';end if;
 update temporu_team_private.absence_offers set answered_at=now() where id=o.id;
 update temporu_team_private.absence_items set outcome='response',contact_method='online',contacted_at=now() where id=o.item_id returning * into i;
 insert into temporu_team_private.absence_history(case_id,item_id,event) values(i.case_id,i.id,'request_other');
 return jsonb_build_object('status','response');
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
 if temporu_team_private.absence_elapsed(i.original,a.date,a.end_min,a.status,i.outcome) then return temporu_team_private.absence_list(p_bid);end if;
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

CREATE OR REPLACE FUNCTION temporu_team_private.absence_offer_create(p_bid uuid, p_item uuid, p_options jsonb, p_request uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare a public.appointments%rowtype; o temporu_team_private.absence_offers%rowtype; opt jsonb;t record; d date; m integer; c_id uuid;
begin
 perform temporu_team_private.absence_require(p_bid,true);
 if p_request is null or jsonb_typeof(p_options) is distinct from 'array' or jsonb_array_length(p_options) not between 1 and 12 then raise exception 'Selecciona entre 1 y 12 alternativas.';end if;
 select ap.* into a from temporu_team_private.absence_items i join temporu_team_private.absence_cases c on c.id=i.case_id join public.appointments ap on ap.id=i.appointment_id where c.business_id=p_bid and i.id=p_item and i.finished_at is null for update of ap;
 if not found or a.status<>'confirmada' then raise exception 'La cita ya no está disponible.';end if;
 if exists(select 1 from temporu_team_private.absence_items i where i.id=p_item and temporu_team_private.absence_elapsed(i.original,a.date,a.end_min,a.status,i.outcome)) then raise exception 'El horario original ya pasó. Actualiza la gestión.';end if;
 select case_id into c_id from temporu_team_private.absence_items where id=p_item;
 if exists(select 1 from temporu_team_private.absence_offers where id=p_request and item_id=p_item) then return temporu_team_private.absence_list(p_bid);end if;
 update temporu_team_private.absence_offers set withdrawn_at=now() where item_id=p_item and withdrawn_at is null and answered_at is null;
 insert into temporu_team_private.absence_offers(id,item_id,expected,expires_at,created_by) values(p_request,p_item,temporu_team_private.absence_snapshot(a)-'version',now()+interval '7 days',auth.uid()) returning * into o;
 for opt in select value from jsonb_array_elements(p_options) loop
  d:=(opt->>'day')::date;m:=(opt->>'start_min')::integer;
  select * into t from temporu_team_private.absence_targets(p_bid,p_item) x where x.bid=(opt->>'business_id')::uuid and x.sid=(opt->>'staff_id')::uuid and x.svc=(opt->>'service_id')::uuid;
  if not found or d<public.city_today() or d>public.city_today()+30 or not public.slot_free(t.bid,t.sid,d,m,t.dur,a.id) then raise exception 'Una alternativa ya no está disponible. Actualiza los horarios.';end if;
  insert into temporu_team_private.absence_options(offer_id,business_id,staff_id,service_id,day,start_min,duration,price,business_name,staff_name,service_name)
  values(o.id,t.bid,t.sid,t.svc,d,m,t.dur,t.price,t.bname,t.sname,t.vname);
 end loop;
 update temporu_team_private.absence_items set outcome='proposal',accepted=false,contacted_at=null,contacted_by=null,contact_method=null where id=p_item;
 insert into temporu_team_private.absence_history(case_id,item_id,event,actor,payload) values(c_id,p_item,'proposal',auth.uid(),jsonb_build_object('offer',o.id));
 if a.client_email is not null and not a.example then
  insert into temporu_team_private.appointment_mail_outbox(appointment_id,kind,event_key,recipient,payload)
  values(a.id,'proposal',o.id::text,a.client_email,temporu_team_private.absence_mail_payload(a)||jsonb_build_object('token',o.token,
   'options',(select jsonb_agg(to_jsonb(x)-'id'-'offer_id'-'business_id'-'staff_id'-'service_id') from temporu_team_private.absence_options x where x.offer_id=o.id)));
 end if;
 return temporu_team_private.absence_list(p_bid);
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
 if not found or p_day is null or p_day<public.city_today() or p_day>public.city_today()+30 then raise exception 'Revisa la fecha.';end if;
 select coalesce(jsonb_agg(to_jsonb(x) order by x.rank,x.load,x.start_min,x.staff_name),'[]'::jsonb) into v from (
  select t.bid business_id,t.sid staff_id,t.svc service_id,t.dur duration,t.price,
    t.bname business_name,t.sname staff_name,t.vname service_name,p_day as day,g start_min,
    case when t.bid=a.business_id and g=a.start_min and p_day=a.date then 0 when t.bid=a.business_id then 1 else 2 end rank,
    (select count(*) from public.appointments ap where ap.business_id=t.bid and ap.staff_id=t.sid and ap.date=p_day and ap.status='confirmada') load
  from temporu_team_private.absence_targets(p_bid,p_item) t cross join lateral (select h from public.businesses b cross join lateral jsonb_array_elements(b.hours) h where b.id=t.bid and (h->>'dow')::int=extract(dow from p_day)::int and not coalesce((h->>'closed')::boolean,false) limit 1) hours cross join lateral generate_series(public.hhmm_min(hours.h->>'open'),1439,15) g
  where public.slot_free(t.bid,t.sid,p_day,g,t.dur,a.id)
  order by rank,load,g,t.sname limit 250
 ) x;
 return v;
end $function$;

CREATE OR REPLACE FUNCTION public.appointment_mail_claim(p_code text DEFAULT NULL::text, p_token text DEFAULT NULL::text, p_appt uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare aid uuid; outbox temporu_team_private.appointment_mail_outbox%rowtype; 
begin
 if p_appt is not null then aid:=p_appt;
 elsif p_token~'^[a-f0-9]{64}$' then select i.appointment_id into aid from temporu_team_private.absence_offers o join temporu_team_private.absence_items i on i.id=o.item_id where o.token=p_token;
 elsif p_code~'^([ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{12}|[0-9A-F]{32})$' then select id into aid from public.appointments where code=p_code;
 end if;
 if aid is null then return null;end if;
 -- Discard stale proposal mail if replaced/answered before delivery, without emailing obsolete options.
 update temporu_team_private.appointment_mail_outbox m set state='sent',last_error='superseded' where m.appointment_id=aid and m.kind='proposal' and m.state in ('pending','failed')
   and not exists(select 1 from temporu_team_private.absence_offers o where o.id::text=m.event_key and o.withdrawn_at is null and o.answered_at is null and o.expires_at>now() and not exists(select 1 from temporu_team_private.absence_items i join public.appointments a on a.id=i.appointment_id where i.id=o.item_id and (i.finished_at is not null or temporu_team_private.absence_elapsed(i.original,a.date,a.end_min,a.status,i.outcome))));
 select * into outbox from temporu_team_private.appointment_mail_outbox m where m.appointment_id=aid and m.state in ('pending','failed')
 and m.attempts<5 order by m.created_at,m.id limit 1 for update skip locked;
 if not found then return null;end if;
 update temporu_team_private.appointment_mail_outbox set state='sending',claimed_at=now(),attempts=attempts+1 where id=outbox.id returning * into outbox;
 return to_jsonb(outbox);
end $function$;

CREATE OR REPLACE FUNCTION public.appointment_mail_claim_dispatch(p_dispatch uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare r temporu_team_private.appointment_mail_outbox%rowtype;
begin
 select * into r from temporu_team_private.appointment_mail_outbox where id=p_dispatch and state in ('pending','failed') and attempts<5 for update skip locked;
 if not found then return null;end if;
 if r.kind='proposal' and not exists(select 1 from temporu_team_private.absence_offers o where o.id::text=r.event_key and o.withdrawn_at is null and o.answered_at is null and o.expires_at>now() and not exists(select 1 from temporu_team_private.absence_items i join public.appointments a on a.id=i.appointment_id where i.id=o.item_id and (i.finished_at is not null or temporu_team_private.absence_elapsed(i.original,a.date,a.end_min,a.status,i.outcome)))) then
  update temporu_team_private.appointment_mail_outbox set state='sent',last_error='superseded' where id=r.id;return null;
 end if;
 update temporu_team_private.appointment_mail_outbox set state='sending',claimed_at=now(),attempts=attempts+1 where id=r.id returning * into r;
 return to_jsonb(r);
end $function$;

-- Reconcile existing QA records, without sending mail or changing appointments.
do $$ declare r record; begin for r in select distinct business_id from temporu_team_private.absence_cases loop perform temporu_team_private.absence_archive_elapsed(r.business_id);end loop;end $$;
