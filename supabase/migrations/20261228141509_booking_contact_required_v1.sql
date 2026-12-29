-- Public booking requires name, WhatsApp and email. Internal booking requires name/WhatsApp only; walk-in contact is optional.
create function temporu_team_private.require_booking_contact() returns trigger
language plpgsql set search_path='' as $$
begin
 if new.example then return new;end if;
 if tg_op='UPDATE' then
  if new.source is not distinct from old.source and new.client_email is not distinct from old.client_email and new.whatsapp is not distinct from old.whatsapp and new.client_name is not distinct from old.client_name then return new;end if;
  -- Unchanged historical contact fields are tolerated; changed fields are still validated.
 end if;
 if new.source='sincita' then
  if tg_op='INSERT' and new.date<>public.city_today() then raise exception 'Sin cita solo se registra para hoy.';end if;
  if nullif(btrim(new.whatsapp),'') is not null and new.whatsapp!~'^[0-9]{10}$' then raise exception 'Revisa el WhatsApp: son 10 dígitos.';end if;
  if nullif(btrim(new.client_email),'') is not null and (length(new.client_email)>320 or new.client_email!~'^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$') then raise exception 'Revisa el correo electrónico.';end if;
  return new;
 end if;
 if nullif(btrim(new.client_name),'') is null then raise exception 'El nombre es obligatorio para reservar.';end if;
 if coalesce(new.whatsapp,'')!~'^[0-9]{10}$' then
  if tg_op='INSERT' then raise exception 'El WhatsApp es obligatorio para reservar.';
  elsif new.source is distinct from old.source or new.whatsapp is distinct from old.whatsapp then raise exception 'El WhatsApp es obligatorio para reservar.';end if;
 end if;
 if nullif(btrim(new.client_email),'') is not null and (length(new.client_email)>320 or new.client_email!~'^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$') then raise exception 'Revisa el correo electrónico.';end if;
 if new.source='linea' and nullif(btrim(new.client_email),'') is null then
  if tg_op='INSERT' then raise exception 'El correo electrónico válido es obligatorio para reservar.';
  elsif new.source is distinct from old.source or new.client_email is distinct from old.client_email then raise exception 'El correo electrónico válido es obligatorio para reservar.';end if;
 end if;
 return new;
end $$;
revoke all on function temporu_team_private.require_booking_contact() from public,anon,authenticated;
create trigger appointment_contact_required_v1 before insert or update of source,client_name,whatsapp,client_email on public.appointments for each row execute function temporu_team_private.require_booking_contact();
CREATE FUNCTION temporu_team_private.admin_book_contact(p_bid uuid, p_request uuid, p_client uuid, p_name text, p_phone text, p_service uuid, p_staff uuid, p_date date, p_start integer, p_source text, p_email text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare c public.clients%rowtype; s public.services%rowtype; st public.staff%rowtype; a public.appointments%rowtype; n text; ph text; em text; attempt integer;
begin
 perform temporu_team_private.require_write(p_bid,array['agenda.view','agenda.manage','clients.manage']);
 if p_request is null or p_source is null or p_source not in ('local','sincita') or p_date is null or p_date<public.city_today() or p_start is null or p_start not between 0 and 1439 or (p_source='sincita' and p_date<>public.city_today()) then raise exception 'Revisa los datos de la cita.'; end if;
 em:=nullif(lower(btrim(coalesce(p_email,''))),'');
 if em is not null and (length(em)>320 or em !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$') then raise exception 'Revisa el correo electrónico.';end if;
 if exists(select 1 from public.appointments where id=p_request) then raise exception 'Solicitud ya registrada o no disponible. Recarga la agenda.' using errcode='40001'; end if;
 select * into s from public.services where id=p_service and business_id=p_bid and active;
 if not found then raise exception 'El servicio no está disponible.'; end if;
 if p_staff is null then
  select * into st from public.staff where business_id=p_bid and active and public.slot_free(p_bid,id,p_date,p_start,s.duration_min,null) order by created_at,id limit 1;
 else
  select * into st from public.staff where id=p_staff and business_id=p_bid and active and public.slot_free(p_bid,id,p_date,p_start,s.duration_min,null);
 end if;
 if not found then raise exception 'Ese horario ya no está libre.'; end if;
 if p_client is not null then
  select * into c from public.clients where id=p_client and business_id=p_bid;
  if not found then raise exception 'El cliente no está disponible.' using errcode='42501'; end if;
 else
  n:=temporu_team_private.clean_name(case when p_source='sincita' and nullif(btrim(coalesce(p_name,'')),'') is null then 'Cliente sin cita' else p_name end); ph:=temporu_team_private.clean_phone(p_phone);
  if ph<>'' then select * into c from public.clients where business_id=p_bid and whatsapp=ph; end if;
  if c.id is null then
   insert into public.clients(business_id,name,whatsapp) values(p_bid,n,ph) returning * into c;
   perform temporu_team_private.audit_action(p_bid,c.id,'client.created');
  end if;
 end if;
 ph:=c.whatsapp;
 if nullif(ph,'') is null and nullif(btrim(coalesce(p_phone,'')),'') is not null then ph:=temporu_team_private.clean_phone(p_phone);end if;
 if p_source='local' and coalesce(ph,'')!~'^[0-9]{10}$' then raise exception 'El WhatsApp es obligatorio para reservar.';end if;
 for attempt in 1..8 loop
  begin
   insert into public.appointments(id,business_id,code,client_id,client_name,whatsapp,client_email,staff_id,staff_name,service_id,service_name,date,start_min,end_min,duration_min,price_mxn,source)
   values(p_request,p_bid,public.make_code(),c.id,c.name,coalesce(ph,''),em,st.id,st.name,s.id,s.name,p_date,p_start,p_start+s.duration_min,s.duration_min,s.price_mxn,p_source)
   returning * into a;
   exit;
  exception when exclusion_violation then raise exception 'Ese horario ya no está libre.';
   when unique_violation then if attempt=8 then raise exception 'Solicitud ya registrada o no disponible. Recarga la agenda.' using errcode='40001'; end if;
  end;
 end loop;
 perform temporu_team_private.audit_action(p_bid,a.id,'appointment.created');
 return temporu_team_private.appointment_result(a);
end $function$;
revoke all on function temporu_team_private.admin_book_contact(uuid,uuid,uuid,text,text,uuid,uuid,date,integer,text,text) from public,anon,authenticated;
grant execute on function temporu_team_private.admin_book_contact(uuid,uuid,uuid,text,text,uuid,uuid,date,integer,text,text) to authenticated;
create function public.team_admin_book_contact(p_bid uuid,p_request uuid,p_client uuid,p_name text,p_phone text,p_service uuid,p_staff uuid,p_date date,p_start integer,p_source text,p_email text) returns jsonb
language sql security invoker set search_path='' as $$ select temporu_team_private.admin_book_contact(p_bid,p_request,p_client,p_name,p_phone,p_service,p_staff,p_date,p_start,p_source,p_email) $$;
revoke all on function public.team_admin_book_contact(uuid,uuid,uuid,text,text,uuid,uuid,date,integer,text,text) from public,anon,authenticated;
grant execute on function public.team_admin_book_contact(uuid,uuid,uuid,text,text,uuid,uuid,date,integer,text,text) to authenticated;
