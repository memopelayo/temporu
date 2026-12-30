-- Read-only operator work queue; no access to tenant agenda contents.
create or replace function public.installer_work_queue()
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare result jsonb;
begin
  if auth.uid() is null or not public.is_platform_master() then
    raise exception 'Acceso restringido al operador.' using errcode='42501';
  end if;
  with scoped as (
    select b.id, b.name, b.plan, b.plan_status, b.plan_expires_at, b.created_at,
      (select max(a.created_at) from public.appointments a where a.business_id=b.id and not coalesce(a.example,false)) as last_booking
    from public.businesses b where b.created_by=auth.uid()
  ), accounts as (
    select c.email,c.created_at,u.email_confirmed_at,
      coalesce(u.raw_app_meta_data->>'temporu_password_pending','false')='true' as password_pending,
      exists(select 1 from public.business_members m join scoped b on b.id=m.business_id where m.user_id=c.user_id and m.role='owner') as has_business
    from public.alta_clientes c join auth.users u on u.id=c.user_id
    where c.master_id=auth.uid()
  )
  select jsonb_build_object(
    'pending',coalesce((select jsonb_agg(jsonb_build_object(
      'email',a.email,'created_at',a.created_at,'overdue',a.created_at<=now()-interval '48 hours',
      'has_business',a.has_business,'state',case when a.email_confirmed_at is null then 'email' when a.password_pending then 'password' else 'configuration' end,
      'email_confirmed',a.email_confirmed_at is not null
    ) order by a.created_at) from accounts a where not a.has_business or a.email_confirmed_at is null or a.password_pending),'[]'::jsonb),
    'attention',coalesce((select jsonb_agg(jsonb_build_object(
      'id',b.id,'name',b.name,'reason',case when b.last_booking is null then 'first_booking' else 'inactivity' end
    ) order by coalesce(b.last_booking,b.created_at)) from scoped b where b.plan_status='activo' and
      ((b.last_booking is null and b.created_at<=now()-interval '7 days') or b.last_booking<=now()-interval '14 days')),'[]'::jsonb),
    'counts',jsonb_build_object('total',(select count(*) from scoped),'active',(select count(*) from scoped where plan_status='activo' and (plan_expires_at is null or plan_expires_at >= public.city_today())),
      'paused',(select count(*) from scoped where plan_status='consulta'),
      'renewals',(select count(*) from scoped where plan_expires_at between public.city_today() and public.city_today()+30))
  ) into result;
  return result;
end;
$$;
revoke all on function public.installer_work_queue() from public,anon,authenticated,service_role;
grant execute on function public.installer_work_queue() to authenticated;
