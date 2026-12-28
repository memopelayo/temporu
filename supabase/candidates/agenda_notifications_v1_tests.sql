-- Run in QA transaction followed by ROLLBACK. No data is retained.
do $test$
declare b uuid; owner_id uuid; outsider uuid; staff uuid; svc uuid; a uuid:=gen_random_uuid(); f jsonb; ids uuid[]; before_count bigint;
begin
  select ap.business_id,m.user_id,ap.staff_id,ap.service_id into b,owner_id,staff,svc
  from public.appointments ap join public.business_members m on m.business_id=ap.business_id and m.role='owner'
  join public.businesses biz on biz.id=ap.business_id and biz.plan='barberia'
  where ap.staff_id is not null and ap.service_id is not null and m.suspended_at is null
  order by ap.created_at limit 1;
  if b is null then raise exception 'No QA fixture';end if;
  select m.user_id into outsider from public.business_members m where m.user_id<>owner_id
    and not exists(select 1 from public.business_members other where other.business_id=b and other.user_id=m.user_id) limit 1;
  if outsider is null then raise exception 'No QA outsider fixture';end if;
  select count(*) into before_count from temporu_team_private.agenda_notifications where business_id=b;
  insert into public.appointments(id,business_id,code,client_name,whatsapp,staff_id,staff_name,service_id,service_name,date,start_min,end_min,duration_min,price_mxn,status,source,example,reference_code)
    values(a,b,replace(gen_random_uuid()::text,'-',''),'Fixture QA','',staff,'Profesional QA',svc,'Servicio QA',current_date+3650,600,630,30,0,'confirmada','linea',false,'QAZ782');
  update public.appointments set date=current_date+3651,start_min=660,end_min=690 where id=a;
  update public.appointments set status='cancelada' where id=a;
  update public.appointments set notes='No debe generar evento' where id=a;
  if (select count(*) from temporu_team_private.agenda_notifications where appointment_id=a)<>3 then raise exception 'Expected exactly three events';end if;
  perform set_config('request.jwt.claim.sub',owner_id::text,true);
  perform set_config('request.jwt.claims',jsonb_build_object('sub',owner_id,'role','authenticated')::text,true);
  f:=public.agenda_notifications_feed(b);
  if (f->>'unread')::bigint<3 then raise exception 'Owner feed missing events';end if;
  select array_agg(id) into ids from temporu_team_private.agenda_notifications where appointment_id=a;
  f:=public.agenda_notifications_ack(b,ids);
  if (select count(*) from temporu_team_private.agenda_notification_reads r where r.notification_id=any(ids) and r.user_id=owner_id)<>3 then raise exception 'Read markers missing';end if;
  perform set_config('request.jwt.claim.sub',outsider::text,true);
  perform set_config('request.jwt.claims',jsonb_build_object('sub',outsider,'role','authenticated')::text,true);
  begin perform public.agenda_notifications_feed(b);raise exception 'Outsider got feed';exception when insufficient_privilege then null;end;
  begin perform public.agenda_notifications_ack(b,ids);raise exception 'Outsider acknowledged';exception when insufficient_privilege then null;end;
  insert into public.business_members(business_id,user_id,role) values(b,outsider,'admin');
  insert into temporu_team_private.admin_permissions(business_id,user_id,permission,granted_by)
    values(b,outsider,'agenda.view',owner_id) on conflict do nothing;
  f:=public.agenda_notifications_feed(b);
  if (f->>'unread')::bigint<3 then raise exception 'Admin was denied or inherited owner reads';end if;
  perform public.agenda_notifications_ack(b,ids);
  if (select count(*) from temporu_team_private.agenda_notification_reads r where r.notification_id=any(ids) and r.user_id=outsider)<>3 then raise exception 'Per-user read markers missing';end if;
  update public.business_members set suspended_at=now() where business_id=b and user_id=outsider;
  begin perform public.agenda_notifications_feed(b);raise exception 'Suspended admin got feed';exception when insufficient_privilege then null;end;
  if has_function_privilege('anon','public.agenda_notifications_feed(uuid)','EXECUTE') or has_table_privilege('authenticated','temporu_team_private.agenda_notifications','SELECT') then raise exception 'Leaked grants';end if;
  if (select count(*) from temporu_team_private.agenda_notifications where business_id=b)<>before_count+3 then raise exception 'Unexpected event count';end if;
end
$test$;
select 'agenda_notifications: create/reschedule/cancel, owner/admin separate reads, suspension/isolation, no direct grants' as passed;
