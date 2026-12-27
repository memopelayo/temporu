-- QA candidate: preserve access and use the same date as active_brand.
CREATE OR REPLACE FUNCTION public.pro_public_locations(p_slug text)
 RETURNS TABLE(name text, slug text, local_slug text, address text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
 select b.name,b.slug,case when l.slot=1 then 'principal' else substring(b.slug from length(root.slug)+2) end,b.address
 from temporu_pro.locations l join public.businesses root on root.id=l.brand_id join public.businesses b on b.id=l.business_id
 where root.slug=p_slug and temporu_pro.active_brand(root.id) and b.plan_status='activo'
 and (b.plan_expires_at is null or b.plan_expires_at>=public.city_today())
 order by l.slot
$function$
;
