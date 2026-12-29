-- Keep the local-date check inside the trigger without granting execution on restricted RPCs.
CREATE OR REPLACE FUNCTION temporu_team_private.require_booking_contact()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin
 if new.example then return new;end if;
 if tg_op='UPDATE' then
  if new.source is not distinct from old.source and new.client_email is not distinct from old.client_email and new.whatsapp is not distinct from old.whatsapp and new.client_name is not distinct from old.client_name then return new;end if;
  -- Unchanged historical contact fields are tolerated; changed fields are still validated.
 end if;
 if new.source='sincita' then
  if tg_op='INSERT' and new.date<>(pg_catalog.timezone('America/Mexico_City',pg_catalog.now()))::date then raise exception 'Sin cita solo se registra para hoy.';end if;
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
end $function$
;
