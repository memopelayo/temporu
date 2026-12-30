-- Direct rebooking: keep the original appointment ID and transactional outbox.
ALTER TABLE temporu_team_private.absence_offers ADD COLUMN IF NOT EXISTS direct_rebook boolean NOT NULL DEFAULT false;
CREATE OR REPLACE FUNCTION temporu_team_private.absence_open_direct(p_bid uuid,p_case uuid)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
declare r record; a public.appointments%rowtype; o temporu_team_private.absence_offers%rowtype; n integer:=0;
begin
 perform temporu_team_private.absence_require(p_bid,true);
 for r in select i.id,i.original,i.appointment_id from temporu_team_private.absence_items i
 join temporu_team_private.absence_cases c on c.id=i.case_id where c.id=p_case and c.business_id=p_bid
 and i.finished_at is null and i.outcome in ('pending','response') order by i.id for update of i loop
 select * into a from public.appointments where id=r.appointment_id for update;
 if not found or a.status<>'confirmada' or (temporu_team_private.absence_snapshot(a)-'version') is distinct from (r.original-'version')
 or a.date::timestamp+make_interval(mins=>a.start_min)<=(clock_timestamp() at time zone 'America/Mexico_City')
 or exists(select 1 from temporu_team_private.absence_items i join temporu_team_private.absence_offers f on f.item_id=i.id where i.appointment_id=a.id and i.finished_at is null and f.withdrawn_at is null and f.answered_at is null and f.expires_at>now()) then continue;end if;
 insert into temporu_team_private.absence_offers(item_id,expected,expires_at,created_by,direct_rebook)
 values(r.id,temporu_team_private.absence_snapshot(a)-'version',greatest(now()+interval '7 days',(a.date+7)::timestamp at time zone 'America/Mexico_City'),auth.uid(),true) returning * into o;
 update temporu_team_private.absence_items set outcome='proposal',accepted=false,contacted_at=null,contacted_by=null,contact_method=null where id=r.id;
 insert into temporu_team_private.absence_history(case_id,item_id,event,actor,payload) values(p_case,r.id,'proposal',auth.uid(),jsonb_build_object('offer',o.id,'direct_rebook',true));
 if nullif(btrim(a.client_email),'') is not null and not a.example then
 insert into temporu_team_private.appointment_mail_outbox(appointment_id,kind,event_key,recipient,payload)
 values(a.id,'proposal',o.id::text,a.client_email,temporu_team_private.absence_mail_payload(a)||jsonb_build_object('token',o.token,'options','[]'::jsonb,'direct_rebook',true));
 end if;
 n:=n+1;
 end loop;
 return n;
end $$;
REVOKE ALL ON FUNCTION temporu_team_private.absence_open_direct(uuid,uuid) FROM public,anon,authenticated;
CREATE OR REPLACE FUNCTION public.absence_start_rebooking(p_bid uuid,p_case uuid) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
begin
 perform temporu_team_private.absence_open_direct(p_bid,p_case);
 return temporu_team_private.absence_list(p_bid);
end $$;
REVOKE ALL ON FUNCTION public.absence_start_rebooking(uuid,uuid) FROM public,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.absence_start_rebooking(uuid,uuid) TO authenticated;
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
 perform temporu_team_private.absence_open_direct(p_bid,p_id);
 return temporu_team_private.absence_list(p_bid);
end $function$
;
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
 if o.direct_rebook and o.withdrawn_at is not null and exists(select 1 from temporu_team_private.absence_history h where h.item_id=o.item_id and h.event='return_auto_preserved') and (temporu_team_private.absence_snapshot(a)-'version')=o.expected and a.status='confirmada' then return jsonb_build_object('status','confirmed','appointment',temporu_team_private.absence_snapshot(a)-'version'-'id'-'business_id'-'staff_id'-'service_id','restored',true);end if;
 if o.answered_at is not null then return jsonb_build_object('status',case when o.selected_id is null then 'response' else 'confirmed' end,'appointment',temporu_team_private.absence_snapshot(a));end if;
 if exists(select 1 from temporu_team_private.absence_items i where i.id=o.item_id and (i.finished_at is not null or (i.outcome<>'proposal' and temporu_team_private.absence_elapsed(i.original,a.date,a.end_min,a.status,i.outcome)))) or o.withdrawn_at is not null or o.expires_at<=now() or a.status<>'confirmada' or (temporu_team_private.absence_snapshot(a)-'version') is distinct from o.expected then
  return jsonb_build_object('status','expired');end if;
 select coalesce(jsonb_agg(jsonb_build_object('id',x.id,'business_name',x.business_name,'staff_name',x.staff_name,'service_name',x.service_name,
 'day',x.day,'start_min',x.start_min,'duration',x.duration,'price',x.price,
 'available',exists(select 1 from temporu_team_private.absence_targets(b,o.item_id) t where t.bid=x.business_id and t.sid=x.staff_id and t.svc=x.service_id and t.price=x.price and t.dur=x.duration)
  and x.day::timestamp+make_interval(mins=>x.start_min)>(now() at time zone 'America/Mexico_City') and public.slot_free(x.business_id,x.staff_id,x.day,x.start_min,x.duration,a.id)) order by x.day,x.start_min),'[]'::jsonb) into opts
 from temporu_team_private.absence_options x where x.offer_id=o.id;
 return jsonb_build_object('status','open','direct_rebook',o.direct_rebook,'appointment',temporu_team_private.absence_snapshot(a)-'version'-'id'-'business_id'-'staff_id'-'service_id','options',opts);
