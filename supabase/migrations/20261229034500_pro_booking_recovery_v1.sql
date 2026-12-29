-- Forward-only QA contact policy. No changes to existing records.
create or replace function temporu_team_private.require_booking_contact() returns trigger
language plpgsql set search_path='' as $fn$
declare em text:=nullif(btrim(coalesce(new.client_email,'')),''); ph text:=coalesce(new.whatsapp,''); nm text:=nullif(btrim(coalesce(new.client_name,'')),'');
  same_phone boolean:=false; same_email boolean:=false; same_name boolean:=false;
begin
 if new.example then return new; end if;
 if tg_op='UPDATE' then
   same_phone:=new.source is not distinct from old.source and new.whatsapp is not distinct from old.whatsapp;
   same_email:=new.source is not distinct from old.source and new.client_email is not distinct from old.client_email;
   same_name:=new.source is not distinct from old.source and new.client_name is not distinct from old.client_name;
 end if;
 if new.source='sincita' and tg_op='INSERT' and new.date<>public.city_today() then raise exception 'Sin cita solo se registra para hoy.';end if;
 -- Existing historical incomplete data is not a barrier to a schedule-only change.
 -- Any newly supplied contact is validated, and required existing values cannot be erased.
 if not same_name and new.source<>'sincita' and nm is null then raise exception 'El nombre es obligatorio para reservar.';end if;
 if not same_phone and ((new.source<>'sincita' and ph!~'^[0-9]{10}$') or (ph<>'' and ph!~'^[0-9]{10}$')) then raise exception 'Revisa el WhatsApp: son 10 dígitos.';end if;
 if not same_email and ((new.source='linea' and em is null) or (em is not null and (length(em)>320 or em!~'^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$'))) then raise exception 'Revisa el correo electrónico.';end if;
 if new.source='sincita' and nm is null then new.client_name:='Cliente sin cita';end if;
 return new;
end $fn$;

CREATE OR REPLACE FUNCTION temporu_team_private.admin_book_contact(p_bid uuid, p_request uuid, p_client uuid, p_name text, p_phone text, p_service uuid, p_staff uuid, p_date date, p_start integer, p_source text, p_email text)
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
  if c.id is null and not (p_source='sincita' and nullif(btrim(coalesce(p_name,'')),'') is null and ph='' and em is null) then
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
   values(p_request,p_bid,public.make_code(),c.id,coalesce(c.name,n,'Cliente sin cita'),coalesce(ph,''),em,st.id,st.name,s.id,s.name,p_date,p_start,p_start+s.duration_min,s.duration_min,s.price_mxn,p_source)
   returning * into a;
   exit;
  exception when exclusion_violation then raise exception 'Ese horario ya no está libre.';
   when unique_violation then if attempt=8 then raise exception 'Solicitud ya registrada o no disponible. Recarga la agenda.' using errcode='40001'; end if;
  end;
 end loop;
 perform temporu_team_private.audit_action(p_bid,a.id,'appointment.created');
 return temporu_team_private.appointment_result(a);
end $function$
;
-- Record provider ID instead of assuming delivery to inbox. Existing sent events are not resent.
alter table temporu_team_private.appointment_mail_outbox add column if not exists provider_message_id text;
create or replace function public.appointment_mail_finish_v2(p_id uuid,p_state text,p_error text default null,p_provider_message_id text default null) returns void
language plpgsql security definer set search_path='' as $fn$
begin
 if p_state not in ('sent','failed','unknown') then raise exception 'Estado no válido';end if;
 update temporu_team_private.appointment_mail_outbox set state=p_state,sent_at=case when p_state='sent' then now() else null end,last_error=left(p_error,120),provider_message_id=left(p_provider_message_id,240)
 where id=p_id and state='sending';
end $fn$;
revoke all on function public.appointment_mail_finish_v2(uuid,text,text,text) from public,anon,authenticated;
grant execute on function public.appointment_mail_finish_v2(uuid,text,text,text) to service_role;
