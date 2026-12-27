begin;
do $test$
declare bid uuid:=gen_random_uuid(); other uuid:=gen_random_uuid(); svc uuid; st uuid; old_st uuid; old_svc uuid; days jsonb; d date:=public.city_today()+1; s text:='qa-sec-'||left(replace(bid::text,'-',''),16); token text; ref text; new_ref text; old_maker text; legacy text:='QA'||left(translate(upper(replace(gen_random_uuid()::text,'-','')),'01','AB'),10); j jsonb; moved jsonb; cancelled jsonb;
begin
 select jsonb_agg(jsonb_build_object('dow',i,'open','09:00','close','19:00','closed',false) order by i) into days from generate_series(0,6) i;
 insert into public.businesses(id,slug,name,giro_id,hours,plan) values(bid,s,'QA booking security','barberia',days,'barberia'),(other,s||'-other','QA other','barberia',days,'barberia');
 insert into public.staff(business_id,name) values(bid,'Profesional QA') returning id into st;
 insert into public.services(business_id,name,duration_min,price_mxn) values(bid,'Corte QA',30,250) returning id into svc;
 insert into public.staff(business_id,name) values(other,'Profesional QA') returning id into old_st;
 insert into public.services(business_id,name,duration_min,price_mxn) values(other,'Corte QA',30,250) returning id into old_svc;
 insert into public.appointments(business_id,code,client_name,whatsapp,staff_id,staff_name,service_id,service_name,date,start_min,end_min,duration_min,status,source)
 values(other,legacy,'QA legacy','0000000002',old_st,'Profesional QA',old_svc,'Corte QA',d,720,750,30,'confirmada','linea');
 if has_function_privilege('anon','public.public_snapshot(uuid,text)','EXECUTE') or has_function_privilege('anon','public.make_code()','EXECUTE') then raise exception 'private helper grant'; end if;
 execute 'set local role anon';
 j:=public.public_book_attributed(s,svc,st::text,d,'10:00','QA visitante','0000000001',null,'messenger');
 token:=j->>'code';ref:=j->>'referenceCode';
 if token is null or token !~ '^[0-9A-F]{32}$' or ref is null or ref !~ '^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{6}$' or token=ref then raise exception 'token/reference incorrect'; end if;
 if public.public_appointment(ref) is not null or public.public_appointment(left(token,6)) is not null then raise exception 'short lookup accepted'; end if;
 begin perform public.public_cancel(ref);raise exception 'reference cancel accepted';exception when raise_exception then if sqlerrm<>'No hay una cita con ese código.' then raise; end if;end;
 begin perform public.public_reschedule(ref,d,'11:00');raise exception 'reference reschedule accepted';exception when raise_exception then if sqlerrm<>'No hay una cita con ese código.' then raise; end if;end;
 if public.public_appointment(token)->'appt'->>'referenceCode'<>ref then raise exception 'token lookup failed'; end if;
 if public.public_appointment(legacy)->'state'->'business'->>'id'<>other::text then raise exception 'legacy lookup failed'; end if;
 moved:=public.public_reschedule(token,d,'11:00');
 if moved->>'start'<>'11:00' or moved->>'referenceCode'<>ref or moved->>'code'<>token then raise exception 'reschedule failed'; end if;
 cancelled:=public.public_cancel(token);
 if cancelled->>'status'<>'cancelada' or cancelled->>'referenceCode'<>ref then raise exception 'cancel failed'; end if;
 execute 'reset role';
 begin
 insert into public.appointments(business_id,code,reference_code,client_name,staff_id,staff_name,service_id,service_name,date,start_min,end_min,duration_min,status,source)
 values(bid,public.make_code(),ref,'QA duplicate',st,'QA',svc,'QA',d,780,810,30,'confirmada','local');
 raise exception 'explicit duplicate reference accepted';
 exception when unique_violation then null; end;
 begin
 update public.appointments set reference_code='AAAAAA' where code=token;
 raise exception 'reference changed';
 exception when check_violation then null; end;
 select pg_get_functiondef('temporu_team_private.make_appointment_reference()'::regprocedure) into old_maker;
 perform set_config('temporu.qa_collision_ref',ref,true);
 perform set_config('temporu.qa_collision_attempt','0',true);
 execute $mock$create or replace function temporu_team_private.make_appointment_reference() returns text language plpgsql volatile set search_path='' as $body$
 begin
  if current_setting('temporu.qa_collision_attempt',true)='0' then
   perform set_config('temporu.qa_collision_attempt','1',true);
   return current_setting('temporu.qa_collision_ref',true);
  end if;
  return case when current_setting('temporu.qa_collision_ref',true)='AAAAAA' then 'BBBBBB' else 'AAAAAA' end;
 end $body$;$mock$;
 insert into public.appointments(business_id,code,client_name,staff_id,staff_name,service_id,service_name,date,start_min,end_min,duration_min,status,source)
 values(bid,public.make_code(),'QA new ref',st,'QA',svc,'QA',d,780,810,30,'confirmada','local') returning reference_code into new_ref;
 if new_ref is null or new_ref=ref or current_setting('temporu.qa_collision_attempt',true)<>'1' then raise exception 'collision not retried';end if;
 execute old_maker;
 if (select booking_origin from public.appointments where code=token)<>'messenger' then raise exception 'Grok attribution lost'; end if;
 if exists(select 1 from jsonb_array_elements(public.public_snapshot(other,null)->'state'->'appointments') a where a ? 'referenceCode' or a ? 'code') then raise exception 'availability leaks token'; end if;
 begin
 insert into public.appointments(business_id,code,client_name,staff_id,staff_name,service_id,service_name,date,start_min,end_min,duration_min,status,source)
 values(other,'QAABCD','QA reject',old_st,'QA',old_svc,'QA',d,780,810,30,'confirmada','local');
 raise exception 'short stored';
 exception when check_violation then null; end;
end $test$;
select 'ok' as pro_booking_security_qa;
rollback;
