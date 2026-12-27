-- QA only. Real authenticated role commercial guardrails; no payment, messages or persistent data.
begin;
do $test$
declare b uuid:=gen_random_uuid(); own uuid:=gen_random_uuid(); master uuid:=gen_random_uuid(); wrong uuid:=gen_random_uuid(); local_id uuid;
 fixture_slug text:='qa-'||left(replace(b::text,'-',''),18); expires date:=public.city_today()+365;
 req uuid:=gen_random_uuid(); j jsonb; stamp timestamptz;
begin
 insert into auth.users(id,email,email_confirmed_at) values(own,own||'@example.invalid',now()),(master,master||'@example.invalid',now()),(wrong,wrong||'@example.invalid',now());
 insert into public.platform_masters(email) values(master||'@example.invalid'),(wrong||'@example.invalid');
 insert into public.alta_clientes(user_id,email,master_id,confirmed_at) values(own,own||'@example.invalid',master,now());
 insert into public.businesses(id,slug,name,giro_id,hours,plan,created_by)
 select b,fixture_slug,'QA commercial gates',x.giro_id,x.hours,'barberia',master from public.businesses x limit 1;
 insert into public.business_members(business_id,user_id,role) values(b,own,'owner');
 perform set_config('request.jwt.claim.sub',own::text,true);
 perform set_config('request.jwt.claims',jsonb_build_object('sub',own,'role','authenticated','aal','aal1')::text,true);
 set local role authenticated;
 j:=public.pro_commercial_preview(b);
 perform public.pro_commercial_approve(b,j->>'fingerprint',true);
 begin perform public.pro_commercial_apply(b,'activate',2::smallint,expires,'QA fixture',req);raise exception 'owner bypass';exception when insufficient_privilege then null;end;
 perform set_config('request.jwt.claim.sub',wrong::text,true);
 perform set_config('request.jwt.claims',jsonb_build_object('sub',wrong,'role','authenticated','aal','aal1')::text,true);
 begin perform public.pro_commercial_preview(b);raise exception 'cross-master read';exception when insufficient_privilege then null;end;
 begin perform public.pro_commercial_apply(b,'activate',2::smallint,expires,'QA fixture',req);raise exception 'cross-master activation';exception when insufficient_privilege then null;end;
 perform set_config('request.jwt.claim.sub',master::text,true);
 perform set_config('request.jwt.claims',jsonb_build_object('sub',master,'role','authenticated','aal','aal1')::text,true);
 j:=public.pro_commercial_apply(b,'activate',2::smallint,expires,'QA fixture',req);
 if j->>'plan'<>'pro' or (j->>'capacity')::int<>2 then raise exception 'activation';end if;
 perform public.pro_commercial_apply(b,'activate',2::smallint,expires,'QA fixture',req);
 begin perform public.pro_commercial_apply(b,'activate',3::smallint,expires,'QA altered replay',req);raise exception 'replay accepted';exception when raise_exception then if sqlerrm<>'Identificador de operación ya utilizado' then raise;end if;end;
 begin perform public.installer_set_plan(b,'barberia','activo');raise exception 'downgrade bypass';exception when raise_exception then if sqlerrm<>'Usa la gestión comercial Pro' then raise;end if;end;
 begin perform public.pro_commercial_apply(b,'downgrade',2::smallint,expires,'QA downgrade',gen_random_uuid());raise exception 'unsupported downgrade';exception when raise_exception then if sqlerrm<>'Operación no válida' then raise;end if;end;
 begin perform public.pro_commercial_apply(b,'renew',2::smallint,expires,'QA nonextension',gen_random_uuid());raise exception 'nonextension accepted';exception when raise_exception then if sqlerrm<>'La renovación debe ampliar la fecha de vencimiento' then raise;end if;end;
 perform public.pro_commercial_apply(b,'capacity',3::smallint,expires,'QA expansion',gen_random_uuid());
 begin perform public.pro_commercial_apply(b,'capacity',2::smallint,expires,'QA shrink',gen_random_uuid());raise exception 'shrink accepted';exception when raise_exception then if sqlerrm<>'Solo se amplía capacidad durante una vigencia activa' then raise;end if;end;
 perform set_config('request.jwt.claim.sub',own::text,true);
 perform set_config('request.jwt.claims',jsonb_build_object('sub',own,'role','authenticated','aal','aal1')::text,true);
 local_id:=public.pro_create_location(b,'QA Centro','centro','','',null);
 reset role;
 -- Even privileged direct owner changes must fail; no unsupported transfer until policy/implementation approved.
 begin update public.business_members set suspended_at=now() where business_id=b and user_id=own;raise exception 'direct owner transfer';exception when raise_exception then if sqlerrm<>'Transferencia Pro requiere procedimiento controlado' then raise;end if;end;
 perform set_config('request.jwt.claim.sub',master::text,true);
 perform set_config('request.jwt.claims',jsonb_build_object('sub',master,'role','authenticated','aal','aal1')::text,true);
 set local role authenticated;
 perform public.pro_commercial_apply(b,'suspend',3::smallint,expires,'QA suspend',gen_random_uuid());
 begin perform public.pro_commercial_apply(b,'capacity',4::smallint,expires,'QA paused expansion',gen_random_uuid());raise exception 'paused expanded';exception when raise_exception then if sqlerrm<>'Solo se amplía capacidad durante una vigencia activa' then raise;end if;end;
 perform public.pro_commercial_apply(b,'resume',3::smallint,expires,'QA resume',gen_random_uuid());
 perform public.pro_commercial_apply(b,'renew',3::smallint,expires+365,'QA renew',gen_random_uuid());
 reset role;
 if (select plan_expires_at from public.businesses where id=local_id)<>expires+365 or (select plan_status from public.businesses where id=local_id)<>'activo' then raise exception 'renewal propagation';end if;
 if (select count(*) from temporu_pro.commercial_events where id=req)<>1 then raise exception 'duplicate audit';end if;
 if not exists(select from public.business_members where business_id=b and user_id=own and role='owner' and suspended_at is null) then raise exception 'owner destroyed';end if;
end $test$;
select 'ok' as pro_commercial_real_role_gate;
rollback;