-- Pro block 8, QA candidate. Manual commercial lifecycle, no payment processor.
create table temporu_pro.commercial_events (
 id uuid primary key default gen_random_uuid(),
 brand_id uuid not null, -- audit survives tenant deletion
 actor_id uuid not null,
 action text not null check(action in ('approval','withdraw','activate','renew','capacity','suspend','resume')),
 details jsonb not null default '{}',
 created_at timestamptz not null default clock_timestamp()
);
create index pro_commercial_brand_time on temporu_pro.commercial_events(brand_id,created_at desc);
alter table temporu_pro.commercial_events enable row level security;
revoke all on temporu_pro.commercial_events from public,anon,authenticated;
create function temporu_pro.upgrade_snapshot(p_brand uuid) returns jsonb
language sql stable security definer set search_path='' as $$
 select jsonb_build_object(
 'admins',coalesce((select jsonb_agg(jsonb_build_object('id',m.user_id,'suspended',m.suspended_at) order by m.user_id)
 from public.business_members m where m.business_id=p_brand and m.role='admin'),'[]'::jsonb),
 'invites',coalesce((select jsonb_agg(i.id order by i.id) from temporu_team_private.invitations i where i.business_id=p_brand and i.status='pending'),'[]'::jsonb),
 'drafts',coalesce((select jsonb_agg(d.email order by d.email) from temporu_team_private.onboarding_admin_drafts d where d.business_id=p_brand),'[]'::jsonb))
