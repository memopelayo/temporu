-- Fix invoker contact validation: do not require EXECUTE on private city_today.
CREATE OR REPLACE FUNCTION temporu_team_private.require_booking_contact()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare em text:=nullif(btrim(coalesce(new.client_email,'')),''); ph text:=coalesce(new.whatsapp,''); nm text:=nullif(btrim(coalesce(new.client_name,'')),'');
  same_phone boolean:=false; same_email boolean:=false; same_name boolean:=false;
begin
 if new.example then return new; end if;
 if tg_op='UPDATE' then
   same_phone:=new.source is not distinct from old.source and new.whatsapp is not distinct from old.whatsapp;
   same_email:=new.source is not distinct from old.source and new.client_email is not distinct from old.client_email;
   same_name:=new.source is not distinct from old.source and new.client_name is not distinct from old.client_name;
 end if;
 if tg_op='INSERT' and new.source='sincita' then
   if new.date<>(now() at time zone 'America/Mexico_City')::date then raise exception 'Sin cita solo se registra para hoy.';end if;
 end if;
 -- Existing historical incomplete data is not a barrier to a schedule-only change.
 -- Any newly supplied contact is validated, and required existing values cannot be erased.
 if not same_name and new.source<>'sincita' and nm is null then raise exception 'El nombre es obligatorio para reservar.';end if;
 if not same_phone and ((new.source<>'sincita' and ph!~'^[0-9]{10}$') or (ph<>'' and ph!~'^[0-9]{10}$')) then raise exception 'Revisa el WhatsApp: son 10 dígitos.';end if;
 if not same_email and ((new.source='linea' and em is null) or (em is not null and (length(em)>320 or em!~'^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$'))) then raise exception 'Revisa el correo electrónico.';end if;
 if new.source='sincita' and nm is null then new.client_name:='Cliente sin cita';end if;
 return new;
end;
$function$;
