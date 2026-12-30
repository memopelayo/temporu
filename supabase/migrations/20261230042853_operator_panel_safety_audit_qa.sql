-- Operator-only tools; keep existing mass QA reset unchanged.
create schema if not exists temporu_operator_private;
revoke all on schema temporu_operator_private from public,anon,authenticated;
grant usage on schema temporu_operator_private to authenticated;
create table temporu_operator_private.test_businesses(
 business_id uuid primary key references public.businesses(id) on delete cascade,
 marked_by uuid not null, marked_at timestamptz not null default now()
);
create table temporu_operator_private.events(
 id bigint generated always as identity primary key, operator_id uuid not null, actor_id uuid,
 business_id uuid, business_name text not null, action text not null, detail text,
 created_at timestamptz not null default now()
);
alter table temporu_operator_private.test_businesses enable row level security;
alter table temporu_operator_private.events enable row level security;
revoke all on all tables in schema temporu_operator_private from public,anon,authenticated,service_role;
create index operator_events_scope on temporu_operator_private.events(operator_id,id desc);
create function temporu_operator_private.record_event() returns trigger language plpgsql security definer set search_path='' as $$
declare b public.businesses%rowtype; action_name text; detail_text text; actor uuid:=auth.uid(); row_json jsonb;
begin
 if actor is null then return null; end if;
 if tg_table_name='businesses' then
  if tg_op='DELETE' then b:=old; action_name:='test_deleted';
  elsif tg_op='INSERT' then b:=new; action_name:='business_created';
  else b:=new;
   if (old.plan,old.plan_status,old.plan_expires_at) is not distinct from (new.plan,new.plan_status,new.plan_expires_at) then return null; end if;
   action_name:='plan_changed';detail_text:=old.plan||' / '||old.plan_status||' → '||new.plan||' / '||new.plan_status||
    case when old.plan_expires_at is distinct from new.plan_expires_at then ' · Vigencia: '||coalesce(new.plan_expires_at::text,'sin fecha') else '' end;
  end if;
 elsif tg_table_name='commercial_events' then
  select * into b from public.businesses where id=new.brand_id;
  action_name:='commercial_action';detail_text:=new.action;
 else
  row_json:=case when tg_op='DELETE' then to_jsonb(old) else to_jsonb(new) end;
  select * into b from public.businesses where id=coalesce(row_json->>'business_id',row_json->>'brand_id')::uuid;
  action_name:='access_changed'; detail_text:=case when tg_op='INSERT' then 'Alta de acceso' when tg_op='DELETE' then 'Retiro de acceso' else 'Cambio de acceso o permisos' end;
  if tg_op='UPDATE' and to_jsonb(old)=to_jsonb(new) then return null; end if;
 end if;
 if b.created_by is not null then
  insert into temporu_operator_private.events(operator_id,actor_id,business_id,business_name,action,detail) values(b.created_by,actor,b.id,b.name,action_name,detail_text);
 end if;
 return null;
end $$;
revoke all on function temporu_operator_private.record_event() from public,anon,authenticated,service_role;
create trigger operator_audit_business after insert or update of plan,plan_status,plan_expires_at or delete on public.businesses for each row execute function temporu_operator_private.record_event();
create trigger operator_audit_member after insert or update of role,suspended_at or delete on public.business_members for each row execute function temporu_operator_private.record_event();
create trigger operator_audit_permissions after insert or update or delete on temporu_team_private.admin_permissions for each row execute function temporu_operator_private.record_event();
create trigger operator_audit_pro_access after insert or update or delete on temporu_pro.assignments for each row execute function temporu_operator_private.record_event();
create trigger operator_audit_pro_commercial after insert on temporu_pro.commercial_events for each row execute function temporu_operator_private.record_event();

-- Never classify or delete a business with customer history, assets or a Pro relationship.
-- FOR UPDATE in mutation paths serializes against FK-backed insertions.
create function temporu_operator_private.empty_test_candidate(p_bid uuid) returns boolean language sql stable set search_path='' as $$
 select exists(select 1 from public.businesses b where b.id=p_bid and b.plan in ('solo','barberia') and b.logo_path is null)
 and not exists(select 1 from public.appointments where business_id=p_bid)
 and not exists(select 1 from public.clients where business_id=p_bid)
 and not exists(select 1 from public.blocks where business_id=p_bid)
 and not exists(select 1 from temporu_team_private.media_slots where business_id=p_bid)
 and not exists(select 1 from temporu_pro.brands where id=p_bid)
 and not exists(select 1 from temporu_pro.locations where business_id=p_bid)
