begin;
do $test$
declare brand uuid:=gen_random_uuid(); own uuid:=gen_random_uuid(); master uuid:=gen_random_uuid(); adm uuid:=gen_random_uuid(); outsider uuid:=gen_random_uuid(); loc uuid; pending uuid; j jsonb; payload jsonb; req uuid:=gen_random_uuid(); expiry date:=public.city_today()+365;
begin
 insert into auth.users(id,email,email_confirmed_at) values(own,own||'@example.invalid',now()),(master,master||'@example.invalid',now()),(adm,adm||'@example.invalid',now()),(outsider,outsider||'@example.invalid',now());
 insert into public.platform_masters(email) values(master||'@example.invalid');
 insert into public.alta_clientes(user_id,email,master_id,confirmed_at) values(own,own||'@example.invalid',master,now());
 insert into public.businesses(id,slug,name,giro_id,hours,plan,created_by) select brand,'qa-'||left(replace(brand::text,'-',''),18),'Fixture commercial',b.giro_id,b.hours,'barberia',master from public.businesses b limit 1;
 insert into public.business_members(business_id,user_id,role) values(brand,own,'owner'),(brand,adm,'admin');
 insert into temporu_team_private.invitations(business_id,email,display_name,invited_by) values(brand,'pending-'||brand||'@example.invalid','Pending',own) returning id into pending;
 insert into temporu_team_private.onboarding_admin_drafts(business_id,email,display_name) values(brand,'draft-'||brand||'@example.invalid','Draft');
 perform set_config('request.jwt.claim.sub',master::text,true);
 perform set_config('request.jwt.claims',jsonb_build_object('sub',master,'role','authenticated','aal','aal1')::text,true);
 set local role authenticated;
 payload:=jsonb_build_object('ownerId',own,'name','QA Pro legacy','slug','qa-legacy-'||left(replace(brand::text,'-',''),18),'giroId','salon','plan','pro');
 begin perform public.create_business(payload); raise exception 'Legacy create accepted Pro'; exception when raise_exception then if sqlerrm<>'Usa la gestión comercial Pro' then raise; end if; end;
 begin perform public.team_create_business(payload); raise exception 'Team create accepted Pro'; exception when raise_exception then if sqlerrm<>'Usa la gestión comercial Pro' then raise; end if; end;
 begin perform public.installer_set_plan(brand,'pro','activo'); raise exception 'legacy bypass'; exception when raise_exception then if sqlerrm<>'Usa la gestión comercial Pro' then raise; end if; end;

 reset role;
 begin update public.businesses set plan='pro' where id=brand; raise exception 'direct plan accepted'; exception when check_violation then null; end;
 if (select plan from public.businesses where id=brand)<>'barberia' then raise exception 'original plan mutated';end if;
end $test$;
select 'ok' as production_pro_gate_fixture;
rollback;
