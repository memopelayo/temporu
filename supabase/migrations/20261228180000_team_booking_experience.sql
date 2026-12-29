-- Scoped booking reads; do not extend the general agenda projection.
create function temporu_team_private.require_booking_read(p_bid uuid) returns void
language plpgsql security definer set search_path='' as $$
begin
 if not coalesce(temporu_team_private.has_permission(p_bid,'agenda.view'),false)
 or not coalesce(temporu_team_private.has_permission(p_bid,'agenda.manage'),false)
 or not coalesce(temporu_team_private.has_permission(p_bid,'clients.manage'),false)
 then raise exception 'No tienes permiso para esta acción.' using errcode='42501'; end if;
end $$;
revoke all on function temporu_team_private.require_booking_read(uuid) from public,anon,authenticated;
create function temporu_team_private.booking_client_search(p_bid uuid,p_query text,p_after uuid,p_limit integer) returns jsonb
language plpgsql security definer set search_path='' as $$
declare q text:=left(btrim(coalesce(p_query,'')),80); d text;
begin
 perform temporu_team_private.require_booking_read(p_bid);
 d:=case when q ~ '^[0-9+ ()-]+$' then regexp_replace(q,'[^0-9]','','g') else '' end;
 if length(d)=12 and left(d,2)='52' then d:=substr(d,3);end if;
 return coalesce((select jsonb_agg(to_jsonb(x) order by x.id) from (
 select c.id,c.name,coalesce(c.whatsapp,'') whatsapp from public.clients c
 where c.business_id=p_bid and (p_after is null or c.id>p_after)
 and (q='' or strpos(lower(c.name),lower(q))>0 or (d<>'' and strpos(c.whatsapp,d)>0))
 order by c.id limit least(50,greatest(1,coalesce(p_limit,50)))) x),'[]'::jsonb);
end $$;
create function temporu_team_private.booking_client_contact(p_bid uuid,p_client uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare result jsonb;
begin
 perform temporu_team_private.require_booking_read(p_bid);
 select jsonb_build_object('id',c.id,'whatsapp',coalesce(c.whatsapp,''),'email',coalesce((
 select a.client_email from public.appointments a where a.business_id=p_bid and a.client_id=c.id
 and a.whatsapp=c.whatsapp and c.whatsapp~'^[0-9]{10}$' and not a.example
 and a.client_email~'^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'
 order by a.created_at desc,a.id desc limit 1),'')) into result
 from public.clients c where c.business_id=p_bid and c.id=p_client;
 if result is null then raise exception 'Cliente no disponible.' using errcode='42501';end if;
 return result;
end $$;
create function temporu_team_private.booking_receipt(p_bid uuid,p_appointment uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare result jsonb;
begin
 perform temporu_team_private.require_booking_read(p_bid);
 select jsonb_build_object('id',a.id,'client_name',a.client_name,'service_name',a.service_name,
 'staff_name',a.staff_name,'date',a.date,'start_min',a.start_min,'end_min',a.end_min,
 'business_name',b.name,'address',b.address,'reference_code',a.reference_code,'code',a.code,'whatsapp',a.whatsapp,
 'price_mxn',case when temporu_team_private.has_permission(p_bid,'finance.income') then a.price_mxn else null end)
 into result from public.appointments a join public.businesses b on b.id=a.business_id
 where a.business_id=p_bid and a.id=p_appointment and a.status='confirmada';
 if result is null then raise exception 'Cita no disponible.' using errcode='42501';end if;
 return result;
end $$;
create function public.team_booking_client_search(p_bid uuid,p_query text,p_after uuid,p_limit integer) returns jsonb
language sql security invoker set search_path='' as $$ select temporu_team_private.booking_client_search(p_bid,p_query,p_after,p_limit) $$;
create function public.team_booking_client_contact(p_bid uuid,p_client uuid) returns jsonb
language sql security invoker set search_path='' as $$ select temporu_team_private.booking_client_contact(p_bid,p_client) $$;
create function public.team_booking_receipt(p_bid uuid,p_appointment uuid) returns jsonb
language sql security invoker set search_path='' as $$ select temporu_team_private.booking_receipt(p_bid,p_appointment) $$;
revoke all on function temporu_team_private.booking_client_search(uuid,text,uuid,integer),temporu_team_private.booking_client_contact(uuid,uuid),temporu_team_private.booking_receipt(uuid,uuid),public.team_booking_client_search(uuid,text,uuid,integer),public.team_booking_client_contact(uuid,uuid),public.team_booking_receipt(uuid,uuid) from public,anon,authenticated;
grant execute on function temporu_team_private.booking_client_search(uuid,text,uuid,integer),temporu_team_private.booking_client_contact(uuid,uuid),temporu_team_private.booking_receipt(uuid,uuid),public.team_booking_client_search(uuid,text,uuid,integer),public.team_booking_client_contact(uuid,uuid),public.team_booking_receipt(uuid,uuid) to authenticated;
