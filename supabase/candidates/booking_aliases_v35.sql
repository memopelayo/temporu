-- QA candidate; historical public slugs are immutable reservations even after business deletion.
create table temporu_team_private.booking_aliases(
 slug text primary key check(length(slug) between 1 and 40 and slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
 business_id uuid references public.businesses(id) on delete set null,
 created_at timestamptz not null default clock_timestamp()
);
create index booking_aliases_business on temporu_team_private.booking_aliases(business_id);
alter table temporu_team_private.booking_aliases enable row level security;
revoke all on temporu_team_private.booking_aliases from public,anon,authenticated,service_role;
insert into temporu_team_private.booking_aliases(slug,business_id) select slug,id from public.businesses;
create function temporu_team_private.reserve_booking_slug()
returns trigger language plpgsql security definer set search_path='' as $$
begin
 insert into temporu_team_private.booking_aliases(slug,business_id) values(new.slug,new.id) on conflict(slug) do nothing;
 if not exists(select 1 from temporu_team_private.booking_aliases where slug=new.slug and business_id=new.id) then
  raise exception 'Esa liga ya está reservada.' using errcode='23505';
 end if;
 return new;
end $$;
revoke all on function temporu_team_private.reserve_booking_slug() from public,anon,authenticated,service_role;
create trigger reserve_booking_slug after insert or update of slug on public.businesses
 for each row execute function temporu_team_private.reserve_booking_slug();
create or replace function public.slug_taken(p_slug text,p_except uuid default null)
returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from temporu_team_private.booking_aliases a where a.slug=lower(trim(p_slug)) and (p_except is null or a.business_id is distinct from p_except));
$$;
create or replace function public.public_business(p_slug text)
returns jsonb language sql stable security definer set search_path='' as $$
 select public.public_snapshot(a.business_id,null)->'state' from temporu_team_private.booking_aliases a
 where a.slug=lower(trim(coalesce(p_slug,''))) and a.business_id is not null;
$$;
-- Preserve existing public lookup grants and existing booking implementation.

create or replace function public.public_book(
  p_slug text,
  p_service_id uuid,
  p_staff_id text,
  p_date date,
  p_start text,
  p_name text,
  p_whatsapp text,
  p_email text default null
) returns jsonb
language plpgsql
security definer
set search_path to public
as $$
declare
  b businesses%rowtype;
  v_today date := public.city_today();
  v_start int;
  v_dur int;
  v_price int;
  v_service_name text;
  v_staff uuid;
  v_staff_name text;
  v_name text;
  v_phone text;
  v_email text;
  v_client uuid;
  v_code text;
  v_row appointments%rowtype;
  v_pending int;
  attempt int;
begin
  v_name := regexp_replace(trim(coalesce(p_name, '')), '[[:cntrl:]]', '', 'g');
  if char_length(v_name) < 1 or char_length(v_name) > 80 then
    raise exception 'Escribe tu nombre para apartar la cita.';
  end if;
  v_phone := regexp_replace(coalesce(p_whatsapp, ''), '\D', '', 'g');
  if v_phone !~ '^[0-9]{10}$' then
    raise exception 'Revisa tu WhatsApp: son 10 dígitos.';
  end if;
  v_email := lower(regexp_replace(trim(coalesce(p_email, '')), '[[:cntrl:]]', '', 'g'));
  if v_email = '' then
    v_email := null;
  elsif char_length(v_email) > 320
    or v_email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' then
    raise exception 'Revisa tu correo: tiene que verse como nombre@correo.com.';
  end if;
  v_start := public.hhmm_min(p_start);
  if v_start is null then
    raise exception 'Ese horario acaba de ocuparse. Elige otro.';
  end if;
  if p_date is null or p_date < v_today or p_date > v_today + 6 then
    raise exception 'Ese día no está abierto para reservar en línea.';
  end if;

  select * into b from businesses where id=(select business_id from temporu_team_private.booking_aliases where slug=lower(trim(coalesce(p_slug,'')))) for update;
  if not found then
    raise exception 'No encontramos ese negocio.';
  end if;
  if public.booking_closed(b, v_today) then
    raise exception 'Este negocio no está tomando citas en este momento.';
  end if;

  select s.duration_min, s.price_mxn, s.name
  into v_dur, v_price, v_service_name
  from services s
  where s.id = p_service_id and s.business_id = b.id and s.active;
  if not found then
    raise exception 'Ese servicio ya no está disponible.';
  end if;

  perform pg_advisory_xact_lock(hashtext(b.id::text), hashtext(p_date::text));

  if public.slot_is_past(p_date, v_start) then
    raise exception 'Ese horario ya pasó.';
  end if;

  if p_staff_id is null or btrim(p_staff_id) = '' or p_staff_id = 'any' then
    select st.id into v_staff
    from staff st
    where st.business_id = b.id and st.active
      and public.slot_free(b.id, st.id, p_date, v_start, v_dur, null)
    order by st.created_at, st.id
    limit 1;
  else
    begin
      v_staff := p_staff_id::uuid;
    exception when invalid_text_representation then
      v_staff := null;
    end;
    if v_staff is null
      or not exists (
        select 1 from staff st
        where st.id = v_staff and st.business_id = b.id and st.active
      )
      or not public.slot_free(b.id, v_staff, p_date, v_start, v_dur, null) then
      v_staff := null;
    end if;
  end if;
  if v_staff is null then
    raise exception 'Ese horario acaba de ocuparse. Elige otro.';
  end if;
  select name into v_staff_name from staff where id = v_staff;

  select count(*) into v_pending
  from appointments a
  where a.business_id = b.id
    and a.whatsapp = v_phone
    and a.status = 'confirmada'
    and (a.date > v_today or (a.date = v_today and a.end_min > (
      extract(hour from timezone('America/Mexico_City', now()))::int * 60
      + extract(minute from timezone('America/Mexico_City', now()))::int
    )));
  if v_pending >= 3 then
    raise exception 'Este número ya tiene citas pendientes. Usa tu liga para cambiarlas.';
  end if;

  insert into clients (business_id, name, whatsapp)
  values (b.id, v_name, v_phone)
  on conflict (business_id, whatsapp) where whatsapp <> ''
  do update set name = excluded.name
  returning id into v_client;

  for attempt in 1..8 loop
    v_code := public.make_code();
    begin
      insert into appointments (
        business_id, code, client_id, client_name, whatsapp, client_email,
        staff_id, staff_name, service_id, service_name, date, start_min, end_min,
        duration_min, price_mxn, status, source, notes
      ) values (
        b.id, v_code, v_client, v_name, v_phone, v_email, v_staff, coalesce(v_staff_name, ''),
        p_service_id, v_service_name, p_date, v_start, v_start + v_dur, v_dur, v_price,
        'confirmada', 'linea', ''
      ) returning * into v_row;
      exit;
    exception
      when exclusion_violation then
        raise exception 'Ese horario acaba de ocuparse. Elige otro.';
      when unique_violation then
        if attempt = 8 then
          raise exception 'No se pudo apartar el horario. Intenta de nuevo.';
        end if;
    end;
  end loop;

  return public.appt_public(v_row);
end;
$$;
