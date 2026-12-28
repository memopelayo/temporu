-- QA only; run inside BEGIN / ROLLBACK. No test notices persist.
do $test$
declare
  brand uuid; loc uuid; gm uuid; owner_id uuid; local_admin uuid; admin_loc uuid;
  demand uuid:=gen_random_uuid(); capacity uuid:=gen_random_uuid(); finance uuid:=gen_random_uuid(); critical uuid:=gen_random_uuid();
  private_notice uuid:=gen_random_uuid(); invalid_brand uuid:=gen_random_uuid(); f jsonb; p date:=current_date-1000;
begin
  select a.brand_id,a.user_id,a.granted_by into brand,gm,owner_id
    from temporu_pro.assignments a where a.local_id is null and 'statistics'=any(a.permissions) and not ('finance'=any(a.permissions)) limit 1;
  select a.user_id,a.local_id into local_admin,admin_loc from temporu_pro.assignments a where a.brand_id=brand and a.local_id is not null and 'appointments'=any(a.permissions) limit 1;
  loc:=admin_loc;
  if loc is null or gm is null or owner_id is null then raise exception 'Required QA roles missing';end if;
  insert into temporu_pro.alerts(id,brand_id,local_id,rule,period_key,finance,priority,title,detail,audience_user,current_match) values
    (demand,brand,loc,'demand_drop',p,false,'normal','QA shared demand','QA rollback',null,true),
    (capacity,brand,loc,'low_capacity',p,false,'normal','QA capacity','QA rollback',null,true),
    (finance,brand,loc,'value_drop',p,true,'high','QA finance','QA rollback',null,true),
    (critical,brand,loc,'cancel_rate',p,false,'high','QA high cancellations','QA rollback',null,true),
    (private_notice,brand,loc,'demand_growth',p,false,'normal','QA owner only','QA rollback',owner_id,true);
  perform set_config('request.jwt.claim.sub',owner_id::text,true);
  perform set_config('request.jwt.claims',jsonb_build_object('sub',owner_id,'role','authenticated')::text,true);
  f:=public.pro_notification_feed(brand);
  if not exists(select from jsonb_array_elements(f->'items') x where x->>'id'=demand::text and not (x->>'is_read')::boolean)
    or not exists(select from jsonb_array_elements(f->'items') x where x->>'id'=finance::text)
    or not exists(select from jsonb_array_elements(f->'items') x where x->>'id'=critical::text)
    or exists(select from jsonb_array_elements(f->'items') x where x->>'id'=capacity::text) then raise exception 'Owner routing mismatch';end if;
  f:=public.pro_notification_ack(brand,array[demand,capacity]);
  if not exists(select from jsonb_array_elements(f->'items') x where x->>'id'=demand::text and (x->>'is_read')::boolean)
    or exists(select from temporu_pro.notification_alert_reads r where r.alert_id=capacity and r.user_id=owner_id)
    or (select status from temporu_pro.alerts where id=demand)<>'pending' then raise exception 'Read changed alert or bypassed audience';end if;
  perform set_config('request.jwt.claim.sub',gm::text,true);
  perform set_config('request.jwt.claims',jsonb_build_object('sub',gm,'role','authenticated')::text,true);
  f:=public.pro_notification_feed(brand);
  if not exists(select from jsonb_array_elements(f->'items') x where x->>'id'=demand::text and not (x->>'is_read')::boolean)
    or not exists(select from jsonb_array_elements(f->'items') x where x->>'id'=capacity::text)
    or exists(select from jsonb_array_elements(f->'items') x where x->>'id' in (finance::text,private_notice::text)) then raise exception 'Manager scope or independent reads failed';end if;
  perform public.pro_notification_ack(brand,array[demand,finance,private_notice]);
  if (select count(*) from temporu_pro.notification_alert_reads where alert_id=demand)<>2
    or exists(select from temporu_pro.notification_alert_reads where user_id=gm and alert_id in(finance,private_notice)) then raise exception 'Manager wrote unauthorized read';end if;
  begin perform public.pro_notification_feed(invalid_brand);raise exception 'Cross-brand read permitted';exception when insufficient_privilege then null;end;
  begin perform public.pro_notification_ack(invalid_brand,array[demand]);raise exception 'Cross-brand ack permitted';exception when insufficient_privilege then null;end;
  begin perform public.agenda_notifications_feed(loc);raise exception 'Manager got routine events';exception when insufficient_privilege then null;end;
  perform set_config('request.jwt.claim.sub',local_admin::text,true);
  perform set_config('request.jwt.claims',jsonb_build_object('sub',local_admin,'role','authenticated')::text,true);
  begin perform public.pro_notification_feed(brand);raise exception 'Local admin got global feed';exception when insufficient_privilege then null;end;
  perform public.agenda_notifications_feed(admin_loc);
  if has_function_privilege('anon','public.pro_notification_feed(uuid)','EXECUTE')
    or has_function_privilege('anon','public.pro_notification_ack(uuid,uuid[])','EXECUTE')
    or has_function_privilege('authenticated','temporu_team_private.pro_visible_notification_alerts(uuid)','EXECUTE')
    or has_table_privilege('authenticated','temporu_pro.notification_alert_reads','SELECT') then raise exception 'Unexpected grants';end if;
end $test$;
select 'PASS: owner/manager routing, local admin, finance, cross-brand, independent reads, lifecycle, RPC privileges' as result;
