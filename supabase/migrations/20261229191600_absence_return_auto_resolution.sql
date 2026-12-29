-- QA: release availability and close untouched future appointments, without
-- changing reservations, sending mail, or claiming that contact took place.
create function temporu_team_private.absence_reconcile_return(p_bid uuid,p_staff uuid)
returns integer language plpgsql security definer set search_path='' as $$
declare r record; n integer:=0;
begin
 -- Only trusted callers (release RPC or controlled migration) hold business lock.
 for r in
  select i.id,i.case_id from temporu_team_private.absence_items i
  join temporu_team_private.absence_cases c on c.id=i.case_id
  join public.appointments a on a.id=i.appointment_id
  where c.business_id=p_bid and c.staff_id=p_staff and c.released_at is not null
   and i.finished_at is null and i.outcome='pending' and i.contacted_at is null
   and a.status='confirmada' and a.business_id=p_bid and a.staff_id=p_staff
   and a.date::timestamp+make_interval(mins=>a.start_min)>(clock_timestamp() at time zone 'America/Mexico_City')
   and (temporu_team_private.absence_snapshot(a)-'version')=(i.original-'version')
   and exists(select 1 from public.staff s where s.id=a.staff_id and s.business_id=a.business_id and s.active)
   and not exists(select 1 from public.blocks b where b.business_id=a.business_id and (b.staff_id is null or b.staff_id=a.staff_id)
     and (b.kind='dia' and b.block_date=a.date or (b.kind='comida' or b.kind='horas' and b.block_date=a.date) and b.start_min<a.end_min and b.end_min>a.start_min))
   and not exists(select 1 from public.appointments x where x.id<>a.id and x.business_id=a.business_id and x.staff_id=a.staff_id and x.date=a.date and x.status<>'cancelada' and x.start_min<a.end_min and x.end_min>a.start_min)
   -- A proposal/contact on any unfinished duplicate incident may have reached
   -- the client. Never silently close these, even if the original stayed put.
   and not exists(select 1 from temporu_team_private.absence_items sibling where sibling.appointment_id=a.id
     and sibling.finished_at is null and (sibling.contacted_at is not null or sibling.outcome<>'pending'
       or exists(select 1 from temporu_team_private.absence_offers o where o.item_id=sibling.id)))
   and not exists(select 1 from temporu_team_private.absence_offers o where o.item_id=i.id)
  order by i.id for update of i,a skip locked
 loop
  update temporu_team_private.absence_items set outcome='external',finished_at=now() where id=r.id;
  insert into temporu_team_private.absence_history(case_id,item_id,event,actor,payload)
  values(r.case_id,r.id,'return_auto_preserved',auth.uid(),jsonb_build_object('reason','unchanged_future_appointment'));
  n:=n+1;
 end loop;
 update temporu_team_private.absence_cases c set closed_at=coalesce(c.closed_at,now())
 where c.business_id=p_bid and c.staff_id=p_staff and c.released_at is not null and c.closed_at is null
 and not exists(select 1 from temporu_team_private.absence_items i where i.case_id=c.id and i.finished_at is null);
 return n;
end $$;
revoke all on function temporu_team_private.absence_reconcile_return(uuid,uuid) from public,anon,authenticated;

create or replace function temporu_team_private.absence_release(p_bid uuid,p_case uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare r record; sid uuid; was_released timestamptz;
begin
 perform temporu_team_private.absence_require(p_bid,true);
 select c.staff_id,c.released_at into sid,was_released from temporu_team_private.absence_cases c where c.id=p_case and c.business_id=p_bid;
 if not found then raise exception 'Ausencia no disponible.' using errcode='42501';end if;
 perform pg_advisory_xact_lock(hashtext(p_bid::text||':absence'),hashtext(sid::text));
 update temporu_team_private.absence_cases set released_at=coalesce(released_at,now()) where id=p_case and business_id=p_bid;
 for r in select b.id,b.block_date from temporu_team_private.absence_blocks ab join public.blocks b on b.id=ab.block_id where ab.case_id=p_case order by b.block_date loop
  perform pg_advisory_xact_lock(hashtext(p_bid::text),hashtext(r.block_date::text));
  delete from temporu_team_private.absence_blocks where block_id=r.id;
  delete from public.blocks where id=r.id and business_id=p_bid;
 end loop;
 if was_released is null then
  insert into temporu_team_private.absence_history(case_id,event,actor) values(p_case,'released',auth.uid());
 end if;
 perform temporu_team_private.absence_reconcile_return(p_bid,sid);
 return temporu_team_private.absence_list(p_bid);
end $$;

-- Repair eligible historical return incidents in QA only; no appointment edits.
do $$ declare r record; begin
 for r in select distinct c.business_id,c.staff_id from temporu_team_private.absence_cases c
  where c.released_at is not null and c.closed_at is null and c.staff_id is not null
  order by c.business_id,c.staff_id loop
  perform 1 from public.businesses b where b.id=r.business_id for update;
  perform pg_advisory_xact_lock(hashtext(r.business_id::text||':absence'),hashtext(r.staff_id::text));
  perform temporu_team_private.absence_reconcile_return(r.business_id,r.staff_id);
 end loop;
end $$;
