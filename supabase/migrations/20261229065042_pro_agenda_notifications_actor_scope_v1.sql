-- Track the originating actor without exposing IDs in the notification response.
alter table temporu_team_private.agenda_notifications
 add column if not exists actor_user_id uuid,
 add column if not exists actor_role text,
 add column if not exists actor_name text,
 add column if not exists event_origin text,
 add column if not exists appointment_source text;
CREATE OR REPLACE FUNCTION temporu_team_private.capture_agenda_notification()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $function$
declare event_kind text; actor uuid; role_label text; display_label text; origin text; request_path text:=coalesce(current_setting('request.path',true),'');
begin
 if tg_table_schema<>'public' or tg_table_name<>'appointments' or new.example is true then return new;end if;
 if tg_op='INSERT' then
  if new.status='confirmada' then event_kind='new';end if;
 elsif tg_op='UPDATE' then
  if new.status='cancelada' and old.status is distinct from new.status then event_kind='cancelled';
  elsif new.status='confirmada' and (new.date,new.start_min,new.end_min,new.staff_id) is distinct from (old.date,old.start_min,old.end_min,old.staff_id) then event_kind='rescheduled';end if;
 end if;
 if event_kind is null then return new;end if;
 if (tg_op='INSERT' and new.source='linea') or request_path ~ '(/rpc/|^)(public_book|public_book_attributed|public_reschedule|public_cancel|absence_accept|absence_request_other)$' then
  origin:='public';
 else
  actor:=auth.uid();
  if actor is not null then
   select m.role into role_label from public.business_members m where m.business_id=new.business_id and m.user_id=actor and m.suspended_at is null limit 1;
   if role_label is null then select s.role_name into role_label from public.pro_scope() s where s.local_id=new.business_id and 'appointments'=any(s.permissions) limit 1;end if;
  end if;
  if role_label is not null then
   origin:='internal';
   select nullif(btrim(s.name),'') into display_label from temporu_team_private.owner_professional_links l join public.staff s on s.id=l.staff_id and s.business_id=l.business_id where l.business_id=new.business_id and l.user_id=actor limit 1;
   if display_label is null then select nullif(btrim(i.display_name),'') into display_label from temporu_team_private.invitations i where i.business_id=new.business_id and i.accepted_by=actor and i.status='accepted' order by i.resolved_at desc nulls last limit 1;end if;
  else
   actor:=null;
   origin:=case when coalesce(auth.jwt()->>'role','')='anon' then 'public' else 'system' end;
  end if;
 end if;
 -- Keep sample/imported internal records from generating false alerts.
 if tg_op='INSERT' and new.source<>'linea' and origin<>'internal' then return new;end if;
 insert into temporu_team_private.agenda_notifications(business_id,appointment_id,kind,appointment_date,start_min,end_min,actor_user_id,actor_role,actor_name,event_origin,appointment_source)
 values(new.business_id,new.id,event_kind,new.date,new.start_min,new.end_min,actor,role_label,left(display_label,80),origin,new.source);
 return new;