$$;
revoke all on function temporu_operator_private.empty_test_candidate(uuid) from public,anon,authenticated,service_role;
create function temporu_operator_private.test_action(p_bid uuid,p_action text,p_confirm text) returns void language plpgsql security definer set search_path='' as $$
declare b public.businesses%rowtype;
begin
 if auth.uid() is null or not public.is_platform_master() then raise exception 'Acceso restringido al operador.' using errcode='42501'; end if;
 select * into b from public.businesses where id=p_bid and created_by=auth.uid() for update;
 if not found then raise exception 'Negocio ajeno o inexistente.' using errcode='42501';end if;
 if p_action='unmark' and p_confirm='CONSERVAR' then
  delete from temporu_operator_private.test_businesses where business_id=p_bid;
  if found then insert into temporu_operator_private.events(operator_id,actor_id,business_id,business_name,action) values(auth.uid(),auth.uid(),b.id,b.name,'test_unmarked');end if;
  return;
 end if;
 if not temporu_operator_private.empty_test_candidate(p_bid) then raise exception 'No se puede eliminar o marcar: tiene historial, imágenes o pertenece a Pro.' using errcode='42501';end if;
 if p_action='mark' and p_confirm='MARCAR PRUEBA' then
  insert into temporu_operator_private.test_businesses(business_id,marked_by) values(p_bid,auth.uid()) on conflict do nothing;
  if found then insert into temporu_operator_private.events(operator_id,actor_id,business_id,business_name,action) values(auth.uid(),auth.uid(),b.id,b.name,'test_marked');end if;
 elsif p_action='delete' and p_confirm='ELIMINAR PRUEBA' then
  if not exists(select 1 from temporu_operator_private.test_businesses where business_id=p_bid and marked_by=auth.uid()) then raise exception 'Primero clasifica el negocio como prueba.' using errcode='42501';end if;
  if b.plan_status<>'consulta' then raise exception 'Pausa el negocio antes de eliminarlo.';end if;
  delete from public.businesses where id=p_bid;
 else raise exception 'Confirmación incorrecta.' using errcode='22023';end if;
end $$;

create function temporu_operator_private.overview() returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if auth.uid() is null or not public.is_platform_master() then raise exception 'Acceso restringido al operador.' using errcode='42501'; end if;
 return jsonb_build_object(
 'businesses',coalesce((select jsonb_agg(jsonb_build_object('id',b.id,'test',t.business_id is not null,'eligible',temporu_operator_private.empty_test_candidate(b.id),'paused',b.plan_status='consulta')) from public.businesses b left join temporu_operator_private.test_businesses t on t.business_id=b.id where b.created_by=auth.uid()),'[]'::jsonb),
 'system',jsonb_build_object('checked_at',now(),'db_bytes',pg_database_size(current_database()),
 'incidents',(select count(*) from temporu_monitor_private.monitor_incidents where resolved_at is null and last_seen>now()-interval '30 days'),
 'mail_sent_today',(select count(*) from temporu_team_private.appointment_mail_outbox where state='sent' and sent_at >= (public.city_today()::timestamp at time zone 'America/Mexico_City')),
 'mail_pending',(select count(*) from temporu_team_private.appointment_mail_outbox where state in ('pending','sending')),
 'mail_problem',(select count(*) from temporu_team_private.appointment_mail_outbox where state in ('failed','unknown')),
 'mail_oldest_pending',(select min(created_at) from temporu_team_private.appointment_mail_outbox where state in ('pending','sending'))));
end $$;
create function temporu_operator_private.history(p_before bigint default null) returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if auth.uid() is null or not public.is_platform_master() then raise exception 'Acceso restringido al operador.' using errcode='42501'; end if;
 return coalesce((select jsonb_agg(to_jsonb(x) order by x.id desc) from
  (select e.id,e.business_name,e.action,e.detail,e.created_at,
   case when e.actor_id=auth.uid() then 'Tú' when e.actor_id is null then 'Sistema' else 'Cuenta del negocio' end actor,
   e.actor_id from temporu_operator_private.events e where e.operator_id=auth.uid() and (p_before is null or e.id<p_before) order by e.id desc limit 50)x),'[]'::jsonb);
end $$;
create function public.installer_operator_overview() returns jsonb language sql stable security invoker set search_path='' as $$ select temporu_operator_private.overview() $$;
create function public.installer_operator_history(p_before bigint default null) returns jsonb language sql stable security invoker set search_path='' as $$ select temporu_operator_private.history(p_before) $$;
create function public.installer_test_action(p_bid uuid,p_action text,p_confirm text) returns void language sql security invoker set search_path='' as $$ select temporu_operator_private.test_action(p_bid,p_action,p_confirm) $$;
revoke all on function temporu_operator_private.overview(),temporu_operator_private.history(bigint),temporu_operator_private.test_action(uuid,text,text),public.installer_operator_overview(),public.installer_operator_history(bigint),public.installer_test_action(uuid,text,text) from public,anon,authenticated,service_role;
grant execute on function temporu_operator_private.overview(),temporu_operator_private.history(bigint),temporu_operator_private.test_action(uuid,text,text),public.installer_operator_overview(),public.installer_operator_history(bigint),public.installer_test_action(uuid,text,text) to authenticated;

-- Close the old unconfirmed deletion path. Mass reset is a separate service-role tool.
create or replace function public.installer_remove_business(p_id uuid) returns void language plpgsql security invoker set search_path='' as $$
begin raise exception 'Usa la eliminación protegida del panel maestro.' using errcode='42501';end $$;
revoke all on function public.installer_remove_business(uuid) from public,anon,authenticated,service_role;
grant execute on function public.installer_remove_business(uuid) to authenticated;
