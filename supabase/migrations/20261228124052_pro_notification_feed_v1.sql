-- QA candidate. Separate notification reads from alert lifecycle; never duplicate an alert.
create table temporu_pro.notification_alert_reads (
  alert_id uuid not null references temporu_pro.alerts(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  read_at timestamptz not null default now(),
  primary key (alert_id,user_id)
);
alter table temporu_pro.notification_alert_reads enable row level security;
revoke all on temporu_pro.notification_alert_reads from public, anon, authenticated;
create index notification_alert_reads_user_idx on temporu_pro.notification_alert_reads(user_id,alert_id);

create function temporu_team_private.pro_visible_notification_alerts(p_brand uuid)
returns setof temporu_pro.alerts
language sql stable security definer set search_path = ''
as $$
 select a.* from temporu_pro.alerts a
 where auth.uid() is not null and a.brand_id=p_brand
   and a.last_seen>=now()-interval '90 days'
   and (a.audience_user=auth.uid() or a.assigned_to=auth.uid() or a.audience_user is null)
   and ((a.current_match and a.status='pending' and (a.snoozed_until is null or a.snoozed_until<=now()))
        or exists(select 1 from temporu_pro.notification_alert_reads r where r.alert_id=a.id and r.user_id=auth.uid()))
   and exists(select 1 from public.pro_scope() s
      where s.brand_id=a.brand_id and s.local_id=a.local_id
        and 'statistics'=any(s.permissions) and (not a.finance or 'finance'=any(s.permissions))
        and ( (s.role_name='owner' and
                  (a.rule in ('value_drop','value_growth','demand_drop','demand_growth')
                   or (a.priority='high' and a.rule in ('cancel_rate','capacity')) or a.assigned_to=auth.uid()))
           or (s.role_name='general_manager' and
                  (a.rule in ('value_drop','value_growth','demand_drop','demand_growth','cancel_rate','capacity','low_capacity')
                   or a.assigned_to=auth.uid()))))
   and not (a.audience_user=auth.uid() and a.assigned_to is null and a.status='pending'
      and exists(select 1 from temporu_pro.alerts b where b.brand_id=a.brand_id and b.local_id=a.local_id
        and b.rule=a.rule and b.period_key=a.period_key and b.assigned_to=auth.uid()
        and b.audience_user is distinct from auth.uid()));
$$;
revoke all on function temporu_team_private.pro_visible_notification_alerts(uuid) from public,anon,authenticated;

create function temporu_team_private.pro_notification_feed(p_brand uuid)
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
declare result jsonb;
begin
 if auth.uid() is null or not exists(select 1 from public.pro_scope() s where s.brand_id=p_brand and s.role_name in ('owner','general_manager'))
 then raise exception 'Sin acceso' using errcode='42501'; end if;
 with visible as materialized (
    select a.id,'alert'::text kind,a.title,a.detail body,b.name local_name,a.priority,
      a.first_seen event_at,(r.alert_id is not null) is_read
    from temporu_team_private.pro_visible_notification_alerts(p_brand) a
    join public.businesses b on b.id=a.local_id
    left join temporu_pro.notification_alert_reads r on r.alert_id=a.id and r.user_id=auth.uid()
 ), recent as (
    select * from visible order by is_read asc,event_at desc,id limit 60
 )
 select jsonb_build_object('unread',(select count(*) from visible where not is_read),
    'items',coalesce((select jsonb_agg(to_jsonb(recent) order by is_read asc,event_at desc,id) from recent),'[]'::jsonb)) into result;
 return result;
end;
$$;
revoke all on function temporu_team_private.pro_notification_feed(uuid) from public,anon,authenticated;
grant execute on function temporu_team_private.pro_notification_feed(uuid) to authenticated;

create function temporu_team_private.pro_notification_ack(p_brand uuid,p_ids uuid[])
returns jsonb language plpgsql security definer set search_path = ''
as $$
begin
 if auth.uid() is null or not exists(select 1 from public.pro_scope() s where s.brand_id=p_brand and s.role_name in ('owner','general_manager'))
 then raise exception 'Sin acceso' using errcode='42501'; end if;
 if coalesce(cardinality(p_ids),0)>60 then raise exception 'Demasiados elementos' using errcode='22023'; end if;
 insert into temporu_pro.notification_alert_reads(alert_id,user_id)
 select a.id,auth.uid() from temporu_team_private.pro_visible_notification_alerts(p_brand) a
 where a.id=any(p_ids) on conflict do nothing;
 return temporu_team_private.pro_notification_feed(p_brand);
end;
$$;
revoke all on function temporu_team_private.pro_notification_ack(uuid,uuid[]) from public,anon,authenticated;
grant execute on function temporu_team_private.pro_notification_ack(uuid,uuid[]) to authenticated;

create function public.pro_notification_feed(p_brand uuid)
returns jsonb language sql stable security invoker set search_path = ''
as $$ select temporu_team_private.pro_notification_feed(p_brand) $$;
create function public.pro_notification_ack(p_brand uuid,p_ids uuid[])
returns jsonb language sql security invoker set search_path = ''
as $$ select temporu_team_private.pro_notification_ack(p_brand,p_ids) $$;
revoke all on function public.pro_notification_feed(uuid) from public,anon,authenticated;
revoke all on function public.pro_notification_ack(uuid,uuid[]) from public,anon,authenticated;
grant execute on function public.pro_notification_feed(uuid) to authenticated;
grant execute on function public.pro_notification_ack(uuid,uuid[]) to authenticated;

-- A general manager with appointment permissions may operate the agenda,
-- but receives the brand-level supervisory feed instead of each appointment notification.
create or replace function temporu_team_private.can_read_agenda_notifications(p_bid uuid)
returns boolean language sql stable security definer set search_path='' as $$
 select auth.uid() is not null
   and not exists(select 1 from public.pro_scope() s where s.local_id=p_bid and s.role_name='general_manager')
   and (exists(select 1 from public.business_members m where m.business_id=p_bid
     and m.user_id=auth.uid() and m.role='owner' and m.suspended_at is null)
   or temporu_team_private.has_permission(p_bid,'agenda.view'));
$$;
revoke all on function temporu_team_private.can_read_agenda_notifications(uuid) from public,anon,authenticated;
