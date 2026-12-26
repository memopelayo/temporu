begin;
do $test$
declare brand uuid:=gen_random_uuid(); own uuid:=gen_random_uuid(); outsider uuid:=gen_random_uuid(); fixture_slug text:='qa-'||left(replace(brand::text,'-',''),18); fixture_local uuid; base_service uuid; cloned uuid; price integer;
begin
 insert into auth.users(id) values(own),(outsider);
 insert into public.businesses(id,slug,name,giro_id,hours,plan)
 select brand,fixture_slug,'Fixture Pro',b.giro_id,b.hours,'pro' from public.businesses b limit 1;
 insert into public.business_members(business_id,user_id,role) values(brand,own,'owner');
 perform public.pro_activate(brand,2::smallint);
 insert into public.services(business_id,name,duration_min,price_mxn) values(brand,'Corte',30,250) returning id into base_service;
 perform set_config('request.jwt.claim.sub',own::text,true);
 fixture_local:=public.pro_create_location(brand,'Centro','centro','Calle QA','',brand);
 select id into strict cloned from public.services where business_id=fixture_local and name='Corte';
 update public.services set price_mxn=350 where id=cloned;
 select price_mxn into price from public.services where id=base_service;
 if price<>250 or cloned=base_service then raise exception 'Catálogo no independiente'; end if;
 if (select count(*) from public.pro_locations(brand))<>2 or (select count(*) from public.pro_public_locations(fixture_slug))<>2 then raise exception 'Selector incompleto'; end if;
 begin
 perform public.pro_create_location(brand,'Tercera','tercera','','',null);
 raise exception 'limite no aplicado';
 exception when raise_exception then if sqlerrm<>'Límite de sucursales contratado' then raise; end if;
 end;
 perform set_config('request.jwt.claim.sub',outsider::text,true);
 if exists(select from public.pro_locations(brand)) then raise exception 'Acceso externo'; end if;
 begin
 perform public.pro_create_location(brand,'Falsa','falsa','','',null);
 raise exception 'autorización no aplicada';
 exception when raise_exception then if sqlerrm<>'Plan Pro activo y dueño requeridos' then raise; end if;
 end;
 insert into public.staff(business_id,name) select fixture_local,'P'||i from generate_series(1,12)i;
 begin
 insert into public.staff(business_id,name) values(fixture_local,'Extra');
 raise exception 'capacidad no aplicada';
 exception when raise_exception then if sqlerrm<>'Máximo 12 profesionales activos por sucursal' then raise; end if;
 end;
end $test$;
select 'ok' as pro_location_fixture;
rollback;