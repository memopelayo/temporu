-- Expone el WhatsApp del negocio en la instantánea pública.
-- No aplica sola. Hay que correr esta migración en el proyecto. No se corrió al prepararla.

CREATE OR REPLACE FUNCTION public.public_snapshot(p_business uuid, p_code text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  b businesses%rowtype;
  v_today date := public.city_today();
  v_appt jsonb;
  v_state jsonb;
begin
  select * into b from businesses where id = p_business;
  if not found then
    return null;
  end if;
  if p_code is not null then
    select public.appt_public(a) into v_appt
    from appointments a
    where a.business_id = b.id and a.code = p_code;
  end if;
  select jsonb_build_object(
    'v', 1,
    'business', jsonb_build_object(
      'id', b.id,
      'name', b.name,
      'slug', b.slug,
      'giroId', b.giro_id,
      'address', b.address,
      'lat', b.lat,
      'lng', b.lng,
      'whatsapp', coalesce(b.whatsapp, ''),
      'hours', b.hours,
      'cancelHours', b.cancel_hours,
      'plan', b.plan,
      'planStatus', b.plan_status,
      'planExpiresAt', b.plan_expires_at,
      'brandColor', b.brand_color,
      'logoPath', b.logo_path
    ),
    'services', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', s.id,
        'name', s.name,
        'category', s.category,
        'durationMin', s.duration_min,
        'price', s.price_mxn,
        'icon', s.icon,
        'note', s.note,
        'active', s.active
      ) order by s.name)
      from services s where s.business_id = b.id
    ), '[]'::jsonb),
    'staff', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', st.id,
        'name', st.name,
        'role', st.role,
        'color', st.color,
        'active', st.active
      ) order by st.created_at)
      from staff st where st.business_id = b.id
    ), '[]'::jsonb),
    'clients', '[]'::jsonb,
    'appointments', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', ap.id,
        'staffId', ap.staff_id,
        'date', ap.date,
        'start', public.min_hhmm(ap.start_min),
        'end', public.min_hhmm(ap.end_min),
        'durationMin', ap.duration_min,
        'status', ap.status
      ))
      from appointments ap
      where ap.business_id = b.id
        and ap.status = 'confirmada'
        and ap.date between v_today - 1 and v_today + 21
    ), '[]'::jsonb),
    'blocks', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', bl.id,
        'staffId', case when bl.staff_id is null then 'all' else bl.staff_id::text end,
        'kind', bl.kind,
        'date', bl.block_date,
        'from', case when bl.start_min is null then null else public.min_hhmm(bl.start_min) end,
        'to', case when bl.end_min is null then null else public.min_hhmm(bl.end_min) end,
        'example', bl.example
      ))
      from blocks bl where bl.business_id = b.id
    ), '[]'::jsonb),
    'exampleLoaded', false
  ) into v_state;
  if v_appt is not null and not exists (
    select 1 from jsonb_array_elements(v_state->'appointments') el
    where el->>'id' = v_appt->>'id'
  ) then
    v_state := jsonb_set(
      v_state,
      '{appointments}',
      (v_state->'appointments') || jsonb_build_array(v_appt)
    );
  end if;
  return jsonb_build_object('state', v_state, 'appt', v_appt);
end;
$function$;
