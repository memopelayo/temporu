-- Pro V1: branch provisioning and public selection, QA first.
create function temporu_pro.active_brand(p_brand uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select exists(select 1 from temporu_pro.brands p join public.businesses b on b.id=p.id
 where p.id=p_brand and b.plan='pro' and b.plan_status='activo'
 and (b.plan_expires_at is null or b.plan_expires_at>=current_date))
$$;
-- Commercial installer is responsible for setting the plan before provisioning.
create function public.pro_activate(p_brand uuid,p_purchased smallint default 2) returns void
language plpgsql security definer set search_path='' as $$
begin
 if not exists(select 1 from public.businesses where id=p_brand and plan='pro' and plan_status='activo'
 and (plan_expires_at is null or plan_expires_at>=current_date)) then raise exception 'Plan Pro no activo'; end if;
 if not exists(select 1 from public.business_members where business_id=p_brand and role='owner' and suspended_at is null) then raise exception 'Falta dueño'; end if;
 insert into temporu_pro.brands(id,purchased_locations) values(p_brand,p_purchased)
 on conflict(id) do nothing;
 insert into temporu_pro.locations(business_id,brand_id,slot) values(p_brand,p_brand,1) on conflict(business_id) do nothing;
 if not exists(select 1 from temporu_pro.locations where business_id=p_brand and brand_id=p_brand and slot=1) then raise exception 'El negocio ya pertenece a otra marca'; end if;
end $$;

create function public.pro_locations(p_brand uuid) returns table(local_id uuid,slot smallint,name text,slug text,address text,whatsapp text,capacity smallint)
language sql stable security definer set search_path='' as $$
 select l.business_id,l.slot,b.name,b.slug,b.address,b.whatsapp,p.purchased_locations
 from temporu_pro.locations l join public.businesses b on b.id=l.business_id join temporu_pro.brands p on p.id=l.brand_id
 where l.brand_id=p_brand and temporu_pro.is_owner(p_brand) and temporu_pro.active_brand(p_brand)
 order by l.slot
$$;

create function public.pro_create_location(p_brand uuid,p_name text,p_slug text,p_address text,p_whatsapp text,p_copy_from uuid default null) returns uuid
language plpgsql security definer set search_path='' as $$
declare parent public.businesses%rowtype; source public.businesses%rowtype; cap smallint; next_slot smallint; new_id uuid; full_slug text;
begin
 if not temporu_pro.is_owner(p_brand) or not temporu_pro.active_brand(p_brand) then raise exception 'Plan Pro activo y dueño requeridos'; end if;
 select purchased_locations into strict cap from temporu_pro.brands where id=p_brand for update;
 select * into strict parent from public.businesses where id=p_brand;
 if p_name is null or length(trim(p_name)) not between 1 and 100 or p_slug is null or p_slug !~ '^[a-z0-9]+(-[a-z0-9]+)*$' or p_slug='principal' then raise exception 'Revisa nombre y liga'; end if;
 full_slug:=parent.slug||'-'||p_slug;
 if length(full_slug)>40 then raise exception 'La liga completa debe tener máximo 40 caracteres'; end if;
 if length(coalesce(p_address,''))>300 or (coalesce(p_whatsapp,'')<>'' and p_whatsapp !~ '^[0-9]{10,15}$') then raise exception 'Revisa dirección y WhatsApp'; end if;
 select min(i)::smallint into next_slot from generate_series(2,cap::integer) i where not exists(select 1 from temporu_pro.locations where brand_id=p_brand and slot=i);
 if next_slot is null then raise exception 'Límite de sucursales contratado'; end if;
 if p_copy_from is not null then
   if not exists(select 1 from temporu_pro.locations where brand_id=p_brand and business_id=p_copy_from) then raise exception 'Catálogo fuera de la marca'; end if;
   select * into strict source from public.businesses where id=p_copy_from;
 end if;
 insert into public.businesses(slug,name,giro_id,address,whatsapp,hours,cancel_hours,plan,plan_status,plan_expires_at,brand_color,created_by)
 values(full_slug,trim(p_name),parent.giro_id,coalesce(p_address,''),coalesce(p_whatsapp,''),coalesce(source.hours,parent.hours),parent.cancel_hours,'pro','activo',parent.plan_expires_at,parent.brand_color,parent.created_by)
 returning id into new_id;
 insert into public.business_members(business_id,user_id,role) values(new_id,auth.uid(),'owner');
 perform temporu_pro.link_location(p_brand,new_id,next_slot);
 if p_copy_from is not null then
   insert into public.services(business_id,name,category,duration_min,price_mxn,icon,note,active)
   select new_id,name,category,duration_min,price_mxn,icon,note,active from public.services where business_id=p_copy_from;
 end if;
 return new_id;
end $$;

create function public.pro_public_locations(p_slug text) returns table(name text,slug text,local_slug text,address text)
language sql stable security definer set search_path='' as $$
 select b.name,b.slug,case when l.slot=1 then 'principal' else substring(b.slug from length(root.slug)+2) end,b.address
 from temporu_pro.locations l join public.businesses root on root.id=l.brand_id join public.businesses b on b.id=l.business_id
 where root.slug=p_slug and temporu_pro.active_brand(root.id) and b.plan_status='activo'
 and (b.plan_expires_at is null or b.plan_expires_at>=current_date)
 order by l.slot
$$;
-- Capacity guard also covers legacy owner writes, serializing per branch.
create function temporu_pro.enforce_staff_cap() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if not new.active then return new; end if;
 if tg_op='UPDATE' then
   if old.active and old.business_id=new.business_id then return new; end if;
 end if;
 if exists(select 1 from temporu_pro.locations where business_id=new.business_id) then
   perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(new.business_id::text,0));
   if (select count(*) from public.staff where business_id=new.business_id and active and id<>new.id)>=12 then raise exception 'Máximo 12 profesionales activos por sucursal'; end if;
 end if;
 return new;
end $$;
create trigger pro_staff_capacity before insert or update of active,business_id on public.staff
for each row execute function temporu_pro.enforce_staff_cap();
revoke all on function temporu_pro.active_brand(uuid),temporu_pro.enforce_staff_cap() from public,anon,authenticated;
revoke all on function public.pro_activate(uuid,smallint),public.pro_locations(uuid),public.pro_create_location(uuid,text,text,text,text,uuid),public.pro_public_locations(text) from public,anon,authenticated;
grant execute on function public.pro_activate(uuid,smallint) to service_role;
grant execute on function public.pro_locations(uuid),public.pro_create_location(uuid,text,text,text,text,uuid) to authenticated;
grant execute on function public.pro_public_locations(text) to anon,authenticated;