end $function$
;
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
    'offer',(select jsonb_build_object('token',o.token,'direct_rebook',o.direct_rebook,'expires_at',o.expires_at,'answered_at',o.answered_at,'options',coalesce((select jsonb_agg(jsonb_build_object('day',x.day,'start_min',x.start_min,'staff_name',x.staff_name,'business_name',x.business_name,'price',x.price,'duration',x.duration) order by x.day,x.start_min) from temporu_team_private.absence_options x where x.offer_id=o.id),'[]'::jsonb)) from temporu_team_private.absence_offers o where o.item_id=i.id and o.withdrawn_at is null order by o.created_at desc limit 1),
    'mail',(select m.state from temporu_team_private.appointment_mail_outbox m where m.appointment_id=a.id and ((i.outcome='proposal' and m.kind='proposal' and m.event_key=(select o.id::text from temporu_team_private.absence_offers o where o.item_id=i.id and o.withdrawn_at is null order by o.created_at desc limit 1)) or (i.outcome in ('reassigned','rescheduled','transferred','cancelled','external') and m.kind in ('change','cancelled') and m.created_at>=c.created_at)) order by m.created_at desc limit 1))
  order by i.original->>'date', (i.original->>'start_min')::int)
  from temporu_team_private.absence_items i join public.appointments a on a.id=i.appointment_id where i.case_id=c.id),'[]'::jsonb))
  order by c.closed_at is null desc,c.created_at desc),'[]'::jsonb) into v
 from (select id,business_id,staff_id,staff_name,start_date,end_date,start_min,end_min,reason,created_at,released_at,closed_at
 from temporu_team_private.absence_cases where business_id=p_bid and (closed_at is null or created_at>now()-interval '90 days') order by created_at desc limit 100) c;
 return v;
