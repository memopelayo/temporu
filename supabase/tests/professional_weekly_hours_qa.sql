begin;
do $$
declare plan_name text; b record; st public.staff%rowtype; own uuid; svc public.services%rowtype; dy date; tm integer; r jsonb; req uuid; week jsonb; cs uuid; vacation_day date; vacation_tm int; n int:=0; 
begin
 foreach plan_name in array array['solo','barberia','pro'] loop
  select x.id,x.hours,al.slug,m.user_id into b from public.businesses x
  join public.business_members m on m.business_id=x.id and m.role='owner' and m.suspended_at is null
  join temporu_team_private.booking_aliases al on al.business_id=x.id
  where x.plan=plan_name and x.plan_status='activo' and exists(select 1 from public.staff ss where ss.business_id=x.id and ss.active) limit 1;
  if b.id is null then raise exception 'Missing owner fixture %',plan_name;end if;
  own:=b.user_id;
  perform set_config('request.jwt.claim.sub',own::text,true);
  perform set_config('request.jwt.claims',jsonb_build_object('sub',own,'role','authenticated')::text,true);
  select * into st from public.staff where business_id=b.id and active and weekly_hours is null limit 1;
  select * into svc from public.services where business_id=b.id and active limit 1;
  if st.id is null or svc.id is null then raise exception 'Missing professional fixture %',plan_name;end if;
  select public.city_today()+d,t into dy,tm from generate_series(7,13) d cross join generate_series(0,1425,15) t
   where public.slot_free(b.id,st.id,public.city_today()+d,t,svc.duration_min,null) order by d,t limit 1;
  if dy is null then raise exception 'No free slot in second week %',plan_name;end if;
  r:=public.public_book(b.slug,svc.id,st.id::text,dy,public.min_hhmm(tm),'QA horario','2220000198','qa-horario@example.invalid');
  select id into req from public.appointments where business_id=b.id and staff_id=st.id and date=dy and start_min=tm and client_name='QA horario';
  if req is null then raise exception 'Second week booking failed %',plan_name;end if;
  begin
   perform public.public_book(b.slug,svc.id,st.id::text,public.city_today()+14,public.min_hhmm(tm),'QA fuera','2220000199','qa-horario@example.invalid');
   raise exception 'Day 15 unexpectedly accepted';
  exception when raise_exception then if sqlerrm not like '%no está abierto para reservar%' then raise;end if;end;
  select jsonb_agg(jsonb_build_object('dow',d,'closed',d=extract(dow from dy)::int,'open','00:00','close','24:00')) into week from generate_series(0,6) d;
  r:=public.staff_weekly_hours_save(b.id,st.id,st.team_version,week,false);
  if (r->>'saved')::boolean or (r->>'affected')::int<1 then raise exception 'Missing conflict preview %',plan_name;end if;
  r:=public.staff_weekly_hours_save(b.id,st.id,st.team_version,week,true);
  if not (r->>'saved')::boolean or not exists(select 1 from temporu_team_private.absence_items i join temporu_team_private.absence_offers o on o.item_id=i.id join temporu_team_private.absence_cases c on c.id=i.case_id where i.appointment_id=req and c.reason='horario' and o.direct_rebook) then raise exception 'Missing direct rebooking for change %',plan_name;end if;
  if public.slot_free(b.id,st.id,dy,tm,svc.duration_min,req) then raise exception 'Rest day not blocked %',plan_name;end if;
  select * into st from public.staff where id=st.id;
  perform public.staff_weekly_hours_save(b.id,st.id,st.team_version,null,true);
  select public.city_today()+d,t into vacation_day,vacation_tm from generate_series(1,6) d cross join generate_series(0,1425,15) t
   where public.slot_free(b.id,st.id,public.city_today()+d,t,svc.duration_min,null) order by d,t limit 1;
  if vacation_day is null then raise exception 'No vacation fixture slot';end if;
  r:=public.public_book(b.slug,svc.id,st.id::text,vacation_day,public.min_hhmm(vacation_tm),'QA vacaciones','2220000197','qa-vacaciones@example.invalid');
  select id into req from public.appointments where business_id=b.id and staff_id=st.id and date=vacation_day and start_min=vacation_tm and client_name='QA vacaciones';
  cs:=gen_random_uuid();perform public.absence_register(b.id,st.id,vacation_day,0,vacation_day,1440,'vacaciones',cs);
  if public.slot_free(b.id,st.id,vacation_day,vacation_tm,svc.duration_min,req) or not exists(select 1 from temporu_team_private.absence_items i join temporu_team_private.absence_offers o on o.item_id=i.id where i.case_id=cs and i.appointment_id=req and o.direct_rebook) then raise exception 'Vacation not handled %',plan_name;end if;
  n:=n+1;
 end loop;
 if n<>3 then raise exception 'Expected three plans';end if;
 if has_function_privilege('anon','public.staff_weekly_hours_save(uuid,uuid,uuid,jsonb,boolean)','execute') then raise exception 'Anonymous write permitted';end if;
end $$;
select 'PASS: Solo/Team/Pro second-week booking, day 15 rejection, conflict preview, direct rebooking and vacation (rollback)' as result;
rollback;