$$;
create function temporu_pro.commercial_master(p_brand uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select auth.uid() is not null and public.is_platform_master()
 and exists(select 1 from public.businesses b where b.id=p_brand and b.created_by=auth.uid())
$$;
create function public.pro_commercial_preview(p_brand uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare b public.businesses%rowtype; snap jsonb; a temporu_pro.commercial_events%rowtype; own boolean;
begin
 own:=temporu_pro.is_owner(p_brand);
 if not own and not temporu_pro.commercial_master(p_brand) then raise exception 'Sin acceso' using errcode='42501'; end if;
 select * into strict b from public.businesses where id=p_brand;
 if exists(select 1 from temporu_pro.locations where business_id=p_brand and slot>1) then raise exception 'Gestiona el plan desde la marca principal'; end if;
 snap:=temporu_pro.upgrade_snapshot(p_brand);
 select * into a from temporu_pro.commercial_events where brand_id=p_brand and action in ('approval','withdraw','activate') order by created_at desc,id desc limit 1;
 return jsonb_build_object('plan',b.plan,'status',b.plan_status,'expires',b.plan_expires_at,
 'capacity',(select purchased_locations from temporu_pro.brands where id=p_brand),
 'locations',(select count(*) from temporu_pro.locations where brand_id=p_brand),
 'admin_count',jsonb_array_length(snap->'admins'),'invite_count',jsonb_array_length(snap->'invites'),'draft_count',jsonb_array_length(snap->'drafts'),
 'fingerprint',md5(snap::text),'approved',coalesce(a.action='approval' and a.created_at>clock_timestamp()-interval '7 days'
 and a.details->>'fingerprint'=md5(snap::text)
 and exists(select 1 from public.business_members where business_id=p_brand and user_id=a.actor_id and role='owner' and suspended_at is null),false),
 'admins',case when own then coalesce((select jsonb_agg(jsonb_build_object('email',u.email,'suspended',m.suspended_at is not null) order by u.email)
 from public.business_members m join auth.users u on u.id=m.user_id where m.business_id=p_brand and m.role='admin'),'[]'::jsonb) else '[]'::jsonb end);
end $$;
create function public.pro_commercial_approve(p_brand uuid,p_fingerprint text,p_accept boolean) returns void
language plpgsql security definer set search_path='' as $$
declare snap jsonb;
begin
 perform 1 from public.businesses where id=p_brand for update;
 if not temporu_pro.is_owner(p_brand) then raise exception 'Solo el dueño puede autorizar' using errcode='42501'; end if;
 if exists(select 1 from temporu_pro.locations where business_id=p_brand) then raise exception 'El negocio ya pertenece a Pro'; end if;
 if p_accept is null then raise exception 'Confirma la decisión'; end if;
 snap:=temporu_pro.upgrade_snapshot(p_brand);
 if p_accept and p_fingerprint is distinct from md5(snap::text) then raise exception 'Los accesos cambiaron. Revisa y vuelve a autorizar'; end if;
 insert into temporu_pro.commercial_events(brand_id,actor_id,action,details)
 values(p_brand,auth.uid(),case when p_accept then 'approval' else 'withdraw' end,jsonb_build_object('fingerprint',md5(snap::text)));
end $$;
create function public.pro_commercial_apply(p_brand uuid,p_action text,p_capacity smallint,p_expires date,p_reference text,p_request uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare b public.businesses%rowtype; v jsonb; prev temporu_pro.commercial_events%rowtype; payload jsonb; cap smallint;
begin
 if not temporu_pro.commercial_master(p_brand) then raise exception 'Solo la cuenta master que instaló el negocio' using errcode='42501'; end if;
 if p_request is null or p_reference is null or length(trim(p_reference)) not between 1 and 120 then raise exception 'Indica referencia administrativa y operación'; end if;
 select * into strict b from public.businesses where id=p_brand for update;
 if exists(select 1 from temporu_pro.locations where business_id=p_brand and slot>1) then raise exception 'Gestiona el plan desde la marca principal'; end if;
 payload:=jsonb_build_object('capacity',p_capacity,'expires',p_expires,'reference',trim(p_reference));
 select * into prev from temporu_pro.commercial_events where id=p_request;
 if found then
  if prev.brand_id=p_brand and prev.actor_id=auth.uid() and prev.action=p_action and prev.details->'request'=payload then return public.pro_commercial_preview(p_brand); end if;
  raise exception 'Identificador de operación ya utilizado';
 end if;
 select purchased_locations into cap from temporu_pro.brands where id=p_brand for update;
 if p_action='activate' then
  if cap is not null or p_capacity is null or p_capacity not between 2 and 5 or p_expires is null or p_expires<public.city_today()
  or (b.plan_expires_at is not null and p_expires<b.plan_expires_at) then raise exception 'Capacidad o vigencia inválida'; end if;
  perform 1 from public.business_members where business_id=p_brand for update;
  perform 1 from temporu_team_private.invitations where business_id=p_brand and status='pending' for update;
  perform 1 from temporu_team_private.onboarding_admin_drafts where business_id=p_brand for update;
  v:=public.pro_commercial_preview(p_brand);
  if not coalesce((v->>'approved')::boolean,false) then raise exception 'El dueño debe autorizar el cambio a Pro'; end if;
  if (select count(*) from public.business_members where business_id=p_brand and role='owner' and suspended_at is null)<>1
  or exists(select 1 from public.business_members where business_id=p_brand and role='staff') then raise exception 'Se requiere un único dueño activo y ningún acceso staff legacy'; end if;
  delete from temporu_team_private.admin_permissions p using public.business_members m where p.business_id=p_brand and m.business_id=p.business_id and m.user_id=p.user_id and m.role='admin';
  delete from public.business_members where business_id=p_brand and role='admin';
  update temporu_team_private.invitations set status='revoked',resolved_at=now() where business_id=p_brand and status='pending';
  delete from temporu_team_private.onboarding_admin_drafts where business_id=p_brand;
  update public.businesses set plan='pro',plan_status='activo',plan_expires_at=p_expires where id=p_brand;
  perform public.pro_activate(p_brand,p_capacity);
 elsif p_action='renew' then
  if cap is null or b.plan<>'pro' or p_capacity is distinct from cap or p_expires is null or p_expires<public.city_today()
  or (b.plan_expires_at is not null and p_expires<=b.plan_expires_at) then raise exception 'La renovación debe ampliar la fecha de vencimiento'; end if;
  update public.businesses set plan_status='activo',plan_expires_at=p_expires where id=p_brand;
 elsif p_action='capacity' then
  if cap is null or b.plan<>'pro' or p_capacity is null or p_capacity<=cap or p_expires is distinct from b.plan_expires_at or not temporu_pro.active_brand(p_brand) then raise exception 'Solo se amplía capacidad durante una vigencia activa'; end if;
  perform public.pro_set_capacity(p_brand,p_capacity);
 elsif p_action='suspend' then
  if cap is null or b.plan<>'pro' or p_capacity is distinct from cap or p_expires is distinct from b.plan_expires_at then raise exception 'Revisa el plan'; end if;
  update public.businesses set plan_status='consulta' where id=p_brand;
 elsif p_action='resume' then
  if cap is null or b.plan<>'pro' or b.plan_status<>'consulta' or p_capacity is distinct from cap or p_expires is distinct from b.plan_expires_at or b.plan_expires_at is null or b.plan_expires_at<public.city_today() then raise exception 'La vigencia debe seguir activa para reanudar'; end if;
  update public.businesses set plan_status='activo' where id=p_brand;
 else raise exception 'Operación no válida'; end if;
 insert into temporu_pro.commercial_events(id,brand_id,actor_id,action,details)
 values(p_request,p_brand,auth.uid(),p_action,jsonb_build_object('request',payload,'before',jsonb_build_object('plan',b.plan,'status',b.plan_status,'expires',b.plan_expires_at,'capacity',cap),'revoked_admin_count',v->'admin_count','revoked_invite_count',v->'invite_count'));
 return public.pro_commercial_preview(p_brand);
end $$;
create or replace function public.installer_set_plan(p_id uuid,p_plan text,p_status text) returns void
language plpgsql security definer set search_path='' as $$
declare current_plan text;
begin
 if auth.uid() is null or not public.is_platform_master() then raise exception 'Solo la cuenta master puede cambiar el plan.' using errcode='42501'; end if;
 select plan into current_plan from public.businesses where id=p_id and created_by=auth.uid() for update;
 if not found then raise exception 'No se pudo guardar este negocio.' using errcode='42501'; end if;
 if p_plan='pro' or current_plan='pro' or exists(select 1 from temporu_pro.locations where business_id=p_id) then raise exception 'Usa la gestión comercial Pro'; end if;
 if p_plan is null or p_plan not in ('solo','barberia') then raise exception 'Ese plan no existe.'; end if;
 if p_status is null or p_status not in ('activo','consulta') then raise exception 'Revisa el estado del plan.'; end if;
 update public.businesses set plan=p_plan,plan_status=p_status where id=p_id;
end $$;
revoke all on function temporu_pro.upgrade_snapshot(uuid),temporu_pro.commercial_master(uuid),public.pro_commercial_preview(uuid),public.pro_commercial_approve(uuid,text,boolean),public.pro_commercial_apply(uuid,text,smallint,date,text,uuid) from public,anon,authenticated;
grant execute on function public.pro_commercial_preview(uuid),public.pro_commercial_approve(uuid,text,boolean),public.pro_commercial_apply(uuid,text,smallint,date,text,uuid) to authenticated;