end $function$;
CREATE OR REPLACE FUNCTION temporu_team_private.absence_reconcile_return(p_bid uuid, p_staff uuid)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare r record; n integer:=0;
begin
 -- Only trusted callers (release RPC or controlled migration) hold business lock.
 for r in
  select i.id,i.case_id,a.id as aid from temporu_team_private.absence_items i
  join temporu_team_private.absence_cases c on c.id=i.case_id
  join public.appointments a on a.id=i.appointment_id
  where c.business_id=p_bid and c.staff_id=p_staff and c.released_at is not null
   and i.finished_at is null and i.outcome in ('pending','proposal') and i.contacted_at is null
   and a.status='confirmada' and a.business_id=p_bid and a.staff_id=p_staff
   and a.date::timestamp+make_interval(mins=>a.start_min)>(clock_timestamp() at time zone 'America/Mexico_City')
   and (temporu_team_private.absence_snapshot(a)-'version')=(i.original-'version')
   and exists(select 1 from public.staff s where s.id=a.staff_id and s.business_id=a.business_id and s.active)
   and not exists(select 1 from public.blocks b where b.business_id=a.business_id and (b.staff_id is null or b.staff_id=a.staff_id)
     and (b.kind='dia' and b.block_date=a.date or (b.kind='comida' or b.kind='horas' and b.block_date=a.date) and b.start_min<a.end_min and b.end_min>a.start_min))
   and not exists(select 1 from public.appointments x where x.id<>a.id and x.business_id=a.business_id and x.staff_id=a.staff_id and x.date=a.date and x.status<>'cancelada' and x.start_min<a.end_min and x.end_min>a.start_min)
   -- A proposal/contact on any unfinished duplicate incident may have reached
   -- the client. Never silently close these, even if the original stayed put.
   and not exists(select 1 from temporu_team_private.absence_items sibling where sibling.appointment_id=a.id
     and sibling.finished_at is null and sibling.id<>i.id and (sibling.contacted_at is not null or sibling.outcome<>'pending'))
   and not exists(select 1 from temporu_team_private.absence_offers o where o.item_id=i.id and not o.direct_rebook)
   and not exists(select 1 from temporu_team_private.absence_offers o where o.item_id=i.id and o.answered_at is not null)
  order by i.id for update of i,a skip locked
 loop
  update temporu_team_private.absence_offers set withdrawn_at=now() where item_id=r.id and withdrawn_at is null and answered_at is null;
  insert into temporu_team_private.appointment_mail_outbox(appointment_id,kind,event_key,recipient,payload)
  select a.id,'change','return:'||r.id::text,a.client_email,temporu_team_private.absence_mail_payload(a)||jsonb_build_object('restored',true)
  from public.appointments a where a.id=r.aid and nullif(btrim(a.client_email),'') is not null and not a.example
  and exists(select 1 from temporu_team_private.absence_offers o join temporu_team_private.appointment_mail_outbox m on m.event_key=o.id::text and m.kind='proposal' where o.item_id=r.id and m.state in ('sent','sending','unknown') and coalesce(m.last_error,'')<>'superseded')
  on conflict do nothing;
  update temporu_team_private.absence_items set outcome='external',finished_at=now() where id=r.id;
  insert into temporu_team_private.absence_history(case_id,item_id,event,actor,payload)
  values(r.case_id,r.id,'return_auto_preserved',auth.uid(),jsonb_build_object('reason','unchanged_future_appointment'));
  n:=n+1;
 end loop;
 update temporu_team_private.absence_cases c set closed_at=coalesce(c.closed_at,now())
 where c.business_id=p_bid and c.staff_id=p_staff and c.released_at is not null and c.closed_at is null
 and not exists(select 1 from temporu_team_private.absence_items i where i.case_id=c.id and i.finished_at is null);
 return n;
end $function$
;
CREATE OR REPLACE FUNCTION temporu_team_private.absence_accept_other_impl(p_token text,p_business uuid,p_staff uuid,p_service uuid,p_day date,p_start integer,p_price integer,p_online boolean)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
declare o temporu_team_private.absence_offers%rowtype; a public.appointments%rowtype; bid uuid;t record; chosen uuid; aid uuid;
begin
 if p_token is null or p_token!~'^[a-f0-9]{64}$' or p_day is null or p_day<public.city_today() or p_day>public.city_today()+30 or p_start is null or p_start not between 0 and 1439 then raise exception 'La alternativa no está disponible.';end if;
 select * into o from temporu_team_private.absence_offers where token=p_token;
 if not found then raise exception 'La propuesta no está vigente.';end if;
 select c.business_id,i.appointment_id into bid,aid from temporu_team_private.absence_items i join temporu_team_private.absence_cases c on c.id=i.case_id where i.id=o.item_id;
 select * into a from public.appointments where id=aid;
 -- Follow the same lock order as ordinary acceptance.
 perform 1 from public.businesses b where b.id in (a.business_id,p_business) order by b.id for update;
 select * into a from public.appointments where id=aid for update;
 select * into o from temporu_team_private.absence_offers where token=p_token for update;
 if o.answered_at is not null and o.selected_id is not null and exists(select 1 from temporu_team_private.absence_options x where x.id=o.selected_id and x.business_id=p_business and x.staff_id=p_staff and x.service_id=p_service and x.day=p_day and x.start_min=p_start and x.price=p_price) then return temporu_team_private.absence_public_offer(p_token);end if;
 if coalesce(temporu_team_private.absence_public_offer(p_token)->>'status','')<>'open' then raise exception 'La propuesta ya no está vigente.';end if;
 select * into t from temporu_team_private.absence_targets(bid,o.item_id) z where z.bid=p_business and z.sid=p_staff and z.svc=p_service and z.price=p_price and z.dur=a.duration_min;
 if not found or p_day::timestamp+make_interval(mins=>p_start)<=(clock_timestamp() at time zone 'America/Mexico_City') or not public.slot_free(t.bid,t.sid,p_day,p_start,t.dur,a.id) then raise exception 'Este horario ya no está disponible.';end if;
 if not exists(select 1 from jsonb_array_elements(temporu_team_private.absence_other_candidates(p_token,p_day)) x where (x->>'business_id')::uuid=p_business and (x->>'staff_id')::uuid=p_staff and (x->>'service_id')::uuid=p_service and (x->>'start_min')::integer=p_start and (x->>'price')::integer=p_price) then raise exception 'Selecciona un horario disponible.';end if;
 insert into temporu_team_private.absence_options(offer_id,business_id,staff_id,service_id,day,start_min,duration,price,business_name,staff_name,service_name)
 values(o.id,t.bid,t.sid,t.svc,p_day,p_start,t.dur,t.price,t.bname,t.sname,t.vname) on conflict(offer_id,business_id,staff_id,day,start_min) do nothing returning id into chosen;
 if chosen is null then select id into chosen from temporu_team_private.absence_options where offer_id=o.id and business_id=p_business and staff_id=p_staff and day=p_day and start_min=p_start and service_id=p_service and price=p_price;end if;
 return temporu_team_private.absence_apply_option(o.id,chosen,p_online);
