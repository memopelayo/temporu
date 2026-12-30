begin;
do $$
declare b record; own uuid; svc uuid; dur integer; st uuid; day date; tm integer; req uuid; caseid uuid; itemid uuid; got int:=0; res jsonb; staff_count int;
begin
 for b in select id,plan from public.businesses where plan in ('solo','barberia') and plan_status='activo' loop
  select m.user_id into own from public.business_members m where m.business_id=b.id and m.role='owner' and m.suspended_at is null limit 1;
  select s.id,s.duration_min into svc,dur from public.services s where s.business_id=b.id and s.active limit 1;
  select s.id into st from public.staff s where s.business_id=b.id and s.active limit 1;
  if own is null or svc is null or st is null then raise exception 'Incomplete % QA fixture',b.plan;end if;
  perform set_config('request.jwt.claim.sub',own::text,true);
  perform set_config('request.jwt.claims',jsonb_build_object('sub',own,'role','authenticated')::text,true);
  select public.city_today()+d,t into day,tm from generate_series(1,7) d cross join generate_series(0,1425,15) t where temporu_team_private.exception_slot_free(b.id,st,public.city_today()+d,t,dur,'local') order by d,t limit 1;
  if day is null then raise exception 'No exception slot';end if;
  req:=gen_random_uuid();
  res:=public.team_admin_book_exception(b.id,req,null,'QA excepcional','2220000000',svc,st,day,tm,'local',null,'QA','');
  if res->>'id'<>req::text or exists(select 1 from temporu_team_private.agenda_notifications where appointment_id=req and outside_hours and recipient_user_id is not null) then raise exception 'Bad owner exception';end if;
  select public.city_today()+d,t into day,tm from generate_series(1,7) d cross join generate_series(0,1425,15) t where public.slot_free(b.id,st,public.city_today()+d,t,dur,null) order by d,t limit 1;
  if day is null then raise exception 'No normal slot';end if;
  req:=gen_random_uuid();
  insert into public.appointments(id,business_id,code,client_name,whatsapp,staff_id,staff_name,service_id,service_name,date,start_min,end_min,duration_min,price_mxn,source)
   select req,b.id,public.make_code(),'QA ausencia','2220000000',st,ss.name,svc,sv.name,day,tm,tm+dur,dur,sv.price_mxn,'local' from public.staff ss,public.services sv where ss.id=st and sv.id=svc;
  caseid:=gen_random_uuid();
  res:=public.absence_register(b.id,st,day,0,day,1440,'imprevisto',caseid);
  select i.id into itemid from temporu_team_private.absence_items i where i.case_id=caseid and i.appointment_id=req;
  if itemid is null or not exists(select 1 from temporu_team_private.absence_offers o where o.item_id=itemid and o.direct_rebook) then raise exception 'No direct rebooking %',b.plan;end if;
  if public.slot_free(b.id,st,day,tm,dur,null) then raise exception 'Absence not blocked';end if;
  if exists(select 1 from temporu_team_private.absence_targets(b.id,itemid) t where t.bid<>b.id or (b.plan='solo' and t.sid<>st)) then raise exception 'Cross-plan leak';end if;
  perform public.absence_release(b.id,caseid);
  got:=got+1;
 end loop;
 if got<>2 then raise exception 'Expected Solo and Team QA fixtures';end if;
end $$;
select 'PASS Solo and Team: exception, direct absence link, local target scope and release (rollback)' as result;
rollback;