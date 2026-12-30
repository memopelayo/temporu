begin;
do $test$
declare m uuid; other_user uuid; bid uuid; bname text:='Fixture operador QA'; q jsonb; old_count int; occupied uuid;
begin
 select u.id into m from auth.users u join public.platform_masters pm on lower(u.email)=pm.email where u.email_confirmed_at is not null limit 1;
 select u.id into other_user from auth.users u where not exists(select 1 from public.platform_masters pm where lower(u.email)=pm.email) limit 1;
 if m is null or other_user is null then raise exception 'missing fixture accounts';end if;
 perform set_config('request.jwt.claim.sub',m::text,true);
 insert into public.businesses(slug,name,giro_id,hours,plan,plan_status,created_by)
 select 'qa-operator-'||substr(replace(gen_random_uuid()::text,'-',''),1,16),bname,giro_id,hours,'solo','consulta',m from public.businesses limit 1 returning id into bid;
 if bid is null then raise exception 'fixture not created';end if;
 begin perform public.installer_test_action(bid,'delete','ELIMINAR PRUEBA'); raise exception 'unmarked allowed';exception when insufficient_privilege then null;end;
 begin perform public.installer_remove_business(bid);raise exception 'legacy deletion allowed';exception when insufficient_privilege then null;end;
 begin perform public.installer_test_action(bid,'mark','BORRAR');raise exception 'wrong confirmation accepted';exception when invalid_parameter_value then null;end;
 select b.id into occupied from public.businesses b where b.created_by=m and exists(select 1 from public.appointments a where a.business_id=b.id) limit 1;
 if occupied is not null then
  begin perform public.installer_test_action(occupied,'mark','MARCAR PRUEBA');raise exception 'history accepted';exception when insufficient_privilege then null;end;
 end if;
 perform public.installer_test_action(bid,'mark','MARCAR PRUEBA');
 q:=public.installer_operator_overview();
 if not exists(select 1 from jsonb_array_elements(q->'businesses') x where x->>'id'=bid::text and (x->>'test')::boolean and (x->>'eligible')::boolean) then raise exception 'missing marker';end if;
 perform public.installer_set_plan(bid,'solo','activo');
 begin perform public.installer_test_action(bid,'delete','ELIMINAR PRUEBA');raise exception 'active deletion allowed';exception when raise_exception then if SQLERRM='active deletion allowed' then raise;end if;end;
 perform public.installer_set_plan(bid,'solo','consulta');
 perform public.installer_test_action(bid,'delete','ELIMINAR PRUEBA');
 if exists(select 1 from public.businesses where id=bid) then raise exception 'not deleted';end if;
 if not exists(select 1 from temporu_operator_private.events where business_id=bid and action='test_deleted') then raise exception 'audit missing';end if;
 if not exists(select 1 from jsonb_array_elements(public.installer_operator_history()) x where x->>'business_name'=bname and x->>'action'='test_deleted') then raise exception 'history missing';end if;
 perform set_config('request.jwt.claim.sub',other_user::text,true);
 begin perform public.installer_operator_overview();raise exception 'outsider allowed';exception when insufficient_privilege then null;end;
 begin perform public.installer_operator_history();raise exception 'outsider audit allowed';exception when insufficient_privilege then null;end;
 if has_function_privilege('anon','public.installer_test_action(uuid,text,text)','execute') then raise exception 'anon allowed';end if;
end $test$;
rollback;