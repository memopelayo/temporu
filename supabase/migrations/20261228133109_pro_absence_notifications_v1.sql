-- QA Pro-only: one absence case, per-recipient read state, separate from
-- analytics alerts and from the administrator's contact/finalization workflow.
create table temporu_pro.absence_notice_reads (
 case_id uuid not null references temporu_team_private.absence_cases(id) on delete cascade,
 user_id uuid not null references auth.users(id) on delete cascade,
 read_at timestamptz not null default now(), primary key(case_id,user_id)
);
alter table temporu_pro.absence_notice_reads enable row level security;
revoke all on temporu_pro.absence_notice_reads from public,anon,authenticated;
create index absence_notice_reads_user_idx on temporu_pro.absence_notice_reads(user_id,case_id);
create function temporu_team_private.pro_visible_absences(p_brand uuid)
returns table(id uuid,local_id uuid,local_name text,staff_name text,total bigint,done bigint,urgent bigint,active boolean,closed boolean,event_at timestamptz,is_read boolean,priority text)
language sql stable security definer set search_path='' as $$
 with counts as (
  select c.id,c.business_id,b.name,c.staff_name,c.created_at,c.closed_at,
   (c.released_at is null and c.end_date::timestamp+make_interval(mins=>c.end_min)>now() at time zone 'America/Mexico_City') active,
   count(i.id) total,count(i.id) filter(where i.finished_at is not null) done,
   count(i.id) filter(where i.finished_at is null and (i.original->>'date')::date::timestamp+make_interval(mins=>(i.original->>'start_min')::integer)
     <=(now() at time zone 'America/Mexico_City')+interval '30 minutes') urgent
  from temporu_team_private.absence_cases c join public.businesses b on b.id=c.business_id
  join temporu_pro.locations l on l.business_id=c.business_id and l.brand_id=p_brand
  left join temporu_team_private.absence_items i on i.case_id=c.id
  where c.created_at>=now()-interval '90 days'
  group by c.id,b.name
 )
 select c.id,c.business_id,c.name,c.staff_name,c.total,c.done,c.urgent,c.active,c.closed_at is not null,c.created_at,
  r.case_id is not null,case when c.urgent>0 then 'high' else 'normal' end
 from counts c left join temporu_pro.absence_notice_reads r on r.case_id=c.id and r.user_id=auth.uid()
 where exists(select 1 from public.pro_scope() s where s.brand_id=p_brand and s.local_id=c.business_id
   and (s.role_name='general_manager' or (s.role_name='owner' and ((c.total-c.done>=3 and c.urgent>0) or r.case_id is not null))))
   and (c.active or c.closed_at is null or r.case_id is not null)
$$;
revoke all on function temporu_team_private.pro_visible_absences(uuid) from public,anon,authenticated;
create function temporu_team_private.pro_absence_overview(p_brand uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if auth.uid() is null or not exists(select 1 from public.pro_scope() s where s.brand_id=p_brand and s.role_name in ('owner','general_manager')) then raise exception 'Sin acceso' using errcode='42501';end if;
 return coalesce((select jsonb_agg(to_jsonb(x) order by x.closed,x.urgent desc,x.event_at desc) from temporu_team_private.pro_visible_absences(p_brand) x),'[]'::jsonb);
end $$;
revoke all on function temporu_team_private.pro_absence_overview(uuid) from public,anon,authenticated;
grant execute on function temporu_team_private.pro_absence_overview(uuid) to authenticated;
create function public.pro_absence_overview(p_brand uuid) returns jsonb language sql stable security invoker set search_path='' as $$select temporu_team_private.pro_absence_overview(p_brand)$$;
revoke all on function public.pro_absence_overview(uuid) from public,anon,authenticated;
grant execute on function public.pro_absence_overview(uuid) to authenticated;

create or replace function temporu_team_private.pro_notification_feed(p_brand uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare result jsonb;
begin
 if auth.uid() is null or not exists(select 1 from public.pro_scope() s where s.brand_id=p_brand and s.role_name in ('owner','general_manager')) then raise exception 'Sin acceso' using errcode='42501';end if;
 with visible as materialized (
 select a.id,'alert'::text kind,a.title,a.detail body,b.name local_name,a.priority,a.first_seen event_at,(r.alert_id is not null) is_read
 from temporu_team_private.pro_visible_notification_alerts(p_brand) a join public.businesses b on b.id=a.local_id
 left join temporu_pro.notification_alert_reads r on r.alert_id=a.id and r.user_id=auth.uid()
 union all
 select c.id,'absence'::text,'Ausencia de profesional',c.staff_name||' · '||c.done||' de '||c.total||' citas finalizadas',c.local_name,c.priority,c.event_at,c.is_read
 from temporu_team_private.pro_visible_absences(p_brand) c
 ), recent as (select * from visible order by is_read,event_at desc,id limit 60)
 select jsonb_build_object('unread',(select count(*) from visible where not is_read),'items',coalesce((select jsonb_agg(to_jsonb(recent) order by is_read,event_at desc,id) from recent),'[]'::jsonb)) into result;
 return result;
end $$;
create or replace function temporu_team_private.pro_notification_ack(p_brand uuid,p_ids uuid[]) returns jsonb language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null or not exists(select 1 from public.pro_scope() s where s.brand_id=p_brand and s.role_name in ('owner','general_manager')) then raise exception 'Sin acceso' using errcode='42501';end if;
 if coalesce(cardinality(p_ids),0)>60 then raise exception 'Demasiados elementos' using errcode='22023';end if;
 insert into temporu_pro.notification_alert_reads(alert_id,user_id) select a.id,auth.uid() from temporu_team_private.pro_visible_notification_alerts(p_brand) a where a.id=any(p_ids) on conflict do nothing;
 insert into temporu_pro.absence_notice_reads(case_id,user_id) select c.id,auth.uid() from temporu_team_private.pro_visible_absences(p_brand) c where c.id=any(p_ids) on conflict do nothing;
 return temporu_team_private.pro_notification_feed(p_brand);
end $$;
