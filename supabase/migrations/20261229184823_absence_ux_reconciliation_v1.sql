CREATE OR REPLACE FUNCTION temporu_team_private.absence_register(p_bid uuid, p_staff uuid, p_from date, p_start integer, p_to date, p_end integer, p_reason text, p_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare d date; lo integer; hi integer; bl uuid; st text; a public.appointments%rowtype; v_now timestamp:=clock_timestamp() at time zone 'America/Mexico_City';
begin
 perform temporu_team_private.absence_require(p_bid,true);
 if p_id is null or p_staff is null or p_from is null or p_to is null or p_from<public.city_today() or p_to<p_from or p_to>p_from+31
   or p_start is null or p_end is null or p_reason is null or p_start not between 0 and 1439 or p_end not between 1 and 1440 or (p_from=p_to and p_end<=p_start)
   or p_reason not in ('imprevisto','salud','otro') then raise exception 'Revisa el periodo de ausencia.';end if;
 -- A single per-professional transaction lock serializes conflicting registrations.
 perform pg_advisory_xact_lock(hashtext(p_bid::text||':absence'),hashtext(p_staff::text));
 if exists(select 1 from temporu_team_private.absence_cases c where c.id=p_id and c.business_id=p_bid) then return temporu_team_private.absence_list(p_bid);end if;
 select s.name into st from public.staff s where s.id=p_staff and s.business_id=p_bid and s.active;
 if st is null then raise exception 'Profesional no disponible';end if;
 if exists(select 1 from temporu_team_private.absence_cases c where c.business_id=p_bid and c.staff_id=p_staff and c.released_at is null
 and (c.start_date::timestamp+make_interval(mins=>c.start_min)) < p_to::timestamp+make_interval(mins=>p_end)
 and (c.end_date::timestamp+make_interval(mins=>c.end_min)) > p_from::timestamp+make_interval(mins=>p_start)) then raise exception 'Ya existe una ausencia en ese periodo.';end if;
 insert into temporu_team_private.absence_cases(id,business_id,staff_id,staff_name,start_date,end_date,start_min,end_min,reason,created_by)
 values(p_id,p_bid,p_staff,st,p_from,p_to,p_start,p_end,p_reason,auth.uid());
 for d in select gs::date from generate_series(p_from,p_to,interval '1 day') gs loop
  perform pg_advisory_xact_lock(hashtext(p_bid::text),hashtext(d::text));
  lo:=case when d=p_from then p_start else 0 end;hi:=case when d=p_to then p_end else 1440 end;bl:=gen_random_uuid();
  insert into public.blocks(id,business_id,staff_id,kind,block_date,start_min,end_min)
  values(bl,p_bid,p_staff,case when lo=0 and hi=1440 then 'dia' else 'horas' end,d,lo,hi);
  insert into temporu_team_private.absence_blocks(case_id,block_id) values(p_id,bl);
  for a in select * from public.appointments x where x.business_id=p_bid and x.staff_id=p_staff and x.date=d and x.status='confirmada'
    and x.start_min<hi and x.end_min>lo and x.date::timestamp+make_interval(mins=>x.end_min)>v_now loop
   insert into temporu_team_private.absence_items(case_id,appointment_id,original) values(p_id,a.id,temporu_team_private.absence_snapshot(a)) on conflict do nothing;
  end loop;
 end loop;
 insert into temporu_team_private.absence_history(case_id,event,actor) values(p_id,'registered',auth.uid());
 update temporu_team_private.absence_cases set closed_at=now() where id=p_id and not exists(select 1 from temporu_team_private.absence_items where case_id=p_id);
 return temporu_team_private.absence_list(p_bid);
end $function$

;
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
end $function$

;