end $function$;
CREATE OR REPLACE FUNCTION temporu_team_private.agenda_notifications_feed(p_bid uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare payload jsonb;
begin
  if not coalesce(temporu_team_private.can_read_agenda_notifications(p_bid),false) then
    raise exception 'No tienes acceso a las notificaciones de esta agenda.' using errcode='42501';
  end if;
  select jsonb_build_object(
    'unread', (select count(*) from temporu_team_private.agenda_notifications n
      where n.business_id=p_bid and n.actor_user_id is distinct from auth.uid() and not exists(select 1 from temporu_team_private.agenda_notification_reads r
      where r.notification_id=n.id and r.user_id=auth.uid())),
    'items', coalesce((select jsonb_agg(to_jsonb(q) order by q.is_read,q.event_at desc,q.id) from (
      select n.id,n.kind,n.appointment_date,n.start_min,n.end_min,n.event_at,n.event_origin,n.actor_role,n.actor_name,n.appointment_source,(select b.name from public.businesses b where b.id=n.business_id) local_name,
        (r.notification_id is not null) as is_read, a.client_name,a.service_name
      from temporu_team_private.agenda_notifications n
      left join temporu_team_private.agenda_notification_reads r on r.notification_id=n.id and r.user_id=auth.uid()
      left join public.appointments a on a.id=n.appointment_id and a.business_id=n.business_id
      where n.business_id=p_bid and n.actor_user_id is distinct from auth.uid()
      order by (r.notification_id is not null),n.event_at desc,n.id
      limit 60
    ) q),'[]'::jsonb)
  ) into payload;
  return payload;
end;
$function$
;
CREATE OR REPLACE FUNCTION temporu_team_private.agenda_notifications_ack(p_bid uuid, p_ids uuid[])
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if not coalesce(temporu_team_private.can_read_agenda_notifications(p_bid),false) then
    raise exception 'No tienes acceso a las notificaciones de esta agenda.' using errcode='42501';
  end if;
  if p_ids is null or cardinality(p_ids)>60 then
    raise exception 'Lista de notificaciones no válida.' using errcode='22023';
  end if;
  insert into temporu_team_private.agenda_notification_reads(notification_id,user_id)
    select n.id,auth.uid() from temporu_team_private.agenda_notifications n
      where n.business_id=p_bid and n.actor_user_id is distinct from auth.uid() and n.id=any(p_ids)
    on conflict do nothing;
  return temporu_team_private.agenda_notifications_feed(p_bid);
end;
$function$
;
CREATE FUNCTION temporu_team_private.pro_visible_agenda_notifications(p_brand uuid)
RETURNS TABLE(id uuid,kind text,title text,body text,local_name text,priority text,event_at timestamptz,is_read boolean)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $fn$
 select n.id,'agenda'::text,
 case when n.kind='new' and n.appointment_source='sincita' then 'Atención sin cita registrada'
      when n.kind='new' and n.event_origin='internal' then 'Nueva cita registrada'
      when n.kind='new' then 'Nueva reservación'
      when n.kind='rescheduled' then 'Cambio de horario' else 'Cita cancelada' end,
 concat_ws(' · ',
  case when n.event_origin='public' then 'Cliente · Liga pública'
       when n.event_origin='internal' then coalesce(nullif(n.actor_name,''),case n.actor_role when 'owner' then 'Dueño' when 'general_manager' then 'Gerente general' when 'local_admin' then 'Administrador de sucursal' else 'Administrador' end)
       else 'Actividad de agenda' end,
  to_char(n.appointment_date,'DD/MM/YYYY')),
 b.name,'normal'::text,n.event_at,(r.notification_id is not null)
 from temporu_team_private.agenda_notifications n join public.businesses b on b.id=n.business_id
 left join temporu_team_private.agenda_notification_reads r on r.notification_id=n.id and r.user_id=auth.uid()
 where auth.uid() is not null and n.actor_user_id is distinct from auth.uid()
 and n.event_origin is not null and n.kind in ('new','rescheduled','cancelled') and n.event_at>=now()-interval '90 days'
 and exists(select 1 from public.pro_scope() s where s.brand_id=p_brand and s.local_id=n.business_id and s.role_name in ('owner','general_manager') and 'appointments'=any(s.permissions))
$fn$;
revoke all on function temporu_team_private.pro_visible_agenda_notifications(uuid) from public,anon,authenticated;
CREATE OR REPLACE FUNCTION temporu_team_private.pro_notification_feed(p_brand uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
 union all
 select * from temporu_team_private.pro_visible_agenda_notifications(p_brand)
 ), recent as (select * from visible order by is_read,event_at desc,id limit 60)
 select jsonb_build_object('unread',(select count(*) from visible where not is_read),'items',coalesce((select jsonb_agg(to_jsonb(recent) order by is_read,event_at desc,id) from recent),'[]'::jsonb)) into result;
 return result;
end $function$
;
CREATE OR REPLACE FUNCTION temporu_team_private.pro_notification_ack(p_brand uuid, p_ids uuid[])
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
 if auth.uid() is null or not exists(select 1 from public.pro_scope() s where s.brand_id=p_brand and s.role_name in ('owner','general_manager')) then raise exception 'Sin acceso' using errcode='42501';end if;
 if coalesce(cardinality(p_ids),0)>60 then raise exception 'Demasiados elementos' using errcode='22023';end if;
 insert into temporu_pro.notification_alert_reads(alert_id,user_id) select a.id,auth.uid() from temporu_team_private.pro_visible_notification_alerts(p_brand) a where a.id=any(p_ids) on conflict do nothing;
 insert into temporu_pro.absence_notice_reads(case_id,user_id) select c.id,auth.uid() from temporu_team_private.pro_visible_absences(p_brand) c where c.id=any(p_ids) on conflict do nothing;
 insert into temporu_team_private.agenda_notification_reads(notification_id,user_id) select n.id,auth.uid() from temporu_team_private.pro_visible_agenda_notifications(p_brand) n where n.id=any(p_ids) on conflict do nothing;
 return temporu_team_private.pro_notification_feed(p_brand);
end $function$
;
