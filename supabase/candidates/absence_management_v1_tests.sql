-- QA only, rollback all fixtures; no network delivery.
do $$
declare b uuid; own uuid; st uuid; svc uuid; dur int; cost int; svcname text; sname text; d date; m int;
 ap uuid:=gen_random_uuid(); ca uuid:=gen_random_uuid(); it uuid; off uuid:=gen_random_uuid(); tok text; opt uuid; f jsonb; choices jsonb; candidate jsonb; before_count int; code text:=upper(replace(gen_random_uuid()::text,'-','')); other uuid; bid uuid;
begin
 select bx.id,mem.user_id,s.id,s.name,v.id,v.duration_min,v.price_mxn,v.name,h.d,h.m
 into b,own,st,sname,svc,dur,cost,svcname,d,m
 from public.businesses bx join public.business_members mem on mem.business_id=bx.id and mem.role='owner' and mem.suspended_at is null
 join public.staff s on s.business_id=bx.id and s.active join public.services v on v.business_id=bx.id and v.active
 cross join lateral (select x::date d,g m from generate_series(public.city_today()+1,public.city_today()+7,interval '1 day') x
 cross join generate_series(480,1140,15) g where public.slot_free(bx.id,s.id,x::date,g,v.duration_min,null) limit 1) h
 where bx.plan='barberia' and bx.plan_status='activo' limit 1;
 if b is null then raise exception 'No fixture';end if;
 select user_id into other from public.business_members where user_id<>own and business_id<>b limit 1;
 insert into public.appointments(id,business_id,code,client_name,whatsapp,client_email,staff_id,staff_name,service_id,service_name,date,start_min,end_min,duration_min,price_mxn,source,status,reference_code)
 values(ap,b,code,'Fixture QA','0000000000','qa-fixture@example.invalid',st,sname,svc,svcname,d,m,m+dur,dur,cost,'local','confirmada','QAZ782');
 perform set_config('request.jwt.claim.sub',own::text,true);
 perform set_config('request.jwt.claims',jsonb_build_object('sub',own,'role','authenticated')::text,true);
 f:=public.absence_register(b,st,d,0,d,1440,'salud',ca);
 select id into it from temporu_team_private.absence_items where case_id=ca and appointment_id=ap;
 if it is null or public.slot_free(b,st,d,m,dur,ap) then raise exception 'Block/item missing';end if;
 begin insert into public.appointments(business_id,code,client_name,whatsapp,client_email,staff_id,service_id,service_name,date,start_min,end_min,duration_min,reference_code)
 values(b,upper(replace(gen_random_uuid()::text,'-','')),'Fixture blocked','0000000000','qa-fixture@example.invalid',st,svc,svcname,d,m,m+dur,dur,'QAZ783');raise exception 'Absent professional accepted booking';exception when others then if sqlerrm='Absent professional accepted booking' then raise;end if;end;
 choices:=public.absence_candidates(b,it,d);
 select x into candidate from jsonb_array_elements(choices) x where x->>'staff_id'<>st::text and x->>'business_id'=b::text and (x->>'start_min')::int=m limit 1;
 if candidate is null then select x into candidate from jsonb_array_elements(choices) x where x->>'staff_id'<>st::text and x->>'business_id'=b::text limit 1;end if;
 if candidate is null then raise exception 'No other staff candidate';end if;
 f:=public.absence_offer_create(b,it,jsonb_build_array(candidate),off);
 select token into tok from temporu_team_private.absence_offers where id=off;
 select id into opt from temporu_team_private.absence_options where offer_id=off;
 if (public.absence_public_offer(tok)->>'status')<>'open' then raise exception 'Offer invalid';end if;
 -- Simulate competing booking after email.
 insert into public.appointments(business_id,code,client_name,whatsapp,client_email,staff_id,service_id,service_name,date,start_min,end_min,duration_min,reference_code)
 values(b,upper(replace(gen_random_uuid()::text,'-','')),'Fixture competing','0000000000','qa-fixture@example.invalid',(candidate->>'staff_id')::uuid,svc,svcname,d,(candidate->>'start_min')::int,(candidate->>'start_min')::int+dur,dur,'QAZ784') returning id into bid;
 if (public.absence_public_offer(tok)->'options'->0->>'available')::boolean then raise exception 'Stale alternative marked free';end if;
 begin perform public.absence_accept(tok,opt);raise exception 'Accepted occupied alternative';exception when others then if sqlerrm='Accepted occupied alternative' then raise;end if;end;
 update public.appointments set status='cancelada' where id=bid;
 f:=public.absence_accept(tok,opt);
 if f->>'status'<>'confirmed' or (select staff_id from public.appointments where id=ap)=st then raise exception 'Selection did not update';end if;
 perform public.absence_accept(tok,opt);
 if (select count(*) from temporu_team_private.appointment_mail_outbox where appointment_id=ap and kind='change')<>1 then raise exception 'Duplicate change email';end if;
 if (select count(*) from temporu_team_private.appointment_mail_outbox where appointment_id=ap and kind='proposal')<>1 then raise exception 'Proposal mail missing';end if;
 perform public.absence_manual(b,it,'finish',null,null,false);
 if (select finished_at from temporu_team_private.absence_items where id=it) is null then raise exception 'Online contact not recognized';end if;
 perform public.absence_release(b,ca);
 if not public.slot_free(b,st,d,m,dur,ap) then raise exception 'Block did not release';end if;
 perform set_config('request.jwt.claim.sub',other::text,true);
 perform set_config('request.jwt.claims',jsonb_build_object('sub',other,'role','authenticated')::text,true);
 begin perform public.absence_list(b);raise exception 'Outsider got incident';exception when insufficient_privilege then null;end;
 if public.absence_public_offer(repeat('0',64)) is not null then raise exception 'Invalid token leaked';end if;
 if has_table_privilege('authenticated','temporu_team_private.absence_items','SELECT') or has_function_privilege('anon','public.absence_register(uuid,uuid,date,integer,date,integer,text,uuid)','EXECUTE') then raise exception 'Unexpected grants';end if;
end $$;
select 'PASS: absence; slot blocked; live offer; occupied selection rejected; confirmation idempotent; online contact; release; tenant/token isolation' as result;
