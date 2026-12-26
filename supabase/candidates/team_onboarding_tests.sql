-- Run together with team_onboarding.sql inside BEGIN/ROLLBACK, QA only.
insert into auth.users(id,email,email_confirmed_at) values
('81000000-0000-4000-8000-000000000001','v18-master@example.invalid',now()),
('81000000-0000-4000-8000-000000000002','v18-owner@example.invalid',now()),
('81000000-0000-4000-8000-000000000003','v18-other@example.invalid',now());
insert into public.platform_masters(email) values ('v18-master@example.invalid');
insert into public.alta_clientes(user_id,email,master_id,confirmed_at) values
('81000000-0000-4000-8000-000000000002','v18-owner@example.invalid','81000000-0000-4000-8000-000000000001',now());
-- Store non-secret fixture payload in session-local setting to use across roles.
select set_config('temporu.test_payload',jsonb_build_object(
'ownerId','81000000-0000-4000-8000-000000000002','name','QA V18','slug','qa-v18-team','giroId','salon','plan','barberia',
'hours',(select jsonb_agg(jsonb_build_object('dow',n,'closed',false,'open','09:00','close','18:00')) from generate_series(0,6)n),
'services',jsonb_build_array(jsonb_build_object('name','Servicio','durationMin',30,'price',100)),
'staff',jsonb_build_array(jsonb_build_object('name','Dueño','ownerProfile',true),jsonb_build_object('name','Profesional')),
'adminDraft',jsonb_build_object('name','Encargada','email','v18-admin@example.invalid'))::text,true);
set local role authenticated;
select set_config('request.jwt.claim.sub','81000000-0000-4000-8000-000000000001',true);
do $$
declare p jsonb:=current_setting('temporu.test_payload')::jsonb; b uuid;
begin
 b:=public.team_create_business(p);
 perform set_config('temporu.test_b',b::text,true);
 perform set_config('temporu.test_c',public.team_create_business(p||jsonb_build_object('slug','qa-v18-discard'))::text,true);
 perform set_config('temporu.test_s',public.team_create_business(p||jsonb_build_object('slug','qa-v18-solo','plan','solo','adminDraft',null,'staff',jsonb_build_array(jsonb_build_object('name','Profesional'))))::text,true);
 perform set_config('temporu.test_l',public.create_business(p||jsonb_build_object('slug','qa-v18-legacy','adminDraft',null))::text,true);
 begin perform public.team_create_business(p||jsonb_build_object('slug','qa-v18-bad-plan','plan','solo')); raise exception 'TEST: accepted Solo help';
 exception when others then if sqlerrm not like '%requiere Equipo%' then raise; end if; end;
 begin perform public.team_create_business(p||jsonb_build_object('slug','qa-v18-bad-owner','staff',jsonb_build_array(jsonb_build_object('name','A','ownerProfile',true),jsonb_build_object('name','B','ownerProfile',true)))); raise exception 'TEST: two owner profiles';
 exception when others then if sqlerrm not like '%Solo un perfil%' then raise; end if; end;
 begin perform public.team_create_business(p||jsonb_build_object('slug','qa-v18-self-invite','adminDraft',jsonb_build_object('name','Owner','email','V18-OWNER@example.invalid'))); raise exception 'TEST: self invite';
 exception when others then if sqlerrm not like '%dueño ya tiene acceso%' then raise; end if; end;
 begin perform public.team_onboarding_draft(b); raise exception 'TEST: master read'; exception when insufficient_privilege then null; end;
 begin perform public.team_resolve_onboarding_draft(b,true); raise exception 'TEST: master confirm'; exception when insufficient_privilege then null; end;
end $$;
reset role;
do $$
declare b uuid:=current_setting('temporu.test_b')::uuid; s uuid:=current_setting('temporu.test_s')::uuid;
begin
 if (select count(*) from public.businesses)<>4 then raise exception 'TEST: expected four businesses'; end if;
 if (select count(*) from public.business_members where business_id=b)<>1 then raise exception 'TEST: draft granted membership'; end if;
 if (select count(*) from temporu_team_private.invitations)<>0 then raise exception 'TEST: draft created invitation'; end if;
 if not exists(select 1 from temporu_team_private.owner_professional_links l join public.staff f on f.id=l.staff_id where l.business_id=b and l.user_id='81000000-0000-4000-8000-000000000002' and f.name='Dueño') then raise exception 'TEST: incorrect owner link'; end if;
 if exists(select 1 from temporu_team_private.owner_professional_links where business_id=s) then raise exception 'TEST: nonattending owner link'; end if;
 if (select count(*) from auth.users)<>3 then raise exception 'TEST: identity duplicated'; end if;
end $$;
set local role authenticated;
select set_config('request.jwt.claim.sub','81000000-0000-4000-8000-000000000003',true);
do $$
declare b uuid:=current_setting('temporu.test_b')::uuid;
begin
 begin perform public.team_onboarding_draft(b); raise exception 'TEST: other read'; exception when insufficient_privilege then null; end;
 begin perform public.team_resolve_onboarding_draft(b,true); raise exception 'TEST: other confirm'; exception when insufficient_privilege then null; end;
end $$;
select set_config('request.jwt.claim.sub','81000000-0000-4000-8000-000000000002',true);
do $$
declare b uuid:=current_setting('temporu.test_b')::uuid; c uuid:=current_setting('temporu.test_c')::uuid; j jsonb;
begin
 j:=public.team_onboarding_draft(b);
 if j is null or j->>'email'<>'v18-admin@example.invalid' then raise exception 'TEST: owner draft missing'; end if;
 j:=public.team_resolve_onboarding_draft(b,true);
 if j->>'status'<>'pending' then raise exception 'TEST: invite not pending'; end if;
 if public.team_onboarding_draft(b) is not null then raise exception 'TEST: draft remains'; end if;
 j:=public.team_resolve_onboarding_draft(c,false);
 if j->>'status'<>'discarded' or public.team_onboarding_draft(c) is not null then raise exception 'TEST: discard failed'; end if;
 begin perform public.team_resolve_onboarding_draft(b,true); raise exception 'TEST: replay succeeded'; exception when others then if sqlerrm not like '%ya no está pendiente%' then raise; end if; end;
end $$;
reset role;
do $$
begin
 if (select count(*) from temporu_team_private.invitations)<>1 then raise exception 'TEST: wrong invite count'; end if;
 if (select count(*) from public.business_members where role='admin')<>0 then raise exception 'TEST: access before acceptance'; end if;
 if (select count(*) from temporu_team_private.onboarding_admin_drafts)<>0 then raise exception 'TEST: stale draft'; end if;
end $$;
select 'PASS: master/owner separation, exact link, plan, rollback of invalid create, owner confirmation/discard, legacy compatibility, no account or membership created' as result;