end $$;
REVOKE ALL ON FUNCTION temporu_team_private.absence_accept_other_impl(text,uuid,uuid,uuid,date,integer,integer,boolean) FROM public,anon,authenticated;
CREATE OR REPLACE FUNCTION temporu_team_private.absence_accept_other(p_token text,p_business uuid,p_staff uuid,p_service uuid,p_day date,p_start integer,p_price integer)
RETURNS jsonb LANGUAGE sql SECURITY DEFINER SET search_path='' AS $$ select temporu_team_private.absence_accept_other_impl(p_token,p_business,p_staff,p_service,p_day,p_start,p_price,true) $$;
CREATE OR REPLACE FUNCTION public.absence_manual_rebook(p_bid uuid,p_item uuid,p_business uuid,p_staff uuid,p_service uuid,p_day date,p_start integer,p_price integer,p_method text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
declare tok text; res jsonb;
begin
 if not temporu_team_private.absence_can(p_bid,true) then raise exception 'Sin acceso' using errcode='42501';end if;
 if p_method is null or p_method not in ('phone','whatsapp','email','in_person','other') then raise exception 'Confirma el medio de aceptación.';end if;
 select o.token into tok from temporu_team_private.absence_offers o join temporu_team_private.absence_items i on i.id=o.item_id join temporu_team_private.absence_cases c on c.id=i.case_id where c.business_id=p_bid and i.id=p_item and i.finished_at is null and o.withdrawn_at is null and o.answered_at is null order by o.created_at desc limit 1;
 if tok is null then raise exception 'No hay un enlace vigente.';end if;
 res:=temporu_team_private.absence_accept_other_impl(tok,p_business,p_staff,p_service,p_day,p_start,p_price,false);
 update temporu_team_private.absence_items set contacted_at=now(),contacted_by=auth.uid(),contact_method=p_method where id=p_item;
 return temporu_team_private.absence_list(p_bid);
end $$;
REVOKE ALL ON FUNCTION public.absence_manual_rebook(uuid,uuid,uuid,uuid,uuid,date,integer,integer,text) FROM public,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.absence_manual_rebook(uuid,uuid,uuid,uuid,uuid,date,integer,integer,text) TO authenticated;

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
   and not exists(select 1 from temporu_team_private.absence_offers o where o.id::text=m.event_key and o.withdrawn_at is null and o.answered_at is null and o.expires_at>now() and not exists(select 1 from temporu_team_private.absence_items i join public.appointments a on a.id=i.appointment_id where i.id=o.item_id and (i.finished_at is not null or (not o.direct_rebook and temporu_team_private.absence_elapsed(i.original,a.date,a.end_min,a.status,i.outcome)))));
 select * into outbox from temporu_team_private.appointment_mail_outbox m where m.appointment_id=aid and m.state in ('pending','failed')
 and m.attempts<5 order by m.created_at,m.id limit 1 for update skip locked;
 if not found then return null;end if;
 update temporu_team_private.appointment_mail_outbox set state='sending',claimed_at=now(),attempts=attempts+1 where id=outbox.id returning * into outbox;
 return to_jsonb(outbox);
end $function$
;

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
 if r.kind='proposal' and not exists(select 1 from temporu_team_private.absence_offers o where o.id::text=r.event_key and o.withdrawn_at is null and o.answered_at is null and o.expires_at>now() and not exists(select 1 from temporu_team_private.absence_items i join public.appointments a on a.id=i.appointment_id where i.id=o.item_id and (i.finished_at is not null or (not o.direct_rebook and temporu_team_private.absence_elapsed(i.original,a.date,a.end_min,a.status,i.outcome))))) then
  update temporu_team_private.appointment_mail_outbox set state='sent',last_error='superseded' where id=r.id;return null;
 end if;
 update temporu_team_private.appointment_mail_outbox set state='sending',claimed_at=now(),attempts=attempts+1 where id=r.id returning * into r;
 return to_jsonb(r);
end $function$
;
