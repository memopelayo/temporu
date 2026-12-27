-- QA synthetic identities; run only in a transaction, no email or Auth API.
begin;
do $grok$
declare b uuid:=gen_random_uuid(); own uuid:=gen_random_uuid(); adm uuid:=gen_random_uuid(); other uuid:=gen_random_uuid(); second uuid:=gen_random_uuid(); old_invite uuid; inv uuid; j jsonb;
begin
 insert into auth.users(id,email,email_confirmed_at) values(own,own||'@example.invalid',now()),(adm,adm||'@example.invalid',now()),(other,other||'@example.invalid',now()),(second,second||'@example.invalid',now());
 insert into public.businesses(id,slug,name,giro_id,hours,plan) select b,'qa-team-'||left(replace(b::text,'-',''),18),'QA Grok Team',giro_id,hours,'barberia' from public.businesses limit 1;
 insert into public.business_members(business_id,user_id,role) values(b,own,'owner');
 perform set_config('request.jwt.claim.sub',own::text,true);
 perform set_config('request.jwt.claims',jsonb_build_object('sub',own,'role','authenticated','aal','aal1')::text,true);
 set local role authenticated;
 j:=public.team_create_invite(b,adm||'@example.invalid','QA Admin','["agenda.view","clients.manage","finance.income","invalid","agenda.view"]');
 inv:=(j->>'id')::uuid;
 if inv is null or j->'permissions' @> '["invalid"]'::jsonb or jsonb_array_length(j->'permissions')<>3 then raise exception 'permission sanitize';end if;
 j:=public.team_create_invite(b,adm||'@example.invalid','QA Admin','["agenda.view"]');
 if (j->>'id')::uuid<>inv then raise exception 'invitation idempotency';end if;
 begin perform public.team_create_invite(b,second||'@example.invalid','QA Second','["agenda.view"]');raise exception 'second pending accepted';
 exception when raise_exception then if sqlerrm not like 'Team admite un administrador%' then raise;end if;end;
 perform set_config('request.jwt.claim.sub',other::text,true);
 perform set_config('request.jwt.claims',jsonb_build_object('sub',other,'role','authenticated','aal','aal1')::text,true);
 begin perform public.team_accept_invite(inv);raise exception 'wrong email accepted';exception when insufficient_privilege then null;end;
 reset role;
 -- Paused businesses cannot grant new access.
 update public.businesses set plan_status='consulta' where id=b;
 perform set_config('request.jwt.claim.sub',adm::text,true);
 perform set_config('request.jwt.claims',jsonb_build_object('sub',adm,'role','authenticated','aal','aal1')::text,true);
 set local role authenticated;
 begin perform public.team_accept_invite(inv);raise exception 'paused business accepted';exception when insufficient_privilege then null;end;
 reset role;
 update public.businesses set plan_status='activo' where id=b;
 -- Simulate a previously created pending invitation in older deployments.
 insert into temporu_team_private.invitations(business_id,email,display_name,invited_by,permissions) values(b,second||'@example.invalid','QA Old pending',own,'["agenda.view"]') returning id into old_invite;
 set local role authenticated;
 j:=public.team_accept_invite(inv);
 if j->>'role'<>'admin' then raise exception 'activation failed';end if;
 perform public.team_accept_invite(inv);
 perform set_config('request.jwt.claim.sub',second::text,true);
 perform set_config('request.jwt.claims',jsonb_build_object('sub',second,'role','authenticated','aal','aal1')::text,true);
 begin perform public.team_accept_invite(old_invite);raise exception 'second admin accepted';exception when insufficient_privilege then null;end;
 reset role;
 if (select count(*) from public.business_members where business_id=b and role='admin')<>1 then raise exception 'admin quota';end if;
 if not exists(select from temporu_team_private.admin_permissions where business_id=b and user_id=adm and permission='agenda.view') or not exists(select from temporu_team_private.admin_permissions where business_id=b and user_id=adm and permission='clients.manage') or exists(select from temporu_team_private.admin_permissions where business_id=b and user_id=adm and permission='finance.income') then raise exception 'sensitive grant or missing ordinary grant';end if;
end $grok$;
select 'ok' as grok_team_invites_fixture;
rollback;
