begin;
do $test$
declare v_master uuid; v_ordinary uuid; q jsonb;
begin
 select u.id into v_master from auth.users u join public.platform_masters m on lower(u.email)=m.email where u.email_confirmed_at is not null limit 1;
 select u.id into v_ordinary from auth.users u where not exists(select 1 from public.platform_masters m where lower(u.email)=m.email) limit 1;
 if v_master is null or v_ordinary is null then raise exception 'missing QA users'; end if;
 perform set_config('request.jwt.claim.sub',v_master::text,true);
 q:=public.installer_work_queue();
 if (q->'counts'->>'total')::int<>(select count(*) from public.businesses where created_by=v_master) then raise exception 'scope mismatch'; end if;
 if exists(select 1 from jsonb_array_elements(q->'pending') p where not exists(select 1 from public.alta_clientes c where c.master_id=v_master and c.email=p->>'email')) then raise exception 'cross-operator'; end if;
 perform set_config('request.jwt.claim.sub',v_ordinary::text,true);
 begin perform public.installer_work_queue(); raise exception 'ordinary allowed'; exception when insufficient_privilege then null; end;
 if has_function_privilege('anon','public.installer_work_queue()','execute') then raise exception 'anon allowed'; end if;
end $test$;
rollback;