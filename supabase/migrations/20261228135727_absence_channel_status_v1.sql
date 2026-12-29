-- Return proposal snapshots for the manual WhatsApp companion message and status for the relevant mail event only.
create or replace function temporu_team_private.absence_list(p_bid uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare v jsonb;
begin
 if not temporu_team_private.absence_can(p_bid,false) then raise exception 'Sin acceso' using errcode='42501';end if;
 select coalesce(jsonb_agg(to_jsonb(c) || jsonb_build_object('items',coalesce((select jsonb_agg(
  jsonb_build_object('id',i.id,'outcome',i.outcome,'original',i.original,'current',temporu_team_private.absence_snapshot(a),
    'client_name',a.client_name,'whatsapp',a.whatsapp,'has_email',nullif(btrim(a.client_email),'') is not null,'mail_reason',case when a.example then 'example' when nullif(btrim(a.client_email),'') is null then 'no_email' else null end,'contacted_at',i.contacted_at,
    'contact_method',i.contact_method,'accepted',i.accepted,'finished_at',i.finished_at,
    'offer',(select jsonb_build_object('token',o.token,'expires_at',o.expires_at,'answered_at',o.answered_at,'options',coalesce((select jsonb_agg(jsonb_build_object('day',x.day,'start_min',x.start_min,'staff_name',x.staff_name,'business_name',x.business_name,'price',x.price) order by x.day,x.start_min) from temporu_team_private.absence_options x where x.offer_id=o.id),'[]'::jsonb)) from temporu_team_private.absence_offers o where o.item_id=i.id and o.withdrawn_at is null order by o.created_at desc limit 1),
    'mail',(select m.state from temporu_team_private.appointment_mail_outbox m where m.appointment_id=a.id and ((i.outcome='proposal' and m.kind='proposal' and m.event_key=(select o.id::text from temporu_team_private.absence_offers o where o.item_id=i.id and o.withdrawn_at is null order by o.created_at desc limit 1)) or (i.outcome in ('reassigned','rescheduled','transferred','cancelled','external') and m.kind in ('change','cancelled') and m.created_at>=c.created_at)) order by m.created_at desc limit 1))
  order by i.original->>'date', (i.original->>'start_min')::int)
  from temporu_team_private.absence_items i join public.appointments a on a.id=i.appointment_id where i.case_id=c.id),'[]'::jsonb))
  order by c.closed_at is null desc,c.created_at desc),'[]'::jsonb) into v
 from (select id,business_id,staff_id,staff_name,start_date,end_date,start_min,end_min,reason,created_at,released_at,closed_at
 from temporu_team_private.absence_cases where business_id=p_bid and (closed_at is null or created_at>now()-interval '90 days') order by created_at desc limit 100) c;
 return v;
end $$;

