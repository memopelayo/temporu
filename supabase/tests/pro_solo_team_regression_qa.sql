-- QA-only synthetic legacy regression; changes rolled back.
begin;
do $test$
declare solo uuid:=gen_random_uuid(); team uuid:=gen_random_uuid(); owner_id uuid:=gen_random_uuid(); admin_id uuid:=gen_random_uuid(); day date:=public.city_today()+2; j jsonb;
begin
 insert into auth.users(id,email,email_confirmed_at) values(owner_id,owner_id||'@example.invalid',now()),(admin_id,admin_id||'@example.invalid',now());
 insert into public.businesses(id,slug,name,giro_id,hours,plan,plan_status)
 select x.id,'qa-'||left(replace(x.id::text,'-',''),18),'Fixture legacy',s.giro_id,s.hours,x.plan,'activo'
 from (select giro_id,hours from public.businesses limit 1)s cross join (values(solo,'solo'),(team,'barberia'))x(id,plan);
 insert into public.business_members(business_id,user_id,role) values(solo,owner_id,'owner'),(team,owner_id,'owner'),(team,admin_id,'admin');
 insert into temporu_team_private.admin_permissions(business_id,user_id,permission,granted_by)
 values(team,admin_id,'agenda.view',owner_id),(team,admin_id,'agenda.manage',owner_id) on conflict do nothing;
 insert into public.appointments(business_id,code,client_name,service_name,date,start_min,end_min,duration_min,price_mxn,status)
 values(team,public.make_code(),'Fixture Team','Corte',day,600,630,30,300,'confirmada');
 perform set_config('request.jwt.claim.sub',admin_id::text,true);
 if not temporu_team_private.has_permission(team,'agenda.view') or temporu_team_private.has_permission(team,'finance.income') or temporu_team_private.has_permission(solo,'agenda.view') then raise exception 'legacy permission regression';end if;
 j:=public.team_admin_agenda(team,day,day);
 if jsonb_array_length(j->'appointments')<>1 or j::text ~ '"(price_mxn|confirmed_booking_value_mxn)"' then raise exception 'Team agenda regression';end if;
 if exists(select from public.pro_scope()) then raise exception 'legacy admin granted Pro';end if;
 perform set_config('request.jwt.claim.sub',owner_id::text,true);
 if exists(select from public.pro_scope()) then raise exception 'legacy owner granted Pro';end if;
 if exists(select from public.pro_public_locations('qa-'||left(replace(solo::text,'-',''),18))) then raise exception 'Solo routed to Pro';end if;
 if exists(select from public.pro_public_locations('qa-'||left(replace(team::text,'-',''),18))) then raise exception 'Team routed to Pro';end if;
end $test$;
select 'ok' as solo_team_regression;
rollback;