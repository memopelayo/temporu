begin;
do $$ begin if exists(select 1 from public.businesses) or exists(select 1 from auth.users) then raise exception 'QA not empty';end if;end $$;
insert into public.businesses(id,slug,name,giro_id,hours,plan) values
('20000000-0000-4000-8000-000000000001','salon-shamala-qa','QA A','salon',(select jsonb_agg(jsonb_build_object('dow',n,'closed',false,'open','09:00','close','18:00') order by n) from generate_series(0,6)n),'solo'),
('20000000-0000-4000-8000-000000000002','salon-otro-qa','QA B','salon','[]','solo');
insert into public.staff(id,business_id,name) values('30000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001','QA Staff');
insert into public.services(id,business_id,name,duration_min,price_mxn) values('40000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001','QA Servicio',30,100);
do $$
declare a uuid:='20000000-0000-4000-8000-000000000001'; b uuid:='20000000-0000-4000-8000-000000000002'; j jsonb;
begin
 if has_table_privilege('anon','temporu_team_private.booking_aliases','select') or has_table_privilege('authenticated','temporu_team_private.booking_aliases','insert') then raise exception 'FAIL registry grants';end if;
 update public.businesses set slug='shamala-qa' where id=a;
 if public.public_business('salon-shamala-qa')->'business'->>'id' is distinct from a::text or public.public_business('shamala-qa')->'business'->>'slug' is distinct from 'shamala-qa' then raise exception 'FAIL alias lookup';end if;
 if not public.slug_taken('salon-shamala-qa',b) or public.slug_taken('salon-shamala-qa',a) then raise exception 'FAIL slug check';end if;
 begin update public.businesses set slug='salon-shamala-qa' where id=b;raise exception 'FAIL reassigned historical link';exception when unique_violation then null;end;
 j:=public.public_book_attributed('salon-shamala-qa','40000000-0000-4000-8000-000000000001','any',public.city_today()+1,'10:00','QA Cliente','0000000001',null,'instagram');
 if not exists(select 1 from public.appointments where id=(j->>'id')::uuid and business_id=a and booking_origin='instagram') then raise exception 'FAIL booking through alias';end if;
 delete from public.businesses where id=a;
 if public.public_business('salon-shamala-qa') is not null or not public.slug_taken('salon-shamala-qa',b) then raise exception 'FAIL deleted alias';end if;
 begin update public.businesses set slug='shamala-qa' where id=b;raise exception 'FAIL reassigned removed business';exception when unique_violation then null;end;
end $$;
rollback;
select 'PASS V35 alias rename, collision, legacy booking attribution, deleted slug reservation and private registry' result;
