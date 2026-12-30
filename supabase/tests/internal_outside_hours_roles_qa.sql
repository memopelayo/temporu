begin;
do $$
declare brand uuid; bid uuid; own uuid; mgr uuid; adm uuid; roles uuid[]; targets uuid[]; actor uuid; expected uuid; i integer; req uuid; st uuid; svc uuid; dur integer; day date; tm integer; result jsonb; target uuid; n integer; other uuid;
begin
 select aa.brand_id,aa.local_id,aa.user_id into brand,bid,adm from temporu_pro.assignments aa where aa.local_id is not null and 'appointments'=any(aa.permissions) limit 1;
 select aa.user_id into mgr from temporu_pro.assignments aa where aa.brand_id=brand and aa.local_id is null and 'appointments'=any(aa.permissions) limit 1;
 select m.user_id into own from public.business_members m where m.business_id=brand and m.role='owner' and m.suspended_at is null limit 1;
 if own is null or mgr is null or adm is null then raise exception 'Missing QA role fixture'; end if;
 select s.id,s.duration_min into svc,dur from public.services s where s.business_id=bid and s.active limit 1;
 select s.id into st from public.staff s where s.business_id=bid and s.active limit 1;
 roles:=array[own,mgr,adm];targets:=array[null::uuid,own,mgr];
 for i in 1..3 loop
  actor:=roles[i];expected:=targets[i];
  perform set_config('request.jwt.claim.sub',actor::text,true);
  perform set_config('request.jwt.claims',jsonb_build_object('sub',actor,'role','authenticated')::text,true);
  select public.city_today()+d,t into day,tm from generate_series(1,5) d cross join generate_series(0,1425,15) t where temporu_team_private.exception_slot_free(bid,st,public.city_today()+d,t,dur,'local') and not public.slot_free(bid,st,public.city_today()+d,t,dur,null) order by d,t limit 1;
  if day is null then raise exception 'No exceptional fixture slot';end if;
  req:=gen_random_uuid();
  result:=public.team_admin_book_exception(bid,req,null,'QA excepcional','2220000000',svc,st,day,tm,'local',null,'Prueba controlada','');
  if result->>'id'<>req::text then raise exception 'Wrong appointment';end if;
  result:=public.team_admin_book_exception(bid,req,null,'QA excepcional','2220000000',svc,st,day,tm,'local',null,'Prueba controlada','');
  select count(*),min(recipient_user_id::text)::uuid into n,target from temporu_team_private.agenda_notifications where appointment_id=req and kind='new' and outside_hours;
  if n<>1 or target is distinct from expected then raise exception 'Wrong supervisor %',i;end if;
  if (select count(*) from temporu_team_private.audit_events where target_id=req and event='appointment.outside_hours')<>1 then raise exception 'Duplicate audit';end if;
  if public.slot_free(bid,st,day,tm,dur,null) then raise exception 'Public availability changed';end if;
 end loop;
 perform set_config('request.jwt.claim.sub',gen_random_uuid()::text,true);
 perform set_config('request.jwt.claims',jsonb_build_object('sub',current_setting('request.jwt.claim.sub'),'role','authenticated')::text,true);
 begin
  perform public.team_admin_book_exception(bid,gen_random_uuid(),null,'QA denial','2220000000',svc,st,day,tm,'local',null,'Prueba controlada','');
  raise exception 'Outsider allowed';
 exception when insufficient_privilege then null;end;
 if has_function_privilege('anon','public.team_admin_book_exception(uuid,uuid,uuid,text,text,uuid,uuid,date,integer,text,text,text,text)','execute') then raise exception 'Anonymous execute granted';end if;
 raise notice 'PASS: owner, manager, local admin, one notification, idempotence, outsider denial, public slot unchanged';
end $$;
select 'PASS role routing and idempotence (rollback)' as result;
rollback;